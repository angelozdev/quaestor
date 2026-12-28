import { isNull } from 'drizzle-orm'
import { AlreadyExistsError, amountOf, type WriteDeps } from '#core/ledger'
import {
  DAYS_AHEAD,
  datesBetween,
  nextOpen,
  statusOf,
  type PlanDates,
  type PlanDraft,
} from '#core/plans'
import { database, isUniqueViolation, withFreshCode } from '../database/database.ts'
import type { Store } from '../database/database.types.ts'
import { plans } from './plans.schema.ts'
import type { DueRow, DueWindow, PaymentRow, PlanRow } from './plans.types.ts'

type StoredPlan = typeof plans.$inferSelect

function planDates({ kind, first, day, every, endedAt }: StoredPlan): PlanDates {
  return { kind, schedule: endedAt === null ? { first, day, every } : null, marks: [] }
}

function planRow(stored: StoredPlan, today: string): PlanRow {
  const { id, kind, name, currency, varies, automatic, every, day, notice, note } = stored
  return {
    id,
    kind,
    name,
    amount: amountOf(stored.amount),
    currency,
    varies,
    automatic,
    every,
    day,
    next: nextOpen(planDates(stored), today),
    notice,
    note,
    ended: stored.endedAt !== null,
  }
}

export function listPlans(store: Store, today: string): PlanRow[] {
  return database(store)
    .select()
    .from(plans)
    .where(isNull(plans.endedAt))
    .orderBy(plans.name)
    .all()
    .map((stored) => planRow(stored, today))
    .toSorted((a, b) => String(a.next).localeCompare(String(b.next)))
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
    return planRow(stored, today)
  } catch (error) {
    if (isUniqueViolation(error)) throw new AlreadyExistsError('plan', draft.name)
    throw error
  }
}

function windowDates(plan: PlanDates, window: DueWindow, today: string) {
  const ahead = Temporal.PlainDate.from(today).add({ days: DAYS_AHEAD }).toString()
  const [from, to] =
    window.kind === 'range'
      ? [window.from, window.to]
      : [null, window.kind === 'overdue' ? today : ahead]
  const dates = datesBetween(plan, from, to).map((due) => {
    const mark = plan.marks.find((marked) => marked.due === due)
    return { due, status: statusOf(plan.kind, due, mark, today) }
  })
  if (window.kind === 'range') return dates
  return dates.filter(
    ({ due, status }) => status === 'overdue' || (window.kind === 'upcoming' && due >= today),
  )
}

function dueRows(stored: StoredPlan, window: DueWindow, today: string): DueRow[] {
  const { id, kind, name, automatic, varies, currency } = stored
  const expected = amountOf(stored.amount)
  return windowDates(planDates(stored), window, today).map(({ due, status }) => ({
    plan: id,
    kind,
    name,
    due,
    status,
    automatic,
    varies,
    expected,
    currency,
    unusual: null,
  }))
}

export function dueDates(
  store: Store,
  window: DueWindow,
  today: string,
): { today: string; dates: DueRow[]; payments: PaymentRow[] } {
  const dates = database(store)
    .select()
    .from(plans)
    .orderBy(plans.name)
    .all()
    .flatMap((stored) => dueRows(stored, window, today))
    .toSorted((a, b) => a.due.localeCompare(b.due))
  return { today, dates, payments: [] }
}
