import { eq } from 'drizzle-orm'
import { amountOf } from '#core/ledger'
import { database } from '../database/database.ts'
import type { Store } from '../database/database.types.ts'
import { rates } from './rates.schema.ts'
import type { RateChange } from './rates.types.ts'

export function listRates(store: Store): Map<string, number> {
  return new Map(
    database(store)
      .select({ currency: rates.currency, rate: rates.rate })
      .from(rates)
      .all()
      .map(({ currency, rate }) => [currency, rate]),
  )
}

export function ratesSetAt(store: Store): Map<string, string> {
  return new Map(
    database(store)
      .select({ currency: rates.currency, updatedAt: rates.updatedAt })
      .from(rates)
      .all()
      .map(({ currency, updatedAt }) => [currency, updatedAt]),
  )
}

export function setRate(store: Store, currency: string, rate: number, now: Date): RateChange {
  const instant = now.toISOString()
  const db = database(store)
  const before = db
    .select({ rate: rates.rate })
    .from(rates)
    .where(eq(rates.currency, currency))
    .get()
  db.insert(rates)
    .values({ currency, rate, createdAt: instant, updatedAt: instant })
    .onConflictDoUpdate({ target: rates.currency, set: { rate, updatedAt: instant } })
    .run()
  return {
    currency,
    before: before === undefined ? null : amountOf(before.rate),
    after: amountOf(rate),
  }
}
