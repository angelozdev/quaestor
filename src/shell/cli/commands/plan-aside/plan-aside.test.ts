import { decode, encode } from '@toon-format/toon'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  addPlan,
  planCli,
  poolOf,
  ratedPlanCli,
  setAside,
  setAsideFor,
} from '../../../../../tests/support/plans/plans.ts'
import { addAccount } from '../../../../../tests/support/books/books.ts'
import { ledgerCli } from '../../../../../tests/support/ledger/ledger.ts'
import type { LedgerCli } from '../../../../../tests/support/ledger/ledger.types.ts'
import { invalidInput, refused } from '../../../../../tests/support/refusals/refusals.ts'
import { expectWrite, written } from '../../../../../tests/support/writes/writes.ts'

const TODAY = '2027-01-08'

const FIFTY_MONTHS_TIMEOUT_MS = 30_000

const INSURANCE = { amount: '1200', every: '12', next: '2027-06-10', aside: true } as const

const BIRTHDAY = {
  kind: 'occasion',
  amount: '300',
  every: '12',
  next: '2027-02-10',
  aside: true,
} as const

async function insured(today = TODAY) {
  const cli = await ratedPlanCli(today)
  const insurance = await addPlan(cli, 'Car insurance', INSURANCE)
  return { cli, insurance }
}

async function quotas(cli: LedgerCli) {
  const { stdout } = await cli.run(['plan', 'quota'])
  return (decode(stdout) as { plans: Record<string, unknown>[] }).plans
}

function row(plan: string, name: string, before: number, after: number) {
  return { plan, name, currency: 'USD', before, after }
}

