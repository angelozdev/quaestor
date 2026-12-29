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

export type OwedDate = { due: string; paid: number; owed: number }

export type DatedRate = Comparison['rates'][number] & { updated: string }

export type ToPayRow = DateRow & { paid: number; aside: number; left: number }

export type Available = {
  today: string
  until: string
  payments: ToPayRow[]
  income: DateRow[]
  accounts: Comparison['accounts']
  rates: DatedRate[]
  totals: Comparison['totals'] & { payments: number; available: number | null }
}
