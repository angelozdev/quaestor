import type { PLAN_KINDS } from './plans.constants.ts'

export type PlanKind = (typeof PLAN_KINDS)[number]

export type WholePlan = {
  kind: PlanKind
  automatic: boolean
  aside: boolean
  notice: number | null
}

export type PlanRule = 'automaticOnlyOnCharge' | 'noticeMissing' | 'noticeRefused' | 'asideRefused'

export type Schedule = { first: string; day: number; every: number | null }

export type Repeating = Schedule & { every: number }

export type Payment = { movement: string; date: string; cents: number; currency: string }

export type Mark = { due: string; skipped: boolean; payments: Payment[] }

export type PlanDates = { kind: PlanKind; schedule: Schedule | null; marks: Mark[] }

export type DateStatus = 'overdue' | 'pending' | 'done' | 'skipped' | 'passed'

export type Expectation = { kind: PlanKind; cents: number; currency: string; varies: boolean }

export type Settlement = DateRef & { movement: string }

export type DateRef = { plan: string; due: string }

export type MarkRequest = { reopen: DateRef[]; settle: Settlement[]; skip: DateRef[] }

export type MarkCatalog = {
  plans: Map<string, PlanDates>
  movements: Map<string, { cents: number }>
}

export type PlanProblem = { code: string; item: string; message: string }

export type PlanDraft = {
  kind: PlanKind
  name: string
  cents: number
  currency: string
  varies: boolean
  automatic: boolean
  aside: boolean
  every: number | null
  day: number
  first: string
  notice: number | null
  note: string | null
}
