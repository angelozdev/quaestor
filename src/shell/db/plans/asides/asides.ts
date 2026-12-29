import { LOCAL_CURRENCY, NotFoundError, RefusedWriteError, amountOf, centsOf } from '#core/ledger'
import {
  asideDate,
  checkEntries,
  localDay,
  quotaOf,
  type AsideEntry,
  type AsideStep,
  type Quota,
} from '#core/plans'
import { database } from '../../database/database.ts'
import type { Store } from '../../database/database.types.ts'
import { loadPlans, type LoadedPlan } from '../plans.ts'
import { comparison, freeMoney } from '../pool/pool.ts'
import type { Comparison } from '../pool/pool.types.ts'
import { planAsides } from './asides.schema.ts'
import type { AsideChange, FreeChange, HistoryRow, MonthAside, QuotaRow } from './asides.types.ts'
import { asideRows, isSetAsideFor, loadAsides } from './held.ts'

function monthOf(day: string): string {
  return day.slice(0, 7)
}

function isIn(month: string, instant: string): boolean {
  return monthOf(localDay(new Date(instant))) === month
}

function putThisMonth(steps: AsideStep[], plan: string, today: string): number {
  return steps
    .filter((step) => step.plan === plan && step.movement === null)
    .filter((step) => isIn(monthOf(today), step.at))
    .reduce((sum, step) => sum + step.cents, 0)
}

const NO_QUOTA = { missing: null, months: null, quota: null, pending: null }

export function paidOn({ dates, currency }: LoadedPlan, due: string): number {
  const payments = dates.marks.find((mark) => mark.due === due)?.payments ?? []
  return payments
    .filter((payment) => payment.currency === currency)
    .reduce((sum, payment) => sum + Math.abs(payment.cents), 0)
}

export function quotaFor(
  plan: LoadedPlan,
  due: string,
  held: number,
  thisMonth: number,
  today: string,
): Quota {
  const expected = Math.max(plan.amount - paidOn(plan, due), 0)
  return quotaOf({ expected, held, thisMonth, due, today })
}

function askedFor(plan: LoadedPlan, due: string, held: number, thisMonth: number, today: string) {
  const { missing, months, quota, pending } = quotaFor(plan, due, held, thisMonth, today)
  return {
    missing: amountOf(missing),
    months,
    quota: amountOf(quota),
    pending: amountOf(pending),
  }
}

function quotaRow(plan: LoadedPlan, held: number, thisMonth: number, today: string): QuotaRow {
  const { id, name, currency, amount } = plan
  const due = asideDate(plan.dates, today)
  return {
    plan: id,
    name,
    due,
    expected: amountOf(amount),
    currency,
    aside: amountOf(held),
    ...(due === null ? NO_QUOTA : askedFor(plan, due, held, thisMonth, today)),
  }
}

function byDue(a: QuotaRow, b: QuotaRow): number {
  return Number(a.due === null) - Number(b.due === null) || (a.due ?? '').localeCompare(b.due ?? '')
}

export function planQuotas(
  store: Store,
  today: string,
): { today: string; plans: QuotaRow[] } & Comparison {
  const { steps, held } = loadAsides(store)
  const plans = [...loadPlans(store).values()]
    .filter(isSetAsideFor)
    .map((plan) =>
      quotaRow(plan, held.get(plan.id) ?? 0, putThisMonth(steps, plan.id, today), today),
    )
    .toSorted(byDue)
  return { today, plans, ...comparison(store) }
}

export function asideHistory(
  store: Store,
  plan: string,
): { plan: string; name: string; currency: string; steps: HistoryRow[] } {
  const found = loadPlans(store).get(plan)
  if (found === undefined) throw new NotFoundError('plan', plan)
  const steps = loadAsides(store)
    .steps.filter((step) => step.plan === plan)
    .map(({ at, kind, cents, currency, movement, balance }) => ({
      recorded: localDay(new Date(at)),
      kind,
      amount: amountOf(cents),
      currency,
      movement,
      balance: amountOf(balance),
    }))
  return { plan, name: found.name, currency: found.currency, steps }
}

function freeChange(before: number | null, after: number | null): FreeChange | null {
  return before === null || after === null ? null : { currency: LOCAL_CURRENCY, before, after }
}

export function setAside(store: Store, entries: AsideEntry[], now: Date): AsideChange {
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

function hasEntryIn(store: Store, month: string): boolean {
  const entries = database(store).select({ at: planAsides.createdAt }).from(planAsides).all()
  return entries.some(({ at }) => isIn(month, at))
}

function pendingEntries(plans: QuotaRow[]): AsideEntry[] {
  return plans
    .map(({ plan, pending }) => ({ plan, cents: centsOf(String(pending ?? 0)) }))
    .filter(({ cents }) => cents > 0)
}

function changeIf(store: Store, entries: AsideEntry[]): AsideChange {
  const { held } = loadAsides(store)
  const after = new Map(held)
  for (const { plan, cents } of entries) after.set(plan, (after.get(plan) ?? 0) + cents)
  const stored = loadPlans(store)
  return {
    plans: asideRows(
      entries.map(({ plan }) => stored.get(plan)!),
      held,
      after,
    ),
    free: freeChange(freeMoney(store, held), freeMoney(store, after)),
  }
}

export function setMonthAside(store: Store, now: Date): MonthAside {
  const today = localDay(now)
  const month = monthOf(today)
  const untouched = (outcome: MonthAside['outcome']): MonthAside => ({
    month,
    outcome,
    plans: [],
    free: null,
  })
  if (hasEntryIn(store, month)) return untouched('already')
  const entries = pendingEntries(planQuotas(store, today).plans)
  if (entries.length === 0) return untouched('nothing')
  const change = changeIf(store, entries)
  if (change.free === null) return untouched('no_accounts')
  if (change.free.after < 0) return { month, outcome: 'short', ...change }
  return { month, outcome: 'done', ...setAside(store, entries, now) }
}
