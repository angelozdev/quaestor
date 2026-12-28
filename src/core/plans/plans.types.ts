import type { PLAN_KINDS } from './plans.constants.ts'

export type PlanKind = (typeof PLAN_KINDS)[number]

export type Schedule = { first: string; day: number; every: number }

type Payment = { movement: string; date: string; cents: number; currency: string }

export type Mark = { due: string; skipped: boolean; payments: Payment[] }

export type PlanDates = { kind: PlanKind; schedule: Schedule | null; marks: Mark[] }

export type DateStatus = 'overdue' | 'pending' | 'done' | 'skipped' | 'passed'

export type PlanDraft = {
  kind: PlanKind
  name: string
  cents: number
  currency: string
  varies: boolean
  automatic: boolean
  every: number
  day: number
  first: string
  notice: number | null
  note: string | null
}
