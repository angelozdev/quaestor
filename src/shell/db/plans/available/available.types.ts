import type { DateStatus } from '#core/plans'
import type { Comparison } from '../pool/pool.types.ts'

export type DateRow = {
  plan: string
  name: string
  due: string
  status: DateStatus
  expected: number
  currency: string
}

export type ToPayRow = DateRow & { paid: number; aside: number; left: number }

export type Available = {
  today: string
  until: string
  payments: ToPayRow[]
  income: DateRow[]
  accounts: Comparison['accounts']
  rates: { currency: string; rate: number; updated: string }[]
  totals: Comparison['totals'] & { payments: number; available: number | null }
}
