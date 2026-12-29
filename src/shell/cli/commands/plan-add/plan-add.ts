import { localDay } from '#core/plans'
import { inTransaction } from '#shell/db'
import { insertPlan } from '#shell/db/plans'
import { DRY_RUN_OPTION } from '../../invocation/input/input.constants.ts'
import { parsed } from '../../invocation/input/input.ts'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'
import { MONTH_END_DAY } from '../plan-fields/plan-fields.constants.ts'
import { planAddSchema } from './plan-add.schema.ts'

export const planAddCommand: CliCommand = {
  name: 'add',
  group: 'plan',
  description: 'create a charge, an occasion or an income that repeats or happens once',
  arguments: [{ name: 'name', description: 'the plan name, such as Rent' }],
  options: [
    { flags: '--kind <kind>', description: 'charge, occasion or income, fixed once created' },
    { flags: '--amount <amount>', description: 'the expected amount as text, such as "500"' },
    { flags: '--currency <code>', description: 'an ISO 4217 code, such as COP' },
    { flags: '--every <months>', description: 'how many months apart, from 1 to 120' },
    { flags: '--once', description: 'it happens once, on --next, in place of --every' },
    { flags: '--next <date>', description: 'the next date, such as 2027-01-05' },
    { flags: '--month-end', description: 'fall on the last day of every month' },
    {
      flags: '--notice <days>',
      description: 'days of warning, 0 to 28, for a charge or an occasion paid by hand',
    },
    { flags: '--varies', description: 'the amount changes from one date to the next' },
    { flags: '--automatic', description: 'a charge a card pays by itself' },
    { flags: '--note <text>', description: 'such as how the bank names it' },
    { flags: '--aside', description: 'set money aside for it, month by month' },
    DRY_RUN_OPTION,
  ],
  run: (context, options, args, flags) => {
    const {
      amount,
      every,
      once: _once,
      next,
      monthEnd,
      notice,
      note,
      dryRun,
      ...rest
    } = parsed(planAddSchema, { name: args[0], ...flags })
    const draft = {
      ...rest,
      every: every ?? null,
      cents: amount,
      first: next,
      day: monthEnd ? MONTH_END_DAY : Temporal.PlainDate.from(next).day,
      notice: notice ?? null,
      note: note ?? null,
    }
    return withStore(context, options, async (store) => {
      const now = context.clock()
      const deps = { randomIndex: context.randomIndex, now }
      return {
        dryRun,
        plan: inTransaction(store, dryRun, () => insertPlan(store, draft, deps, localDay(now))),
      }
    })
  },
}
