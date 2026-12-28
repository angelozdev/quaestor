import { decode, encode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import { openBooks, spend } from '../../../../../tests/support/books/books.ts'
import { ledgerCli } from '../../../../../tests/support/ledger/ledger.ts'
import type { LedgerCli } from '../../../../../tests/support/ledger/ledger.types.ts'
import {
  addPlan,
  markPlans,
  planCli,
  recordedCodes,
} from '../../../../../tests/support/plans/plans.ts'
import { invalidInput } from '../../../../../tests/support/refusals/refusals.ts'

const TODAY = '2027-01-08'

async function due(cli: LedgerCli, ...flags: string[]) {
  const { stdout } = await cli.run(['plan', 'due', ...flags])
  return decode(stdout) as { today: string; dates: { name: string; due: string; status: string }[] }
}

async function datesOf(cli: LedgerCli, ...flags: string[]) {
  const { dates } = await due(cli, ...flags)
  return dates.map(({ name, due: date, status }) => [name, date, status])
}

describe('quaestor plan due', () => {
  it('plan due shows what is overdue and the next 30 days', async () => {
    const cli = planCli(TODAY)
    const rent = await addPlan(cli, 'Rent', { every: '12', next: '2027-01-05' })
    await addPlan(cli, 'Power', { every: '12', next: '2027-02-07' })
    await addPlan(cli, 'Water', { every: '12', next: '2027-02-08' })

    const run = await cli.run(['plan', 'due'])

    expect(run.code).toBe(0)
    expect(decode(run.stdout)).toMatchObject({
      today: TODAY,
      dates: [
        {
          plan: rent,
          kind: 'charge',
          name: 'Rent',
          due: '2027-01-05',
          status: 'overdue',
          automatic: false,
          varies: false,
          expected: 500,
          currency: 'USD',
          unusual: null,
        },
        { name: 'Power', due: '2027-02-07', status: 'pending' },
      ],
      payments: [],
    })
  })

  it('dates of the same day are listed by name', async () => {
    const cli = planCli(TODAY)
    await addPlan(cli, 'Water', { next: '2027-01-10' })
    await addPlan(cli, 'Power', { next: '2027-01-10' })

    expect(await datesOf(cli)).toEqual([
      ['Power', '2027-01-10', 'pending'],
      ['Water', '2027-01-10', 'pending'],
    ])
  })

  it('a charge due today is pending and overdue tomorrow', async () => {
    const cli = planCli('2027-01-05')
    await addPlan(cli, 'Rent', { every: '12' })

    const onTheDay = await datesOf(cli)
    const dayAfter = await datesOf(planCli('2027-01-06', cli.dataDir))

    expect(onTheDay).toEqual([['Rent', '2027-01-05', 'pending']])
    expect(dayAfter).toEqual([['Rent', '2027-01-05', 'overdue']])
  })

  it('at 23:30 local the day has not changed', async () => {
    const cli = ledgerCli({ clock: () => new Date(2027, 0, 5, 23, 30) })
    await addPlan(cli, 'Rent', { every: '12' })

    const { today, dates } = await due(cli)

    expect(today).toBe('2027-01-05')
    expect(dates).toMatchObject([{ status: 'pending' }])
  })

  it('every missed month is overdue, not only the last', async () => {
    const cli = planCli(TODAY)
    await addPlan(cli, 'Rent', { next: '2026-11-05' })

    expect(await datesOf(cli, '--overdue')).toEqual([
      ['Rent', '2026-11-05', 'overdue'],
      ['Rent', '2026-12-05', 'overdue'],
      ['Rent', '2027-01-05', 'overdue'],
    ])
  })

  it('an income not seen is overdue', async () => {
    const cli = planCli(TODAY)
    await addPlan(cli, 'Salary', {
      kind: 'income',
      every: '12',
      next: '2027-01-01',
      notice: undefined,
    })

    expect(await datesOf(cli)).toEqual([['Salary', '2027-01-01', 'overdue']])
  })

  it('an occasion is never overdue, and passed only in a range', async () => {
    const cli = planCli(TODAY)
    await addPlan(cli, 'Birthday: Ana', { kind: 'occasion', every: '12', next: '2027-01-02' })

    const byDefault = await datesOf(cli)
    const overdue = await datesOf(cli, '--overdue')
    const ranged = await datesOf(cli, '--from', '2027-01-01', '--to', '2027-01-31')

    expect(byDefault).toEqual([])
    expect(overdue).toEqual([])
    expect(ranged).toEqual([['Birthday: Ana', '2027-01-02', 'passed']])
  })

  it('--overdue shows only the overdue ones', async () => {
    const cli = planCli(TODAY)
    await addPlan(cli)

    expect(await datesOf(cli, '--overdue')).toEqual([['Rent', '2027-01-05', 'overdue']])
  })

  it('--from and --to show every date in the range', async () => {
    const cli = planCli(TODAY)
    await addPlan(cli)

    expect(await datesOf(cli, '--from', '2027-01-05', '--to', '2027-03-05')).toEqual([
      ['Rent', '2027-01-05', 'overdue'],
      ['Rent', '2027-02-05', 'pending'],
      ['Rent', '2027-03-05', 'pending'],
    ])
  })

  it('a done date is listed with what paid it', async () => {
    const books = await openBooks(planCli(TODAY))
    const rent = await addPlan(books.cli, 'Rent', { every: '12' })
    const [movement] = await recordedCodes(
      books.cli,
      spend(books, { date: '2027-01-07', amount: '-520' }),
    )
    await markPlans(books.cli, { settle: [{ plan: rent, due: '2027-01-05', movement }] })

    const run = await books.cli.run(['plan', 'due', '--from', '2027-01-01', '--to', '2027-01-31'])

    const date = {
      plan: rent,
      kind: 'charge',
      name: 'Rent',
      due: '2027-01-05',
      status: 'done',
      automatic: false,
      varies: false,
      expected: 500,
      currency: 'USD',
      unusual: true,
    }
    const payment = {
      plan: rent,
      due: '2027-01-05',
      movement,
      date: '2027-01-07',
      amount: -520,
      currency: 'USD',
    }
    expect(run.stdout).toBe(`${encode({ today: TODAY, dates: [date], payments: [payment] })}\n`)
  })

  it('nothing to show is two empty lists', async () => {
    const run = await planCli(TODAY).run(['plan', 'due'])

    expect(run.stdout).toBe(`today: ${TODAY}\ndates: []\npayments: []\n`)
  })

  it.for([
    ['--from without --to', ['--from', '2027-01-01'], 'to: is required'],
    ['--to without --from', ['--to', '2027-01-31'], 'from: is required'],
    [
      '--overdue with a range',
      ['--overdue', '--from', '2027-01-01', '--to', '2027-01-31'],
      'overdue: must not come with from or to',
    ],
    [
      '--to before --from',
      ['--from', '2027-02-01', '--to', '2027-01-31'],
      'to: must not be before from',
    ],
  ] as const)('%s is refused', async ([, flags, issue]) => {
    const run = await planCli(TODAY).run(['plan', 'due', ...flags])

    expect(run).toEqual({ code: 1, stdout: '', stderr: invalidInput(issue) })
  })
})
