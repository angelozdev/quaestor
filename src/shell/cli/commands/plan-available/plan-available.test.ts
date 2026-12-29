import { decode, encode } from '@toon-format/toon'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { amountTextOf } from '../../../../../tests/support/arbitraries/arbitraries.ts'
import { addAccount } from '../../../../../tests/support/books/books.ts'
import type { LedgerCli } from '../../../../../tests/support/ledger/ledger.types.ts'
import {
  addPlan,
  buying,
  markPlans,
  planCli,
  poolOf,
  ratedPlanCli,
  setAsideFor,
} from '../../../../../tests/support/plans/plans.ts'

const TODAY = '2027-01-08'

const FIFTY_PAYMENTS_TIMEOUT_MS = 30_000

const RENT = { amount: '600000', currency: 'COP', next: '2027-01-15' } as const

const SALARY = {
  kind: 'income',
  amount: '1200',
  next: '2027-01-31',
  'month-end': true,
  notice: undefined,
} as const

type Available = {
  today: string
  until: string
  payments: Record<string, unknown>[]
  income: Record<string, unknown>[]
  totals: Record<string, unknown>
}

async function available(cli: LedgerCli): Promise<Available> {
  const { code, stdout, stderr } = await cli.run(['plan', 'available'])
  expect({ code, stderr }).toEqual({ code: 0, stderr: 'env: test\n' })
  return decode(stdout) as Available
}

async function banked(opening = '1000000') {
  const cli = await ratedPlanCli(TODAY)
  const bank = await addAccount(cli, 'Bank', 'COP', opening)
  await poolOf(cli, bank)
  return { cli, bank, on: (day: string) => planCli(day, cli.dataDir) }
}

