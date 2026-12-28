import { decode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import { openBooks, spend, transfer, write } from '../../../../../tests/support/books/books.ts'
import type { Json } from '../../../../../tests/support/books/books.types.ts'
import {
  addPlan,
  markPlans,
  planCli,
  recordedCodes,
} from '../../../../../tests/support/plans/plans.ts'
import {
  invalidInput,
  invalidJson,
  refused,
} from '../../../../../tests/support/refusals/refusals.ts'
import { expectWrite } from '../../../../../tests/support/writes/writes.ts'

const TODAY = '2027-01-08'

type Marked = {
  dates: { plan: string; due: string; before: string; after: string; unusual: boolean | null }[]
  payments: { due: string; movement: string; amount: number; currency: string }[]
}

async function marking(today = TODAY) {
  const books = await openBooks(planCli(today))
  const { cli } = books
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

describe('quaestor plan mark', () => {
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
