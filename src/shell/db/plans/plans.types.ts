import type { PlanKind } from '#core/plans'

export type PlanRow = {
  id: string
  kind: PlanKind
  name: string
  amount: number
  currency: string
  varies: boolean
  automatic: boolean
  every: number
  day: number
  next: string | null
  notice: number | null
  note: string | null
  ended: boolean
}
