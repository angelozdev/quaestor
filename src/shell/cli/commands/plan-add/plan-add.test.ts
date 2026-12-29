import { decode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import { planArgv, planCli } from '../../../../../tests/support/plans/plans.ts'
import { alreadyExists, invalidInput } from '../../../../../tests/support/refusals/refusals.ts'
import { expectWrite } from '../../../../../tests/support/writes/writes.ts'

const TODAY = '2027-01-04'

const RENT = {
  id: '0000',
  kind: 'charge',
  name: 'Rent',
  amount: 500,
  currency: 'USD',
  varies: false,
  automatic: false,
  aside: false,
  every: 1,
  day: 5,
  next: '2027-01-05',
  notice: 3,
  note: null,
  ended: false,
}

const NOTICE_RANGE = 'notice: must be a whole number of days from 0 to 28'
const NOTICE_REFUSED = 'notice: is only for a charge or an occasion paid by hand'
const EVERY_RANGE = 'every: must be a whole number of months from 1 to 120'
const AUTOMATIC_REFUSED = 'automatic: is only for a charge'

describe('quaestor plan add', () => {
  it('plan add creates a charge', async () => {
    const run = await planCli(TODAY).run(planArgv())

    expectWrite(run, false, { plan: RENT })
  })

  it('plan add --once creates a plan with one date', async () => {
    const run = await planCli('2027-01-08').run(
      planArgv('Camera', {
        kind: 'occasion',
        amount: '300',
        every: undefined,
        once: true,
        next: '2027-03-20',
        notice: '14',
        varies: true,
        aside: true,
      }),
    )

    expectWrite(run, false, {
      plan: {
        ...RENT,
        kind: 'occasion',
        name: 'Camera',
        amount: 300,
        varies: true,
        aside: true,
        every: null,
        day: 20,
        next: '2027-03-20',
        notice: 14,
      },
    })
  })

  it('--dry-run on plan add writes nothing', async () => {
    const cli = planCli(TODAY)

    const dry = await cli.run(planArgv('Rent', { 'dry-run': true }))
    const second = await cli.run(planArgv())

    expectWrite(dry, true, { plan: RENT })
    expectWrite(second, false, { plan: RENT })
  })

  it('a plan with a taken name is refused', async () => {
    const cli = planCli(TODAY)
    await cli.run(planArgv())

    const second = await cli.run(planArgv())

    expect(second).toEqual({ code: 1, stdout: '', stderr: alreadyExists('plan', 'Rent') })
  })

  it('an occasion, an income and an automatic charge are plans', async () => {
    const cli = planCli(TODAY)

    const occasion = await cli.run(planArgv('Birthday: Ana', { kind: 'occasion', every: '12' }))
    const income = await cli.run(planArgv('Salary', { kind: 'income', notice: undefined }))
    const automatic = await cli.run(
      planArgv('Gym', { automatic: true, varies: true, note: 'shows as SMF', notice: undefined }),
    )

    expect([occasion, income, automatic].map(({ stdout }) => decode(stdout))).toMatchObject([
      { plan: { kind: 'occasion', every: 12, notice: 3 } },
      { plan: { kind: 'income', automatic: false, notice: null } },
      { plan: { automatic: true, varies: true, note: 'shows as SMF', notice: null } },
    ])
  })

  it('nothing is set aside for an income', async () => {
    const run = await planCli(TODAY).run(
      planArgv('Salary', { kind: 'income', notice: undefined, aside: true }),
    )

    expect(run).toEqual({
      code: 1,
      stdout: '',
      stderr: invalidInput('aside: is only for a charge or an occasion'),
    })
  })

  it('a month-end plan falls on the last day of every month', async () => {
    const run = await planCli(TODAY).run(
      planArgv('Rent', { next: '2027-02-28', 'month-end': true }),
    )

    expect(decode(run.stdout)).toMatchObject({ plan: { day: 31, next: '2027-02-28' } })
  })

  it('every goes up to 120 months, and notice from 0 to 28 days', async () => {
    const cli = planCli(TODAY)

    const none = await cli.run(planArgv('Rent', { every: '120', notice: '0' }))
    const most = await cli.run(planArgv('Power', { notice: '28' }))

    expect(decode(none.stdout)).toMatchObject({ plan: { every: 120, notice: 0 } })
    expect(decode(most.stdout)).toMatchObject({ plan: { notice: 28 } })
  })

  it.for([
    ['an amount of 0', { amount: '0' }, 'amount: must be above 0'],
    ['a negative amount', { amount: '-5' }, 'amount: must be above 0'],
    ['every 0 months', { every: '0' }, EVERY_RANGE],
    ['every 1.5 months', { every: '1.5' }, EVERY_RANGE],
    ['every 121 months', { every: '121' }, EVERY_RANGE],
    ['a notice of 29 days', { notice: '29' }, NOTICE_RANGE],
    ['a notice of -1 days', { notice: '-1' }, NOTICE_RANGE],
    ['a charge paid by hand with no notice', { notice: undefined }, 'notice: is required'],
    ['an occasion with no notice', { kind: 'occasion', notice: undefined }, 'notice: is required'],
    ['a notice on an income', { kind: 'income' }, NOTICE_REFUSED],
    ['a notice on an automatic charge', { automatic: true }, NOTICE_REFUSED],
    [
      'an automatic income',
      { kind: 'income', automatic: true, notice: undefined },
      AUTOMATIC_REFUSED,
    ],
    ['an automatic occasion', { kind: 'occasion', automatic: true }, AUTOMATIC_REFUSED],
    [
      'month-end with a next date before the last day',
      { 'month-end': true },
      'monthEnd: needs a next date on the last day of its month',
    ],
    ['neither --every nor --once', { every: undefined }, 'every: is required'],
    ['--once with --every', { once: true }, 'once: must not come with every'],
    [
      '--once with --month-end',
      { every: undefined, once: true, 'month-end': true },
      'monthEnd: must not come with once',
    ],
  ] as const)('%s is refused', async ([, flags, issue]) => {
    const run = await planCli(TODAY).run(planArgv('Rent', flags))

    expect(run).toEqual({ code: 1, stdout: '', stderr: invalidInput(issue) })
  })
})
