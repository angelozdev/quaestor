import { inTransaction, insertTitle } from '#shell/db'
import { DRY_RUN_OPTION } from '../../invocation/input/input.constants.ts'
import { parsed } from '../../invocation/input/input.ts'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'
import { titleAddSchema } from './title-add.schema.ts'

export const titleAddCommand: CliCommand = {
  name: 'add',
  group: 'title',
  description: 'create a title an account can hold',
  arguments: [
    {
      name: 'symbol',
      description: 'uppercase letters, digits, dots and dashes, such as VTI or BRK.B',
    },
  ],
  options: [DRY_RUN_OPTION],
  run: (context, options, args, flags) => {
    const { symbol, dryRun } = parsed(titleAddSchema, { symbol: args[0], ...flags })
    return withStore(context, options, async (store) => ({
      dryRun,
      title: inTransaction(store, dryRun, () => insertTitle(store, symbol, context.clock())),
    }))
  },
}
