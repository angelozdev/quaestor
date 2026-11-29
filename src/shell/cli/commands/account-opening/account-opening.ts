import { inTransaction, setOpening } from '#shell/db'
import { DRY_RUN_OPTION } from '../../invocation/input/input.constants.ts'
import { parsed } from '../../invocation/input/input.ts'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'
import { accountOpeningSchema } from './account-opening.schema.ts'

export const accountOpeningCommand: CliCommand = {
  name: 'opening',
  group: 'account',
  description: "replace an account's opening balance and its date",
  arguments: [{ name: 'code', description: 'the account code, from account list --all' }],
  options: [
    {
      flags: '--amount <amount>',
      description: 'the balance before the first movement, as text such as "-45000.50"',
    },
    {
      flags: '--date <date>',
      description: 'the day of that balance, on or before the first movement',
    },
    DRY_RUN_OPTION,
  ],
  run: (context, options, args, flags) => {
    const { code, amount, date, dryRun } = parsed(accountOpeningSchema, { code: args[0], ...flags })
    return withStore(context, options, async (store) => ({
      dryRun,
      ...inTransaction(store, dryRun, () =>
        setOpening(store, code, { amount, date }, context.clock()),
      ),
    }))
  },
}
