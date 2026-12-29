import { encode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import { addPlan, planCli } from '../../../../../tests/support/plans/plans.ts'

const TODAY = '2027-01-04'

describe('quaestor plan list', () => {
  it('plan list shows each plan by its next date', async () => {
    const cli = planCli(TODAY)
    const gym = await addPlan(cli, 'Gym', {
      amount: '30',
      next: '2027-01-10',
      varies: true,
      automatic: true,
      note: 'shows as SMF',
      notice: undefined,
    })
    const rent = await addPlan(cli)

    const run = await cli.run(['plan', 'list'])

    const shared = { currency: 'USD', every: 1 }
    const plans = [
      {
        id: rent,
        kind: 'charge',
        name: 'Rent',
        amount: 500,
        ...shared,
        varies: false,
        automatic: false,
        aside: false,
        day: 5,
        next: '2027-01-05',
        notice: 3,
        note: null,
        ended: false,
      },
      {
        id: gym,
        kind: 'charge',
        name: 'Gym',
        amount: 30,
        ...shared,
        varies: true,
        automatic: true,
        aside: false,
        day: 10,
        next: '2027-01-10',
        notice: null,
        note: 'shows as SMF',
        ended: false,
      },
    ]
    const columns =
      'id,kind,name,amount,currency,varies,automatic,aside,every,day,next,notice,note,ended'.split(
        ',',
      )
    const rows = plans.map((plan) =>
      Object.fromEntries(columns.map((column) => [column, plan[column as keyof typeof plan]])),
    )
    expect(run).toEqual({
      code: 0,
      stdout: `${encode({ plans: rows })}\n`,
      stderr: 'env: test\n',
    })
  })

  it("a birthday that went by shows next year's date", async () => {
    const before = planCli('2027-01-01')
    await addPlan(before, 'Birthday: Ana', { kind: 'occasion', every: '12' })

    const run = await planCli('2027-01-08', before.dataDir).run(['plan', 'list'])

    expect(run.stdout).toContain(
      'occasion,"Birthday: Ana",500,USD,false,false,false,12,5,2028-01-05',
    )
  })
})
