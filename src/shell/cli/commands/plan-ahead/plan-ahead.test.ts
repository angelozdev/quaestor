import { decode, encode } from '@toon-format/toon'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { amountTextOf } from '../../../../../tests/support/arbitraries/arbitraries.ts'
import {
  addAccount,
  addCategory,
  openBooks,
  spend,
  transfer,
  write,
} from '../../../../../tests/support/books/books.ts'
import type { LedgerCli } from '../../../../../tests/support/ledger/ledger.types.ts'
import {
  addPlan,
  bankedCli,
  markPlans,
  planCli,
  poolOf,
  recordedCodes,
  setAsideFor,
  setUsdRate,
} from '../../../../../tests/support/plans/plans.ts'

const TODAY = '2027-01-08'

const FIFTY_FUTURES_TIMEOUT_MS = 60_000

const RENT = { amount: '600000', currency: 'COP', next: '2027-01-15' } as const

const SALARY = {
  kind: 'income',
  amount: '500',
  next: '2027-01-31',
  'month-end': true,
  notice: undefined,
} as const

const BONUS = {
  kind: 'income',
  amount: '1000000',
  currency: 'COP',
  every: '3',
  next: '2027-03-31',
  notice: undefined,
} as const

const TAX = { ...RENT, amount: '300000', every: '12', next: '2027-04-28', aside: true } as const

type Row = Record<string, unknown>

type Ahead = {
  today: string
  day: string
  payments: Row[]
  income: Row[]
  unseen: Row[]
  months: Row[]
  totals: Record<string, number | null>
}

async function ahead(cli: LedgerCli, day: string, ...flags: string[]): Promise<Ahead> {
  const { code, stdout, stderr } = await cli.run(['plan', 'ahead', day, ...flags])
  expect({ code, stderr }).toEqual({ code: 0, stderr: 'env: test\n' })
  return decode(stdout) as Ahead
}

const banked = (opening?: string) => bankedCli(TODAY, opening)

async function availableOn(cli: LedgerCli): Promise<number | null> {
  const { stdout } = await cli.run(['plan', 'available'])
  return (decode(stdout) as { totals: { available: number | null } }).totals.available
}

