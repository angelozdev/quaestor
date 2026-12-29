import type { DatedRate, OwedDate } from '../available/available.types.ts'
import type { PoolRow } from '../pool/pool.types.ts'

export type PlanMonth = { owed: OwedDate[]; held: number }

export type AheadRequest = { day: string }

type PlanTotal = { plan: string; name: string; dates: number; total: number; currency: string }

export type Ahead = {
  today: string
  day: string
  payments: PlanTotal[]
  income: (PlanTotal & { every: number | null })[]
  unseen: { plan: string; name: string; due: string; expected: number; currency: string }[]
  accounts: PoolRow[]
  rates: DatedRate[]
  months: { day: string; available: number | null }[]
  totals: {
    currency: 'COP'
    accounts: number | null
    income: number
    payments: number
    aside: number
    available: number | null
    notMonthly: number
  }
}
