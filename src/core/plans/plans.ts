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

export function statusOf(
  kind: PlanKind,
  due: string,
  mark: Mark | undefined,
  today: string,
): DateStatus {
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

export function datesBetween(
  { schedule, marks }: PlanDates,
  from: string | null,
  to: string,
): string[] {
  const dates = new Set(marks.map((mark) => mark.due))
  if (schedule !== null)
    for (let index = 0; dateAt(schedule, index) <= to; index++) dates.add(dateAt(schedule, index))
  return [...dates].filter((due) => (from === null || due >= from) && due <= to).toSorted()
}
