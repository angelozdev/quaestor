import { eq } from 'drizzle-orm'
import { runningSteps, type AsideStep } from '#core/plans'
import { database } from '../../database/database.ts'
import type { Store } from '../../database/database.types.ts'
import { plans } from '../plans.schema.ts'
import { planAsides } from './asides.schema.ts'

function storedEntries(store: Store) {
  return database(store)
    .select({
      plan: planAsides.planId,
      at: planAsides.createdAt,
      cents: planAsides.amount,
      currency: plans.currency,
      endedAt: plans.endedAt,
    })
    .from(planAsides)
    .innerJoin(plans, eq(plans.id, planAsides.planId))
    .orderBy(planAsides.createdAt, planAsides.seq)
    .all()
}

type StoredEntry = ReturnType<typeof storedEntries>[number]

function stepOf({ plan, at, cents, currency }: StoredEntry): AsideStep {
  return { plan, at, kind: cents < 0 ? 'taken' : 'aside', cents, currency, movement: null }
}

export function asideSteps(store: Store): AsideStep[] {
  return storedEntries(store).map(stepOf)
}

export function heldByPlan(store: Store): Map<string, number> {
  const entries = storedEntries(store)
  const currencies = new Map(entries.map(({ plan, currency }) => [plan, currency]))
  const ended = new Set(entries.filter(({ endedAt }) => endedAt !== null).map(({ plan }) => plan))
  return new Map(
    runningSteps(entries.map(stepOf), currencies).map(({ plan, balance }) => [
      plan,
      ended.has(plan) ? 0 : balance,
    ]),
  )
}
