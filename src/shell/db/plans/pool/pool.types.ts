export type PoolRow = { account: string; name: string; currency: string; balance: number }

export type Comparison = {
  accounts: PoolRow[]
  rates: { currency: string; rate: number }[]
  totals: { currency: 'COP'; accounts: number | null; aside: number; free: number | null }
}