describe('quaestor plan ahead', () => {
  it('income comes in up to that day, and payments go out up to the end of its month', async () => {
    const { cli } = await banked()
    const rent = await addPlan(cli, 'Rent', RENT)
    const salary = await addPlan(cli, 'Salary', SALARY)

    const { today, day, payments, income, totals } = await ahead(cli, '2027-03-10')

    expect({ today, day }).toEqual({ today: TODAY, day: '2027-03-10' })
    expect(payments).toEqual([
      { plan: rent, name: 'Rent', dates: 3, total: 1800000, currency: 'COP' },
    ])
    expect(income).toEqual([
      { plan: salary, name: 'Salary', every: 1, dates: 2, total: 1000, currency: 'USD' },
    ])
    expect(totals).toMatchObject({
      currency: 'COP',
      accounts: 1000000,
      income: 4000000,
      payments: 1800000,
      aside: 0,
      available: 3200000,
    })
  })

  it('there is a row for the end of each month before that day, and one for the day', async () => {
    const { cli } = await banked()
    await addPlan(cli, 'Rent', RENT)
    await addPlan(cli, 'Salary', SALARY)

    const { months } = await ahead(cli, '2027-03-10')

    expect(months).toMatchObject([
      { day: '2027-01-31', available: 2400000 },
      { day: '2027-02-28', available: 3800000 },
      { day: '2027-03-10', available: 3200000 },
    ])
  })

  it('an overdue payment is subtracted, and an overdue income is listed and not counted', async () => {
    const { cli, on } = await banked()
    await addPlan(cli, 'Rent', RENT)
    const salary = await addPlan(cli, 'Salary', SALARY)

    const { payments, income, unseen, totals } = await ahead(on('2027-02-03'), '2027-02-28')

    expect(payments).toMatchObject([{ name: 'Rent', dates: 2, total: 1200000 }])
    expect(income).toMatchObject([{ name: 'Salary', dates: 1, total: 500 }])
    expect(unseen).toEqual([
      { plan: salary, name: 'Salary', due: '2027-01-31', expected: 500, currency: 'USD' },
    ])
    expect(totals).toMatchObject({ income: 2000000, available: 1800000 })
  })

  it('income that does not come every month is also given apart', async () => {
    const { cli } = await banked()
    await addPlan(cli, 'Salary', SALARY)
    await addPlan(cli, 'Bonus', BONUS)
    await addPlan(cli, 'Old bike', {
      ...BONUS,
      amount: '50000',
      every: undefined,
      once: true,
      next: '2027-02-10',
    })

    const { income, totals } = await ahead(cli, '2027-03-31')

    expect(income).toMatchObject([
      { name: 'Bonus', every: 3, dates: 1 },
      { name: 'Old bike', every: null, dates: 1 },
      { name: 'Salary', every: 1, dates: 3 },
    ])
    expect(totals).toMatchObject({ income: 7050000, notMonthly: 1050000 })
  })

  it('what each month will have set aside for a later date is subtracted', async () => {
    const { cli } = await banked()
    const tax = await addPlan(cli, 'Car tax', TAX)
    await setAsideFor(cli, [tax, '75000'])

    const { payments, months, totals } = await ahead(cli, '2027-03-31')

    expect(payments).toEqual([])
    expect(months).toMatchObject([
      { available: 925000 },
      { available: 850000 },
      { available: 775000 },
    ])
    expect(totals).toMatchObject({ aside: 225000, available: 775000 })
  })

  it('a payment takes what was set aside for it, and the next one begins from zero', async () => {
    const { cli } = await banked()
    const tax = await addPlan(cli, 'Car tax', { ...TAX, next: '2027-01-28' })
    await setAsideFor(cli, [tax, '250000'])

    const { payments, totals } = await ahead(cli, '2027-03-01')

    expect(payments).toMatchObject([{ name: 'Car tax', dates: 1, total: 300000 }])
    expect(totals).toMatchObject({ payments: 300000, aside: 50000, available: 650000 })
  })

  it('a purchase that happens once is paid once', async () => {
    const { cli } = await banked()
    await addPlan(cli, 'Trip', {
      ...TAX,
      kind: 'occasion',
      every: undefined,
      once: true,
      next: '2027-02-20',
    })

    const { payments, totals } = await ahead(cli, '2027-05-31')

    expect(payments).toMatchObject([{ name: 'Trip', dates: 1, total: 300000 }])
    expect(totals).toMatchObject({ aside: 0, available: 700000 })
  })

  it('today it gives what is available', async () => {
    const { cli } = await banked()
    const tax = await addPlan(cli, 'Car tax', { ...TAX, next: '2027-01-28' })
    await addPlan(cli, 'Rent', RENT)
    await addPlan(cli, 'Salary', SALARY)
    await setAsideFor(cli, [tax, '350000'])

    const { months, totals } = await ahead(cli, TODAY)

    expect(months).toMatchObject([{ day: TODAY, available: 50000 }])
    expect(totals.available).toBe(await availableOn(cli))
  })

  it('with no accounts chosen nothing is available', async () => {
    const cli = planCli(TODAY)
    await addPlan(cli, 'Rent', RENT)

    expect(await ahead(cli, '2027-02-28')).toMatchObject({
      accounts: [],
      rates: [],
      months: [{ available: null }, { available: null }],
      totals: { accounts: null, payments: 1200000, available: null },
    })
  })

  it('a payment or an income in a currency with no rate is refused', async () => {
    const cli = planCli(TODAY)
    await addPlan(cli, 'Hosting', { currency: 'EUR' })
    await addPlan(cli, 'Salary', { ...SALARY, currency: 'GBP' })

    const run = await cli.run(['plan', 'ahead', '2027-02-28'])

    const message = 'no rate for EUR, GBP; set one with quaestor rate set'
    const error = { code: 'missing_rate', currencies: ['EUR', 'GBP'], message }
    expect(run).toEqual({ code: 1, stdout: '', stderr: `env: test\n${encode({ error })}\n` })
  })

  it.each([
    ['yesterday', '2027-01-07'],
    ['more than 24 months ahead', '2029-01-09'],
    ['not a date', 'July'],
  ])('a day that is %s is refused', async (_case, day) => {
    const { code, stdout, stderr } = await planCli(TODAY).run(['plan', 'ahead', day])

    expect({ code, stdout }).toEqual({ code: 1, stdout: '' })
    expect(stderr).toContain('invalid_input')
    expect(stderr).toContain('day: must be')
  })

  it('24 months ahead is the last day it takes', async () => {
    const { cli } = await banked()

    expect((await ahead(cli, '2029-01-08')).months).toHaveLength(25)
  })
})

