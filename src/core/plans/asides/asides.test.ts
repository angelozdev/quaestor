import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { quotaOf, runningSteps, type AsideStep } from '#core/plans'

const INSURANCE = {
  expected: 120000,
  held: 0,
  thisMonth: 0,
  due: '2027-06-10',
  today: '2027-01-08',
}

describe('runningSteps', () => {
  const step = (cents: number, currency = 'USD'): AsideStep => ({
    plan: 'w5ns',
    at: '2027-01-08T17:00:00.000Z',
    kind: cents < 0 ? 'taken' : 'aside',
    cents,
    currency,
    movement: null,
  })

  it('a plan never holds less than zero, and another currency takes nothing', () => {
    const steps = [step(100), step(-300), step(50), step(-20, 'COP')]

    const balances = runningSteps(steps, new Map([['w5ns', 'USD']])).map(({ balance }) => balance)

    expect(balances).toEqual([100, 0, 50, 50])
  })
})

describe('runningSteps with payments', () => {
  const PLANS = ['w5ns', 'k3ch']
  const anyStep = fc
    .record({
      plan: fc.constantFrom(...PLANS),
      cents: fc.integer({ min: -100_000, max: 100_000 }),
      currency: fc.constantFrom('USD', 'COP'),
      movement: fc.option(fc.constantFrom('m3xq', 'p8rt')),
    })
    .map((step): AsideStep => ({
      ...step,
      at: '2027-01-08T17:00:00.000Z',
      kind: step.movement === null ? 'aside' : 'payment',
    }))

  it('no plan ever holds less than zero', () => {
    const currencies = new Map(PLANS.map((plan) => [plan, 'USD']))

    fc.assert(
      fc.property(fc.array(anyStep, { maxLength: 20 }), (steps) => {
        for (const { balance } of runningSteps(steps, currencies))
          expect(balance).toBeGreaterThanOrEqual(0)
      }),
      { numRuns: 50 },
    )
  })
})

describe('quotaOf', () => {
  it('setting aside what is pending every month leaves exactly nothing missing on its date', () => {
    const expected = fc.integer({ min: 1, max: 1_000_000_000 })
    const ahead = fc.integer({ min: 1, max: 24 })

    fc.assert(
      fc.property(expected, ahead, (cents, months) => {
        const start = Temporal.PlainDate.from('2027-01-08')
        const due = start.add({ months }).toString()
        let held = 0
        for (let month = 0; month <= months; month++) {
          const today = start.add({ months: month }).toString()
          held += quotaOf({ expected: cents, held, thisMonth: 0, due, today }).pending
        }

        expect(held).toBe(cents)
      }),
      { numRuns: 50 },
    )
  })

  it.for([
    ['8 January with nothing yet', {}, [120000, 6, 20000, 20000]],
    ['8 January after 200 is set aside', { held: 20000, thisMonth: 20000 }, [100000, 6, 20000, 0]],
    [
      '1 March after February is skipped',
      { held: 20000, today: '2027-03-01' },
      [100000, 4, 25000, 25000],
    ],
    [
      '1 March when the insurance rises to 1,400',
      { expected: 140000, held: 20000, today: '2027-03-01' },
      [120000, 4, 30000, 30000],
    ],
    [
      '8 June after 300 each month from March',
      { expected: 140000, held: 140000, thisMonth: 30000, today: '2027-06-08' },
      [0, 1, 30000, 0],
    ],
    [
      '1 July after it is paid',
      { expected: 140000, due: '2028-06-10', today: '2027-07-01' },
      [140000, 12, 11667, 11667],
    ],
  ] as const)('the car insurance example, %s', ([, change, [missing, months, quota, pending]]) => {
    expect(quotaOf({ ...INSURANCE, ...change })).toEqual({ missing, months, quota, pending })
  })

  it('a quota is rounded to the cent and the last month asks for the rest', () => {
    const asked = [
      { held: 0, today: '2027-01-08' },
      { held: 3333, today: '2027-02-08' },
      { held: 6667, today: '2027-03-08' },
    ].map((month) => quotaOf({ expected: 10000, thisMonth: 0, due: '2027-03-20', ...month }).quota)

    expect(asked).toEqual([3333, 3334, 3333])
  })
})
