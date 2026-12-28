import { listPlans } from '#shell/db/plans'
import { parsed } from '../../invocation/input/input.ts'
import { localDay } from '../../invocation/today/today.ts'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'
import { planListSchema } from './plan-list.schema.ts'

export const planListCommand: CliCommand = {
  name: 'list',
  group: 'plan',
  description: 'list the plans by their next date, then by name',
  options: [{ flags: '--all', description: 'include ended plans' }],
  run: (context, options, _args, flags) => {
    const { all } = parsed(planListSchema, flags)
    return withStore(context, options, async (store) => ({
      plans: listPlans(store, { all, today: localDay(context.clock()) }),
    }))
  },
}
