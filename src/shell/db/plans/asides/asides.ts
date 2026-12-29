import { LOCAL_CURRENCY, RefusedWriteError, amountOf } from '#core/ledger'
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
import { comparison, freeMoney } from '../pool/pool.ts'
import type { Comparison } from '../pool/pool.types.ts'
import { planAsides } from './asides.schema.ts'
import type { AsideRow, FreeChange, QuotaRow } from './asides.types.ts'
import { asideRows, loadAsides } from './held.ts'

function putThisMonth(steps: AsideStep[], plan: string, today: string): number {
  const month = today.slice(0, 7)
  return steps
    .filter(
      (step) =>
        step.plan === plan &&
        step.movement === null &&
        localDay(new Date(step.at)).startsWith(month),
    )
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

export function planQuotas(
  store: Store,
  today: string,
): { today: string; plans: QuotaRow[] } & Comparison {
  const { steps, held } = loadAsides(store)
  const plans = [...loadPlans(store).values()]
    .filter((plan) => plan.aside && plan.endedAt === null)
    .map((plan) =>
      quotaRow(plan, held.get(plan.id) ?? 0, putThisMonth(steps, plan.id, today), today),
    )
    .toSorted((a, b) => String(a.due).localeCompare(String(b.due)))
  return { today, plans, ...comparison(store) }
}

function freeChange(before: number | null, after: number | null): FreeChange | null {
  return before === null || after === null ? null : { currency: LOCAL_CURRENCY, before, after }
}

export function setAside(
  store: Store,
  entries: AsideEntry[],
  now: Date,
): { plans: AsideRow[]; free: FreeChange | null } {
  const stored = loadPlans(store)
  const { held } = loadAsides(store)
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
  const free = freeMoney(store)
  for (const { plan, cents } of entries)
    database(store)
      .insert(planAsides)
      .values({ planId: plan, amount: cents, createdAt: now.toISOString() })
      .run()
  const written = new Set(entries.map(({ plan }) => plan))
  return {
    plans: asideRows(
      [...written].map((plan) => stored.get(plan)!),
      held,
      loadAsides(store).held,
    ),
    free: freeChange(free, freeMoney(store)),
  }
}
