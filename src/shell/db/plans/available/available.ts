import { addCents, amountOf, centsOf } from '#core/ledger'
import {
  asideDate,
  coverInOrder,
  datesBetween,
  isOpen,
  localDay,
  monthEnd,
  statusOn,
} from '#core/plans'
import type { Store } from '../../database/database.types.ts'
import { listRates, ratesSetAt } from '../../rates/rates.ts'
import { paidOn } from '../asides/asides.ts'
import { isSetAsideFor, loadAsides } from '../asides/held.ts'
import { loadPlans, type LoadedPlan } from '../plans.ts'
import { comparison, localTotal } from '../pool/pool.ts'
import type { Comparison } from '../pool/pool.types.ts'
import type { Available, DatedRate, DateRow, OwedDate, ToPayRow } from './available.types.ts'

function dateRow(plan: LoadedPlan, due: string, today: string): DateRow {
  const { id, name, amount, currency, dates } = plan
  return {
    plan: id,
    name,
    due,
    status: statusOn(dates, due, today),
    expected: amountOf(amount),
    currency,
  }
}

function incomeRows(plan: LoadedPlan, today: string, until: string): DateRow[] {
  return datesBetween(plan.dates, null, until)
    .filter((due) => isOpen(plan.dates, due, today))
    .map((due) => dateRow(plan, due, today))
}

export function owedDates(plan: LoadedPlan, today: string, until: string): OwedDate[] {
  const askedFor = isSetAsideFor(plan) ? asideDate(plan.dates, today) : null
  return datesBetween(plan.dates, null, until)
    .filter((due) => due === askedFor || isOpen(plan.dates, due, today))
    .map((due) => ({ due, paid: paidOn(plan, due) }))
    .map(({ due, paid }) => ({ due, paid, owed: Math.max(plan.amount - paid, 0) }))
    .filter(({ owed }) => owed > 0)
}

function toPayRows(plan: LoadedPlan, held: number, today: string, until: string): ToPayRow[] {
  const dates = owedDates(plan, today, until)
  const covered = coverInOrder(
    dates.map(({ owed }) => owed),
    held,
  )
  return dates.map(({ due, paid, owed }, index) => ({
    ...dateRow(plan, due, today),
    paid: amountOf(paid),
    aside: amountOf(covered[index]!),
    left: amountOf(owed - covered[index]!),
  }))
}

function byDue(a: DateRow, b: DateRow): number {
  return a.due.localeCompare(b.due)
}

export function datedRates(store: Store, rates: Comparison['rates']): DatedRate[] {
  const setAt = ratesSetAt(store)
  return rates.map((rate) => ({
    ...rate,
    updated: localDay(new Date(setAt.get(rate.currency)!)),
  }))
}

export function availableMoney(store: Store, today: string): Available {
  const until = monthEnd(today)
  const plans = [...loadPlans(store).values()]
  const { held } = loadAsides(store)
  const payments = plans
    .filter(({ kind }) => kind !== 'income')
    .flatMap((plan) => toPayRows(plan, held.get(plan.id) ?? 0, today, until))
    .toSorted(byDue)
  const income = plans
    .filter(({ kind }) => kind === 'income')
    .flatMap((plan) => incomeRows(plan, today, until))
    .toSorted(byDue)
  const toPay = payments.map(({ currency, left }) => ({ currency, cents: centsOf(String(left)) }))
  const { accounts, rates, totals } = comparison(store, held, toPay)
  const total = localTotal(toPay, listRates(store))
  return {
    today,
    until,
    payments,
    income,
    accounts,
    rates: datedRates(store, rates),
    totals: {
      ...totals,
      payments: amountOf(total),
      available:
        totals.free === null ? null : amountOf(addCents(centsOf(String(totals.free)), -total)),
    },
  }
}
