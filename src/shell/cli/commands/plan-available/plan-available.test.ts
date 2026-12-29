import { decode, encode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import { addAccount } from '../../../../../tests/support/books/books.ts'
import type { LedgerCli } from '../../../../../tests/support/ledger/ledger.types.ts'
import {
  addPlan,
  buying,
  markPlans,
  planCli,
  poolOf,
  ratedPlanCli,
} from '../../../../../tests/support/plans/plans.ts'

const TODAY = '2027-01-08'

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
