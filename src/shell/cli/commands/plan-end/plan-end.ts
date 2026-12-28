import { inTransaction } from '#shell/db'
import { endPlan } from '#shell/db/plans'
import { DRY_RUN_OPTION } from '../../invocation/input/input.constants.ts'
import { parsed } from '../../invocation/input/input.ts'
import { localDay } from '../../invocation/today/today.ts'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'
import { planEndSchema } from './plan-end.schema.ts'

export const planEndCommand: CliCommand = {
  name: 'end',
  group: 'plan',
  description: 'end a plan, dropping its overdue dates; it does not come back',
  arguments: [{ name: 'code', description: 'the plan code, from plan list' }],
  options: [DRY_RUN_OPTION],
  run: (context, options, args, flags) => {
    const { code, dryRun } = parsed(planEndSchema, { code: args[0], ...flags })
    return withStore(context, options, async (store) => {
      const now = context.clock()
      return {
        dryRun,
        ...inTransaction(store, dryRun, () => endPlan(store, code, now, localDay(now))),
      }
    })
  },
}
