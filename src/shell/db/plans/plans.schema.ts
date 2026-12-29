import { sql } from 'drizzle-orm'
import { check, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { MAX_NOTICE, PLAN_KINDS, type PlanKind } from '#core/plans'

export const plans = sqliteTable(
  'plans',
  {
    id: text().primaryKey(),
    kind: text().$type<PlanKind>().notNull(),
    name: text().notNull(),
    amount: integer().notNull(),
    currency: text().notNull(),
    varies: integer({ mode: 'boolean' }).notNull(),
    automatic: integer({ mode: 'boolean' }).notNull(),
    aside: integer({ mode: 'boolean' }).notNull().default(false),
    every: integer().notNull(),
    day: integer().notNull(),
    first: text().notNull(),
    notice: integer(),
    note: text(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
    endedAt: text('ended_at'),
  },
  (table) => [
    check(
      'plans_id',
      sql`${table.id} IS NOT NULL AND length(${table.id}) = 4 AND ${table.id} NOT GLOB '*[^0-9a-hjkmnp-tv-z]*'`,
    ),
    check(
      'plans_kind',
      sql`${table.kind} IN (${sql.raw(PLAN_KINDS.map((kind) => `'${kind}'`).join(','))})`,
    ),
    check('plans_name', sql`length(trim(${table.name})) > 0`),
    check('plans_amount', sql`${table.amount} > 0`),
    check('plans_first', sql`date(${table.first}) IS ${table.first}`),
    check(
      'plans_notice',
      sql`${table.notice} IS NULL OR ${table.notice} BETWEEN 0 AND ${sql.raw(String(MAX_NOTICE))}`,
    ),
    uniqueIndex('plans_name_unique')
      .on(table.name)
      .where(sql`${table.endedAt} IS NULL`),
  ],
)

export const planMarks = sqliteTable(
  'plan_marks',
  {
    planId: text('plan_id')
      .notNull()
      .references(() => plans.id),
    due: text().notNull(),
    movement: text(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    check('plan_marks_due', sql`date(${table.due}) IS ${table.due}`),
    uniqueIndex('plan_marks_movement_unique').on(table.planId, table.due, table.movement),
    uniqueIndex('plan_marks_skip_unique')
      .on(table.planId, table.due)
      .where(sql`${table.movement} IS NULL`),
  ],
)