type Everyday = {
  everyday: { from: string; to: string; monthly: number; leftOut: number }
  leftOut: Row[]
}

const YEAR_AGO = '2026-01-09'

function monthly(count: number, first = YEAR_AGO): string[] {
  return Array.from({ length: count }, (_, months) =>
    Temporal.PlainDate.from(first).add({ months }).toString(),
  )
}

async function spent() {
  const books = await openBooks(planCli(TODAY))
  const { cli } = books
  await setUsdRate(cli)
  await poolOf(cli, books.bank)
  const pay = (dates: string[], amount: string, extra = {}) =>
    recordedCodes(
      cli,
      ...dates.map((date) =>
        spend(books, { account: books.bank, currency: 'COP', date, amount, ...extra }),
      ),
    )
  const everyday = async (day = TODAY) => (await ahead(cli, day)) as unknown as Ahead & Everyday
  return { books, cli, pay, everyday }
}

describe('quaestor plan ahead with everyday spending', () => {
  it('what he spends in a normal month is subtracted for each day after today', async () => {
    const { pay, everyday } = await spent()
    await pay(monthly(12), '-730000')

    const { everyday: found, leftOut, months, totals } = await everyday('2027-02-10')

    expect(found).toEqual({ from: YEAR_AGO, to: TODAY, monthly: 730000, leftOut: 0 })
    expect(leftOut).toEqual([])
    expect(totals).toMatchObject({
      accounts: -7760000,
      everyday: 33 * 24000,
      available: -7760000 - 33 * 24000,
    })
    expect(months).toMatchObject([{ available: -7760000 - 23 * 24000 }, {}])
  })

  it('a purchase connected to a plan is not in it', async () => {
    const { cli, pay, everyday } = await spent()
    await pay(monthly(12), '-730000')
    const rent = await addPlan(cli, 'Rent', { ...RENT, next: '2026-12-15' })
    const [movement] = await pay(['2026-12-15'], '-600000')

    const before = await everyday()
    await markPlans(cli, { settle: [{ plan: rent, due: '2026-12-15', movement }] })
    const after = await everyday()

    expect(before.everyday.monthly).toBe(780000)
    expect(after.everyday.monthly).toBe(730000)
  })

  it('income, transfers and what is outside the totals are not in it', async () => {
    const { books, cli, pay, everyday } = await spent()
    const salary = await addCategory(cli, 'Salary', 'Income', '💼')
    const invested = await addCategory(cli, 'Investment', 'Transfers & Investments', '📈')
    await pay(monthly(12), '-730000')
    await pay(['2026-05-10'], '900000', { category: salary })
    await pay(['2026-05-11'], '-900000', { category: invested })
    await write(cli, {
      transfers: [
        transfer(
          books,
          { account: books.bank, currency: 'COP', amount: '-400000' },
          { account: books.savings, currency: 'USD', amount: '100' },
        ),
      ],
    })

    expect((await everyday()).everyday.monthly).toBe(730000)
  })

  it('a refund lowers it, and it never goes below zero', async () => {
    const { pay, everyday } = await spent()
    await pay(monthly(12), '-730000')
    await pay(['2026-06-01'], '365000')
    const lowered = await everyday()
    await pay(monthly(12), '730000')

    const none = await everyday('2027-02-10')

    expect(lowered.everyday.monthly).toBe(699583.33)
    expect(none.everyday.monthly).toBe(0)
    expect(none.totals.everyday).toBe(0)
  })

  it('a purchase far above the usual ones is left out and listed, and so is its refund', async () => {
    const { books, pay, everyday } = await spent()
    await pay(monthly(12), '-700000')
    await pay(monthly(12), '-30000')
    const [camera] = await pay(['2026-06-08'], '-90000', {
      account: books.wallet,
      currency: 'USD',
      payee: 'Camera shop',
    })
    const [back] = await pay(['2026-06-20'], '80000', {
      account: books.wallet,
      currency: 'USD',
      payee: 'Camera shop',
    })

    const { everyday: found, leftOut } = await everyday()

    expect(found).toMatchObject({ monthly: 730000, leftOut: 40000000 })
    expect(leftOut).toEqual([
      {
        movement: camera,
        date: '2026-06-08',
        payee: 'Camera shop',
        amount: 90000,
        currency: 'USD',
      },
      { movement: back, date: '2026-06-20', payee: 'Camera shop', amount: -80000, currency: 'USD' },
    ])
  })

  it('a large one that repeats in half of the months stays', async () => {
    const { cli, pay, everyday } = await spent()
    const loan = await addCategory(cli, 'Loan', 'Auto & Transport', '🚘')
    await pay(
      monthly(12).flatMap((day) => [day, day, day]),
      '-20000',
    )
    const [first] = await pay(monthly(1, '2026-07-01'), '-5000000', { category: loan })
    await pay(monthly(4, '2026-08-01'), '-5500000', { category: loan })

    const five = await everyday()
    await pay(['2026-12-02'], '-4500000', { category: loan })
    const six = await everyday()

    expect(five.leftOut).toHaveLength(5)
    expect(five.leftOut[0]).toMatchObject({ movement: first, amount: 5000000 })
    expect(five.everyday.monthly).toBe(60000)
    expect(six.leftOut).toEqual([])
    expect(six.everyday.monthly).toBe(2685000)
  })

  it('with less than a year of purchases it counts from the first one', async () => {
    const { cli, pay, everyday } = await spent()
    const rent = await addPlan(cli, 'Rent', { ...RENT, next: '2026-12-10' })
    const [movement] = await pay(['2026-12-10'], '-600000')
    await markPlans(cli, { settle: [{ plan: rent, due: '2026-12-10', movement }] })
    await pay(['2026-12-20', '2026-12-30'], '-36000')

    expect((await everyday()).everyday).toMatchObject({ from: '2026-12-10', monthly: 73000 })
  })

  it('a purchase older than a year is not in it', async () => {
    const { pay, everyday } = await spent()
    await pay(['2026-01-08'], '-500000')
    await pay(monthly(12), '-730000')

    expect((await everyday()).everyday).toMatchObject({ from: YEAR_AGO, monthly: 730000 })
  })

  it('with no purchases there is no everyday spending', async () => {
    const { everyday } = await spent()

    const { everyday: found, totals } = await everyday('2027-02-10')

    expect(found).toEqual({ from: YEAR_AGO, to: TODAY, monthly: 0, leftOut: 0 })
    expect(totals).toMatchObject({ everyday: 0, available: 1000000 })
  })
})

