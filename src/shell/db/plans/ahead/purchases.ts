import { and, eq, isNull, lte } from 'drizzle-orm'
import type { Period, Purchase } from '#core/everyday'
import { amountOf } from '#core/ledger'
import { accounts } from '../../accounts/accounts.schema.ts'
import { categories } from '../../categories/categories.schema.ts'
import { database } from '../../database/database.ts'
import type { Store } from '../../database/database.types.ts'
import { groups } from '../../groups/groups.schema.ts'
import { movements } from '../../movements/movements.schema.ts'
import type { LoadedPlan } from '../plans.ts'
import type { Ahead, Spent, ToLocal } from './ahead.types.ts'

function spendingMovements(store: Store, today: string): Spent[] {
  return database(store)
    .select({
      id: movements.id,
      date: movements.date,
      payee: movements.payee,
      category: categories.id,
      currency: accounts.currency,
      cents: movements.amount,
    })
    .from(movements)
    .innerJoin(accounts, eq(accounts.id, movements.accountId))
    .innerJoin(categories, eq(categories.id, movements.categoryId))
    .innerJoin(groups, eq(groups.id, categories.group))
    .where(
      and(isNull(movements.deletedAt), eq(groups.kind, 'spending'), lte(movements.date, today)),
    )
    .orderBy(movements.date, movements.seq)
    .all()
}

function connectedMovements(plans: LoadedPlan[]): Set<string> {
  const payments = plans.flatMap(({ dates }) => dates.marks.flatMap((mark) => mark.payments))
  return new Set(payments.map(({ movement }) => movement))
}

export function unplannedSpending(
  store: Store,
  plans: LoadedPlan[],
  today: string,
): { period: Period; spent: Spent[] } {
  const spent = spendingMovements(store, today)
  const yearAgo = Temporal.PlainDate.from(today).subtract({ years: 1 }).add({ days: 1 }).toString()
  const first = spent[0]?.date ?? yearAgo
  const from = first > yearAgo ? first : yearAgo
  const connected = connectedMovements(plans)
  return {
    period: { from, to: today },
    spent: spent.filter(({ id, date }) => date >= from && !connected.has(id)),
  }
}

export function localPurchases(spent: Spent[], local: ToLocal): Purchase[] {
  return spent.map((movement) => ({
    movement: movement.id,
    date: movement.date,
    category: movement.category,
    cents: 0 - local([movement]),
  }))
}

export function leftOutRows(leftOut: Purchase[], spent: Spent[]): Ahead['leftOut'] {
  const stored = new Map(spent.map((movement) => [movement.id, movement]))
  return leftOut.map(({ movement, date }) => {
    const { payee, cents, currency } = stored.get(movement)!
    return { movement, date, payee, amount: amountOf(0 - cents), currency }
  })
}
