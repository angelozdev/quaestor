import { LOCAL_CURRENCY, addCents, amountOf, centsOf } from '#core/ledger'
import { datesBetween, monthEnd, statusOn } from '#core/plans'
import type { Store } from '../../database/database.types.ts'
import { listRates } from '../../rates/rates.ts'
import { loadAsides } from '../asides/held.ts'
import { datedRates } from '../available/available.ts'
import { loadPlans, type LoadedPlan } from '../plans.ts'
import { comparison, localTotal } from '../pool/pool.ts'
import type { Money } from '../pool/pool.types.ts'
import type { Ahead, AheadRequest, PlanMonth } from './ahead.types.ts'
import { projected } from './projection.ts'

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
  const having = (status: string) =>
    dates.filter((due) => statusOn(plan.dates, due, today) === status)
  return { plan, pending: having('pending'), overdue: having('overdue') }
}

function owedMoney({ plan: { currency }, months }: Outgoing, index: number): Money[] {
  return months[index]!.owed.map(({ owed }) => ({ currency, cents: owed }))
}

function incomeMoney({ plan: { currency, amount }, pending }: Incoming, day: string): Money[] {
  return pending.filter((due) => due <= day).map(() => ({ currency, cents: amount }))
}

function planTotal({ id: plan, name, currency }: LoadedPlan, cents: number[]) {
  const total = amountOf(cents.reduce(addCents, 0))
  return { plan, name, dates: cents.length, total, currency }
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
  const moved = [
    ...outgoing.flatMap((plan) => owedMoney(plan, last)),
    ...incoming.flatMap((plan) => incomeMoney(plan, day)),
  ]
  const { accounts, rates, totals } = comparison(store, held, moved)
  const stored = listRates(store)
  const local = (money: Money[]) => localTotal(money, stored)
  const figuresOn = (index: number) => {
    const income = local(incoming.flatMap((plan) => incomeMoney(plan, days[index]!)))
    const payments = local(outgoing.flatMap((plan) => owedMoney(plan, index)))
    const aside = local(
      outgoing.map(({ plan, months }) => ({
        currency: plan.currency,
        cents: months[index]!.held,
      })),
    )
    const available =
      totals.accounts === null
        ? null
        : [income, -payments, -aside].reduce(addCents, centsOf(String(totals.accounts)))
    return { income, payments, aside, available }
  }
  const { income, payments, aside, available } = figuresOn(last)
  const notMonthly = incoming.filter(({ plan }) => plan.every !== 1)
  const printed = (cents: number | null) => (cents === null ? null : amountOf(cents))
  return {
    today,
    day,
    payments: outgoing
      .map((out) =>
        planTotal(
          out.plan,
          owedMoney(out, last).map(({ cents }) => cents),
        ),
      )
      .filter(({ dates }) => dates > 0),
    income: incoming
      .map((into) => ({
        ...planTotal(
          into.plan,
          incomeMoney(into, day).map(({ cents }) => cents),
        ),
        every: into.plan.every,
      }))
      .filter(({ dates }) => dates > 0),
    unseen: incoming.flatMap(({ plan, overdue }) =>
      overdue.map((due) => ({
        plan: plan.id,
        name: plan.name,
        due,
        expected: amountOf(plan.amount),
        currency: plan.currency,
      })),
    ),
    accounts,
    rates: datedRates(store, rates),
    months: days.map((rowDay, index) => ({
      day: rowDay,
      available: printed(figuresOn(index).available),
    })),
    totals: {
      currency: LOCAL_CURRENCY,
      accounts: totals.accounts,
      income: amountOf(income),
      payments: amountOf(payments),
      aside: amountOf(aside),
      available: printed(available),
      notMonthly: amountOf(local(notMonthly.flatMap((plan) => incomeMoney(plan, day)))),
    },
  }
}