const INVESTING = { amount: '100', next: '2027-01-20' } as const

async function tripAhead() {
  const cli = planCli('2027-01-04')
  await setUsdRate(cli)
  const bank = await addAccount(cli, 'Bank', 'COP', '9660000')
  const dollars = await addAccount(cli, 'Dollars', 'USD', '1150')
  const food = await addCategory(cli)
  const books = { wallet: dollars, food }
  const [camera] = await recordedCodes(
    cli,
    spend(books, { date: '2026-06-08', payee: 'Camera shop', amount: '-900' }),
    ...monthly(12).map((date) =>
      spend(books, { account: bank, currency: 'COP', date, amount: '-730000' }),
    ),
  )
  const on = planCli(TODAY, cli.dataDir)
  await poolOf(on, bank, dollars)
  const investing = await addPlan(on, 'Investing', INVESTING)
  const rent = await addPlan(on, 'Rent', RENT)
  const salary = await addPlan(on, 'Salary', SALARY)
  const bonus = await addPlan(on, 'Bonus', BONUS)
  const tax = await addPlan(on, 'Car tax', TAX)
  await setAsideFor(on, [tax, '75000'])
  const accounts = [
    { account: bank, name: 'Bank', currency: 'COP', balance: 900000 },
    { account: dollars, name: 'Dollars', currency: 'USD', balance: 250 },
  ]
  return { cli: on, accounts, camera, investing, rent, salary, bonus, tax }
}

