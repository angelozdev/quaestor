import { PERCENT, PLAN_KIND_NAMES, PLAN_PROBLEM_CODES, UNUSUAL_PERCENT } from './plans.constants.ts'
import type {
  DateRef,
  DateStatus,
  Expectation,
  Mark,
  MarkCatalog,
  MarkRequest,
  Payment,
  PlanDates,
  PlanKind,
  PlanProblem,
  PlanRule,
  Repeating,
  Schedule,
  Settlement,
  WholePlan,
} from './plans.types.ts'

export function localDay(now: Date): string {
  return new Temporal.PlainDate(now.getFullYear(), now.getMonth() + 1, now.getDate()).toString()
}

export function dateAt({ first, day, every }: Repeating, index: number): string {
  const month = Temporal.PlainDate.from(first)
    .toPlainYearMonth()
    .add({ months: index * every })
  return month.toPlainDate({ day: Math.min(day, month.daysInMonth) }).toString()
}

function repeats(schedule: Schedule): schedule is Repeating {
  return schedule.every !== null
}

export function isMonthEnd(date: string): boolean {
  const { day, daysInMonth } = Temporal.PlainDate.from(date)
  return day === daysInMonth
}

export function monthEnd(day: string): string {
  const date = Temporal.PlainDate.from(day)
  return date.with({ day: date.daysInMonth }).toString()
}

export function brokenRules({ kind, automatic, aside, notice }: WholePlan): PlanRule[] {
  const paidByHand = kind === 'occasion' || (kind === 'charge' && !automatic)
  const rules: PlanRule[] = []
  if (automatic && kind !== 'charge') rules.push('automaticOnlyOnCharge')
  if (paidByHand && notice === null) rules.push('noticeMissing')
  if (!paidByHand && notice !== null) rules.push('noticeRefused')
  if (aside && kind === 'income') rules.push('asideRefused')
  return rules
}

export function statusOf(
  kind: PlanKind,
  due: string,
  mark: Mark | undefined,
  today: string,
): DateStatus {
  if (mark?.skipped) return 'skipped'
  if (mark !== undefined && mark.payments.length > 0) return 'done'
  if (due >= today) return 'pending'
  return kind === 'occasion' ? 'passed' : 'overdue'
}

export function isOpen(dates: PlanDates, due: string, today: string): boolean {
  return ['pending', 'overdue'].includes(statusOn(dates, due, today))
}

export function statusOn(dates: PlanDates, due: string, today: string): DateStatus {
  return statusOf(dates.kind, due, markOn(dates, due), today)
}

type Wanted = (due: string) => boolean

function firstScheduled({ schedule }: PlanDates, wanted: Wanted): string | null {
  if (schedule === null) return null
  if (!repeats(schedule)) return wanted(schedule.first) ? schedule.first : null
  let index = 0
  while (!wanted(dateAt(schedule, index))) index++
  return dateAt(schedule, index)
}

function earliestDate(dates: PlanDates, wanted: Wanted): string | null {
  const scheduled = firstScheduled(dates, wanted)
  if (scheduled === null) return null
  const marked = dates.marks.map((mark) => mark.due).filter(wanted)
  return [...marked, scheduled].toSorted()[0]
}

export function nextScheduled(dates: PlanDates, today: string): string | null {
  return firstScheduled(dates, (due) => isOpen(dates, due, today))
}

export function nextOpen(dates: PlanDates, today: string): string | null {
  return earliestDate(dates, (due) => isOpen(dates, due, today))
}

export function asideDate(dates: PlanDates, today: string): string | null {
  const happensOnce = dates.schedule?.every === null
  if (dates.kind === 'charge' && !happensOnce) return nextOpen(dates, today)
  return earliestDate(dates, (due) => (happensOnce || due >= today) && !markOn(dates, due)?.skipped)
}

export function datesBetween(
  { schedule, marks }: PlanDates,
  from: string | null,
  to: string,
): string[] {
  const dates = new Set(marks.map((mark) => mark.due))
  if (schedule !== null && !repeats(schedule)) dates.add(schedule.first)
  else if (schedule !== null)
    for (let index = 0; dateAt(schedule, index) <= to; index++) dates.add(dateAt(schedule, index))
  return [...dates].filter((due) => (from === null || due >= from) && due <= to).toSorted()
}

export function isUnusual(
  { kind, cents, currency, varies }: Expectation,
  payments: Payment[],
): boolean | null {
  const comparable = payments.every((payment) => payment.currency === currency)
  if (kind === 'occasion' || payments.length === 0 || !comparable) return null
  const paid = Math.abs(payments.reduce((sum, payment) => sum + payment.cents, 0))
  const off = Math.abs(paid - cents)
  return varies ? off * PERCENT > cents * UNUSUAL_PERCENT : off > 0
}

export function problemList(item: string) {
  const problems: PlanProblem[] = []
  const refuse = (code: string, message: string) => problems.push({ code, item, message })
  return { problems, refuse }
}

export function missingPlan(plan: string) {
  return [PLAN_PROBLEM_CODES.NotFound, `plan ${plan} does not exist`] as const
}

function hasDate(dates: PlanDates, due: string): boolean {
  return datesBetween(dates, due, due).length > 0
}

