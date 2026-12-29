import { decode, encode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import { openBooks, spend, write } from '../../../../../tests/support/books/books.ts'
import {
  addPlan,
  markPlans,
  planCli,
  recordedCodes,
  setAsideFor,
  setUsdRate,
} from '../../../../../tests/support/plans/plans.ts'
import {
  alreadyExists,
  invalidInput,
  notFound,
} from '../../../../../tests/support/refusals/refusals.ts'
import { expectWrite } from '../../../../../tests/support/writes/writes.ts'

const BEFORE_RENT_IS_DUE = '2027-01-04'

const AFTER_RENT_IS_DUE = '2027-01-08'

type Plan = Record<string, unknown>

type Cli = ReturnType<typeof planCli>

function edit(cli: Cli, plan: string, ...flags: string[]) {
  return cli.run(['plan', 'edit', plan, ...flags])
}

async function edited(cli: Cli, plan: string, ...flags: string[]) {
  const run = await edit(cli, plan, ...flags)
  expect(run.stderr).toBe('env: test\n')
  return decode(run.stdout) as { before: Plan; after: Plan }
}

async function dates(cli: Cli, from: string, to: string) {
  const { stdout } = await cli.run(['plan', 'due', '--from', from, '--to', to])
  return (decode(stdout) as { dates: { due: string; status: string }[] }).dates.map(
    ({ due, status }) => [due, status],
  )
}

function failed(error: Record<string, unknown>) {
  return { code: 1, stdout: '', stderr: `env: test\n${encode({ error })}\n` }
}

async function paidPlan(today: string, name: string, flags: Record<string, string>, due: string) {
  const books = await openBooks(planCli(today))
  const { cli } = books
  const plan = await addPlan(cli, name, flags)
  const pay = async () => {
    const [movement] = await recordedCodes(cli, spend(books, { date: today, amount: '-500' }))
    return movement!
  }
  const settle = (movement: string) => markPlans(cli, { settle: [{ plan, due, movement }] })
  const movement = await pay()
  await settle(movement)
  return { cli, plan, pay, settle, movement }
}

async function listed(cli: Cli): Promise<Plan> {
  const { stdout } = await cli.run(['plan', 'list'])
  return (decode(stdout) as { plans: Plan[] }).plans[0]!
}

describe('quaestor plan edit', () => {
  it('a new amount shows the plan before and after', async () => {
    const cli = planCli(BEFORE_RENT_IS_DUE)
    const rent = await addPlan(cli)
    const added = await listed(cli)

    const run = await edit(cli, rent, '--amount', '520')

    expectWrite(run, false, { before: added, after: { ...added, amount: 520 } })
  })

  it('--dry-run on plan edit writes nothing', async () => {
    const cli = planCli(BEFORE_RENT_IS_DUE)
    const rent = await addPlan(cli)
    const added = await listed(cli)

    const dry = await edit(cli, rent, '--amount', '520', '--dry-run')

    expectWrite(dry, true, { before: added, after: { ...added, amount: 520 } })
    expect(await listed(cli)).toEqual(added)
  })

  it('name, varies and note change, and each can be undone', async () => {
    const cli = planCli(BEFORE_RENT_IS_DUE)
    const rent = await addPlan(cli)
    const added = await listed(cli)

    const done = await edited(cli, rent, '--name', 'Flat', '--varies', '--note', 'shows as SMF')
    const undone = await edited(cli, rent, '--fixed', '--note', '')

    expect(done.after).toEqual({ ...added, name: 'Flat', varies: true, note: 'shows as SMF' })
    expect(undone.after).toEqual({ ...added, name: 'Flat' })
  })

  it('a new next date moves every one after it, and what is marked stays', async () => {
    const flags = { every: '12', next: '2027-06-10' }
    const { cli, plan } = await paidPlan('2027-06-02', 'Car insurance', flags, '2027-06-10')

    const { before, after } = await edited(cli, plan, '--next', '2028-06-02')

    expect(before).toMatchObject({ next: '2028-06-10', day: 10 })
    expect(after).toMatchObject({ next: '2028-06-02', day: 2 })
    expect(await dates(cli, '2027-01-01', '2029-12-31')).toEqual([
      ['2027-06-10', 'done'],
      ['2028-06-02', 'pending'],
      ['2029-06-02', 'pending'],
    ])
  })

  it('only the frequency changes from the next date on', async () => {
    const flags = { next: '2027-01-31' }
    const { cli, plan } = await paidPlan(BEFORE_RENT_IS_DUE, 'Power', flags, '2027-01-31')

    const { after } = await edited(cli, plan, '--every', '3')

    expect(after).toMatchObject({ every: 3, day: 31, next: '2027-02-28' })
    expect(await dates(cli, '2027-01-01', '2027-08-31')).toEqual([
      ['2027-01-31', 'done'],
      ['2027-02-28', 'pending'],
      ['2027-05-31', 'pending'],
      ['2027-08-31', 'pending'],
    ])
  })

  it('a new frequency starts from the schedule, not from an open date left off it', async () => {
    const { cli, plan, movement } = await paidPlan(BEFORE_RENT_IS_DUE, 'Rent', {}, '2027-01-05')
    await edited(cli, plan, '--next', '2027-02-02')
    await write(cli, { delete: [movement] })

    await edited(cli, plan, '--every', '3')

    expect(await dates(cli, '2027-01-01', '2027-05-31')).toEqual([
      ['2027-01-05', 'pending'],
      ['2027-02-02', 'pending'],
      ['2027-05-02', 'pending'],
    ])
  })

  it('--month-end falls on the last day, and a next date alone undoes it', async () => {
    const cli = planCli(BEFORE_RENT_IS_DUE)
    const rent = await addPlan(cli)

    const end = await edited(cli, rent, '--next', '2027-02-28', '--month-end')
    const plain = await edited(cli, rent, '--next', '2027-02-28')

    expect(end.after).toMatchObject({ day: 31, next: '2027-02-28' })
    expect(plain.after).toMatchObject({ day: 28, next: '2027-02-28' })
  })

  it.for([
    ['--next', '2027-02-10'],
    ['--every', '2'],
  ])('moving a plan with an overdue date is refused: %s', async (flags) => {
    const cli = planCli(AFTER_RENT_IS_DUE)
    const rent = await addPlan(cli)

    const run = await edit(cli, rent, ...flags)

    expect(run).toEqual(
      failed({
        code: 'overdue_dates',
        plan: rent,
        dates: ['2027-01-05'],
        message: `plan ${rent} has 1 overdue date: settle or skip it first`,
      }),
    )
  })

  it('every overdue date is named', async () => {
    const cli = planCli('2027-02-08')
    const rent = await addPlan(cli)

    const run = await edit(cli, rent, '--next', '2027-03-05')

    expect(run).toEqual(
      failed({
        code: 'overdue_dates',
        plan: rent,
        dates: ['2027-01-05', '2027-02-05'],
        message: `plan ${rent} has 2 overdue dates: settle or skip them first`,
      }),
    )
  })

  it('a plan with an overdue date can still change its amount', async () => {
    const cli = planCli(AFTER_RENT_IS_DUE)
    const rent = await addPlan(cli)

    const { after } = await edited(cli, rent, '--amount', '520')

    expect(after).toMatchObject({ amount: 520, next: '2027-01-05' })
  })

  it('an occasion that went by does not block a move', async () => {
    const cli = planCli(AFTER_RENT_IS_DUE)
    const birthday = await addPlan(cli, 'Birthday: Ana', { kind: 'occasion' })

    const { after } = await edited(cli, birthday, '--next', '2027-03-05')

    expect(after).toMatchObject({ next: '2027-03-05' })
  })

  it.for(['2027-01-05', '2027-02-05'])(
    'a next date on or before the last one marked is refused: %s',
    async (next) => {
      const { cli, plan } = await paidPlan(BEFORE_RENT_IS_DUE, 'Rent', {}, '2027-02-05')

      const run = await edit(cli, plan, '--next', next)

      expect(run).toEqual(
        failed({
          code: 'marked_dates',
          plan,
          last: '2027-02-05',
          message: `plan ${plan} is marked up to 2027-02-05: its next date must be after it`,
        }),
      )
    },
  )

  it('a skipped date counts as marked', async () => {
    const cli = planCli(BEFORE_RENT_IS_DUE)
    const rent = await addPlan(cli)
    await markPlans(cli, { skip: [{ plan: rent, due: '2027-02-05' }] })

    const run = await edit(cli, rent, '--next', '2027-02-04')

    expect(run.stderr).toContain('code: marked_dates')
  })

  it('after a move, the old date whose movement is corrected can be connected again', async () => {
    const { cli, plan, pay, settle, movement } = await paidPlan(
      AFTER_RENT_IS_DUE,
      'Rent',
      {},
      '2027-01-05',
    )
    await edited(cli, plan, '--next', '2027-02-02')
    await write(cli, { delete: [movement] })

    const run = await settle(await pay())

    expect(decode(run.stdout)).toMatchObject({
      dates: [{ due: '2027-01-05', before: 'overdue', after: 'done' }],
    })
  })

  it('automatic drops the notice, and manual takes a new one', async () => {
    const cli = planCli(BEFORE_RENT_IS_DUE)
    const rent = await addPlan(cli)

    const automatic = await edited(cli, rent, '--automatic')
    const manual = await edited(cli, rent, '--manual', '--notice', '5')

    expect(automatic.after).toMatchObject({ automatic: true, notice: null })
    expect(manual.after).toMatchObject({ automatic: false, notice: 5 })
  })

  it.for([
    [
      'manual with no notice',
      { automatic: true, notice: undefined },
      ['--manual'],
      'a charge or an occasion paid by hand needs a notice',
    ],
    [
      'a notice on an automatic charge',
      { automatic: true, notice: undefined },
      ['--notice', '3'],
      'an automatic plan or an income has no notice',
    ],
    [
      'automatic with a notice',
      {},
      ['--automatic', '--notice', '3'],
      'an automatic plan or an income has no notice',
    ],
    [
      'a notice on an income',
      { kind: 'income', notice: undefined },
      ['--notice', '3'],
      'an automatic plan or an income has no notice',
    ],
    [
      'an automatic income',
      { kind: 'income', notice: undefined },
      ['--automatic'],
      'only a charge can be automatic',
    ],
    [
      'an automatic occasion',
      { kind: 'occasion' },
      ['--automatic'],
      'only a charge can be automatic',
    ],
  ] as const)('%s is invalid_plan', async ([, flags, change, message]) => {
    const cli = planCli(BEFORE_RENT_IS_DUE)
    const plan = await addPlan(cli, 'Plan', flags)

    const run = await edit(cli, plan, ...change)

    expect(run).toEqual(failed({ code: 'invalid_plan', plan, message }))
  })

  it('--aside chooses a plan and --no-aside undoes it', async () => {
    const cli = planCli(BEFORE_RENT_IS_DUE)
    const rent = await addPlan(cli, 'Rent', { aside: true })

    const undone = await edited(cli, rent, '--no-aside')
    const chosen = await edited(cli, rent, '--aside')

    expect([undone.before, undone.after, chosen.after]).toMatchObject([
      { aside: true },
      { aside: false },
      { aside: true },
    ])
  })

  it('nothing is set aside for an income', async () => {
    const cli = planCli(BEFORE_RENT_IS_DUE)
    const salary = await addPlan(cli, 'Salary', { kind: 'income', notice: undefined })

    const run = await edit(cli, salary, '--aside')

    expect(run).toEqual(
      failed({
        code: 'invalid_plan',
        plan: salary,
        message: 'nothing is set aside for an income',
      }),
    )
  })

  it('editing something else leaves aside as it was', async () => {
    const cli = planCli(BEFORE_RENT_IS_DUE)
    const rent = await addPlan(cli, 'Rent', { aside: true })

    const { after } = await edited(cli, rent, '--amount', '520')

    expect(after).toMatchObject({ amount: 520, aside: true })
  })

  it('renaming to a taken name is refused', async () => {
    const cli = planCli(BEFORE_RENT_IS_DUE)
    const rent = await addPlan(cli)
    await addPlan(cli, 'Power')

    const run = await edit(cli, rent, '--name', 'Power')

    expect(run).toEqual({ code: 1, stdout: '', stderr: alreadyExists('plan', 'Power') })
  })

  it('an unknown plan is not_found', async () => {
    const run = await edit(planCli(BEFORE_RENT_IS_DUE), 'zzzz', '--amount', '520')

    expect(run).toEqual({ code: 1, stdout: '', stderr: notFound('plan', 'zzzz') })
  })

  it.for([
    ['nothing to change', [], 'nothing to change: give at least one flag'],
    ['an amount of 0', ['--amount', '0'], 'amount: must be above 0'],
    [
      'every 121 months',
      ['--every', '121'],
      'every: must be a whole number of months from 1 to 120',
    ],
    [
      'a notice of 29 days',
      ['--notice', '29'],
      'notice: must be a whole number of days from 0 to 28',
    ],
    ['an empty name', ['--name', ' '], 'name: is required'],
    ['a next date that is not one', ['--next', 'May'], 'next: must be a date like 2026-11-24'],
    ['month-end without next', ['--month-end'], 'monthEnd: needs --next'],
    [
      'month-end with a next date before the last day',
      ['--next', '2027-02-05', '--month-end'],
      'monthEnd: needs a next date on the last day of its month',
    ],
    ['varies with fixed', ['--varies', '--fixed'], 'fixed: must not come with varies'],
    ['automatic with manual', ['--automatic', '--manual'], 'manual: must not come with automatic'],
  ] as const)('%s is refused', async ([, flags, issue]) => {
    const run = await edit(planCli(BEFORE_RENT_IS_DUE), 'zzzz', ...flags)

    expect(run).toEqual({ code: 1, stdout: '', stderr: invalidInput(issue) })
  })
})

describe('quaestor plan edit on a plan that happens once', () => {
  const ONCE = { every: undefined, once: true } as const

  it('its date moves when it is overdue, and its day follows', async () => {
    const cli = planCli(AFTER_RENT_IS_DUE)
    const trip = await addPlan(cli, 'Trip', ONCE)

    const { after } = await edited(cli, trip, '--next', '2027-02-10')

    expect(after).toMatchObject({ every: null, day: 10, next: '2027-02-10' })
    expect(await dates(cli, '2027-01-01', '2027-12-31')).toEqual([['2027-02-10', 'pending']])
  })

  it('what is connected moves with it, in the order it was connected', async () => {
    const books = await openBooks(planCli('2027-01-01'))
    const { cli } = books
    await setUsdRate(cli)
    const trip = await addPlan(cli, 'Trip', { ...ONCE, aside: true })
    const on = (day: string) => planCli(day, cli.dataDir)
    await setAsideFor(cli, [trip, '300'])
    const spent = spend(books, { date: '2027-01-02', amount: '-500' })
    const [movement] = await recordedCodes(cli, spent)
    await markPlans(on('2027-01-02'), { settle: [{ plan: trip, due: '2027-01-05', movement }] })
    await setAsideFor(on(BEFORE_RENT_IS_DUE), [trip, '50'])
    const later = on(AFTER_RENT_IS_DUE)

    await edited(later, trip, '--next', '2027-01-03')

    expect(await dates(later, '2027-01-01', '2027-12-31')).toEqual([['2027-01-03', 'done']])
    const { stdout } = await later.run(['plan', 'quota'])
    expect(decode(stdout)).toMatchObject({ plans: [{ aside: 50 }] })
  })

  it('a skipped one is reopened before it moves', async () => {
    const cli = planCli(BEFORE_RENT_IS_DUE)
    const trip = await addPlan(cli, 'Trip', ONCE)
    const date = { plan: trip, due: '2027-01-05' }
    await markPlans(cli, { skip: [date] })

    const skipped = await edit(cli, trip, '--next', '2027-02-10')
    await markPlans(cli, { reopen: [date] })
    const { after } = await edited(cli, trip, '--next', '2027-02-10')

    expect(skipped).toEqual(
      failed({
        code: 'marked_dates',
        plan: trip,
        last: '2027-01-05',
        message: `plan ${trip} is skipped on 2027-01-05: reopen it first`,
      }),
    )
    expect(after).toMatchObject({ next: '2027-02-10' })
  })

  it('a plan that happens once has no frequency', async () => {
    const cli = planCli(BEFORE_RENT_IS_DUE)
    const trip = await addPlan(cli, 'Trip', ONCE)

    const run = await edit(cli, trip, '--every', '12')

    expect(run).toEqual(
      failed({
        code: 'invalid_plan',
        plan: trip,
        message: 'a plan that happens once has no frequency',
      }),
    )
  })

  it('a plan that happens once has no month end', async () => {
    const cli = planCli(BEFORE_RENT_IS_DUE)
    const trip = await addPlan(cli, 'Trip', ONCE)

    const run = await edit(cli, trip, '--next', '2027-02-28', '--month-end')

    expect(run).toEqual(
      failed({
        code: 'invalid_plan',
        plan: trip,
        message: 'a plan that happens once has no month end',
      }),
    )
  })
})