describe('quaestor plan ahead with a price', () => {
  it('what is left after paying it is given, for the day and for each month', async () => {
    const { cli, accounts, camera, investing, rent, salary, bonus } = await tripAhead()

    const run = await cli.run([
      'plan',
      'ahead',
      '2027-03-31',
      '--price',
      '800',
      '--currency',
      'USD',
    ])

    const expected = {
      today: TODAY,
      day: '2027-03-31',
      everyday: { from: YEAR_AGO, to: TODAY, monthly: 730000, leftOut: 3600000 },
      leftOut: [
        {
          movement: camera,
          date: '2026-06-08',
          payee: 'Camera shop',
          amount: 900,
          currency: 'USD',
        },
      ],
      payments: [
        { plan: investing, name: 'Investing', dates: 3, total: 300, currency: 'USD' },
        { plan: rent, name: 'Rent', dates: 3, total: 1800000, currency: 'COP' },
      ],
      income: [
        { plan: bonus, name: 'Bonus', every: 3, dates: 1, total: 1000000, currency: 'COP' },
        { plan: salary, name: 'Salary', every: 1, dates: 3, total: 1500, currency: 'USD' },
      ],
      unseen: [],
      accounts,
      rates: [{ currency: 'USD', rate: 4000, updated: '2027-01-04' }],
      months: [
        { day: '2027-01-31', available: 2273000, left: -927000 },
        { day: '2027-02-28', available: 2526000, left: -674000 },
        { day: '2027-03-31', available: 3707000, left: 507000 },
      ],
      totals: {
        currency: 'COP',
        accounts: 1900000,
        income: 7000000,
        payments: 3000000,
        everyday: 1968000,
        aside: 225000,
        available: 3707000,
        price: 3200000,
        left: 507000,
        notMonthly: 1000000,
      },
    }
    expect(run).toEqual({ code: 0, stdout: `${encode(expected)}\n`, stderr: 'env: test\n' })
  })

  it('without a price nothing is said of what is left', async () => {
    const { cli } = await tripAhead()

    expect(await ahead(cli, '2027-01-31')).toMatchObject({
      months: [{ available: 2273000, left: null }],
      totals: { available: 2273000, price: null, left: null },
    })
  })

  it.each([
    ['a price with no currency', ['--price', '800'], 'currency: is required'],
    ['a currency with no price', ['--currency', 'USD'], 'price: is required'],
    ['a price of 0', ['--price', '0', '--currency', 'USD'], 'price: must be above 0'],
  ])('%s is refused', async (_case, flags, issue) => {
    const run = await planCli(TODAY).run(['plan', 'ahead', TODAY, ...flags])

    const error = { code: 'invalid_input', issues: [issue], message: issue }
    expect(run).toEqual({ code: 1, stdout: '', stderr: `${encode({ error })}\n` })
  })

  it('a price in a currency with no rate is refused', async () => {
    const { cli } = await banked()

    const run = await cli.run(['plan', 'ahead', TODAY, '--price', '8', '--currency', 'EUR'])

    expect(run.code).toBe(1)
    expect(run.stderr).toContain('missing_rate')
  })
})

