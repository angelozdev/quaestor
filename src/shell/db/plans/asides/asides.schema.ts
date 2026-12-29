import { sql } from 'drizzle-orm'
import { check, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { plans } from '../plans.schema.ts'

export const planAsides = sqliteTable(
  'plan_asides',
  {
    seq: integer().primaryKey(),
    planId: text('plan_id')
      .notNull()
      .references(() => plans.id),
    amount: integer().notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [check('plan_asides_amount', sql`${table.amount} <> 0`)],
)
