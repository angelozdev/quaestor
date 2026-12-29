import { divideCents } from '#core/ledger'
import type { Quota, QuotaAsk } from './asides.types.ts'

function monthOf(date: string) {
  return Temporal.PlainDate.from(date).toPlainYearMonth()
}

function monthsLeft(today: string, due: string): number {
  const { months } = monthOf(today).until(monthOf(due), { largestUnit: 'months' })
  return Math.max(months + 1, 1)
}

export function quotaOf({ expected, held, thisMonth, due, today }: QuotaAsk): Quota {
  const missing = Math.max(expected - held, 0)
  const months = monthsLeft(today, due)
  const put = Math.max(thisMonth, 0)
  const quota = divideCents(Math.min(missing + put, expected), months)
  const pending = months === 1 ? missing : Math.max(quota - put, 0)
  return { missing, months, quota, pending }
}