describe('quaestor plan ahead pausing a plan', () => {
  const pausing = (cli: LedgerCli, plan: string, price: string, currency = 'USD') =>
    cli.run([
      'plan',
      'ahead',
      '2027-03-31',
      '--pausing',
      plan,
      '--price',
      price,
      '--currency',
      currency,
    ])

  it('it says how many of its dates have to be skipped to pay the price', async () => {
    const { cli, investing } = await tripAhead()

    const { totals, pause } = decode((await pausing(cli, investing, '1200')).stdout) as Ahead &
      Record<'pause', Row>

    expect(totals.left).toBe(-1093000)
    expect(pause).toEqual({
      plan: investing,
      name: 'Investing',
      dates: 3,
      needed: 3,
      left: 107000,
    })
  })

  it.each([
    ['none when the price fits', '800', { needed: 0, left: 507000 }],
    ['one when one is enough', '1000', { needed: 1, left: 107000 }],
    ['one when it leaves exactly nothing', '1026.75', { needed: 1, left: 0 }],
    ['null when skipping all is not enough', '1300', { needed: null, left: -293000 }],
  ])('%s', async (_case, price, expected) => {
    const { cli, investing } = await tripAhead()

    const { stdout } = await pausing(cli, investing, price)

    expect(decode(stdout)).toMatchObject({ pause: { dates: 3, ...expected } })
  })

  it('an overdue date is one of those that can be skipped', async () => {
    const { cli, on } = await banked('700000')
    const rent = await addPlan(cli, 'Rent', RENT)

    const { stdout } = await on('2027-01-20').run([
      'plan',
      'ahead',
      '2027-01-31',
      '--pausing',
      rent,
      '--price',
      '500000',
      '--currency',
      'COP',
    ])

    expect(decode(stdout)).toMatchObject({ pause: { dates: 1, needed: 1, left: 200000 } })
  })

  it('with no accounts chosen it is not known', async () => {
    const cli = planCli(TODAY)
    const rent = await addPlan(cli, 'Rent', RENT)

    const { stdout } = await pausing(cli, rent, '500000', 'COP')

    expect(decode(stdout)).toMatchObject({ pause: { dates: 3, needed: null, left: null } })
  })

  it.each([
    ['one with money set aside', { ...TAX }],
    ['an income', { ...SALARY }],
    ['one that happens once', { ...RENT, every: undefined, once: true as const }],
  ])('%s is refused', async (_case, flags) => {
    const { cli } = await banked()
    const plan = await addPlan(cli, 'Plan', flags)

    const run = await pausing(cli, plan, '800')

    const message = 'only a charge or an occasion that repeats, with no money set aside, can pause'
    const error = { code: 'invalid_plan', plan, message }
    expect(run).toEqual({ code: 1, stdout: '', stderr: `env: test\n${encode({ error })}\n` })
  })

  it('an ended plan or one that is not there is refused', async () => {
    const { cli } = await banked()
    const rent = await addPlan(cli, 'Rent', RENT)
    await cli.run(['plan', 'end', rent])

    const ended = await pausing(cli, rent, '800')
    const missing = await pausing(cli, 'zzzz', '800')

    expect(ended.code).toBe(1)
    expect(ended.stderr).toContain('code: ended')
    expect(missing.code).toBe(1)
    expect(missing.stderr).toContain('code: not_found')
  })

  it('it needs a price', async () => {
    const run = await planCli(TODAY).run(['plan', 'ahead', TODAY, '--pausing', 'zzzz'])

    expect(run.code).toBe(1)
    expect(run.stderr).toContain('pausing: needs a price')
  })
})