describe('quaestor plan aside', () => {
  it('setting aside is added up and leaves nothing pending this month', async () => {
    const { cli, insurance } = await insured()

    const run = await setAside(cli, [[insurance, '200']])

    expectWrite(run, false, { plans: [row(insurance, 'Car insurance', 0, 200)], free: null })
    expect(await quotas(cli)).toMatchObject([{ aside: 200, missing: 1000, quota: 200, pending: 0 }])
  })

  it('half a quota leaves the other half pending', async () => {
    const { cli, insurance } = await insured()

    await setAsideFor(cli, [insurance, '100'])

    expect(await quotas(cli)).toMatchObject([{ aside: 100, quota: 200, pending: 100 }])
  })

  it('a skipped month raises the quota', async () => {
    const { cli, insurance } = await insured()
    await setAsideFor(cli, [insurance, '200'])

    const march = planCli('2027-03-01', cli.dataDir)

    expect(await quotas(march)).toMatchObject([{ months: 4, quota: 250, pending: 250 }])
  })

  it('taking out lowers what is held', async () => {
    const { cli, insurance } = await insured()
    await setAsideFor(cli, [insurance, '200'])

    const run = await setAside(cli, [[insurance, '-50']])

    expectWrite(run, false, { plans: [row(insurance, 'Car insurance', 200, 150)], free: null })
    expect(await quotas(cli)).toMatchObject([{ aside: 150, pending: 50 }])
  })

  it('money moves from one plan to another in one write', async () => {
    const { cli, insurance } = await insured()
    const camera = await addPlan(cli, 'Camera', BIRTHDAY)
    await setAsideFor(cli, [insurance, '200'])

    const run = await setAside(cli, [
      [insurance, '-50'],
      [camera, '50'],
    ])

    expectWrite(run, false, {
      plans: [row(camera, 'Camera', 0, 50), row(insurance, 'Car insurance', 200, 150)],
      free: null,
    })
  })

  it('--dry-run on plan aside writes nothing', async () => {
    const { cli, insurance } = await insured()

    const run = await setAside(cli, [[insurance, '200']], '--dry-run')

    expectWrite(run, true, { plans: [row(insurance, 'Car insurance', 0, 200)], free: null })
    expect(await quotas(cli)).toMatchObject([{ aside: 0 }])
  })

  it('a write with a problem writes nothing and lists every item at fault', async () => {
    const { cli, insurance } = await insured()
    const power = await addPlan(cli, 'Power')
    const ended = await addPlan(cli, 'Camera', BIRTHDAY)
    await cli.run(['plan', 'end', ended])
    await setAsideFor(cli, [insurance, '100'])

    const run = await setAside(cli, [
      [insurance, '10'],
      ['zzzz', '10'],
      [ended, '10'],
      [power, '10'],
      [insurance, '-150'],
    ])

    expect(run).toEqual({
      code: 1,
      stdout: '',
      stderr: refused(
        { code: 'not_found', item: 'entries[1]', message: 'plan zzzz does not exist' },
        { code: 'ended', item: 'entries[2]', message: `plan ${ended} has ended` },
        {
          code: 'not_aside',
          item: 'entries[3]',
          message: `plan ${power} is not one to set aside for: edit it with --aside first`,
        },
        {
          code: 'not_enough_aside',
          item: 'entries[4]',
          message: `plan ${insurance} holds 110 USD: 150 cannot be taken out`,
        },
      ),
    })
    expect(await quotas(cli)).toMatchObject([{ aside: 100 }])
  })

  it('taking out counts the entries before it in the same write', async () => {
    const { cli, insurance } = await insured()
    await setAsideFor(cli, [insurance, '100'])

    const twice = await setAside(cli, [
      [insurance, '-60'],
      [insurance, '-60'],
    ])
    const covered = await setAside(cli, [
      [insurance, '50'],
      [insurance, '-120'],
    ])

    expect(twice.stderr).toBe(
      refused({
        code: 'not_enough_aside',
        item: 'entries[1]',
        message: `plan ${insurance} holds 40 USD: 60 cannot be taken out`,
      }),
    )
    expectWrite(covered, false, { plans: [row(insurance, 'Car insurance', 100, 30)], free: null })
  })

  it('aside is not undone while something is held', async () => {
    const { cli, insurance } = await insured()
    await setAsideFor(cli, [insurance, '100'])

    const held = await cli.run(['plan', 'edit', insurance, '--no-aside'])
    await setAsideFor(cli, [insurance, '-100'])
    const emptied = await cli.run(['plan', 'edit', insurance, '--no-aside'])

    const error = {
      code: 'invalid_plan',
      plan: insurance,
      message: 'take out what is set aside first',
    }
    expect(held).toEqual({ code: 1, stdout: '', stderr: `env: test\n${encode({ error })}\n` })
    expect(emptied.code).toBe(0)
  })

  it('an entry late on the last day is of that month', async () => {
    const { cli, insurance } = await insured()
    const lastNight = ledgerCli({
      clock: () => new Date(2027, 0, 31, 23, 30),
      dataDir: cli.dataDir,
    })

    await setAsideFor(lastNight, [insurance, '200'])

    expect(await quotas(lastNight)).toMatchObject([{ quota: 200, pending: 0 }])
    expect(await quotas(planCli('2027-02-01', cli.dataDir))).toMatchObject([
      { quota: 200, pending: 200 },
    ])
  })

  it('a lower expected amount leaves nothing missing', async () => {
    const { cli, insurance } = await insured()
    await setAsideFor(cli, [insurance, '200'])

    await cli.run(['plan', 'edit', insurance, '--amount', '150'])

    expect(await quotas(cli)).toMatchObject([{ aside: 200, missing: 0, pending: 0 }])
  })

  it('a birthday that went by keeps what was set aside', async () => {
    const cli = await ratedPlanCli(TODAY)
    const birthday = await addPlan(cli, 'Birthday', BIRTHDAY)
    await setAsideFor(cli, [birthday, '100'])

    const after = planCli('2027-02-20', cli.dataDir)

    expect(await quotas(after)).toMatchObject([{ due: '2028-02-10', aside: 100, missing: 200 }])
  })

  it('free is shown before and after', async () => {
    const { cli, insurance } = await insured()
    const camera = await addPlan(cli, 'Camera', BIRTHDAY)
    await setAsideFor(cli, [insurance, '200'])
    const bank = await addAccount(cli, 'Bank', 'COP', '820000')
    await poolOf(cli, bank)

    const run = await setAside(
      cli,
      [
        [camera, '100'],
        [insurance, '-50'],
      ],
      '--dry-run',
    )

    expectWrite(run, true, {
      plans: [row(camera, 'Camera', 0, 100), row(insurance, 'Car insurance', 200, 150)],
      free: { currency: 'COP', before: 20000, after: -180000 },
    })
  })

  it('plan aside without a rate it needs is refused and writes nothing', async () => {
    const { cli, insurance } = await insured()
    await poolOf(cli, await addAccount(cli, 'Euros', 'EUR', '5'))

    const run = await setAside(cli, [[insurance, '200']])

    const message = 'no rate for EUR; set one with quaestor rate set'
    const error = { code: 'missing_rate', currencies: ['EUR'], message }
    expect(run).toEqual({ code: 1, stdout: '', stderr: `env: test\n${encode({ error })}\n` })
    await cli.run(['rate', 'set', 'EUR', '4500'])
    expect(await quotas(cli)).toMatchObject([{ aside: 0 }])
  })

  it.for([
    ['no entries', {}, 'entries: is required'],
    ['an empty list', { entries: [] }, 'entries: nothing to set aside'],
    [
      'an entry of zero',
      { entries: [{ plan: 'k3ch', amount: '0' }] },
      'entries[0].amount: must not be 0',
    ],
  ] as const)('%s is refused', async ([, body, issue]) => {
    const run = await planCli(TODAY).run(['plan', 'aside'], JSON.stringify(body))

    expect(run).toEqual({ code: 1, stdout: '', stderr: invalidInput(issue) })
  })
})