describe('quaestor plan available', () => {
  it('what is still to pay this month is subtracted', async () => {
    const { cli } = await banked()
    const rent = await addPlan(cli, 'Rent', RENT)

    const { today, until, payments, totals } = await available(cli)

    expect({ today, until }).toEqual({ today: TODAY, until: '2027-01-31' })
    expect(payments).toMatchObject([
      {
        plan: rent,
        name: 'Rent',
        due: '2027-01-15',
        status: 'pending',
        expected: 600000,
        currency: 'COP',
        left: 600000,
      },
    ])
    expect(totals).toEqual({
      currency: 'COP',
      accounts: 1000000,
      aside: 0,
      free: 1000000,
      payments: 600000,
      available: 400000,
    })
  })

  it('the last day of the month is in, and the next month is not until it begins', async () => {
    const { cli, on } = await banked()
    await addPlan(cli, 'Power', { ...RENT, amount: '100000', next: '2027-01-31' })
    await addPlan(cli, 'Water', { ...RENT, amount: '20000', next: '2027-02-01' })

    const january = await available(on('2027-01-31'))
    const february = await available(on('2027-02-01'))

    expect(january.payments).toMatchObject([{ name: 'Power', due: '2027-01-31' }])
    expect(january.totals).toMatchObject({ payments: 100000, available: 900000 })
    expect(february.until).toBe('2027-02-28')
    expect(february.payments).toMatchObject([
      { name: 'Power', due: '2027-01-31', status: 'overdue' },
      { name: 'Water', due: '2027-02-01', status: 'pending' },
      { name: 'Power', due: '2027-02-28', status: 'pending' },
    ])
    expect(february.totals).toMatchObject({ payments: 220000 })
  })

  it('every overdue payment is subtracted, of any month', async () => {
    const { cli, on } = await banked('5000000')
    await addPlan(cli, 'Rent', RENT)

    const { payments, totals } = await available(on('2027-03-20'))

    expect(payments.map(({ due, status }) => [due, status])).toEqual([
      ['2027-01-15', 'overdue'],
      ['2027-02-15', 'overdue'],
      ['2027-03-15', 'overdue'],
    ])
    expect(totals).toMatchObject({ payments: 1800000, available: 3200000 })
  })

  it('a date done, skipped or passed is not subtracted', async () => {
    const { books, cli, buy } = await buying(TODAY)
    await poolOf(cli, books.wallet)
    const phone = await addPlan(cli, 'Phone', { amount: '10' })
    const gym = await addPlan(cli, 'Gym', { amount: '30', next: '2027-01-20' })
    await addPlan(cli, 'Birthday', { kind: 'occasion', every: '12', next: '2027-01-07' })
    await buy(TODAY, phone, '2027-01-05', '10')
    await markPlans(cli, { skip: [{ plan: gym, due: '2027-01-20' }] })

    const { payments, totals } = await available(cli)

    expect(payments).toEqual([])
    expect(totals).toMatchObject({ accounts: 442000, payments: 0, available: 442000 })
  })

  it('an occasion ahead, an automatic charge and one that varies are subtracted', async () => {
    const { cli } = await banked()
    await addPlan(cli, 'Birthday', { ...RENT, kind: 'occasion', amount: '50000', every: '12' })
    await addPlan(cli, 'Music', {
      amount: '5.50',
      next: '2027-01-10',
      automatic: true,
      notice: undefined,
    })
    await addPlan(cli, 'Power', { ...RENT, amount: '100000', varies: true })

    const { payments, totals } = await available(cli)

    expect(payments.map(({ name, left }) => [name, left])).toEqual([
      ['Music', 5.5],
      ['Birthday', 50000],
      ['Power', 100000],
    ])
    expect(totals).toMatchObject({ payments: 172000, available: 828000 })
  })

  it('an ended plan is not subtracted', async () => {
    const { cli } = await banked()
    await cli.run(['plan', 'end', await addPlan(cli, 'Rent', RENT)])

    expect(await available(cli)).toMatchObject({ payments: [], totals: { available: 1000000 } })
  })

  it('what is owed on a card lowers it, and it can be negative', async () => {
    const { cli, bank } = await banked()
    await addPlan(cli, 'Rent', RENT)
    await poolOf(cli, bank, await addAccount(cli, 'Card', 'USD', '-100.01'))

    expect(await available(cli)).toMatchObject({
      totals: { accounts: 599960, payments: 600000, available: -40 },
    })
  })

  it('income is listed until it is seen, and never counted', async () => {
    const { cli, on } = await banked()
    const salary = await addPlan(cli, 'Salary', SALARY)

    const january = await available(cli)
    const february = await available(on('2027-02-01'))

    expect(january.income).toEqual([
      {
        plan: salary,
        name: 'Salary',
        due: '2027-01-31',
        status: 'pending',
        expected: 1200,
        currency: 'USD',
      },
    ])
    expect(january).toMatchObject({ payments: [], totals: { available: 1000000 } })
    expect(february.income.map(({ due, status }) => [due, status])).toEqual([
      ['2027-01-31', 'overdue'],
      ['2027-02-28', 'pending'],
    ])
  })

  it('the rate is shown with the day it was set', async () => {
    const { cli, on } = await banked()
    await addPlan(cli, 'Phone', { amount: '10' })

    const before = await available(on('2027-01-20'))
    await on('2027-01-21').run(['rate', 'set', 'USD', '3912.45'])
    const after = await available(on('2027-01-25'))

    expect(before).toMatchObject({ rates: [{ currency: 'USD', rate: 4000, updated: TODAY }] })
    expect(after).toMatchObject({
      rates: [{ currency: 'USD', rate: 3912.45, updated: '2027-01-21' }],
      totals: { payments: 39124.5 },
    })
  })

  it('with no accounts chosen nothing is available', async () => {
    const cli = planCli(TODAY)
    await addPlan(cli, 'Rent', RENT)

    expect(await available(cli)).toMatchObject({
      accounts: [],
      rates: [],
      totals: { accounts: null, aside: 0, free: null, payments: 600000, available: null },
    })
  })

  it('a payment in a currency with no rate is refused, and an income is not', async () => {
    const cli = planCli(TODAY)
    await addPlan(cli, 'Salary', SALARY)
    const withIncome = await available(cli)
    await addPlan(cli, 'Hosting', { currency: 'EUR' })

    const run = await cli.run(['plan', 'available'])

    const message = 'no rate for EUR; set one with quaestor rate set'
    const error = { code: 'missing_rate', currencies: ['EUR'], message }
    expect(withIncome.income).toHaveLength(1)
    expect(run).toEqual({ code: 1, stdout: '', stderr: `env: test\n${encode({ error })}\n` })
  })
})