function missingDate(plan: string, due: string) {
  return [PLAN_PROBLEM_CODES.NotDue, `plan ${plan} has no date on ${due}`] as const
}

function markOn(dates: PlanDates, due: string): Mark | undefined {
  return dates.marks.find((mark) => mark.due === due)
}

function sameDate({ plan, due }: DateRef) {
  return (other: DateRef) => other.plan === plan && other.due === due
}

function wrongDirection(
  { plan, movement }: Settlement,
  kind: PlanKind,
  cents: number,
): string | null {
  const moneyIn = cents > 0
  if (moneyIn === (kind === 'income')) return null
  const direction = moneyIn ? 'in' : 'out'
  return `movement ${movement} is money ${direction}, and plan ${plan} is ${PLAN_KIND_NAMES[kind]}`
}

function isAlreadyOn(
  { plan, due, movement }: Settlement,
  dates: PlanDates,
  earlier: Settlement[],
): boolean {
  const stored = markOn(dates, due)?.payments ?? []
  return (
    stored.some((payment) => payment.movement === movement) ||
    earlier.filter(sameDate({ plan, due })).some((other) => other.movement === movement)
  )
}

function reopenProblems(
  ref: DateRef,
  item: string,
  repeated: boolean,
  plans: MarkCatalog['plans'],
): PlanProblem[] {
  const { plan, due } = ref
  const dates = plans.get(plan)
  const { problems, refuse } = problemList(item)
  if (dates === undefined) refuse(...missingPlan(plan))
  else if (repeated || markOn(dates, due) === undefined)
    refuse(PLAN_PROBLEM_CODES.NotMarked, `plan ${plan} is not marked on ${due}`)
  return problems
}

function afterReopens(plans: MarkCatalog['plans'], reopen: DateRef[]): MarkCatalog['plans'] {
  const reopened = new Map(plans)
  for (const { plan, due } of reopen) {
    const dates = reopened.get(plan)
    if (dates === undefined) continue
    const marks = dates.marks.map((mark) =>
      mark.due === due ? { due, skipped: false, payments: [] } : mark,
    )
    reopened.set(plan, { ...dates, marks })
  }
  return reopened
}

function settleProblems(
  settlement: Settlement,
  item: string,
  earlier: Settlement[],
  { plans, movements }: MarkCatalog,
): PlanProblem[] {
  const { plan, due, movement } = settlement
  const dates = plans.get(plan)
  const paid = movements.get(movement)
  const { problems, refuse } = problemList(item)
  if (dates === undefined) refuse(...missingPlan(plan))
  if (paid === undefined) refuse(PLAN_PROBLEM_CODES.NotFound, `movement ${movement} does not exist`)
  if (dates === undefined) return problems
  if (!hasDate(dates, due)) refuse(...missingDate(plan, due))
  if (markOn(dates, due)?.skipped)
    refuse(PLAN_PROBLEM_CODES.Skipped, `plan ${plan} skips ${due}: reopen it first`)
  const wrong = paid && wrongDirection(settlement, dates.kind, paid.cents)
  if (wrong) refuse(PLAN_PROBLEM_CODES.WrongDirection, wrong)
  if (isAlreadyOn(settlement, dates, earlier))
    refuse(
      PLAN_PROBLEM_CODES.AlreadyMarked,
      `movement ${movement} is already on ${due} of plan ${plan}`,
    )
  return problems
}

function takenAs(
  ref: DateRef,
  dates: PlanDates,
  settled: Settlement[],
  earlier: DateRef[],
): 'done' | 'skipped' | null {
  const mark = markOn(dates, ref.due)
  if (mark?.skipped || earlier.some(sameDate(ref))) return 'skipped'
  const paid = (mark?.payments.length ?? 0) > 0 || settled.some(sameDate(ref))
  return paid ? 'done' : null
}

function skipProblems(
  ref: DateRef,
  item: string,
  settled: Settlement[],
  earlier: DateRef[],
  plans: MarkCatalog['plans'],
): PlanProblem[] {
  const { plan, due } = ref
  const dates = plans.get(plan)
  const { problems, refuse } = problemList(item)
  if (dates === undefined) {
    refuse(...missingPlan(plan))
    return problems
  }
  if (!hasDate(dates, due)) refuse(...missingDate(plan, due))
  const taken = takenAs(ref, dates, settled, earlier)
  if (taken) refuse(PLAN_PROBLEM_CODES.AlreadyMarked, `plan ${plan} is already ${taken} on ${due}`)
  return problems
}

export function checkMarks(
  { reopen, settle, skip }: MarkRequest,
  { plans, movements }: MarkCatalog,
): PlanProblem[] {
  const reopened = afterReopens(plans, reopen)
  return [
    ...reopen.flatMap((ref, index) =>
      reopenProblems(ref, `reopen[${index}]`, reopen.slice(0, index).some(sameDate(ref)), plans),
    ),
    ...settle.flatMap((settlement, index) =>
      settleProblems(settlement, `settle[${index}]`, settle.slice(0, index), {
        plans: reopened,
        movements,
      }),
    ),
    ...skip.flatMap((ref, index) =>
      skipProblems(ref, `skip[${index}]`, settle, skip.slice(0, index), reopened),
    ),
  ]
}
