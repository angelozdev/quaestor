import { everydaySpending, spentBetween, type Period } from '#core/everyday'
import { LOCAL_CURRENCY, addCents, amountOf, centsOf } from '#core/ledger'
import { datesBetween, monthEnd, statusOn, type DateStatus } from '#core/plans'
import type { Store } from '../../database/database.types.ts'
import { listRates } from '../../rates/rates.ts'
import { loadAsides } from '../asides/held.ts'
import { datedRates } from '../available/available.ts'
import { loadPlans, type LoadedPlan } from '../plans.ts'
import { comparison, localTotal } from '../pool/pool.ts'
import type { Money } from '../pool/pool.types.ts'
import type { Ahead, AheadRequest, EverydayRows, PlanMonth, Spent } from './ahead.types.ts'
import { projected } from './projection.ts'
import { unplannedSpending } from './purchases.ts'

type Outgoing = { plan: LoadedPlan; months: PlanMonth[] }

type Incoming = { plan: LoadedPlan; pending: string[]; overdue: string[] }

type ToLocal = (money: Money[]) => number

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

function everydayRows(period: Period, spent: Spent[], local: ToLocal) {
  const stored = new Map(spent.map((movement) => [movement.id, movement]))
  const purchases = spent.map((movement) => ({
    movement: movement.id,
    date: movement.date,
    category: movement.category,
    cents: 0 - local([movement]),
  }))
  const { monthly, leftOut } = everydaySpending(purchases, period)
  const total = leftOut.reduce((sum, { cents }) => addCents(sum, cents), 0)
  const rows: EverydayRows = {
    everyday: { ...period, monthly: amountOf(monthly), leftOut: amountOf(total) },
    leftOut: leftOut.map(({ movement, date }) => {
      const { payee, cents, currency } = stored.get(movement)!
      return { movement, date, payee, amount: amountOf(0 - cents), currency }
    }),
  }
  return { monthly, rows }
}

export function moneyAhead(store: Store, { day }: AheadRequest, today: string): Ahead {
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
  ])
  const stored = listRates(store)
  const local: ToLocal = (money) => localTotal(money, stored)
  const { monthly, rows } = everydayRows(period, spent, local)
  const figures = days.map((rowDay, index) => {
    const income = local(incoming.flatMap((into) => incomeMoney(into, rowDay)))
    const payments = local(outgoing.flatMap((out) => owedMoney(out, index)))
    const everyday = spentBetween(monthly, today, rowDay)
    const aside = local(outgoing.map((out) => heldMoney(out, index)))
    const available =
      totals.accounts === null
        ? null
        : amountOf(
            [income, -payments, -everyday, -aside].reduce(
              addCents,
              centsOf(String(totals.accounts)),
            ),
          )
    return { day: rowDay, income, payments, everyday, aside, available }
  })
  const { income, payments, everyday, aside, available } = figures[last]!
  const notMonthly = incoming.filter(({ plan }) => plan.every !== 1)
  return {
    today,
    day,
    ...rows,
    payments: paymentRows(outgoing, last),
    income: incomeRows(incoming, day),
    unseen: unseenRows(incoming),
    accounts,
    rates: datedRates(store, rates),
    months: figures.map((row) => ({ day: row.day, available: row.available })),
    totals: {
      currency: LOCAL_CURRENCY,
      accounts: totals.accounts,
      income: amountOf(income),
      payments: amountOf(payments),
      everyday: amountOf(everyday),
      aside: amountOf(aside),
      available,
      notMonthly: amountOf(local(notMonthly.flatMap((into) => incomeMoney(into, day)))),
    },
  }
}
