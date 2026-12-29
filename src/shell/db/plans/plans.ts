import { and, eq, inArray, isNull } from 'drizzle-orm'
import {
  AlreadyExistsError,
  NotFoundError,
  RefusedWriteError,
  amountOf,
  type WriteDeps,
} from '#core/ledger'
import {
  ASIDE_HELD_MESSAGE,
  DAYS_AHEAD,
  EndedError,
  InvalidPlanError,
  MarkedDatesError,
  NO_FREQUENCY_MESSAGE,
  NO_MONTH_END_MESSAGE,
  OverdueDatesError,
  PLAN_RULE_MESSAGES,
  SkippedDateError,
  brokenRules,
  checkMarks,
  datesBetween,
  isUnusual,
  nextOpen,
  nextScheduled,
  statusOf,
  type DateRef,
  type Mark,
  type MarkRequest,
  type PlanDates,
  type PlanDraft,
} from '#core/plans'
import { accounts } from '../accounts/accounts.schema.ts'
import { database, isUniqueViolation, withFreshCode } from '../database/database.ts'
import type { Store } from '../database/database.types.ts'
import { movements } from '../movements/movements.schema.ts'
import type { AsideRow } from './asides/asides.types.ts'
import { asideRows, loadAsides } from './asides/held.ts'
import { planMarks, plans } from './plans.schema.ts'
import type {
  DueRow,
  DueWindow,
  MarkedRow,
  PaymentRow,
  PlanChange,
  PlanListing,
  PlanRow,
} from './plans.types.ts'

type StoredPlan = typeof plans.$inferSelect

export type LoadedPlan = StoredPlan & { dates: PlanDates }

const LIVE_MOVEMENT_OF_MARK = and(eq(movements.id, planMarks.movement), isNull(movements.deletedAt))

function storedMarks(store: Store) {
  return database(store)
    .select({
      plan: planMarks.planId,
      due: planMarks.due,
      marked: planMarks.movement,
      movement: movements.id,
      date: movements.date,
      cents: movements.amount,
      currency: accounts.currency,
    })
    .from(planMarks)
    .leftJoin(movements, LIVE_MOVEMENT_OF_MARK)
    .leftJoin(accounts, eq(accounts.id, movements.accountId))
    .orderBy(movements.date, movements.seq)
    .all()
}

function marksByPlan(store: Store): Map<string, Map<string, Mark>> {
  const byPlan = new Map<string, Map<string, Mark>>()
  for (const { plan, due, marked, movement, date, cents, currency } of storedMarks(store)) {
    const byDue = byPlan.get(plan) ?? new Map<string, Mark>()
    const mark = byDue.get(due) ?? { due, skipped: false, payments: [] }
    if (marked === null) mark.skipped = true
    if (movement !== null)
      mark.payments.push({ movement, date: date!, cents: cents!, currency: currency! })
    byPlan.set(plan, byDue.set(due, mark))
  }
  return byPlan
}

function planDates(stored: StoredPlan, marks: Mark[]): PlanDates {
  const { kind, first, day, every, endedAt } = stored
  return { kind, schedule: endedAt === null ? { first, day, every } : null, marks }
}

export function loadPlans(store: Store): Map<string, LoadedPlan> {
  const marks = marksByPlan(store)
  const stored = database(store).select().from(plans).orderBy(plans.name).all()
  return new Map(
    stored.map((plan) => {
      const dates = planDates(plan, [...(marks.get(plan.id)?.values() ?? [])])
      return [plan.id, { ...plan, dates }]
    }),
  )
}

function planRow(stored: StoredPlan, dates: PlanDates, today: string): PlanRow {
  const { id, kind, name, currency, varies, automatic, aside, every, day, notice, note } = stored
  return {
    id,
    kind,
    name,
    amount: amountOf(stored.amount),
    currency,
    varies,
    automatic,
    aside,
    every,
    day,
    next: nextOpen(dates, today),
    notice,
    note,
    ended: stored.endedAt !== null,
  }
}

export function listPlans(store: Store, { all, today }: PlanListing): PlanRow[] {
  return [...loadPlans(store).values()]
    .filter((plan) => all || plan.endedAt === null)
    .map((plan) => planRow(plan, plan.dates, today))
    .toSorted(
      (a, b) => Number(a.ended) - Number(b.ended) || String(a.next).localeCompare(String(b.next)),
    )
}

export function insertPlan(
  store: Store,
  { cents, ...draft }: PlanDraft,
  { randomIndex, now }: WriteDeps,
  today: string,
): PlanRow {
  const instant = now.toISOString()
  try {
    const stored = withFreshCode(randomIndex, (id) =>
      database(store)
        .insert(plans)
        .values({ ...draft, amount: cents, id, createdAt: instant, updatedAt: instant })
        .returning()
        .get(),
    )
    return planRow(stored, planDates(stored, []), today)
  } catch (error) {
    if (isUniqueViolation(error)) throw new AlreadyExistsError('plan', draft.name)
    throw error
  }
}

