import { addCents, divideCents } from '#core/ledger'
import {
  DAYS_PER_YEAR,
  FEWEST_REPEATS,
  MONTHS_PER_YEAR,
  REACH_ABOVE_USUAL,
  SIMILAR_PERCENT,
} from './everyday.constants.ts'
import type { EverydayMethod, Purchase } from './everyday.types.ts'

function daysAfter(from: string, to: string): number {
  return Temporal.PlainDate.from(from).until(to).days
}

function quantile(sorted: number[], fraction: number): number {
  const position = (sorted.length - 1) * fraction
  const below = sorted[Math.floor(position)]!
  const above = sorted[Math.ceil(position)]!
  return below + (above - below) * (position - Math.floor(position))
}

function usualLimit(purchases: Purchase[]): number {
  const sizes = purchases.filter(({ cents }) => cents > 0).map(({ cents }) => Math.log(cents))
  if (sizes.length === 0) return Infinity
  const sorted = sizes.toSorted((a, b) => a - b)
  const first = quantile(sorted, 1 / 4)
  const third = quantile(sorted, 3 / 4)
  return third + REACH_ABOVE_USUAL * (third - first)
}

function monthsWithSimilar({ category, cents }: Purchase, purchases: Purchase[]): number {
  const similar = purchases
    .filter((other) => other.category === category)
    .filter((other) => Math.abs(other.cents - cents) * 100 <= Math.abs(cents) * SIMILAR_PERCENT)
  return new Set(similar.map(({ date }) => date.slice(0, 7))).size
}

const withoutOutliers: EverydayMethod = (purchases, { from, to }) => {
  const days = daysAfter(from, to) + 1
  const limit = usualLimit(purchases)
  const months = Math.round((days * MONTHS_PER_YEAR) / DAYS_PER_YEAR)
  const enoughMonths = Math.max(months / 2, FEWEST_REPEATS)
  const leftOut = purchases
    .filter(({ cents }) => Math.log(Math.abs(cents)) > limit)
    .filter((purchase) => monthsWithSimilar(purchase, purchases) < enoughMonths)
  const outside = new Set(leftOut)
  const total = purchases
    .filter((purchase) => !outside.has(purchase))
    .reduce((sum, { cents }) => addCents(sum, cents), 0)
  const monthly = divideCents(total * DAYS_PER_YEAR, days * MONTHS_PER_YEAR)
  return { monthly: Math.max(monthly, 0), leftOut }
}

export const everydaySpending: EverydayMethod = withoutOutliers

export function spentBetween(monthly: number, today: string, day: string): number {
  return divideCents(monthly * MONTHS_PER_YEAR * daysAfter(today, day), DAYS_PER_YEAR)
}
