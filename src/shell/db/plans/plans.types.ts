import type { DateStatus, PlanDraft, PlanKind } from '#core/plans'

export type PlanChange = Partial<Omit<PlanDraft, 'kind' | 'currency'>> & { monthEnd?: boolean }

export type PlanListing = { all: boolean; today: string }

export type PlanRow = {
  id: string
  kind: PlanKind
  name: string
  amount: number
  currency: string
  varies: boolean
  automatic: boolean
  aside: boolean
  every: number | null
  day: number
  next: string | null
  notice: number | null
  note: string | null
  ended: boolean
}

export type DueWindow =
  | { kind: 'upcoming' }
  | { kind: 'overdue' }
  | { kind: 'range'; from: string; to: string }

export type DueRow = {
  plan: string
  kind: PlanKind
  name: string
  due: string
  status: DateStatus
  automatic: boolean
  varies: boolean
  expected: number
  currency: string
  unusual: boolean | null
}

export type PaymentRow = {
  plan: string
  due: string
  movement: string
  date: string
  amount: number
  currency: string
}

export type MarkedRow = {
  plan: string
  name: string
  due: string
  before: DateStatus
  after: DateStatus | null
  expected: number
  currency: string
  unusual: boolean | null
}
