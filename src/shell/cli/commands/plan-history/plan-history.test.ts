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
  setAsideFor,
} from '../../../../../tests/support/plans/plans.ts'
import { notFound } from '../../../../../tests/support/refusals/refusals.ts'

const TODAY = '2027-11-01'

const CHRISTMAS = {
  kind: 'occasion',
  amount: '600',
  every: '12',
  next: '2027-12-24',
  aside: true,
} as const

async function christmas() {
  const books = await openBooks(planCli(TODAY))
  const plan = await addPlan(books.cli, 'Christmas', CHRISTMAS)
  const on = (day: string) => planCli(day, books.cli.dataDir)
  const pay = async (day: string, extra: Record<string, unknown>, ...plans: string[]) => {
    const [movement] = await recordedCodes(books.cli, spend(books, { date: day, ...extra }))
    const settle = plans.map((paid) => ({ plan: paid, due: '2027-12-24', movement }))
    await markPlans(on(day), { settle })
    return movement!
  }
  return { ...books, plan, on, pay }
}

function history(cli: LedgerCli, plan: string) {
  return cli.run(['plan', 'history', plan])
}

async function steps(cli: LedgerCli, plan: string) {
  const { stdout } = await history(cli, plan)
  return (decode(stdout) as { steps: Record<string, unknown>[] }).steps
}

function step(recorded: string, kind: string, amount: number, balance: number) {
  return { recorded, kind, amount, currency: 'USD', movement: null as string | null, balance }
}

describe('quaestor plan history', () => {
  it('plan history shows each step and what was held after it', async () => {
    const { cli, plan, on, pay } = await christmas()
    await setAsideFor(cli, [plan, '600'])
    await setAsideFor(on('2027-11-09'), [plan, '-50'])
    const movement = await pay('2027-12-03', { amount: '-250' }, plan)

    const run = await history(cli, plan)

    const shown = {
      plan,
      name: 'Christmas',
      currency: 'USD',
      steps: [
        step('2027-11-01', 'aside', 600, 600),
        step('2027-11-09', 'taken', -50, 550),
        { ...step('2027-12-03', 'payment', -250, 300), movement },
      ],
    }
    expect(run).toEqual({ code: 0, stdout: `${encode(shown)}\n`, stderr: 'env: test\n' })
  })

  it('a payment is in the history on the day it was connected', async () => {
    const books = await christmas()
    const { cli, plan, on } = books
    const [movement] = await recordedCodes(cli, spend(books, { date: '2027-12-01' }))
    await markPlans(on('2027-12-03'), { settle: [{ plan, due: '2027-12-24', movement }] })

    expect(await steps(cli, plan)).toMatchObject([{ recorded: '2027-12-03', movement }])
  })

  it('a payment in another currency is there and changes nothing', async () => {
    const { cli, bank, plan, pay } = await christmas()
    await setAsideFor(cli, [plan, '600'])
    const paid = { account: bank, amount: '-1000', currency: 'COP' }
    const movement = await pay('2027-12-03', paid, plan)

    expect((await steps(cli, plan))[1]).toEqual({
      ...step('2027-12-03', 'payment', -1000, 600),
      currency: 'COP',
      movement,
    })
  })

  it('a movement shared by two plans is whole in both, and each gives what it can', async () => {
    const { cli, plan, pay } = await christmas()
    const camera = await addPlan(cli, 'Camera', CHRISTMAS)
    await setAsideFor(cli, [plan, '80'], [camera, '80'])
    await pay('2027-12-03', { amount: '-100' }, plan, camera)

    expect((await steps(cli, plan))[1]).toMatchObject({ amount: -100, balance: 0 })
    expect((await steps(cli, camera))[1]).toMatchObject({ amount: -100, balance: 60 })
  })

  it('a step recorded late in the evening is of that local day', async () => {
    const { cli, plan } = await christmas()
    const lastNight = ledgerCli({
      clock: () => new Date(2027, 10, 30, 23, 30),
      dataDir: cli.dataDir,
    })

    await setAsideFor(lastNight, [plan, '600'])

    expect(await steps(cli, plan)).toMatchObject([{ recorded: '2027-11-30' }])
  })

  it('a plan with nothing set aside has no steps', async () => {
    const { cli } = await christmas()
    const power = await addPlan(cli, 'Power')

    const run = await history(cli, power)

    const shown = { plan: power, name: 'Power', currency: 'USD', steps: [] }
    expect(run).toEqual({ code: 0, stdout: `${encode(shown)}\n`, stderr: 'env: test\n' })
  })

  it('an ended plan still has its history', async () => {
    const { cli, plan } = await christmas()
    await setAsideFor(cli, [plan, '600'])
    await cli.run(['plan', 'end', plan])

    expect(await steps(cli, plan)).toEqual([step(TODAY, 'aside', 600, 600)])
  })

  it('an unknown plan is not_found', async () => {
    const run = await history(planCli(TODAY), 'zzzz')

    expect(run).toEqual({ code: 1, stdout: '', stderr: notFound('plan', 'zzzz') })
  })
})
