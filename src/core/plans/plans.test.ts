import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { checkMarks, dateAt, nextOpen } from '#core/plans'

const rent = { first: '2027-01-05', day: 5, every: 1 }

describe('the dates of a plan', () => {
  it('a plan of the 31st falls on the last day of a shorter month and comes back', () => {
    const schedule = { first: '2027-01-31', day: 31, every: 1 }

    const dates = [0, 1, 2].map((index) => dateAt(schedule, index))

    expect(dates).toEqual(['2027-01-31', '2027-02-28', '2027-03-31'])
  })

  it('a yearly plan of 29 February falls on the 28th in between', () => {
    const schedule = { first: '2028-02-29', day: 29, every: 12 }

    const dates = [0, 1, 4].map((index) => dateAt(schedule, index))

    expect(dates).toEqual(['2028-02-29', '2029-02-28', '2032-02-29'])
  })

  it("the dates of a plan are every N months apart, on its day or on the month's last", () => {
    const month = fc.integer({ min: 0, max: 1199 })
    const day = fc.integer({ min: 1, max: 31 })
    const every = fc.integer({ min: 1, max: 120 })
    const index = fc.integer({ min: 0, max: 40 })

    fc.assert(
      fc.property(month, day, every, index, (start, wanted, apart, position) => {
        const startMonth = Temporal.PlainYearMonth.from('2000-01').add({ months: start })
        const lastFirstDay = Math.min(wanted, startMonth.daysInMonth)
        const first = startMonth.toPlainDate({ day: lastFirstDay }).toString()

        const date = Temporal.PlainDate.from(dateAt({ first, day: wanted, every: apart }, position))

        const elapsed = date.toPlainYearMonth().since(startMonth, { largestUnit: 'months' })
        expect(elapsed.months).toBe(position * apart)
        expect(date.day).toBe(Math.min(wanted, date.daysInMonth))
      }),
      { numRuns: 50 },
    )
  })

  it('a date that only its mark makes a date is reopened and marked again in one write', () => {
    const marks = [{ due: '2027-01-05', skipped: true, payments: [] }]
    const moved = { ...rent, first: '2027-06-05' }
    const plans = new Map([['r7kd', { kind: 'charge' as const, schedule: moved, marks }]])
    const movements = new Map([['m3xq', { cents: -50000 }]])
    const date = { plan: 'r7kd', due: '2027-01-05' }
    const reopen = [date]

    const settled = checkMarks(
      { reopen, settle: [{ ...date, movement: 'm3xq' }], skip: [] },
      { plans, movements },
    )
    const skipped = checkMarks({ reopen, settle: [], skip: [date] }, { plans, movements })

    expect([settled, skipped]).toEqual([[], []])
  })

  it('a done or a skipped date is not the next one, and it is again once its movement is deleted', () => {
    const payment = { movement: 'm3xq', date: '2027-01-05', cents: -50000, currency: 'USD' }
    const marks = [
      { due: '2027-01-05', skipped: false, payments: [payment] },
      { due: '2027-02-05', skipped: true, payments: [] },
    ]
    const moved = { ...rent, first: '2027-06-05' }
    const orphan = { due: '2027-01-05', skipped: false, payments: [] }

    const marked = nextOpen({ kind: 'charge', schedule: rent, marks }, '2027-01-08')
    const reopened = nextOpen({ kind: 'charge', schedule: moved, marks: [orphan] }, '2027-01-08')

    expect(marked).toBe('2027-03-05')
    expect(reopened).toBe('2027-01-05')
  })
})
