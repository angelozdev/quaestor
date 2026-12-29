import { decode, encode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import {
  addAccount,
  addTitle,
  openBooks,
  spend,
  trade,
  write,
} from '../../../../../tests/support/books/books.ts'
import {
  addPlan,
  markPlans,
  planCli,
  poolOf,
  ratedPlanCli,
  recordedCodes,
  setAsideFor,
  setUsdRate,
} from '../../../../../tests/support/plans/plans.ts'

const TODAY = '2027-01-08'

const INSURANCE = { amount: '1200', every: '12', next: '2027-06-10', aside: true } as const

type Cli = ReturnType<typeof planCli>

async function quota(cli: Cli) {
  const { code, stdout, stderr } = await cli.run(['plan', 'quota'])
  expect({ code, stderr }).toEqual({ code: 0, stderr: 'env: test\n' })
  return decode(stdout) as { today: string; plans: Record<string, unknown>[] }
}

const CAMERA = {
  kind: 'occasion',
  amount: '300',
  every: '12',
  next: '2027-03-20',
  aside: true,
} as const

async function comparedWith(bankOpening = '900000') {
  const cli = await ratedPlanCli(TODAY)
  const insurance = await addPlan(cli, 'Car insurance', INSURANCE)
  await setAsideFor(cli, [insurance, '200'])
  const bank = await addAccount(cli, 'Bank', 'COP', bankOpening)
  return { cli, insurance, bank }
}

describe('quaestor plan quota', () => {
  it('a plan with aside shows its quota', async () => {
    const cli = await ratedPlanCli(TODAY)
    const insurance = await addPlan(cli, 'Car insurance', INSURANCE)

    const { today, plans } = await quota(cli)

    expect(today).toBe(TODAY)
    expect(plans).toEqual([
      {
        plan: insurance,
        name: 'Car insurance',
        due: '2027-06-10',
        expected: 1200,
        currency: 'USD',
        aside: 0,
        missing: 1200,
        months: 6,
        quota: 200,
        pending: 200,
      },
    ])
  })

  it('a plan without aside and an ended one are not in the quota', async () => {
    const cli = await ratedPlanCli(TODAY)
    await addPlan(cli, 'Power')
    const ended = await addPlan(cli, 'Car insurance', INSURANCE)
    await cli.run(['plan', 'end', ended])

    expect((await quota(cli)).plans).toEqual([])
  })

  it('the quota goes by due date, then by name', async () => {
    const cli = await ratedPlanCli(TODAY)
    await addPlan(cli, 'Car insurance', INSURANCE)
    await addPlan(cli, 'Water', { aside: true, next: '2027-02-05' })
    await addPlan(cli, 'Gym', { aside: true, next: '2027-02-05' })

    const { plans } = await quota(cli)

    expect(plans.map(({ name }) => name)).toEqual(['Gym', 'Water', 'Car insurance'])
  })

  it('an overdue date asks for all that is missing', async () => {
    const cli = await ratedPlanCli(TODAY)
    await addPlan(cli, 'Rent', { aside: true })

    expect((await quota(cli)).plans).toMatchObject([
      { due: '2027-01-05', missing: 500, months: 1, quota: 500, pending: 500 },
    ])
  })

  it('a monthly plan can have aside', async () => {
    const cli = await ratedPlanCli(TODAY)
    await addPlan(cli, 'Rent', { aside: true, next: '2027-02-05' })

    expect((await quota(cli)).plans).toMatchObject([
      { due: '2027-02-05', months: 2, quota: 250, pending: 250 },
    ])
  })

  it('a new amount or a new date changes the quota by itself', async () => {
    const cli = await ratedPlanCli(TODAY)
    const insurance = await addPlan(cli, 'Car insurance', INSURANCE)

    await cli.run(['plan', 'edit', insurance, '--amount', '1500'])
    const dearer = await quota(cli)
    await cli.run(['plan', 'edit', insurance, '--next', '2027-03-10'])
    const sooner = await quota(cli)

    expect([dearer.plans, sooner.plans]).toMatchObject([
      [{ months: 6, quota: 250 }],
      [{ months: 3, quota: 500 }],
    ])
  })

  it('free is what the accounts hold less what is set aside', async () => {
    const { cli, insurance, bank } = await comparedWith()
    const camera = await addPlan(cli, 'Camera', CAMERA)
    const card = await addAccount(cli, 'Card', 'USD', '-20')
    await poolOf(cli, bank, card)

    const run = await cli.run(['plan', 'quota'])

    const expected = {
      today: TODAY,
      plans: [
        {
          plan: camera,
          name: 'Camera',
          due: '2027-03-20',
          expected: 300,
          currency: 'USD',
          aside: 0,
          missing: 300,
          months: 3,
          quota: 100,
          pending: 100,
        },
        {
          plan: insurance,
          name: 'Car insurance',
          due: '2027-06-10',
          expected: 1200,
          currency: 'USD',
          aside: 200,
          missing: 1000,
          months: 6,
          quota: 200,
          pending: 0,
        },
      ],
      accounts: [
        { account: bank, name: 'Bank', currency: 'COP', balance: 900000 },
        { account: card, name: 'Card', currency: 'USD', balance: -20 },
      ],
      rates: [{ currency: 'USD', rate: 4000 }],
      totals: { currency: 'COP', accounts: 820000, aside: 800000, free: 20000 },
    }
    expect(run).toEqual({ code: 0, stdout: `${encode(expected)}\n`, stderr: 'env: test\n' })
  })

  it('a card that owes subtracts', async () => {
    const { cli, bank } = await comparedWith()
    const card = await addAccount(cli, 'Card', 'USD', '-20.01')
    await poolOf(cli, bank, card)

    expect(await quota(cli)).toMatchObject({ totals: { accounts: 819960, free: 19960 } })
  })

  it('free is negative when more is set aside than there is', async () => {
    const { cli, bank } = await comparedWith('100000.50')
    await poolOf(cli, bank)

    expect(await quota(cli)).toMatchObject({ totals: { accounts: 100000.5, free: -699999.5 } })
  })

  it('a new account is not in the list', async () => {
    const { cli, bank } = await comparedWith()
    await poolOf(cli, bank)

    await addAccount(cli, 'Savings', 'COP', '500000')

    expect(await quota(cli)).toMatchObject({
      accounts: [{ account: bank }],
      totals: { accounts: 900000 },
    })
  })

  it('the titles of an account do not count', async () => {
    const cli = await ratedPlanCli(TODAY)
    const wallet = await addAccount(cli, 'Wallet', 'USD', '1000')
    await addTitle(cli)
    await write(cli, { movements: [trade({ wallet, food: '' })] })
    await poolOf(cli, wallet)

    expect(await quota(cli)).toMatchObject({
      accounts: [{ account: wallet, balance: 400 }],
      totals: { accounts: 1600000, free: 1600000 },
    })
  })

  it('with no accounts chosen there is no free', async () => {
    const { cli } = await comparedWith()

    expect(await quota(cli)).toMatchObject({
      accounts: [],
      rates: [{ currency: 'USD', rate: 4000 }],
      totals: { currency: 'COP', accounts: null, aside: 800000, free: null },
    })
  })

  it.for([
    ['of a plan', []],
    ['of an account', ['EUR']],
  ] as const)('a currency %s with no rate is refused', async ([, currencies]) => {
    const cli = planCli(TODAY)
    await addPlan(cli, 'Car insurance', INSURANCE)
    for (const currency of currencies)
      await poolOf(cli, await addAccount(cli, 'Euros', currency, '5'))

    const run = await cli.run(['plan', 'quota'])

    const missing = [...currencies, 'USD']
    const message = `no rate for ${missing.join(', ')}; set one with quaestor rate set`
    const error = { code: 'missing_rate', currencies: missing, message }
    expect(run).toEqual({ code: 1, stdout: '', stderr: `env: test\n${encode({ error })}\n` })
  })
})

const TRIP = {
  kind: 'occasion',
  amount: '300',
  every: undefined,
  once: true,
  next: '2027-03-20',
  aside: true,
} as const

const CHRISTMAS = {
  kind: 'occasion',
  amount: '120',
  every: '12',
  next: '2027-12-24',
  aside: true,
} as const

async function buying(today = TODAY) {
  const books = await openBooks(planCli(today))
  const { cli } = books
  await setUsdRate(cli)
  const on = (day: string) => planCli(day, cli.dataDir)
  const buy = async (day: string, plan: string, due: string, amount: string, extra = {}) => {
    const spent = spend(books, { date: day, amount: `-${amount}`, ...extra })
    const [movement] = await recordedCodes(cli, spent)
    await markPlans(on(day), { settle: [{ plan, due, movement }] })
  }
  return { books, cli, on, buy }
}

describe('quaestor plan quota on what is bought', () => {
  it('a plan paid in parts asks for the rest', async () => {
    const { cli, on, buy } = await buying()
    const trip = await addPlan(cli, 'Trip', TRIP)
    await buy(TODAY, trip, '2027-03-20', '100')
    await setAsideFor(on('2027-01-09'), [trip, '50'])

    expect((await quota(on('2027-01-10'))).plans).toMatchObject([
      { expected: 300, aside: 50, missing: 150, months: 3, quota: 66.67, pending: 16.67 },
    ])
  })

  it('a payment in another currency than the plan counts as nothing paid', async () => {
    const { books, cli, buy } = await buying()
    const trip = await addPlan(cli, 'Trip', TRIP)

    await buy(TODAY, trip, '2027-03-20', '40000', { account: books.bank, currency: 'COP' })

    expect((await quota(cli)).plans).toMatchObject([{ missing: 300 }])
  })

  it('one that went by still asks for what is missing', async () => {
    const { cli, on } = await buying()
    await addPlan(cli, 'Trip', TRIP)

    expect((await quota(on('2027-04-02'))).plans).toMatchObject([
      { due: '2027-03-20', missing: 300, months: 1, quota: 300, pending: 300 },
    ])
  })

  it('a skipped one asks for nothing, and goes last', async () => {
    const { cli } = await buying()
    const trip = await addPlan(cli, 'Camera', TRIP)
    await addPlan(cli, 'Car insurance', INSURANCE)
    await markPlans(cli, { skip: [{ plan: trip, due: '2027-03-20' }] })

    const { plans } = await quota(cli)

    expect(plans.map(({ name }) => name)).toEqual(['Car insurance', 'Camera'])
    expect(plans[1]).toEqual({
      plan: trip,
      name: 'Camera',
      due: null,
      expected: 300,
      currency: 'USD',
      aside: 0,
      missing: null,
      months: null,
      quota: null,
      pending: null,
    })
  })

  it('one bought for less asks for nothing after it ends', async () => {
    const { cli, on, buy } = await buying()
    const camera = await addPlan(cli, 'Camera', TRIP)
    await setAsideFor(cli, [camera, '300'])
    await buy('2027-01-09', camera, '2027-03-20', '280')
    await on('2027-01-10').run(['plan', 'end', camera])

    expect(await quota(on('2027-01-11'))).toMatchObject({ plans: [], totals: { aside: 0 } })
  })

  it('an occasion bought in parts asks for the rest until its day', async () => {
    const { cli, on, buy } = await buying()
    const christmas = await addPlan(cli, 'Christmas', CHRISTMAS)
    await setAsideFor(on('2027-10-01'), [christmas, '90'])
    await buy('2027-11-05', christmas, '2027-12-24', '20')

    const november = await quota(on('2027-11-05'))
    const theDay = await quota(on('2027-12-24'))
    const after = await quota(on('2027-12-25'))

    expect(november.plans).toMatchObject([
      { due: '2027-12-24', expected: 120, aside: 70, missing: 30, months: 2, quota: 15 },
    ])
    expect(theDay.plans).toMatchObject([{ due: '2027-12-24', missing: 30, months: 1 }])
    expect(after.plans).toMatchObject([{ due: '2028-12-24', missing: 50, months: 13 }])
  })

  it('a charge closes with its first payment', async () => {
    const { cli, buy } = await buying()
    const rent = await addPlan(cli, 'Rent', { aside: true })

    await buy(TODAY, rent, '2027-01-05', '100')

    expect((await quota(cli)).plans).toMatchObject([{ due: '2027-02-05', missing: 500 }])
  })

  it('a payment of this month is not money set aside this month', async () => {
    const { cli, buy } = await buying('2027-11-05')
    const christmas = await addPlan(cli, 'Christmas', CHRISTMAS)

    await buy('2027-11-05', christmas, '2027-12-24', '20')

    expect((await quota(cli)).plans).toMatchObject([{ missing: 100, quota: 50, pending: 50 }])
  })

  it('with no plan to set aside for and no accounts chosen the totals are empty', async () => {
    const run = await planCli(TODAY).run(['plan', 'quota'])

    const expected = {
      today: TODAY,
      plans: [],
      accounts: [],
      rates: [],
      totals: { currency: 'COP', accounts: null, aside: 0, free: null },
    }
    expect(run).toEqual({ code: 0, stdout: `${encode(expected)}\n`, stderr: 'env: test\n' })
  })
})
