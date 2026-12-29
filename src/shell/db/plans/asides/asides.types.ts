import type { AsideStep } from '#core/plans'

export type Asides = { steps: (AsideStep & { balance: number })[]; held: Map<string, number> }

export type HistoryRow = {
  recorded: string
  kind: AsideStep['kind']
  amount: number
  currency: string
  movement: string | null
  balance: number
}

export type AsideRow = {
  plan: string
  name: string
  currency: string
  before: number
  after: number
}

export type FreeChange = { currency: 'COP'; before: number; after: number }

export type AsideChange = { plans: AsideRow[]; free: FreeChange | null }

export type MonthAside = {
  month: string
  outcome: 'done' | 'already' | 'nothing' | 'short' | 'no_accounts'
} & AsideChange

export type QuotaRow = {
  plan: string
  name: string
  due: string | null
  expected: number
  currency: string
  aside: number
  missing: number | null
  months: number | null
  quota: number | null
  pending: number | null
}
