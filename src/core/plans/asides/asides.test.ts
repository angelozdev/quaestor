import { describe, expect, it } from 'vitest'
import { quotaOf } from '#core/plans'

const INSURANCE = {
  expected: 120000,
  held: 0,
  thisMonth: 0,
  due: '2027-06-10',
  today: '2027-01-08',
}

describe('quotaOf', () => {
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