function dateState(plan: LoadedPlan, due: string, today: string) {
  const mark = plan.dates.marks.find((marked) => marked.due === due)
  const payments = mark?.payments ?? []
  const { kind, currency, varies, amount: cents } = plan
  return {
    status: statusOf(kind, due, mark, today),
    unusual: isUnusual({ kind, cents, currency, varies }, payments),
    payments: payments.map(({ movement, date, cents, currency }) => ({
      plan: plan.id,
      due,
      movement,
      date,
      amount: amountOf(cents),
      currency,
    })),
  }
}

function windowDates(plan: LoadedPlan, window: DueWindow, today: string) {
  const ahead = Temporal.PlainDate.from(today).add({ days: DAYS_AHEAD }).toString()
  const [from, to] =
    window.kind === 'range'
      ? [window.from, window.to]
      : [null, window.kind === 'overdue' ? today : ahead]
  const dates = datesBetween(plan.dates, from, to).map((due) => ({
    due,
    ...dateState(plan, due, today),
  }))
  if (window.kind === 'range') return dates
  return dates.filter(
    ({ due, status }) => status === 'overdue' || (window.kind === 'upcoming' && due >= today),
  )
}

function dueRows(plan: LoadedPlan, window: DueWindow, today: string) {
  const { id, kind, name, automatic, varies, currency } = plan
  const expected = amountOf(plan.amount)
  return windowDates(plan, window, today).map(({ due, status, unusual, payments }) => {
    const row: DueRow = {
      plan: id,
      kind,
      name,
      due,
      status,
      automatic,
      varies,
      expected,
      currency,
      unusual,
    }
    return { row, payments }
  })
}

export function dueDates(
  store: Store,
  window: DueWindow,
  today: string,
): { today: string; dates: DueRow[]; payments: PaymentRow[] } {
  const listed = [...loadPlans(store).values()]
    .flatMap((plan) => dueRows(plan, window, today))
    .toSorted((a, b) => a.row.due.localeCompare(b.row.due))
  return {
    today,
    dates: listed.map(({ row }) => row),
    payments: listed.flatMap(({ payments }) => payments),
  }
}

function assertWholePlan(plan: StoredPlan): void {
  const [broken] = brokenRules(plan)
  if (broken !== undefined) throw new InvalidPlanError(plan.id, PLAN_RULE_MESSAGES[broken])
}

function assertMovable(plan: LoadedPlan, next: string | undefined, today: string): void {
  const overdue = windowDates(plan, { kind: 'overdue' }, today).map(({ due }) => due)
  if (overdue.length > 0) throw new OverdueDatesError(plan.id, overdue)
  if (next === undefined) return
  const last = plan.dates.marks
    .filter((mark) => mark.skipped || mark.payments.length > 0)
    .map((mark) => mark.due)
    .toSorted()
    .at(-1)
  if (last !== undefined && next <= last) throw new MarkedDatesError(plan.id, last)
}

function assertDateMovable(
  { id, first, dates }: LoadedPlan,
  { every, monthEnd }: PlanChange,
): void {
  if (every !== undefined) throw new InvalidPlanError(id, NO_FREQUENCY_MESSAGE)
  if (monthEnd) throw new InvalidPlanError(id, NO_MONTH_END_MESSAGE)
  if (dates.marks.some((mark) => mark.due === first && mark.skipped))
    throw new SkippedDateError(id, first)
}

function moveMarks(store: Store, { id, first }: LoadedPlan, due: string): Mark[] {
  database(store)
    .update(planMarks)
    .set({ due })
    .where(and(eq(planMarks.planId, id), eq(planMarks.due, first)))
    .run()
  return [...(marksByPlan(store).get(id)?.values() ?? [])]
}

export function loadRunningPlan(store: Store, id: string): LoadedPlan {
  const plan = loadPlans(store).get(id)
  if (plan === undefined) throw new NotFoundError('plan', id)
  if (plan.endedAt !== null) throw new EndedError(id)
  return plan
}

export function updatePlan(
  store: Store,
  id: string,
  { cents, monthEnd, ...change }: PlanChange,
  now: Date,
  today: string,
): { before: PlanRow; after: PlanRow } {
  const plan = loadRunningPlan(store, id)
  const before = planRow(plan, plan.dates, today)
  const fields = { ...change, ...(cents !== undefined && { amount: cents }) }
  assertWholePlan({ ...plan, ...fields })
  if (change.aside === false && loadAsides(store).held.get(id))
    throw new InvalidPlanError(id, ASIDE_HELD_MESSAGE)
  const happensOnce = plan.every === null
  const moves = change.first !== undefined || change.every !== undefined
  if (moves && happensOnce) assertDateMovable(plan, { ...change, monthEnd })
  else if (moves) assertMovable(plan, change.first, today)
  const day = happensOnce && change.first ? Temporal.PlainDate.from(change.first).day : undefined
  try {
    const stored = database(store)
      .update(plans)
      .set({
        ...fields,
        ...(moves && { first: change.first ?? nextScheduled(plan.dates, today)! }),
        ...(day !== undefined && { day }),
        updatedAt: now.toISOString(),
      })
      .where(eq(plans.id, id))
      .returning()
      .get()!
    const marks =
      happensOnce && change.first ? moveMarks(store, plan, change.first) : plan.dates.marks
    return { before, after: planRow(stored, planDates(stored, marks), today) }
  } catch (error) {
    if (isUniqueViolation(error)) throw new AlreadyExistsError('plan', change.name!)
    throw error
  }
}

