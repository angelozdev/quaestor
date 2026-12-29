export type AsideStep = {
  plan: string
  at: string
  kind: 'aside' | 'taken' | 'payment'
  cents: number
  currency: string
  movement: string | null
}

export type AsideEntry = { plan: string; cents: number }

export type AsidePlan = { currency: string; aside: boolean; ended: boolean; held: number }

export type QuotaAsk = {
  expected: number
  held: number
  thisMonth: number
  due: string
  today: string
}

export type Quota = { missing: number; months: number; quota: number; pending: number }
