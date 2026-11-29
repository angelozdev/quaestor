export type Holder = { account: string; title: string }

export type Carrier = { account: string; title: string | null }

export type HeldUnits = Holder & { units: number }

export type HoldingRow = Holder & { units: number }

export type HoldingChange = Holder & { before: number; after: number }