const cents = fc.integer({ min: 1, max: 9_000_000 })

const firstDay = fc.integer({ min: 0, max: 150 }).map(dayAfter)

const future = fc.record({
  day: fc.integer({ min: 0, max: 200 }).map(dayAfter),
  charge: fc.record({
    cents,
    first: firstDay,
    every: fc.integer({ min: 1, max: 4 }),
    aside: fc.boolean(),
  }),
  occasion: fc.record({ cents, first: firstDay, once: fc.boolean() }),
  income: fc.record({ cents, first: firstDay, every: fc.integer({ min: 1, max: 4 }) }),
})

function dayAfter(days: number): string {
  return Temporal.PlainDate.from(TODAY).add({ days }).toString()
}

type Due = { plan: string; kind: string; due: string; expected: number }

function eventDays(dates: Due[], day: string): string[] {
  const { months } = Temporal.PlainDate.from(TODAY).until(day, { largestUnit: 'months' })
  const firsts = Array.from({ length: months + 1 }, (_, index) =>
    Temporal.PlainDate.from(TODAY)
      .with({ day: 1 })
      .add({ months: index + 1 })
      .toString(),
  )
  const days = new Set([...dates.map(({ due }) => due), ...firsts])
  return [...days].filter((date) => date <= day).toSorted()
}

describe('quaestor plan ahead beside plan available', () => {
  it(
    'when every plan happens as expected, that day has available what was said',
    async () => {
      await fc.assert(
        fc.asyncProperty(future, async ({ day, charge, occasion, income }) => {
          const books = await openBooks(planCli(TODAY))
          const { cli } = books
          await setUsdRate(cli)
          const salary = await addCategory(cli, 'Salary', 'Income', '💼')
          const bank = await addAccount(cli, 'Main', 'COP', '900000000')
          await poolOf(cli, bank)
          const plan = ({
            cents: cost,
            first,
            aside,
          }: {
            cents: number
            first: string
            aside?: boolean
          }) => ({
            amount: amountTextOf(cost),
            currency: 'COP',
            next: first,
            ...(aside === true && { aside: true as const }),
          })
          await addPlan(cli, 'Charge', { ...plan(charge), every: String(charge.every) })
          await addPlan(cli, 'Occasion', {
            ...plan({ ...occasion, aside: true }),
            kind: 'occasion',
            ...(occasion.once ? { every: undefined, once: true } : { every: '3' }),
          })
          await addPlan(cli, 'Income', {
            ...plan(income),
            kind: 'income',
            every: String(income.every),
            notice: undefined,
          })
          await cli.run(['plan', 'aside', '--pending'])
          const said = await ahead(cli, day)

          const { stdout } = await cli.run(['plan', 'due', '--from', TODAY, '--to', day])
          const { dates } = decode(stdout) as { dates: Due[] }
          for (const today of eventDays(dates, day)) {
            const now = planCli(today, cli.dataDir)
            if (today.endsWith('-01')) await now.run(['plan', 'aside', '--pending'])
            for (const { plan: id, kind, due, expected } of dates.filter(
              (date) => date.due === today,
            )) {
              const income = kind === 'income'
              const [movement] = await recordedCodes(
                now,
                spend(books, {
                  account: bank,
                  currency: 'COP',
                  date: today,
                  amount: String(income ? expected : -expected),
                  ...(income && { category: salary }),
                }),
              )
              await markPlans(now, { settle: [{ plan: id, due, movement }] })
            }
          }

          expect(said.totals.available).toBe(await availableOn(planCli(day, cli.dataDir)))
        }),
        { numRuns: 50 },
      )
    },
    FIFTY_FUTURES_TIMEOUT_MS,
  )
})
