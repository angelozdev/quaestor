import { asideHistory } from '#shell/db/plans'
import { parsed } from '../../invocation/input/input.ts'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'
import { planHistorySchema } from './plan-history.schema.ts'

export const planHistoryCommand: CliCommand = {
  name: 'history',
  group: 'plan',
  description: 'each step of what a plan has set aside, and what it held after',
  arguments: [{ name: 'code', description: 'the plan code, from plan list' }],
  run: (context, options, args) => {
    const { code } = parsed(planHistorySchema, { code: args[0] })
    return withStore(context, options, async (store) => asideHistory(store, code))
  },
}
