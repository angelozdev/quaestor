import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { everydaySpending } from '#core/everyday'

const PERIOD = { from: '2026-01-09', to: '2027-01-08' }

const purchases = fc
  .array(
    fc.integer({ min: 1, max: 24 }).chain((size) => fc.integer({ min: 1, max: 2 ** size })),
    {
      minLength: 1,
      maxLength: 40,
    },
  )
  .map((amounts) =>
    amounts.map((cents, index) => ({
      movement: String(index),
      date: '2026-05-10',
      category: 'food',
      cents,
    })),
  )

function sumOf(amounts: number[]): number {
  return amounts.reduce((sum, cents) => sum + cents, 0)
}

describe('everyday spending', () => {
  it('what is left out is larger than all that stays, and nothing is lost', () => {
    fc.assert(
      fc.property(purchases, (spent) => {
        const { monthly, leftOut } = everydaySpending(spent, PERIOD)

        const stays = spent.filter((purchase) => !leftOut.includes(purchase))
        const smallestOut = Math.min(...leftOut.map(({ cents }) => cents))
        expect(Math.max(...stays.map(({ cents }) => cents))).toBeLessThan(smallestOut)
        expect(monthly).toBe(Math.round(sumOf(stays.map(({ cents }) => cents)) / 12))
      }),
      { numRuns: 50 },
    )
  })

  it('the limit is one and a half times the middle half above it, on a logarithmic scale', () => {
    const spent = [100, 100, 100, 500, 500, 500, 1000, 31_600, 31_700].map((cents, index) => ({
      movement: String(index),
      date: '2026-05-10',
      category: 'food',
      cents,
    }))

    expect(everydaySpending(spent, PERIOD).leftOut).toMatchObject([{ cents: 31_700 }])
  })
})
