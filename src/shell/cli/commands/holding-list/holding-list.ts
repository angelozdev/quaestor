import { listHoldings } from '#shell/db'
import { parsed } from '../../invocation/input/input.ts'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'
import { holdingListSchema } from './holding-list.schema.ts'

export const holdingListCommand: CliCommand = {
  name: 'list',
  group: 'holding',
  description: 'list the titles each account holds, with their units',
  options: [{ flags: '--account <code>', description: 'only the titles of this account' }],
  run: (context, options, _args, flags) => {
    const { account } = parsed(holdingListSchema, flags)
    return withStore(context, options, async (store) => ({
      holdings: listHoldings(store, account),
    }))
  },
}
