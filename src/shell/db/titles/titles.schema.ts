import { sql } from 'drizzle-orm'
import { check, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const titles = sqliteTable(
  'titles',
  {
    symbol: text().primaryKey(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
    deletedAt: text('deleted_at'),
  },
  (table) => [
    check(
      'titles_symbol',
      sql`length(${table.symbol}) BETWEEN 1 AND 12 AND ${table.symbol} NOT GLOB '*[^A-Z0-9.-]*'`,
    ),
  ],
)
