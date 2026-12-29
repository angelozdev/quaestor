import { amountOf } from '#core/ledger'
import { nextOpen, quotaOf } from '#core/plans'
import type { Store } from '../../database/database.types.ts'
import { loadPlans, type LoadedPlan } from '../plans.ts'
import type { QuotaRow } from './asides.types.ts'

function quotaRow(plan: LoadedPlan, today: string): QuotaRow {
  const { id, name, currency, amount: expected } = plan
  const due = nextOpen(plan.dates, today)!
  const held = 0
  const thisMonth = 0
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
  const plans = [...loadPlans(store).values()]
    .filter((plan) => plan.aside && plan.endedAt === null)
    .map((plan) => quotaRow(plan, today))
    .toSorted((a, b) => String(a.due).localeCompare(String(b.due)))
  return { today, plans }
}
