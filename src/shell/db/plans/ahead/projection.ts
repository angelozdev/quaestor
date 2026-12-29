import { asideDate, type PlanDates } from '#core/plans'
import { quotaFor } from '../asides/asides.ts'
import { isSetAsideFor } from '../asides/held.ts'
import { owedDates } from '../available/available.ts'
import type { OwedDate } from '../available/available.types.ts'
import type { LoadedPlan } from '../plans.ts'
import type { PlanMonth } from './ahead.types.ts'

const NOT_RECORDED = ''

function asPaid({ dates, currency }: LoadedPlan, owed: OwedDate[]): PlanDates {
  const marks = new Map(dates.marks.map((mark) => [mark.due, mark]))
  for (const { due, owed: cents } of owed) {
    const { payments } = marks.get(due) ?? { payments: [] }
    const payment = { movement: NOT_RECORDED, date: due, cents, currency }
    marks.set(due, { due, skipped: false, payments: [...payments, payment] })
  }
  return { ...dates, marks: [...marks.values()] }
}

function pendingOn(plan: LoadedPlan, held: number, today: string): number {
  const due = isSetAsideFor(plan) ? asideDate(plan.dates, today) : null
  return due === null ? 0 : quotaFor(plan, due, held, 0, today).pending
}

function firstOfMonth(day: string): string {
  return Temporal.PlainDate.from(day).with({ day: 1 }).toString()
}

export function projected(
  plan: LoadedPlan,
  heldToday: number,
  today: string,
  monthEnds: string[],
): PlanMonth[] {
  let current = plan
  let held = heldToday
  let paid: OwedDate[] = []
  return monthEnds.map((until, index) => {
    const start = index === 0 ? today : firstOfMonth(until)
    if (index > 0) held += pendingOn(current, held, start)
    const owed = owedDates(current, start, until)
    current = { ...current, dates: asPaid(current, owed) }
    held = Math.max(held - owed.reduce((sum, date) => sum + date.owed, 0), 0)
    paid = [...paid, ...owed]
    return { owed: paid, held }
  })
}
