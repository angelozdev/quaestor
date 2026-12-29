import type { AsideStep } from '#core/plans'

export type Asides = { steps: AsideStep[]; held: Map<string, number> }

export type AsideRow = {
  plan: string
  name: string
  currency: string
  before: number
  after: number
}

export type FreeChange = { currency: 'COP'; before: number; after: number }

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
