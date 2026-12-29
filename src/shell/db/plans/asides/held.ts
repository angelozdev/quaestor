import { and, eq, isNull, lte, or, sql } from 'drizzle-orm'
import { amountOf } from '#core/ledger'
import { runningSteps, type AsideStep } from '#core/plans'
import { accounts } from '../../accounts/accounts.schema.ts'
import { database } from '../../database/database.ts'
import type { Store } from '../../database/database.types.ts'
import { movements } from '../../movements/movements.schema.ts'
import { planMarks, plans } from '../plans.schema.ts'
import { planAsides } from './asides.schema.ts'
import type { AsideRow, Asides } from './asides.types.ts'

const PLAN_OF_STEP = { currency: plans.currency, endedAt: plans.endedAt }

function storedEntries(store: Store) {
  return database(store)
    .select({
      plan: planAsides.planId,
      at: planAsides.createdAt,
      cents: planAsides.amount,
      ...PLAN_OF_STEP,
    })
    .from(planAsides)
    .innerJoin(plans, eq(plans.id, planAsides.planId))
    .where(eq(plans.aside, true))
    .orderBy(planAsides.createdAt, planAsides.seq)
    .all()
}

function storedPayments(store: Store) {
  return database(store)
    .select({
      plan: planMarks.planId,
      at: planMarks.createdAt,
      movement: movements.id,
      cents: movements.amount,
      paidIn: accounts.currency,
      ...PLAN_OF_STEP,
    })
    .from(planMarks)
    .innerJoin(plans, eq(plans.id, planMarks.planId))
    .innerJoin(movements, eq(movements.id, planMarks.movement))
    .innerJoin(accounts, eq(accounts.id, movements.accountId))
    .where(
      and(
        eq(plans.aside, true),
        isNull(movements.deletedAt),
        or(isNull(plans.endedAt), lte(planMarks.createdAt, plans.endedAt)),
      ),
    )
    .orderBy(planMarks.createdAt, sql`${planMarks}.rowid`)
    .all()
}

function entryStep({ plan, at, cents, currency }: ReturnType<typeof storedEntries>[number]) {
  const kind = cents < 0 ? ('taken' as const) : ('aside' as const)
  return { plan, at, kind, cents, currency, movement: null }
}

function paymentStep({
  plan,
  at,
  cents,
  paidIn,
  movement,
}: ReturnType<typeof storedPayments>[number]) {
  return { plan, at, kind: 'payment' as const, cents, currency: paidIn, movement }
}

export function loadAsides(store: Store): Asides {
  const entries = storedEntries(store)
  const payments = storedPayments(store)
  const stored = [...entries, ...payments]
  const steps: AsideStep[] = [...entries.map(entryStep), ...payments.map(paymentStep)].toSorted(
    (a, b) => a.at.localeCompare(b.at),
  )
  const currencies = new Map(stored.map(({ plan, currency }) => [plan, currency]))
  const ended = new Set(stored.filter(({ endedAt }) => endedAt !== null).map(({ plan }) => plan))
  const running = runningSteps(steps, currencies)
  const held = new Map(running.map(({ plan, balance }) => [plan, ended.has(plan) ? 0 : balance]))
  return { steps: running, held }
}

export function isSetAsideFor({ aside, endedAt }: { aside: boolean; endedAt: string | null }) {
  return aside && endedAt === null
}

export function asideRows(
  listed: { id: string; name: string; currency: string }[],
  before: Asides['held'],
  after: Asides['held'],
): AsideRow[] {
  return listed
    .map(({ id, name, currency }) => ({
      plan: id,
      name,
      currency,
      before: amountOf(before.get(id) ?? 0),
      after: amountOf(after.get(id) ?? 0),
    }))
    .toSorted((a, b) => a.name.localeCompare(b.name))
}
