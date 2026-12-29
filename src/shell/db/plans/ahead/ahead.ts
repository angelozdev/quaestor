import { everydaySpending, spentBetween } from '#core/everyday'
import { LOCAL_CURRENCY, addCents, amountOf, centsOf } from '#core/ledger'
import { datesBetween, monthEnd, statusOn, type DateStatus } from '#core/plans'
import type { Store } from '../../database/database.types.ts'
import { listRates } from '../../rates/rates.ts'
import { loadAsides } from '../asides/held.ts'
import { datedRates } from '../available/available.ts'
import { loadPlans, type LoadedPlan } from '../plans.ts'
import { comparison, localTotal } from '../pool/pool.ts'
import type { Money } from '../pool/pool.types.ts'
import type { Ahead, AheadRequest, PlanMonth, ToLocal } from './ahead.types.ts'
import { pauseOf, refuseUnpausable } from './pause.ts'
import { projected } from './projection.ts'
import { leftOutRows, localPurchases, unplannedSpending } from './purchases.ts'

type Outgoing = { plan: LoadedPlan; months: PlanMonth[] }

type Incoming = { plan: LoadedPlan; pending: string[]; overdue: string[] }

function rowDays(today: string, day: string): string[] {
  const days: string[] = []
  let end = monthEnd(today)
  while (end < day) {
    days.push(end)
    end = monthEnd(Temporal.PlainDate.from(end).add({ days: 1 }).toString())
  }
  return [...days, day]
}

function incomingOf(plan: LoadedPlan, today: string, day: string): Incoming {
  const dates = datesBetween(plan.dates, null, day)
  const having = (status: DateStatus) =>
    dates.filter((due) => statusOn(plan.dates, due, today) === status)
  return { plan, pending: having('pending'), overdue: having('overdue') }
}

function owedMoney({ plan: { currency }, months }: Outgoing, index: number): Money[] {
  return months[index]!.owed.map(({ owed }) => ({ currency, cents: owed }))
}

function heldMoney({ plan: { currency }, months }: Outgoing, index: number): Money {
  return { currency, cents: months[index]!.held }
}

function incomeMoney({ plan: { currency, amount }, pending }: Incoming, day: string): Money[] {
  return pending.filter((due) => due <= day).map(() => ({ currency, cents: amount }))
}

function totalOf(money: Money[], { currency }: LoadedPlan) {
  const cents = money.reduce((sum, part) => addCents(sum, part.cents), 0)
  return { dates: money.length, total: amountOf(cents), currency }
}

function paymentRows(outgoing: Outgoing[], last: number): Ahead['payments'] {
  return outgoing
    .map((out) => ({
      plan: out.plan.id,
      name: out.plan.name,
      ...totalOf(owedMoney(out, last), out.plan),
    }))
    .filter(({ dates }) => dates > 0)
}

function incomeRows(incoming: Incoming[], day: string): Ahead['income'] {
  return incoming
    .map((into) => ({
      plan: into.plan.id,
      name: into.plan.name,
      every: into.plan.every,
      ...totalOf(incomeMoney(into, day), into.plan),
    }))
    .filter(({ dates }) => dates > 0)
}

function unseenRows(incoming: Incoming[]): Ahead['unseen'] {
  return incoming.flatMap(({ plan: { id: plan, name, amount, currency }, overdue }) =>
    overdue.map((due) => ({ plan, name, due, expected: amountOf(amount), currency })),
  )
}

function printed(cents: number | null): number | null {
  return cents === null ? null : amountOf(cents)
}

function sumUnlessNull(...parts: (number | null)[]): number | null {
  return parts.reduce((sum, part) => (sum === null || part === null ? null : addCents(sum, part)))
}

export function moneyAhead(
  store: Store,
  { day, price, pausing }: AheadRequest,
  today: string,
): Ahead {
  if (pausing !== null) refuseUnpausable(store, pausing)
  const plans = [...loadPlans(store).values()]
  const { held } = loadAsides(store)
  const days = rowDays(today, day)
  const last = days.length - 1
  const outgoing = plans
    .filter(({ kind }) => kind !== 'income')
    .map((plan) => ({
      plan,
      months: projected(plan, held.get(plan.id) ?? 0, today, days.map(monthEnd)),
    }))
  const incoming = plans
    .filter(({ kind }) => kind === 'income')
    .map((plan) => incomingOf(plan, today, day))
  const { period, spent } = unplannedSpending(store, plans, today)
  const { accounts, rates, totals } = comparison(store, held, [
    ...outgoing.flatMap((out) => owedMoney(out, last)),
    ...incoming.flatMap((into) => incomeMoney(into, day)),
    ...spent,
    ...(price === null ? [] : [price]),
  ])
  const stored = listRates(store)
  const local: ToLocal = (money) => localTotal(money, stored)
  const { monthly, leftOut } = everydaySpending(localPurchases(spent, local), period)
  const inAccounts = totals.accounts === null ? null : centsOf(String(totals.accounts))
  const cost = price === null ? null : local([price])
  const figures = days.map((rowDay, index) => {
    const income = local(incoming.flatMap((into) => incomeMoney(into, rowDay)))
    const payments = local(outgoing.flatMap((out) => owedMoney(out, index)))
    const everyday = spentBetween(monthly, today, rowDay)
    const aside = local(outgoing.map((out) => heldMoney(out, index)))
    const available = sumUnlessNull(inAccounts, income, -payments, -everyday, -aside)
    const left = sumUnlessNull(available, cost === null ? null : -cost)
    return { day: rowDay, income, payments, everyday, aside, available, left }
  })
  const { income, payments, everyday, aside, available, left } = figures[last]!
  const notMonthly = incoming.filter(({ plan }) => plan.every !== 1)
  const paused = outgoing.find(({ plan }) => plan.id === pausing)
  return {
    today,
    day,
    everyday: {
      ...period,
      monthly: amountOf(monthly),
      leftOut: amountOf(leftOut.reduce((sum, { cents }) => addCents(sum, cents), 0)),
    },
    leftOut: leftOutRows(leftOut, spent),
    payments: paymentRows(outgoing, last),
    income: incomeRows(incoming, day),
    unseen: unseenRows(incoming),
    accounts,
    rates: datedRates(store, rates),
    months: figures.map((row) => ({
      day: row.day,
      available: printed(row.available),
      left: printed(row.left),
    })),
    totals: {
      currency: LOCAL_CURRENCY,
      accounts: totals.accounts,
      income: amountOf(income),
      payments: amountOf(payments),
      everyday: amountOf(everyday),
      aside: amountOf(aside),
      available: printed(available),
      price: printed(cost),
      left: printed(left),
      notMonthly: amountOf(local(notMonthly.flatMap((into) => incomeMoney(into, day)))),
    },
    ...(paused && {
      pause: pauseOf(
        paused.plan,
        owedMoney(paused, last).map((money) => local([money])),
        left,
      ),
    }),
  }
}
