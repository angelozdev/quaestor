import { isNull } from 'drizzle-orm'
import { AlreadyExistsError } from '#core/ledger'
import { database, isPrimaryKeyViolation } from '../database/database.ts'
import type { Store } from '../database/database.types.ts'
import { titles } from './titles.schema.ts'

export function listTitles(store: Store): string[] {
  return database(store)
    .select({ symbol: titles.symbol })
    .from(titles)
    .where(isNull(titles.deletedAt))
    .orderBy(titles.symbol)
    .all()
    .map(({ symbol }) => symbol)
}

export function insertTitle(store: Store, symbol: string, now: Date): string {
  const instant = now.toISOString()
  try {
    database(store).insert(titles).values({ symbol, createdAt: instant, updatedAt: instant }).run()
    return symbol
  } catch (error) {
    if (isPrimaryKeyViolation(error)) throw new AlreadyExistsError('title', symbol)
    throw error
  }
}
