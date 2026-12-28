import { isNull } from 'drizzle-orm'
import { AlreadyExistsError, amountOf, type WriteDeps } from '#core/ledger'
import { nextOpen, type PlanDraft } from '#core/plans'
import { database, isUniqueViolation, withFreshCode } from '../database/database.ts'
import type { Store } from '../database/database.types.ts'
import { plans } from './plans.schema.ts'
import type { PlanRow } from './plans.types.ts'

function planRow(stored: typeof plans.$inferSelect, today: string): PlanRow {
  const { id, kind, name, currency, varies, automatic, every, day, notice, note } = stored
  const ended = stored.endedAt !== null
  const schedule = ended ? null : { first: stored.first, day, every }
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
    next: nextOpen({ kind, schedule, marks: [] }, today),
    notice,
    note,
    ended,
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
