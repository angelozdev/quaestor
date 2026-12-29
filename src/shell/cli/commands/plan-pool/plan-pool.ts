import { inTransaction } from '#shell/db'
import { setPool } from '#shell/db/plans'
import { DRY_RUN_OPTION } from '../../invocation/input/input.constants.ts'
import { parsed } from '../../invocation/input/input.ts'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'
import { planPoolSchema } from './plan-pool.schema.ts'

export const planPoolCommand: CliCommand = {
  name: 'pool',
  group: 'plan',
  description: 'choose the accounts that what is set aside is compared with',
  arguments: [{ name: 'account...', description: 'account codes, the whole list' }],
  options: [DRY_RUN_OPTION],
  run: (context, options, args, flags) => {
    const { accounts, dryRun } = parsed(planPoolSchema, { accounts: args, ...flags })
    return withStore(context, options, async (store) => ({
      dryRun,
      ...inTransaction(store, dryRun, () => setPool(store, accounts, context.clock())),
    }))
  },
}
