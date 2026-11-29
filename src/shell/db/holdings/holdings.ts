import { and, isNotNull, isNull, lt, sql } from 'drizzle-orm'
import { quantityOf, type Shortfall } from '#core/ledger'
import { database } from '../database/database.ts'
import type { Store } from '../database/database.types.ts'
import { movements } from '../movements/movements.schema.ts'
import type { Carrier, HeldUnits, Holder, HoldingChange, HoldingRow } from './holdings.types.ts'

function keyOf({ account, title }: Holder): string {
  return `${account} ${title}`
}

function unitsHeld(store: Store): HeldUnits[] {
  return database(store)
    .select({
      account: movements.accountId,
      title: sql<string>`${movements.title}`,
      units: sql<number>`sum(${movements.units})`,
    })
    .from(movements)
    .where(and(isNull(movements.deletedAt), isNotNull(movements.title)))
    .groupBy(movements.accountId, movements.title)
    .orderBy(movements.accountId, movements.title)
    .all()
}

export function listHoldings(store: Store, account?: string): HoldingRow[] {
  return unitsHeld(store)
    .filter((held) => held.units > 0 && (account === undefined || held.account === account))
    .map((held) => ({ ...held, units: quantityOf(held.units) }))
}

export function unitsCarried(store: Store, carriers: Carrier[]): HeldUnits[] {
  const held = new Map(unitsHeld(store).map((row) => [keyOf(row), row.units]))
  const distinct = new Map<string, Holder>()
  for (const { account, title } of carriers)
    if (title !== null) distinct.set(keyOf({ account, title }), { account, title })
  return [...distinct]
    .toSorted(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, holder]) => ({ ...holder, units: held.get(key) ?? 0 }))
}

export function holdingChanges(before: HeldUnits[], after: HeldUnits[]): HoldingChange[] {
  return before.map(({ account, title, units }, index) => ({
    account,
    title,
    before: quantityOf(units),
    after: quantityOf(after[index].units),
  }))
}

export function shortfalls(store: Store): Shortfall[] {
  const db = database(store)
  const running = db
    .select({
      account: movements.accountId,
      title: sql<string>`${movements.title}`.as('title'),
      date: movements.date,
      seq: movements.seq,
      units:
        sql<number>`sum(${movements.units}) over (partition by ${movements.accountId}, ${movements.title} order by ${movements.date}, ${movements.seq})`.as(
          'units',
        ),
    })
    .from(movements)
    .where(and(isNull(movements.deletedAt), isNotNull(movements.title)))
    .as('running')
  const first = new Map<string, Shortfall>()
  for (const row of db
    .select({
      account: running.account,
      title: running.title,
      date: running.date,
      units: running.units,
    })
    .from(running)
    .where(lt(running.units, 0))
    .orderBy(running.account, running.title, running.date, running.seq)
    .all())
    if (!first.has(keyOf(row))) first.set(keyOf(row), row)
  return [...first.values()]
}
