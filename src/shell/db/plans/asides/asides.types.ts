export type AsideRow = {
  plan: string
  name: string
  currency: string
  before: number
  after: number
}

export type QuotaRow = {
  plan: string
  name: string
  due: string | null
  expected: number
  currency: string
  aside: number
  missing: number
  months: number
  quota: number
  pending: number
}
