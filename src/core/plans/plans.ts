import type { DateStatus, Mark, PlanDates, PlanKind, Schedule } from './plans.types.ts'

export function dateAt({ first, day, every }: Schedule, index: number): string {
  const month = Temporal.PlainDate.from(first)
    .toPlainYearMonth()
    .add({ months: index * every })
  return month.toPlainDate({ day: Math.min(day, month.daysInMonth) }).toString()
}

export function isMonthEnd(date: string): boolean {
  const { day, daysInMonth } = Temporal.PlainDate.from(date)
  return day === daysInMonth
}

function statusOf(kind: PlanKind, due: string, mark: Mark | undefined, today: string): DateStatus {
  if (mark?.skipped) return 'skipped'
  if (mark !== undefined && mark.payments.length > 0) return 'done'
  if (due >= today) return 'pending'
  return kind === 'occasion' ? 'passed' : 'overdue'
}

export function nextOpen({ kind, schedule, marks }: PlanDates, today: string): string | null {
  if (schedule === null) return null
  const marked = new Map(marks.map((mark) => [mark.due, mark]))
  const isOpen = (due: string) =>
    ['pending', 'overdue'].includes(statusOf(kind, due, marked.get(due), today))
  let index = 0
  while (!isOpen(dateAt(schedule, index))) index++
  return [...marked.keys(), dateAt(schedule, index)].filter(isOpen).toSorted()[0]
}
