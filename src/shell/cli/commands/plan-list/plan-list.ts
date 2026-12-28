import { listPlans } from '#shell/db/plans'
import { localDay } from '../../invocation/today/today.ts'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'

export const planListCommand: CliCommand = {
  name: 'list',
  group: 'plan',
  description: 'list the plans by their next date, then by name',
  run: (context, options) =>
    withStore(context, options, async (store) => ({
      plans: listPlans(store, localDay(context.clock())),
    })),
}
