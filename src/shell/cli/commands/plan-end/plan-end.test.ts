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
import { notFound } from '../../../../../tests/support/refusals/refusals.ts'
import { expectWrite } from '../../../../../tests/support/writes/writes.ts'

const TWO_RENTS_LATE = '2027-02-08'

type Plan = Record<string, unknown>

type Cli = ReturnType<typeof planCli>

function end(cli: Cli, plan: string, ...flags: string[]) {
  return cli.run(['plan', 'end', plan, ...flags])
}

async function ended(cli: Cli, plan: string) {
  const run = await end(cli, plan)
  expect(run.stderr).toBe('env: test\n')
  return decode(run.stdout) as { plan: Plan; dropped: string[] }
}

async function listed(cli: Cli, ...flags: string[]): Promise<Plan[]> {
  const { stdout } = await cli.run(['plan', 'list', ...flags])
  return (decode(stdout) as { plans: Plan[] }).plans
}

async function shown(cli: Cli, ...flags: string[]) {
  const { stdout } = await cli.run(['plan', 'due', ...flags])
  return (decode(stdout) as { dates: { due: string; status: string }[] }).dates.map(
    ({ due, status }) => [due, status],
  )
}

const WHOLE_RANGE = ['--from', '2027-01-01', '--to', '2027-12-31']

async function paidRent(today = TWO_RENTS_LATE) {
  const books = await openBooks(planCli(today))
  const { cli } = books
  const plan = await addPlan(cli)
  const pay = async () => {
    const [movement] = await recordedCodes(cli, spend(books, { date: today, amount: '-500' }))
    return movement!
  }
  const settle = (movement: string, due = '2027-01-05') =>
    markPlans(cli, { settle: [{ plan, due, movement }] })
  const movement = await pay()
  await settle(movement)
  return { cli, plan, pay, settle, movement }
}

async function sharedPayment() {
  const books = await openBooks(planCli(TWO_RENTS_LATE))
  const { cli } = books
  await setUsdRate(cli)
  const ending = await addPlan(cli, 'Camera', { aside: true })
  const staying = await addPlan(cli, 'Christmas', { aside: true })
  await setAsideFor(cli, [ending, '80'], [staying, '80'])
  const pay = async () => {
    const paid = spend(books, { date: TWO_RENTS_LATE, amount: '-100' })
    const [movement] = await recordedCodes(cli, paid)
    return movement!
  }
  const settle = (client: Cli, movement: string) =>
    markPlans(client, {
      settle: [ending, staying].map((plan) => ({ plan, due: '2027-01-05', movement })),
    })
  return { cli, ending, pay, settle }
}

async function held(cli: Cli) {
  const { stdout } = await cli.run(['plan', 'quota'])
  return (decode(stdout) as { plans: Plan[] }).plans.map(({ name, aside }) => [name, aside])
}

function failed(error: Record<string, unknown>) {
  return { code: 1, stdout: '', stderr: `env: test\n${encode({ error })}\n` }
}

