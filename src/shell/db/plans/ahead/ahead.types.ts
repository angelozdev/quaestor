import type { Period } from '#core/everyday'
import type { DatedRate, OwedDate } from '../available/available.types.ts'
import type { Money, PoolRow } from '../pool/pool.types.ts'

export type PlanMonth = { owed: OwedDate[]; held: number }

export type AheadRequest = { day: string; price: Money | null; pausing: string | null }

export type Pause = {
  plan: string
  name: string
  dates: number
  needed: number | null
  left: number | null
}

export type Spent = Money & { id: string; date: string; payee: string; category: string }

export type ToLocal = (money: Money[]) => number

type PlanTotal = { plan: string; name: string; dates: number; total: number; currency: string }

export type Ahead = {
  today: string
  day: string
  everyday: Period & { monthly: number; leftOut: number }
  leftOut: { movement: string; date: string; payee: string; amount: number; currency: string }[]
  payments: PlanTotal[]
  income: (PlanTotal & { every: number | null })[]
  unseen: { plan: string; name: string; due: string; expected: number; currency: string }[]
  accounts: PoolRow[]
  rates: DatedRate[]
  months: { day: string; available: number | null; left: number | null }[]
  totals: {
    currency: 'COP'
    accounts: number | null
    income: number
    payments: number
    everyday: number
    aside: number
    available: number | null
    price: number | null
    left: number | null
    notMonthly: number
  }
  pause?: Pause
}
