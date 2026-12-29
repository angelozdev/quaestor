import type { DateStatus } from '#core/plans'
import type { Comparison } from '../pool/pool.types.ts'

type OpenRow = {
  plan: string
  name: string
  due: string
  status: DateStatus
  expected: number
  currency: string
}

export type IncomeRow = OpenRow

export type ToPayRow = OpenRow & { left: number }

export type Available = {
  today: string
  until: string
  payments: ToPayRow[]
  income: IncomeRow[]
  accounts: Comparison['accounts']
  rates: { currency: string; rate: number; updated: string }[]
  totals: Comparison['totals'] & { payments: number; available: number | null }
}
