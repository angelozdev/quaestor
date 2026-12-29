import { localDay } from '#core/plans'
import { inTransaction } from '#shell/db'
import { updatePlan } from '#shell/db/plans'
import { DRY_RUN_OPTION } from '../../invocation/input/input.constants.ts'
import { parsed } from '../../invocation/input/input.ts'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'
import { MONTH_END_DAY } from '../plan-fields/plan-fields.constants.ts'
import { planEditSchema } from './plan-edit.schema.ts'

export const planEditCommand: CliCommand = {
  name: 'edit',
  group: 'plan',
  description: 'change a plan; its kind and currency stay',
  arguments: [{ name: 'code', description: 'the plan code, from plan list' }],
  options: [
    { flags: '--name <name>', description: 'the new name' },
    { flags: '--amount <amount>', description: 'the new expected amount as text' },
    { flags: '--every <months>', description: 'how many months apart, from 1 to 120' },
    { flags: '--next <date>', description: 'move the next date, and every one after it' },
    { flags: '--month-end', description: 'with --next, fall on the last day of every month' },
    { flags: '--notice <days>', description: 'days of warning, 0 to 28' },
    { flags: '--varies', description: 'the amount changes from one date to the next' },
    { flags: '--fixed', description: 'the amount is the same on every date' },
    { flags: '--automatic', description: 'a card pays the charge; drops the notice' },
    { flags: '--manual', description: 'the charge is paid by hand' },
    { flags: '--note <text>', description: 'the new note, or "" to clear it' },
    { flags: '--aside', description: 'set money aside for it, month by month' },
    { flags: '--no-aside', description: 'stop setting money aside for it' },
    DRY_RUN_OPTION,
  ],
  run: (context, options, args, flags) => {
    const { code, dryRun, amount, next, monthEnd, varies, fixed, automatic, manual, ...same } =
      parsed(planEditSchema, { code: args[0], ...flags })
    const change = {
      ...(automatic && { automatic, notice: null }),
      ...(manual && { automatic: false }),
      ...((varies || fixed) && { varies }),
      ...(amount !== undefined && { cents: amount }),
      ...(next !== undefined && {
        first: next,
        day: monthEnd ? MONTH_END_DAY : Temporal.PlainDate.from(next).day,
      }),
      ...(monthEnd && { monthEnd }),
      ...same,
    }
    return withStore(context, options, async (store) => {
      const now = context.clock()
      return {
        dryRun,
        ...inTransaction(store, dryRun, () => updatePlan(store, code, change, now, localDay(now))),
      }
    })
  },
}
