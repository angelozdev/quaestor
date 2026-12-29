import { RefusedWriteError, amountOf } from '#core/ledger'
import {
  checkEntries,
  localDay,
  nextOpen,
  quotaOf,
  type AsideEntry,
  type AsideStep,
} from '#core/plans'
import { database } from '../../database/database.ts'
import type { Store } from '../../database/database.types.ts'
import { loadPlans, type LoadedPlan } from '../plans.ts'
import { planAsides } from './asides.schema.ts'
import type { AsideRow, QuotaRow } from './asides.types.ts'
import { asideSteps, heldByPlan } from './held.ts'

function putThisMonth(steps: AsideStep[], plan: string, today: string): number {
  const month = today.slice(0, 7)
  return steps
    .filter((step) => step.plan === plan && localDay(new Date(step.at)).startsWith(month))
    .reduce((sum, step) => sum + step.cents, 0)
}

function quotaRow(plan: LoadedPlan, held: number, thisMonth: number, today: string): QuotaRow {
  const { id, name, currency, amount: expected } = plan
  const due = nextOpen(plan.dates, today)!
  const { missing, months, quota, pending } = quotaOf({ expected, held, thisMonth, due, today })
  return {
    plan: id,
    name,
    due,
    expected: amountOf(expected),
    currency,
    aside: amountOf(held),
    missing: amountOf(missing),
    months,
    quota: amountOf(quota),
    pending: amountOf(pending),
  }
}

export function planQuotas(store: Store, today: string): { today: string; plans: QuotaRow[] } {
  const held = heldByPlan(store)
  const steps = asideSteps(store)
  const plans = [...loadPlans(store).values()]
    .filter((plan) => plan.aside && plan.endedAt === null)
    .map((plan) =>
      quotaRow(plan, held.get(plan.id) ?? 0, putThisMonth(steps, plan.id, today), today),
    )
    .toSorted((a, b) => String(a.due).localeCompare(String(b.due)))
  return { today, plans }
}

export function setAside(store: Store, entries: AsideEntry[], now: Date): { plans: AsideRow[] } {
  const stored = loadPlans(store)
  const held = heldByPlan(store)
  const problems = checkEntries(
    entries,
    new Map(
      [...stored].map(([id, { currency, aside, endedAt }]) => [
        id,
        { currency, aside, ended: endedAt !== null, held: held.get(id) ?? 0 },
      ]),
    ),
  )
  if (problems.length > 0) throw new RefusedWriteError(problems)
  for (const { plan, cents } of entries)
    database(store)
      .insert(planAsides)
      .values({ planId: plan, amount: cents, createdAt: now.toISOString() })
      .run()
  const after = heldByPlan(store)
  const rows = [...new Set(entries.map(({ plan }) => plan))].map((plan) => {
    const { name, currency } = stored.get(plan)!
    return {
      plan,
      name,
      currency,
      before: amountOf(held.get(plan) ?? 0),
      after: amountOf(after.get(plan) ?? 0),
    }
  })
  return { plans: rows.toSorted((a, b) => a.name.localeCompare(b.name)) }
}