const TAX = { ...RENT, amount: '300000', every: '12', next: '2027-01-28', aside: true } as const

const CHRISTMAS = {
  kind: 'occasion',
  amount: '120',
  every: '12',
  next: '2027-01-24',
  aside: true,
} as const

const TRIP = { ...CHRISTMAS, amount: '100', every: undefined, once: true } as const

describe('quaestor plan available with money set aside', () => {
  it('of a payment with money set aside only what is missing is subtracted', async () => {
    const { cli, bank } = await banked('900000')
    const dollars = await addAccount(cli, 'Dollars', 'USD', '250')
    await poolOf(cli, bank, dollars)
    const phone = await addPlan(cli, 'Phone', { amount: '10' })
    const rent = await addPlan(cli, 'Rent', RENT)
    const tax = await addPlan(cli, 'Car tax', TAX)
    const salary = await addPlan(cli, 'Salary', SALARY)
    const camera = await addPlan(cli, 'Camera', { ...TRIP, amount: '300', next: '2027-03-20' })
    const insurance = await addPlan(cli, 'Car insurance', {
      ...TAX,
      amount: '1200000',
      next: '2027-06-10',
    })
    await setAsideFor(cli, [camera, '100'], [insurance, '200000'], [tax, '250000'])

    const run = await cli.run(['plan', 'available'])

    const expected = {
      today: TODAY,
      until: '2027-01-31',
      payments: [
        {
          plan: phone,
          name: 'Phone',
          due: '2027-01-05',
          status: 'overdue',
          expected: 10,
          currency: 'USD',
          paid: 0,
          aside: 0,
          left: 10,
        },
        {
          plan: rent,
          name: 'Rent',
          due: '2027-01-15',
          status: 'pending',
          expected: 600000,
          currency: 'COP',
          paid: 0,
          aside: 0,
          left: 600000,
        },
        {
          plan: tax,
          name: 'Car tax',
          due: '2027-01-28',
          status: 'pending',
          expected: 300000,
          currency: 'COP',
          paid: 0,
          aside: 250000,
          left: 50000,
        },
      ],
      income: [
        {
          plan: salary,
          name: 'Salary',
          due: '2027-01-31',
          status: 'pending',
          expected: 1200,
          currency: 'USD',
        },
      ],
      accounts: [
        { account: bank, name: 'Bank', currency: 'COP', balance: 900000 },
        { account: dollars, name: 'Dollars', currency: 'USD', balance: 250 },
      ],
      rates: [{ currency: 'USD', rate: 4000, updated: TODAY }],
      totals: {
        currency: 'COP',
        accounts: 1900000,
        aside: 850000,
        free: 1050000,
        payments: 690000,
        available: 360000,
      },
    }
    expect(run).toEqual({ code: 0, stdout: `${encode(expected)}\n`, stderr: 'env: test\n' })
  })

  it('a payment covered whole subtracts nothing more', async () => {
    const { cli } = await banked()
    const tax = await addPlan(cli, 'Car tax', TAX)
    await setAsideFor(cli, [tax, '350000'])

    expect(await available(cli)).toMatchObject({
      payments: [{ expected: 300000, aside: 300000, left: 0 }],
      totals: { aside: 350000, payments: 0, available: 650000 },
    })
  })

  it('what a plan holds covers its dates in order', async () => {
    const { cli, on } = await banked('2000000')
    const rent = await addPlan(cli, 'Rent', { ...RENT, aside: true })
    await setAsideFor(cli, [rent, '700000'])

    const { payments, totals } = await available(on('2027-02-10'))

    expect(payments).toMatchObject([
      { due: '2027-01-15', aside: 600000, left: 0 },
      { due: '2027-02-15', aside: 100000, left: 500000 },
    ])
    expect(totals).toMatchObject({ aside: 700000, payments: 500000, available: 800000 })
  })

  it('an occasion bought in parts still subtracts the rest until its day', async () => {
    const { books, cli, on, buy } = await buying(TODAY)
    await poolOf(cli, books.wallet, books.bank)
    const christmas = await addPlan(cli, 'Christmas', CHRISTMAS)
    await setAsideFor(cli, [christmas, '90'])
    await buy('2027-01-09', christmas, '2027-01-24', '20')

    const before = await available(on('2027-01-24'))
    const after = await available(on('2027-01-25'))

    expect(before).toMatchObject({
      payments: [{ status: 'done', expected: 120, paid: 20, aside: 70, left: 30 }],
      totals: { accounts: 1402000, aside: 280000, payments: 120000, available: 1002000 },
    })
    expect(after).toMatchObject({ payments: [], totals: { payments: 0, available: 1122000 } })
  })

  it('an occasion bought in parts with nothing to set aside is done', async () => {
    const { cli, buy } = await buying(TODAY)
    const christmas = await addPlan(cli, 'Christmas', { ...CHRISTMAS, aside: undefined })

    await buy(TODAY, christmas, '2027-01-24', '20')

    expect((await available(cli)).payments).toEqual([])
  })

  it('a purchase that happens once is subtracted after its day until it ends', async () => {
    const { cli, on } = await banked()
    const trip = await addPlan(cli, 'Trip', TRIP)
    await setAsideFor(cli, [trip, '40'])

    const passed = await available(on('2027-02-10'))
    await on('2027-02-10').run(['plan', 'end', trip])
    const ended = await available(on('2027-02-10'))

    expect(passed).toMatchObject({
      payments: [{ due: '2027-01-24', status: 'passed', paid: 0, aside: 40, left: 60 }],
      totals: { aside: 160000, payments: 240000, available: 600000 },
    })
    expect(ended).toMatchObject({ payments: [], totals: { aside: 0, available: 1000000 } })
  })

  it('one bought whole and not ended subtracts nothing', async () => {
    const { cli, buy } = await buying(TODAY)
    const trip = await addPlan(cli, 'Trip', TRIP)

    await buy(TODAY, trip, '2027-01-24', '100')

    expect((await available(cli)).payments).toEqual([])
  })

  it('a payment in another currency than the plan counts as nothing paid', async () => {
    const { books, cli, buy } = await buying(TODAY)
    const trip = await addPlan(cli, 'Trip', TRIP)

    await buy(TODAY, trip, '2027-01-24', '40000', { account: books.bank, currency: 'COP' })

    expect((await available(cli)).payments).toMatchObject([{ paid: 0, aside: 0, left: 100 }])
  })

  it(
    'paying exactly what was expected leaves available the same, whatever is set aside',
    async () => {
      const cents = fc.integer({ min: 1, max: 20_000 })
      const held = fc.integer({ min: 0, max: 20_000 })
      const kinds = fc.constantFrom(TRIP, CHRISTMAS, {
        aside: true,
        next: '2027-01-24',
      } as const)
      await fc.assert(
        fc.asyncProperty(cents, held, kinds, async (cost, put, kind) => {
          const { books, cli, buy } = await buying(TODAY)
          await poolOf(cli, books.wallet, books.bank)
          const plan = await addPlan(cli, 'Plan', { ...kind, amount: amountTextOf(cost) })
          if (put > 0) await setAsideFor(cli, [plan, amountTextOf(put)])
          const before = await available(cli)

          await buy(TODAY, plan, '2027-01-24', amountTextOf(cost))

          const after = await available(cli)
          expect(before.totals.available).toBe(1482000 - Math.max(cost, put) * 40)
          expect(after.totals.available).toBe(before.totals.available)
        }),
        { numRuns: 50 },
      )
    },
    FIFTY_PAYMENTS_TIMEOUT_MS,
  )
})
