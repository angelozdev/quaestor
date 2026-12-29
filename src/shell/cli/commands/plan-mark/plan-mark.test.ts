import { decode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import { openBooks, spend, transfer, write } from '../../../../../tests/support/books/books.ts'
import type { Json } from '../../../../../tests/support/books/books.types.ts'
import {
  addPlan,
  markPlans,
  planCli,
  recordedCodes,
  setAsideFor,
  setUsdRate,
} from '../../../../../tests/support/plans/plans.ts'
import {
  invalidInput,
  invalidJson,
  refused,
} from '../../../../../tests/support/refusals/refusals.ts'
import { expectWrite } from '../../../../../tests/support/writes/writes.ts'

const TODAY = '2027-01-08'
const TOMORROW = '2027-01-09'
const CHRISTMAS_DAY = '2027-12-24'

const CHRISTMAS = {
  kind: 'occasion',
  amount: '600',
  every: '12',
  next: CHRISTMAS_DAY,
  aside: true,
} as const

type Marked = {
  dates: { plan: string; due: string; before: string; after: string; unusual: boolean | null }[]
  payments: { due: string; movement: string; amount: number; currency: string }[]
  asides: { plan: string; name: string; currency: string; before: number; after: number }[]
}

async function marking(today = TODAY) {
  const books = await openBooks(planCli(today))
  const { cli } = books
  await setUsdRate(cli)
  const pay = async (extra: Json = {}) => {
    const [code] = await recordedCodes(cli, spend(books, { date: TODAY, amount: '-500', ...extra }))
    return code!
  }
  const settle = async (...marks: [plan: string, due: string, movement: string][]) => {
    const settled = marks.map(([plan, due, movement]) => ({ plan, due, movement }))
    const run = await markPlans(cli, { settle: settled })
    expect(run.stderr).toBe('env: test\n')
    return decode(run.stdout) as Marked
  }
  const markOne = (plan: string, movement: string, ...flags: string[]) =>
    markPlans(cli, { settle: [{ plan, due: '2027-01-05', movement }] }, ...flags)
  return { books, cli, pay, settle, markOne }
}

async function statuses(cli: Awaited<ReturnType<typeof marking>>['cli']) {
  const { stdout } = await cli.run(['plan', 'due', '--from', '2027-01-01', '--to', '2027-02-28'])
  return (decode(stdout) as { dates: { due: string; status: string }[] }).dates.map(
    ({ due, status }) => [due, status],
  )
}

async function nextDates(cli: Awaited<ReturnType<typeof marking>>['cli']) {
  const { stdout } = await cli.run(['plan', 'list'])
  return (decode(stdout) as { plans: { next: string }[] }).plans.map(({ next }) => next)
}

async function settingAside(held = '550') {
  const marked = await marking()
  const christmas = await addPlan(marked.cli, 'Christmas', CHRISTMAS)
  await setAsideFor(marked.cli, [christmas, held])
  const present = async (amount: string, extra: Json = {}) => {
    const movement = await marked.pay({ amount, ...extra })
    return { movement, ...(await marked.settle([christmas, CHRISTMAS_DAY, movement])) }
  }
  return { ...marked, christmas, present }
}

async function held(cli: Awaited<ReturnType<typeof marking>>['cli']) {
  const { stdout } = await cli.run(['plan', 'quota'])
  return (decode(stdout) as { plans: { name: string; aside: number }[] }).plans.map(
    ({ name, aside }) => [name, aside],
  )
}

function change(plan: string, before: number, after: number, name = 'Christmas') {
  return { plan, name, currency: 'USD', before, after }
}

function refs(plan: string, ...dues: string[]) {
  return dues.map((due) => ({ plan, due }))
}

function reopenAndSettle(plan: string, movement: string) {
  return { reopen: refs(plan, '2027-01-05'), settle: [{ plan, due: '2027-01-05', movement }] }
}

describe('quaestor plan mark', () => {
  it('a skipped date is not overdue and the next one follows', async () => {
    const { cli } = await marking()
    const rent = await addPlan(cli)

    const run = await markPlans(cli, { skip: refs(rent, '2027-01-05') })

    expectWrite(run, false, {
      dates: [
        {
          plan: rent,
          name: 'Rent',
          due: '2027-01-05',
          before: 'overdue',
          after: 'skipped',
          expected: 500,
          currency: 'USD',
          unusual: null,
        },
      ],
      payments: [],
      asides: [],
    })
    expect((await statuses(cli))[0]).toEqual(['2027-01-05', 'skipped'])
    expect(await nextDates(cli)).toEqual(['2027-02-05'])
  })

  it('a skipped date takes no movement until it is reopened', async () => {
    const { cli, pay, settle, markOne } = await marking()
    const rent = await addPlan(cli)
    const movement = await pay()
    await markPlans(cli, { skip: refs(rent, '2027-01-05') })

    const refusedRun = await markOne(rent, movement)
    await markPlans(cli, { reopen: refs(rent, '2027-01-05') })
    const { dates } = await settle([rent, '2027-01-05', movement])

    expect(refusedRun).toEqual({
      code: 1,
      stdout: '',
      stderr: refused({
        code: 'skipped',
        item: 'settle[0]',
        message: `plan ${rent} skips 2027-01-05: reopen it first`,
      }),
    })
    expect(dates).toMatchObject([{ before: 'overdue', after: 'done' }])
  })

  it('reopening gives the date back as it was', async () => {
    const { cli, pay, settle } = await marking()
    const rent = await addPlan(cli)
    await settle([rent, '2027-01-05', await pay()])
    await markPlans(cli, { skip: refs(rent, '2027-02-05') })

    const run = await markPlans(cli, { reopen: refs(rent, '2027-02-05', '2027-01-05') })

    expect(decode(run.stdout)).toMatchObject({
      dates: [
        { due: '2027-01-05', before: 'done', after: 'overdue' },
        { due: '2027-02-05', before: 'skipped', after: 'pending' },
      ],
      payments: [],
    })
    expect(await nextDates(cli)).toEqual(['2027-01-05'])
  })

  it('reopen and settle in one write connect the corrected movement', async () => {
    const { cli, pay, settle } = await marking()
    const rent = await addPlan(cli)
    const wrong = await pay({ amount: '-200' })
    const right = await pay()
    await settle([rent, '2027-01-05', wrong])

    const run = await markPlans(cli, reopenAndSettle(rent, right))

    expect(decode(run.stdout)).toMatchObject({
      dates: [{ before: 'done', after: 'done', unusual: false }],
      payments: [{ movement: right }],
    })
  })

  it('a skipped date is reopened and takes its movement in one write', async () => {
    const { cli, pay } = await marking()
    const rent = await addPlan(cli)
    const movement = await pay()
    await markPlans(cli, { skip: refs(rent, '2027-01-05') })

    const run = await markPlans(cli, reopenAndSettle(rent, movement))

    expect(decode(run.stdout)).toMatchObject({ dates: [{ before: 'skipped', after: 'done' }] })
  })

  it('a date whose movement was deleted can be skipped, or reopened', async () => {
    const { cli, pay, settle } = await marking()
    const rent = await addPlan(cli)
    const january = await pay()
    const february = await pay()
    await settle([rent, '2027-01-05', january], [rent, '2027-02-05', february])
    await write(cli, { delete: [january, february] })

    const run = await markPlans(cli, {
      reopen: refs(rent, '2027-02-05'),
      skip: refs(rent, '2027-01-05'),
    })

    expect(decode(run.stdout)).toMatchObject({
      dates: [
        { due: '2027-01-05', before: 'overdue', after: 'skipped' },
        { due: '2027-02-05', before: 'pending', after: 'pending' },
      ],
    })
  })

  it('skipping a done or a skipped date is refused', async () => {
    const { cli, pay, settle } = await marking()
    const rent = await addPlan(cli)
    const movement = await pay()
    await settle([rent, '2027-01-05', movement])
    await markPlans(cli, { skip: refs(rent, '2027-02-05') })

    const run = await markPlans(cli, {
      settle: [{ plan: rent, due: '2027-03-05', movement }],
      skip: [
        ...refs(rent, '2027-01-05', '2027-02-05', '2027-03-05', '2027-04-05', '2027-04-05'),
        ...refs(rent, '2027-01-06'),
        ...refs('zzzz', '2027-01-05'),
      ],
    })

    const already = (index: number, state: string, due: string) => ({
      code: 'already_marked',
      item: `skip[${index}]`,
      message: `plan ${rent} is already ${state} on ${due}`,
    })
    expect(run.stderr).toBe(
      refused(
        already(0, 'done', '2027-01-05'),
        already(1, 'skipped', '2027-02-05'),
        already(2, 'done', '2027-03-05'),
        already(4, 'skipped', '2027-04-05'),
        { code: 'not_due', item: 'skip[5]', message: `plan ${rent} has no date on 2027-01-06` },
        { code: 'not_found', item: 'skip[6]', message: 'plan zzzz does not exist' },
      ),
    )
  })

  it('reopening an unmarked date is refused', async () => {
    const { cli } = await marking()
    const rent = await addPlan(cli)
    await markPlans(cli, { skip: refs(rent, '2027-02-05') })

    const run = await markPlans(cli, {
      reopen: [
        ...refs(rent, '2027-01-05', '2027-02-05', '2027-02-05'),
        ...refs('zzzz', '2027-01-05'),
      ],
    })

    const unmarked = (index: number, due: string) => ({
      code: 'not_marked',
      item: `reopen[${index}]`,
      message: `plan ${rent} is not marked on ${due}`,
    })
    expect(run.stderr).toBe(
      refused(unmarked(0, '2027-01-05'), unmarked(2, '2027-02-05'), {
        code: 'not_found',
        item: 'reopen[3]',
        message: 'plan zzzz does not exist',
      }),
    )
    expect((await statuses(cli))[1]).toEqual(['2027-02-05', 'skipped'])
  })

  it('the movement of a reopened date is still there', async () => {
    const { cli, pay, settle } = await marking()
    const rent = await addPlan(cli)
    const movement = await pay()
    await settle([rent, '2027-01-05', movement])
    const listed = await cli.run(['movement', 'list'])

    await markPlans(cli, { reopen: refs(rent, '2027-01-05') })

    const after = await cli.run(['movement', 'list'])
    expect(after.stdout).toContain(movement)
    expect(after).toEqual(listed)
  })

  it('a movement makes a date done', async () => {
    const { cli, pay, markOne } = await marking()
    const rent = await addPlan(cli)
    const movement = await pay()

    const run = await markOne(rent, movement)

    expectWrite(run, false, {
      dates: [
        {
          plan: rent,
          name: 'Rent',
          due: '2027-01-05',
          before: 'overdue',
          after: 'done',
          expected: 500,
          currency: 'USD',
          unusual: false,
        },
      ],
      payments: [
        { plan: rent, due: '2027-01-05', movement, date: TODAY, amount: -500, currency: 'USD' },
      ],
      asides: [],
    })
    expect(await nextDates(cli)).toEqual(['2027-02-05'])
  })

  it('paying late moves nothing', async () => {
    const { cli, pay, settle } = await marking('2027-01-11')
    const rent = await addPlan(cli)

    await settle([rent, '2027-01-05', await pay({ date: '2027-01-11' })])

    expect(await statuses(cli)).toEqual([
      ['2027-01-05', 'done'],
      ['2027-02-05', 'pending'],
    ])
  })

  it('a charge paid early is done', async () => {
    const { cli, pay, settle } = await marking()
    const rent = await addPlan(cli)

    const { dates } = await settle([rent, '2027-02-05', await pay()])

    expect(dates).toMatchObject([{ due: '2027-02-05', before: 'pending', after: 'done' }])
    expect(await nextDates(cli)).toEqual(['2027-01-05'])
  })

  it('a date takes several movements', async () => {
    const { cli, pay, settle } = await marking()
    const rent = await addPlan(cli)
    const first = await pay({ amount: '-200' })
    const second = await pay({ amount: '-300', date: '2027-01-07' })
    await settle([rent, '2027-01-05', first])

    const { dates, payments } = await settle([rent, '2027-01-05', second])

    expect(dates).toMatchObject([{ before: 'done', after: 'done', unusual: false }])
    expect(payments.map(({ movement }) => movement)).toEqual([second, first])
  })

  it('one movement pays two dates, and deleting it opens both', async () => {
    const { cli, pay, settle } = await marking()
    const rent = await addPlan(cli)
    const movement = await pay({ amount: '-1000' })
    await settle([rent, '2027-01-05', movement], [rent, '2027-02-05', movement])
    const paid = await statuses(cli)

    await write(cli, { delete: [movement] })

    expect(paid).toEqual([
      ['2027-01-05', 'done'],
      ['2027-02-05', 'done'],
    ])
    expect(await statuses(cli)).toEqual([
      ['2027-01-05', 'overdue'],
      ['2027-02-05', 'pending'],
    ])
  })

  it('a corrected movement is connected again', async () => {
    const { cli, pay, settle } = await marking()
    const rent = await addPlan(cli)
    const wrong = await pay()
    await settle([rent, '2027-01-05', wrong])
    await write(cli, { delete: [wrong] })
    const right = await pay()

    const { dates, payments } = await settle([rent, '2027-01-05', right])

    expect(dates).toMatchObject([{ before: 'overdue', after: 'done' }])
    expect(payments.map(({ movement }) => movement)).toEqual([right])
  })

  it('a transfer half pays a plan', async () => {
    const { books, cli, settle } = await marking()
    const rent = await addPlan(cli, 'Rent', { amount: '10' })
    const { stdout } = await write(cli, {
      transfers: [transfer(books, { date: TODAY }, { date: TODAY })],
    })
    const [leaving] = (decode(stdout) as { recorded: { id: string }[] }).recorded

    const { dates } = await settle([rent, '2027-01-05', leaving!.id])

    expect(dates).toMatchObject([{ after: 'done', unusual: false }])
  })

  it('a movement in another currency is shown and not converted', async () => {
    const { books, cli, pay, settle } = await marking()
    const rent = await addPlan(cli, 'Rent', { amount: '30' })
    const movement = await pay({ account: books.bank, currency: 'COP', amount: '-121000' })

    const { dates, payments } = await settle([rent, '2027-01-05', movement])

    expect(dates).toMatchObject([{ expected: 30, currency: 'USD', unusual: null }])
    expect(payments).toMatchObject([{ amount: -121000, currency: 'COP' }])
  })

  it.for([
    ['fixed', '200', false],
    ['fixed', '200.01', true],
    ['fixed', '199.99', true],
    ['varying', '250', false],
    ['varying', '250.01', true],
    ['varying', '150', false],
    ['varying', '149.99', true],
  ] as const)(
    'a fixed amount that came different is unusual, and one that varies only beyond 25%%: %s, %s paid',
    async ([amount, paid, unusual]) => {
      const { cli, pay, settle } = await marking()
      const power = await addPlan(cli, 'Power', {
        amount: '200',
        ...(amount === 'varying' && { varies: true }),
      })

      const { dates } = await settle([power, '2027-01-05', await pay({ amount: `-${paid}` })])

      expect(dates).toMatchObject([{ unusual }])
    },
  )

  it('an occasion is never unusual', async () => {
    const { cli, pay, settle } = await marking()
    const birthday = await addPlan(cli, 'Birthday: Ana', { kind: 'occasion' })

    const { dates } = await settle([birthday, '2027-01-05', await pay({ amount: '-1' })])

    expect(dates).toMatchObject([{ after: 'done', unusual: null }])
  })

  async function movedRent() {
    const { cli, pay, settle } = await marking()
    const rent = await addPlan(cli)
    const movement = await pay()
    await settle([rent, '2027-01-05', movement])
    await cli.run(['plan', 'edit', rent, '--next', '2027-02-02'])
    return { cli, pay, rent }
  }

  it('an old marked date can be reopened and settled again in one write', async () => {
    const { cli, pay, rent } = await movedRent()

    const run = await markPlans(cli, reopenAndSettle(rent, await pay()))

    expect(decode(run.stdout)).toMatchObject({
      dates: [{ due: '2027-01-05', before: 'done', after: 'done' }],
    })
  })

  it('reopening an old date drops it from the plan', async () => {
    const { cli, rent } = await movedRent()

    const run = await markPlans(cli, { reopen: refs(rent, '2027-01-05') })

    expect(decode(run.stdout)).toMatchObject({ dates: [{ before: 'done', after: null }] })
    expect((await statuses(cli))[0]).toEqual(['2027-02-02', 'pending'])
  })

  it('the second reopen of the same date in one write is not_marked', async () => {
    const { cli, rent } = await movedRent()

    const run = await markPlans(cli, { reopen: refs(rent, '2027-01-05', '2027-01-05') })

    expect(run.stderr).toBe(
      refused({
        code: 'not_marked',
        item: 'reopen[1]',
        message: `plan ${rent} is not marked on 2027-01-05`,
      }),
    )
  })

  it('a payment takes what was set aside, and the rest stays', async () => {
    const { cli, christmas, present } = await settingAside()

    const first = await present('-250')
    const second = await present('-350')

    expect(first.asides).toEqual([change(christmas, 550, 300)])
    expect(second.asides).toEqual([change(christmas, 300, 0)])
    expect(await held(cli)).toEqual([['Christmas', 0]])
  })

  it('a payment above what was set aside leaves no debt', async () => {
    const { cli, christmas, present } = await settingAside('100')

    const { asides } = await present('-250')
    await setAsideFor(planCli(TOMORROW, cli.dataDir), [christmas, '50'])

    expect(asides).toEqual([change(christmas, 100, 0)])
    expect(await held(cli)).toEqual([['Christmas', 50]])
  })

  it('a payment of two dates takes its amount once', async () => {
    const { cli, pay, settle } = await marking()
    const rent = await addPlan(cli, 'Rent', { aside: true })
    await setAsideFor(cli, [rent, '800'])
    const movement = await pay()

    const { asides } = await settle([rent, '2027-01-05', movement], [rent, '2027-02-05', movement])

    expect(asides).toEqual([change(rent, 800, 300, 'Rent')])
  })

  it('a movement shared by two plans takes no more than it cost', async () => {
    const { cli, christmas, pay, settle } = await settingAside('80')
    const birthday = await addPlan(cli, 'Birthday', CHRISTMAS)
    await setAsideFor(cli, [birthday, '80'])
    const movement = await pay({ amount: '-100' })

    const paid = await settle(
      [christmas, CHRISTMAS_DAY, movement],
      [birthday, CHRISTMAS_DAY, movement],
    )
    const reopened = await markPlans(cli, { reopen: refs(christmas, CHRISTMAS_DAY) })

    expect(paid.asides).toEqual([change(birthday, 80, 60, 'Birthday'), change(christmas, 80, 0)])
    expect((decode(reopened.stdout) as Marked).asides).toEqual([
      change(birthday, 60, 0, 'Birthday'),
      change(christmas, 0, 80),
    ])
  })

  it('a payment in another currency takes nothing', async () => {
    const { books, christmas, present } = await settingAside()

    const { asides } = await present('-121000', { account: books.bank, currency: 'COP' })

    expect(asides).toEqual([change(christmas, 550, 550)])
  })

  it('a payment recorded late takes what was set aside before it was connected', async () => {
    const { christmas, present } = await settingAside()

    const { asides } = await present('-250', { date: '2027-01-02' })

    expect(asides).toEqual([change(christmas, 550, 300)])
  })

  it('reopening gives back what a payment took', async () => {
    const { cli, christmas, present } = await settingAside()
    await present('-250')

    const run = await markPlans(cli, { reopen: refs(christmas, CHRISTMAS_DAY) })

    expect((decode(run.stdout) as Marked).asides).toEqual([change(christmas, 300, 550)])
    expect(await held(cli)).toEqual([['Christmas', 550]])
  })

  it('deleting a payment gives back what it took, beside what was set aside since', async () => {
    const { cli, christmas, present } = await settingAside()
    const { movement } = await present('-250')
    await setAsideFor(planCli(TOMORROW, cli.dataDir), [christmas, '40'])

    await write(cli, { delete: [movement] })

    expect(await held(cli)).toEqual([['Christmas', 590]])
  })

  it('a plan without aside is not in asides', async () => {
    const { cli, christmas, pay, settle } = await settingAside()
    const rent = await addPlan(cli)
    const movement = await pay()

    const { asides } = await settle(
      [rent, '2027-01-05', movement],
      [christmas, CHRISTMAS_DAY, movement],
    )

    expect(asides).toEqual([change(christmas, 550, 50)])
  })

  it('--dry-run on plan mark writes nothing', async () => {
    const { cli, pay, markOne } = await marking()
    const rent = await addPlan(cli)
    const movement = await pay()

    const run = await markOne(rent, movement, '--dry-run')

    expect(decode(run.stdout)).toMatchObject({ dryRun: true, dates: [{ after: 'done' }] })
    expect((await statuses(cli))[0]).toEqual(['2027-01-05', 'overdue'])
  })

  it('a mark with a problem writes nothing and lists every item at fault', async () => {
    const { cli, pay } = await marking()
    const rent = await addPlan(cli)
    const movement = await pay()

    const run = await markPlans(cli, {
      settle: [
        { plan: rent, due: '2027-01-05', movement },
        { plan: 'zzzz', due: '2027-01-05', movement: 'yyyy' },
        { plan: rent, due: '2027-01-06', movement },
      ],
    })

    expect(run).toEqual({
      code: 1,
      stdout: '',
      stderr: refused(
        { code: 'not_found', item: 'settle[1]', message: 'plan zzzz does not exist' },
        { code: 'not_found', item: 'settle[1]', message: 'movement yyyy does not exist' },
        {
          code: 'not_due',
          item: 'settle[2]',
          message: `plan ${rent} has no date on 2027-01-06`,
        },
      ),
    })
    expect((await statuses(cli))[0]).toEqual(['2027-01-05', 'overdue'])
  })

  it('a deleted movement is not_found', async () => {
    const { cli, pay, markOne } = await marking()
    const rent = await addPlan(cli)
    const movement = await pay()
    await write(cli, { delete: [movement] })

    const run = await markOne(rent, movement)

    expect(run.stderr).toBe(
      refused({
        code: 'not_found',
        item: 'settle[0]',
        message: `movement ${movement} does not exist`,
      }),
    )
  })

  it.for([
    ['charge', '500', {}, 'in', 'a charge'],
    ['occasion', '500', {}, 'in', 'an occasion'],
    ['income', '-500', { notice: undefined }, 'out', 'an income'],
  ] as const)(
    'money the wrong way for a plan of kind %s is wrong_direction',
    async ([kind, amount, flags, direction, named]) => {
      const { cli, pay } = await marking()
      const plan = await addPlan(cli, 'Plan', { kind, ...flags })
      const movement = await pay({ amount })

      const run = await markPlans(cli, { settle: [{ plan, due: '2027-01-05', movement }] })

      expect(run.stderr).toBe(
        refused({
          code: 'wrong_direction',
          item: 'settle[0]',
          message: `movement ${movement} is money ${direction}, and plan ${plan} is ${named}`,
        }),
      )
    },
  )

  it('the same movement twice on one date is already_marked', async () => {
    const { cli, pay, settle } = await marking()
    const rent = await addPlan(cli)
    const stored = await pay()
    const repeated = await pay()
    await settle([rent, '2027-01-05', stored])
    const mark = { plan: rent, due: '2027-01-05' }

    const run = await markPlans(cli, {
      settle: [
        { ...mark, movement: stored },
        { ...mark, movement: repeated },
        { ...mark, movement: repeated },
      ],
    })

    const already = (item: string, movement: string) => ({
      code: 'already_marked',
      item,
      message: `movement ${movement} is already on 2027-01-05 of plan ${rent}`,
    })
    expect(run.stderr).toBe(refused(already('settle[0]', stored), already('settle[2]', repeated)))
  })

  it.for([
    ['{}', {}, 'nothing to mark: give settle, skip or reopen'],
    ['an empty settle', { settle: [] }, 'nothing to mark: give settle, skip or reopen'],
    [
      'an unknown key',
      { settle: [{ plan: 'aaaa', due: '2027-01-05', movement: 'bbbb' }], extra: 1 },
      'extra: is not a field',
    ],
    [
      'a date that is not one',
      { settle: [{ plan: 'aaaa', due: '5 January', movement: 'bbbb' }] },
      'settle[0].due: must be a date like 2026-11-24',
    ],
    [
      'a missing movement',
      { settle: [{ plan: 'aaaa', due: '2027-01-05' }] },
      'settle[0].movement: is required',
    ],
  ] as const)('%s is refused', async ([, body, issue]) => {
    const run = await markPlans(planCli(TODAY), body)

    expect(run).toEqual({ code: 1, stdout: '', stderr: invalidInput(issue) })
  })

  it('stdin that is not JSON is refused', async () => {
    const run = await markPlans(planCli(TODAY), '')

    expect(run).toEqual({
      code: 1,
      stdout: '',
      stderr: invalidJson('Unexpected end of JSON input'),
    })
  })
})

describe('a plan that happens once', () => {
  const ONCE = { every: undefined, once: true } as const

  it('its date done leaves no next date', async () => {
    const { cli, pay, settle } = await marking()
    const trip = await addPlan(cli, 'Trip', ONCE)

    await settle([trip, '2027-01-05', await pay()])

    expect(await nextDates(cli)).toEqual([null])
  })

  it('its date skipped leaves no next date', async () => {
    const { cli } = await marking()
    const trip = await addPlan(cli, 'Trip', ONCE)

    await markPlans(cli, { skip: [{ plan: trip, due: '2027-01-05' }] })

    expect(await nextDates(cli)).toEqual([null])
  })

  it('its date gone by leaves no next date on an occasion', async () => {
    const { cli } = await marking()

    await addPlan(cli, 'Camera', { ...ONCE, kind: 'occasion' })

    expect(await nextDates(cli)).toEqual([null])
  })

  it('an unpaid charge that happens once is overdue', async () => {
    const { cli } = await marking()
    await addPlan(cli, 'Trip', ONCE)

    expect(await nextDates(cli)).toEqual(['2027-01-05'])
    expect(await statuses(cli)).toEqual([['2027-01-05', 'overdue']])
  })
})