describe('quaestor plan end', () => {
  it('ending a plan drops its overdue dates and shows them', async () => {
    const cli = planCli(TWO_RENTS_LATE)
    const rent = await addPlan(cli)
    const [added] = await listed(cli)

    const run = await end(cli, rent)

    expectWrite(run, false, {
      plan: { ...added, next: null, ended: true },
      dropped: ['2027-01-05', '2027-02-05'],
      freed: 0,
    })
    expect(await shown(cli, ...WHOLE_RANGE)).toEqual([])
  })

  it('ending a plan frees what it held', async () => {
    const cli = planCli(TWO_RENTS_LATE)
    const rent = await addPlan(cli, 'Rent', { aside: true })
    await setAsideFor(cli, [rent, '20'])

    const run = await end(cli, rent)

    expect(decode(run.stdout)).toMatchObject({ freed: 20 })
  })

  it('a payment connected after a plan ended takes nothing from it', async () => {
    const { cli, ending, pay, settle } = await sharedPayment()
    const wrong = await pay()
    await markPlans(cli, { settle: [{ plan: ending, due: '2027-01-05', movement: wrong }] })
    await write(cli, { delete: [wrong] })
    await ended(planCli('2027-02-09', cli.dataDir), ending)

    await settle(planCli('2027-02-10', cli.dataDir), await pay())

    expect(await held(cli)).toEqual([['Christmas', 0]])
  })

  it('a payment shared before a plan ended stays split after it', async () => {
    const { cli, ending, pay, settle } = await sharedPayment()
    await settle(cli, await pay())

    await ended(planCli('2027-02-09', cli.dataDir), ending)

    expect(await held(cli)).toEqual([['Christmas', 60]])
  })

  it('an ended plan is only in plan list --all, last, and has no next date', async () => {
    const cli = planCli(TWO_RENTS_LATE)
    const water = await addPlan(cli, 'Water')
    const gas = await addPlan(cli, 'Gas')
    await addPlan(cli, 'Rent', { next: '2027-03-05' })
    await ended(cli, water)
    await ended(cli, gas)

    expect((await listed(cli)).map(({ name }) => name)).toEqual(['Rent'])
    expect(
      (await listed(cli, '--all')).map(({ name, next, ended }) => [name, next, ended]),
    ).toEqual([
      ['Rent', '2027-03-05', false],
      ['Gas', null, true],
      ['Water', null, true],
    ])
  })

  it('what was done stays done, and what was not marked is dropped', async () => {
    const { cli, plan } = await paidRent()

    const { dropped } = await ended(cli, plan)

    expect(dropped).toEqual(['2027-02-05'])
    expect(await shown(cli, ...WHOLE_RANGE)).toEqual([['2027-01-05', 'done']])
  })

  it('an ended plan whose movement is corrected can be connected again', async () => {
    const { cli, plan, pay, settle, movement } = await paidRent('2027-01-08')
    await ended(cli, plan)
    await write(cli, { delete: [movement] })

    expect(await shown(cli, '--overdue')).toEqual([['2027-01-05', 'overdue']])
    expect((await listed(cli, '--all'))[0]).toMatchObject({ next: null })
    expect((await settle(await pay())).code).toBe(0)
    expect(await shown(cli, ...WHOLE_RANGE)).toEqual([['2027-01-05', 'done']])
  })

  it('a date marked before the end is not dropped, though it is overdue again', async () => {
    const { cli, plan, movement } = await paidRent('2027-01-08')
    await write(cli, { delete: [movement] })

    const { dropped } = await ended(cli, plan)

    expect(dropped).toEqual([])
    expect(await shown(cli, '--overdue')).toEqual([['2027-01-05', 'overdue']])
  })

  it('an unmarked date of an ended plan can be neither settled nor skipped', async () => {
    const { cli, plan, pay } = await paidRent()
    await ended(cli, plan)
    const movement = await pay()

    const run = await markPlans(cli, {
      settle: [{ plan, due: '2027-02-05', movement }],
      skip: [{ plan, due: '2027-03-05' }],
    })

    expect(run.stderr).toContain(`not_due,"settle[0]",plan ${plan} has no date on 2027-02-05`)
    expect(run.stderr).toContain(`not_due,"skip[0]",plan ${plan} has no date on 2027-03-05`)
  })

  it('the name of an ended plan can be taken', async () => {
    const cli = planCli(TWO_RENTS_LATE)
    await ended(cli, await addPlan(cli))

    await addPlan(cli)

    expect((await listed(cli, '--all')).map(({ name, ended }) => [name, ended])).toEqual([
      ['Rent', false],
      ['Rent', true],
    ])
  })

  it.for([
    ['edited', ['edit', '--amount', '520']],
    ['ended again', ['end']],
  ] as const)('an ended plan cannot be %s', async ([, [command, ...flags]]) => {
    const cli = planCli(TWO_RENTS_LATE)
    const rent = await addPlan(cli)
    await ended(cli, rent)

    const run = await cli.run(['plan', command, rent, ...flags])

    expect(run).toEqual(
      failed({ code: 'ended', kind: 'plan', value: rent, message: `plan ${rent} has ended` }),
    )
  })

  it('an unknown plan is not_found', async () => {
    const run = await end(planCli(TWO_RENTS_LATE), 'zzzz')

    expect(run).toEqual({ code: 1, stdout: '', stderr: notFound('plan', 'zzzz') })
  })

  it('--dry-run on plan end writes nothing', async () => {
    const cli = planCli(TWO_RENTS_LATE)
    const rent = await addPlan(cli)
    const [added] = await listed(cli)

    const run = await end(cli, rent, '--dry-run')

    expectWrite(run, true, {
      plan: { ...added, next: null, ended: true },
      dropped: ['2027-01-05', '2027-02-05'],
      freed: 0,
    })
    expect(await listed(cli)).toEqual([added])
  })
})
