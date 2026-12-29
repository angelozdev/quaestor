export type Purchase = { movement: string; date: string; category: string; cents: number }

export type Period = { from: string; to: string }

export type EverydayMethod = (
  purchases: Purchase[],
  period: Period,
) => { monthly: number; leftOut: Purchase[] }