function unmarkedOverdue(plan: LoadedPlan, today: string): string[] {
  const marked = new Set(plan.dates.marks.map((mark) => mark.due))
  return windowDates(plan, { kind: 'overdue' }, today)
    .map(({ due }) => due)
    .filter((due) => !marked.has(due))
}

export function endPlan(
  store: Store,
  id: string,
  now: Date,
  today: string,
): { plan: PlanRow; dropped: string[]; freed: number } {
  const plan = loadRunningPlan(store, id)
  const freed = amountOf(loadAsides(store).held.get(id) ?? 0)
  const instant = now.toISOString()
  const stored = database(store)
    .update(plans)
    .set({ endedAt: instant, updatedAt: instant })
    .where(eq(plans.id, id))
    .returning()
    .get()!
  return {
    plan: planRow(stored, planDates(stored, plan.dates.marks), today),
    dropped: unmarkedOverdue(plan, today),
    freed,
  }
}

function liveMovements(store: Store, codes: string[]): Map<string, { cents: number }> {
  return new Map(
    database(store)
      .select({ id: movements.id, cents: movements.amount })
      .from(movements)
      .where(and(inArray(movements.id, codes), isNull(movements.deletedAt)))
      .all()
      .map(({ id, cents }) => [id, { cents }]),
  )
}

function writeMarks(store: Store, { reopen, settle, skip }: MarkRequest, now: Date): void {
  for (const { plan, due } of [...reopen, ...skip])
    database(store)
      .delete(planMarks)
      .where(and(eq(planMarks.planId, plan), eq(planMarks.due, due)))
      .run()
  const marks = [...settle, ...skip.map((ref) => ({ ...ref, movement: null }))]
  for (const { plan, due, movement } of marks)
    database(store)
      .insert(planMarks)
      .values({ planId: plan, due, movement, createdAt: now.toISOString() })
      .run()
}

function markedDate(
  before: LoadedPlan,
  after: LoadedPlan,
  due: string,
  today: string,
): { row: MarkedRow; payments: PaymentRow[] } {
  const { id: plan, name, currency, amount } = after
  const { status, unusual, payments } = dateState(after, due, today)
  const kept = datesBetween(after.dates, due, due).length > 0
  const row: MarkedRow = {
    plan,
    name,
    due,
    before: dateState(before, due, today).status,
    after: kept ? status : null,
    expected: amountOf(amount),
    currency,
    unusual,
  }
  return { row, payments }
}

function touchedAsides(
  loaded: Map<string, LoadedPlan>,
  marked: DateRef[],
  before: Map<string, number>,
  after: Map<string, number>,
): LoadedPlan[] {
  const touched = new Set(marked.map(({ plan }) => plan))
  return [...loaded.values()].filter(
    ({ id, aside }) => aside && (touched.has(id) || before.get(id) !== after.get(id)),
  )
}

export function markDates(
  store: Store,
  request: MarkRequest,
  now: Date,
  today: string,
): { dates: MarkedRow[]; payments: PaymentRow[]; asides: AsideRow[] } {
  const before = loadPlans(store)
  const { held } = loadAsides(store)
  const problems = checkMarks(request, {
    plans: new Map([...before].map(([id, plan]) => [id, plan.dates])),
    movements: liveMovements(
      store,
      request.settle.map(({ movement }) => movement),
    ),
  })
  if (problems.length > 0) throw new RefusedWriteError(problems)
  writeMarks(store, request, now)
  const after = loadPlans(store)
  const heldAfter = loadAsides(store).held
  const marked = [...request.reopen, ...request.settle, ...request.skip]
  const touched = new Map(marked.map((mark) => [`${mark.plan} ${mark.due}`, mark]))
  const listed = [...touched.values()]
    .map(({ plan, due }) => markedDate(before.get(plan)!, after.get(plan)!, due, today))
    .toSorted((a, b) => a.row.due.localeCompare(b.row.due) || a.row.name.localeCompare(b.row.name))
  return {
    dates: listed.map(({ row }) => row),
    payments: listed.flatMap(({ payments }) => payments),
    asides: asideRows(touchedAsides(after, marked, held, heldAfter), held, heldAfter),
  }
}