function monthAside(cli: LedgerCli, ...flags: string[]) {
  return cli.run(['plan', 'aside', '--pending', ...flags])
}

function untouched(month: string, outcome: string) {
  return { month, outcome, plans: [], free: null }
}

async function twoPlans(balance: string) {
  const { cli, insurance } = await insured()
  const birthday = await addPlan(cli, 'Birthday', BIRTHDAY)
  await poolOf(cli, await addAccount(cli, 'Bank', 'COP', balance))
  return { cli, insurance, birthday }
}

describe('quaestor plan aside --pending', () => {
  it('a month sets aside what is pending of every plan', async () => {
    const { cli, insurance, birthday } = await twoPlans('2000000')

    const run = await monthAside(cli)

    expect(run).toEqual(
      written({
        month: '2027-01',
        outcome: 'done',
        plans: [row(birthday, 'Birthday', 0, 150), row(insurance, 'Car insurance', 0, 200)],
        free: { currency: 'COP', before: 2000000, after: 600000 },
      }),
    )
    expect(await quotas(cli)).toMatchObject([
      { aside: 150, pending: 0 },
      { aside: 200, pending: 0 },
    ])
  })

  it('a month is set aside once, also after taking out', async () => {
    const { cli, insurance } = await twoPlans('2000000')
    await monthAside(cli)
    await setAsideFor(cli, [insurance, '-50'])

    const run = await monthAside(cli)

    expect(run).toEqual(written(untouched('2027-01', 'already')))
    expect(await quotas(cli)).toMatchObject([{ aside: 150 }, { aside: 150, pending: 50 }])
  })

  it('the next month is set aside again', async () => {
    const { cli, insurance, birthday } = await twoPlans('4000000')
    await monthAside(cli)
    await setAsideFor(cli, [insurance, '-50'])

    const run = await monthAside(planCli('2027-02-10', cli.dataDir))

    expectWrite(run, false, {
      month: '2027-02',
      outcome: 'done',
      plans: [row(birthday, 'Birthday', 150, 300), row(insurance, 'Car insurance', 150, 360)],
      free: { currency: 'COP', before: 2800000, after: 1360000 },
    })
  })

  it('the last evening of a month is of that month', async () => {
    const { cli } = await twoPlans('4000000')
    const lastNight = ledgerCli({
      clock: () => new Date(2027, 0, 31, 23, 30),
      dataDir: cli.dataDir,
    })

    const january = await monthAside(lastNight)
    const february = await monthAside(planCli('2027-02-01', cli.dataDir))

    expect(decode(january.stdout)).toMatchObject({ month: '2027-01', outcome: 'done' })
    expect(decode(february.stdout)).toMatchObject({ month: '2027-02', outcome: 'done' })
  })

  it('a month with an entry by hand is left as it is', async () => {
    const { cli, insurance } = await twoPlans('2000000')
    await setAsideFor(cli, [insurance, '30'])

    expectWrite(await monthAside(cli), false, untouched('2027-01', 'already'))
    expect(await quotas(cli)).toMatchObject([{ aside: 0 }, { aside: 30 }])
  })

  it('an entry of a plan that is no longer set aside for, or has ended, still counts', async () => {
    const { cli, insurance, birthday } = await twoPlans('2000000')
    await setAsideFor(cli, [insurance, '30'], [insurance, '-30'])
    await cli.run(['plan', 'edit', insurance, '--no-aside'])
    const undone = await monthAside(cli)

    const other = await twoPlans('2000000')
    await setAsideFor(other.cli, [other.birthday, '30'])
    await other.cli.run(['plan', 'end', other.birthday])
    const ended = await monthAside(other.cli)

    expect(await quotas(cli)).toMatchObject([{ plan: birthday, aside: 0 }])
    expectWrite(undone, false, untouched('2027-01', 'already'))
    expectWrite(ended, false, untouched('2027-01', 'already'))
  })

  it('free may reach zero', async () => {
    const { cli } = await twoPlans('1400000')

    expect(decode((await monthAside(cli)).stdout)).toMatchObject({
      outcome: 'done',
      free: { before: 1400000, after: 0 },
    })
  })

  it('nothing is set aside when free would be below zero, until there is enough', async () => {
    const { cli, insurance, birthday } = await twoPlans('1399999.99')

    const short = await monthAside(cli)
    const held = await quotas(cli)
    const bank = decode((await cli.run(['account', 'list'])).stdout) as {
      accounts: { id: string }[]
    }
    await poolOf(cli, bank.accounts[0]!.id, await addAccount(cli, 'Savings', 'COP', '1000'))
    const enough = await monthAside(cli)

    expectWrite(short, false, {
      month: '2027-01',
      outcome: 'short',
      plans: [row(birthday, 'Birthday', 0, 150), row(insurance, 'Car insurance', 0, 200)],
      free: { currency: 'COP', before: 1399999.99, after: -0.01 },
    })
    expect(held).toMatchObject([{ aside: 0 }, { aside: 0 }])
    expect(decode(enough.stdout)).toMatchObject({ outcome: 'done', free: { after: 999.99 } })
  })

  it('what he says when there is not enough is the month', async () => {
    const { cli, birthday } = await twoPlans('700000')
    await monthAside(cli)
    await setAsideFor(cli, [birthday, '150'])

    expectWrite(await monthAside(cli), false, untouched('2027-01', 'already'))
  })

  it('with no account chosen nothing is set aside', async () => {
    const { cli } = await insured()

    expectWrite(await monthAside(cli), false, untouched('2027-01', 'no_accounts'))
    expect(await quotas(cli)).toMatchObject([{ aside: 0 }])
  })

  it('nothing pending sets nothing aside', async () => {
    const cli = await ratedPlanCli(TODAY)
    const camera = await addPlan(cli, 'Camera', { ...BIRTHDAY, every: undefined, once: true })
    const skipped = await addPlan(cli, 'Trip', { ...BIRTHDAY, every: undefined, once: true })
    await setAsideFor(cli, [camera, '300'])
    await cli.run(
      ['plan', 'mark'],
      JSON.stringify({ skip: [{ plan: skipped, due: '2027-02-10' }] }),
    )

    const run = await monthAside(planCli('2027-02-01', cli.dataDir))

    expectWrite(run, false, untouched('2027-02', 'nothing'))
  })

  it('--dry-run on plan aside --pending writes nothing', async () => {
    const { cli } = await twoPlans('2000000')

    const run = await monthAside(cli, '--dry-run')

    expect(decode(run.stdout)).toMatchObject({ dryRun: true, outcome: 'done' })
    expect(await quotas(cli)).toMatchObject([{ aside: 0 }, { aside: 0 }])
  })

  it(
    'for any money and plans, all is set aside with free not below zero, or nothing is',
    async () => {
      const amounts = fc.array(fc.integer({ min: 1, max: 5000 }), { minLength: 1, maxLength: 3 })
      await fc.assert(
        fc.asyncProperty(fc.integer({ min: 0, max: 20_000_000 }), amounts, async (cop, costs) => {
          const cli = await ratedPlanCli(TODAY)
          for (const [index, cost] of costs.entries())
            await addPlan(cli, `Plan ${index}`, { ...INSURANCE, amount: String(cost) })
          await poolOf(cli, await addAccount(cli, 'Bank', 'COP', String(cop)))
          const pending = (await quotas(cli)).map((plan) => Number(plan.pending))
          const cost = pending.reduce((sum, amount) => sum + Math.round(amount * 100) * 40, 0)

          const run = await monthAside(cli)

          const { stdout } = await cli.run(['plan', 'quota'])
          const { plans, totals } = decode(stdout) as Quotas
          expect(run.code).toBe(0)
          expect(totals.free).toBeGreaterThanOrEqual(0)
          expect(plans.map(({ aside }) => aside)).toEqual(
            cost <= cop ? pending : pending.map(() => 0),
          )
        }),
        { numRuns: 50 },
      )
    },
    FIFTY_MONTHS_TIMEOUT_MS,
  )
})

type Quotas = { plans: { aside: number }[]; totals: { free: number } }
