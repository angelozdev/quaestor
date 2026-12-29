import { decode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import { addPlan, planCli } from '../../../../../tests/support/plans/plans.ts'

const TODAY = '2027-01-08'

const INSURANCE = { amount: '1200', every: '12', next: '2027-06-10', aside: true } as const

type Cli = ReturnType<typeof planCli>

async function quota(cli: Cli) {
  const { code, stdout, stderr } = await cli.run(['plan', 'quota'])
  expect({ code, stderr }).toEqual({ code: 0, stderr: 'env: test\n' })
  return decode(stdout) as { today: string; plans: Record<string, unknown>[] }
}

describe('quaestor plan quota', () => {
  it('a plan with aside shows its quota', async () => {
    const cli = planCli(TODAY)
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
    const cli = planCli(TODAY)
    await addPlan(cli, 'Power')
    const ended = await addPlan(cli, 'Car insurance', INSURANCE)
    await cli.run(['plan', 'end', ended])

    expect((await quota(cli)).plans).toEqual([])
  })

  it('the quota goes by due date, then by name', async () => {
    const cli = planCli(TODAY)
    await addPlan(cli, 'Car insurance', INSURANCE)
    await addPlan(cli, 'Water', { aside: true, next: '2027-02-05' })
    await addPlan(cli, 'Gym', { aside: true, next: '2027-02-05' })

    const { plans } = await quota(cli)

    expect(plans.map(({ name }) => name)).toEqual(['Gym', 'Water', 'Car insurance'])
  })

  it('an overdue date asks for all that is missing', async () => {
    const cli = planCli(TODAY)
    await addPlan(cli, 'Rent', { aside: true })

    expect((await quota(cli)).plans).toMatchObject([
      { due: '2027-01-05', missing: 500, months: 1, quota: 500, pending: 500 },
    ])
  })

  it('a monthly plan can have aside', async () => {
    const cli = planCli(TODAY)
    await addPlan(cli, 'Rent', { aside: true, next: '2027-02-05' })

    expect((await quota(cli)).plans).toMatchObject([
      { due: '2027-02-05', months: 2, quota: 250, pending: 250 },
    ])
  })

  it('a new amount or a new date changes the quota by itself', async () => {
    const cli = planCli(TODAY)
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
})
