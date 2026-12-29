export type QuotaAsk = {
  expected: number
  held: number
  thisMonth: number
  due: string
  today: string
}

export type Quota = { missing: number; months: number; quota: number; pending: number }
