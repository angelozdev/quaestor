import { addCents, amountOf, centsOf } from '#core/ledger'
import { datesBetween, isOpen, localDay, monthEnd, statusOn } from '#core/plans'
import type { Store } from '../../database/database.types.ts'
import { listRates, ratesSetAt } from '../../rates/rates.ts'
import { loadAsides } from '../asides/held.ts'
import { loadPlans, type LoadedPlan } from '../plans.ts'
import { comparison, localTotal } from '../pool/pool.ts'
import type { Available, IncomeRow, ToPayRow } from './available.types.ts'

function openRows(plan: LoadedPlan, today: string, until: string): IncomeRow[] {
  const { id, name, amount, currency, dates } = plan
  return datesBetween(dates, null, until)
    .filter((due) => isOpen(dates, due, today))
    .map((due) => ({
      plan: id,
      name,
      due,
      status: statusOn(dates, due, today),
      expected: amountOf(amount),
      currency,
    }))
}

function toPayRows(plan: LoadedPlan, today: string, until: string): ToPayRow[] {
  return openRows(plan, today, until).map((row) => ({ ...row, left: row.expected }))
}

function byDue(a: IncomeRow, b: IncomeRow): number {
  return a.due.localeCompare(b.due)
}

export function availableMoney(store: Store, today: string): Available {
  const until = monthEnd(today)
  const plans = [...loadPlans(store).values()]
  const payments = plans
    .filter(({ kind }) => kind !== 'income')
    .flatMap((plan) => toPayRows(plan, today, until))
    .toSorted(byDue)
  const income = plans
    .filter(({ kind }) => kind === 'income')
    .flatMap((plan) => openRows(plan, today, until))
    .toSorted(byDue)
  const toPay = payments.map(({ currency, left }) => ({ currency, cents: centsOf(String(left)) }))
  const { accounts, rates, totals } = comparison(store, loadAsides(store).held, toPay)
  const setAt = ratesSetAt(store)
  const total = localTotal(toPay, listRates(store))
  return {
    today,
    until,
    payments,
    income,
    accounts,
    rates: rates.map((rate) => ({
      ...rate,
      updated: localDay(new Date(setAt.get(rate.currency)!)),
    })),
    totals: {
      ...totals,
      payments: amountOf(total),
      available:
        totals.free === null ? null : amountOf(addCents(centsOf(String(totals.free)), -total)),
    },
  }
}
