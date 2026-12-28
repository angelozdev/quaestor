import { PERCENT, PLAN_KIND_NAMES, PLAN_PROBLEM_CODES, UNUSUAL_PERCENT } from './plans.constants.ts'
import type {
  DateStatus,
  Expectation,
  Mark,
  MarkCatalog,
  MarkRequest,
  Payment,
  PlanDates,
  PlanKind,
  PlanProblem,
  Schedule,
  Settlement,
} from './plans.types.ts'

export function dateAt({ first, day, every }: Schedule, index: number): string {
  const month = Temporal.PlainDate.from(first)
    .toPlainYearMonth()
    .add({ months: index * every })
  return month.toPlainDate({ day: Math.min(day, month.daysInMonth) }).toString()
}

export function isMonthEnd(date: string): boolean {
  const { day, daysInMonth } = Temporal.PlainDate.from(date)
  return day === daysInMonth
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

export function nextOpen({ kind, schedule, marks }: PlanDates, today: string): string | null {
  if (schedule === null) return null
  const marked = new Map(marks.map((mark) => [mark.due, mark]))
  const isOpen = (due: string) =>
    ['pending', 'overdue'].includes(statusOf(kind, due, marked.get(due), today))
  let index = 0
  while (!isOpen(dateAt(schedule, index))) index++
  return [...marked.keys(), dateAt(schedule, index)].filter(isOpen).toSorted()[0]
}

export function datesBetween(
  { schedule, marks }: PlanDates,
  from: string | null,
  to: string,
): string[] {
  const dates = new Set(marks.map((mark) => mark.due))
  if (schedule !== null)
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
  const stored = dates.marks.find((mark) => mark.due === due)?.payments ?? []
  return (
    stored.some((payment) => payment.movement === movement) ||
    earlier.some((other) => other.plan === plan && other.due === due && other.movement === movement)
  )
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
  const problems: PlanProblem[] = []
  const refuse = (code: string, message: string) => problems.push({ code, item, message })
  if (dates === undefined) refuse(PLAN_PROBLEM_CODES.NotFound, `plan ${plan} does not exist`)
  if (paid === undefined) refuse(PLAN_PROBLEM_CODES.NotFound, `movement ${movement} does not exist`)
  if (dates === undefined) return problems
  if (datesBetween(dates, due, due).length === 0)
    refuse(PLAN_PROBLEM_CODES.NotDue, `plan ${plan} has no date on ${due}`)
  const wrong = paid && wrongDirection(settlement, dates.kind, paid.cents)
  if (wrong) refuse(PLAN_PROBLEM_CODES.WrongDirection, wrong)
  if (isAlreadyOn(settlement, dates, earlier))
    refuse(
      PLAN_PROBLEM_CODES.AlreadyMarked,
      `movement ${movement} is already on ${due} of plan ${plan}`,
    )
  return problems
}

export function checkMarks({ settle }: MarkRequest, catalog: MarkCatalog): PlanProblem[] {
  return settle.flatMap((settlement, index) =>
    settleProblems(settlement, `settle[${index}]`, settle.slice(0, index), catalog),
  )
}
