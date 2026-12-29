import { decode } from '@toon-format/toon'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { addPlan, markPlans, planCli, setAsideFor } from '../support/plans/plans.ts'
import { mixedMoves, recordMixed, reportBooks } from '../support/reports/reports.ts'

const FIFTY_BOOKS_TIMEOUT_MS = 30_000

const REAL_READS = [
  ['account', 'list'],
  ['movement', 'list', '--limit', '100'],
  ['holding', 'list'],
  ['report', '--from', '2026-01-01', '--to', '2026-12-31'],
]

const plan = fc.record({
  currency: fc.constantFrom('USD', 'COP'),
  varies: fc.boolean(),
  every: fc.integer({ min: 1, max: 12 }),
})

const plans = fc.record({ charge: plan, income: plan })

const entries = fc.array(fc.integer({ min: 1, max: 1_000_000 }), { minLength: 1, maxLength: 3 })

const monthsAhead = fc.array(fc.nat({ max: 3 }), { minLength: 1, maxLength: 3 })

async function printed(run: (argv: string[]) => Promise<{ code: number; stdout: string }>) {
  const outputs = []
  for (const argv of REAL_READS) {
    const { code, stdout } = await run(argv)
    expect(code).toBe(0)
    outputs.push(stdout)
  }
  return outputs
}

describe('plans beside what is real', () => {
  it(
    'no plan or mark changes what is real',
    async () => {
      await fc.assert(
        fc.asyncProperty(
          mixedMoves({ min: 2, max: 12 }),
          plans,
          monthsAhead,
          entries,
          entries,
          async (moves, { charge, income }, ahead, earlier, later) => {
            const books = await reportBooks(planCli('2027-01-08'))
            const { cli } = books
            await cli.run(['rate', 'set', 'USD', '4000'])
            const recorded = await recordMixed(books, moves)
            expect(recorded.code).toBe(0)
            const movements = (decode(recorded.stdout) as { recorded: Recorded[] }).recorded
            const before = await printed((argv) => cli.run(argv))

            const flags = ({ currency, varies, every }: typeof charge) => ({
              currency,
              every: String(every),
              ...(varies && { varies: true as const }),
            })
            const out = {
              id: await addPlan(cli, 'Out', { ...flags(charge), aside: true }),
              every: charge.every,
            }
            const into = {
              id: await addPlan(cli, 'In', { ...flags(income), kind: 'income', notice: undefined }),
              every: income.every,
            }
            const settle = movements.map(({ id, amount }, index) => {
              const { id: planId, every } = amount < 0 ? out : into
              const month = Temporal.PlainDate.from('2027-01-05')
              const due = month.add({ months: every * ahead[index % ahead.length]! }).toString()
              return { plan: planId, due, movement: id }
            })
            const putAside = (amounts: number[]) =>
              setAsideFor(
                cli,
                ...amounts.map((amount): [string, string] => [out.id, String(amount)]),
              )
            await putAside(earlier)
            const marked = await markPlans(cli, { settle })
            await putAside(later)

            expect(marked.code).toBe(0)
            expect(await printed((argv) => cli.run(argv))).toEqual(before)
          },
        ),
        { numRuns: 50 },
      )
    },
    FIFTY_BOOKS_TIMEOUT_MS,
  )
})

type Recorded = { id: string; amount: number }
