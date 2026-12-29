import { sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const planPool = sqliteTable('plan_pool', {
  account: text().primaryKey(),
  createdAt: text('created_at').notNull(),
})
