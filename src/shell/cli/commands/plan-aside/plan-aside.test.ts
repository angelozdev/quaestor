import { decode, encode } from '@toon-format/toon'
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
import { expectWrite } from '../../../../../tests/support/writes/writes.ts'

const TODAY = '2027-01-08'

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
