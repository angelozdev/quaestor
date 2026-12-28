import { inTransaction } from '#shell/db'
import { markDates } from '#shell/db/plans'
import { DRY_RUN_OPTION } from '../../invocation/input/input.constants.ts'
import { parsed } from '../../invocation/input/input.ts'
import { readJson } from '../../invocation/stdin/stdin.ts'
import { localDay } from '../../invocation/today/today.ts'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'
import { planMarkSchema } from './plan-mark.schema.ts'

export const planMarkCommand: CliCommand = {
  name: 'mark',
  group: 'plan',
  description: 'connect movements to their dates from JSON on stdin, all or nothing',
  options: [DRY_RUN_OPTION],
  run: async (context, options, _args, flags) => {
    const request = parsed(planMarkSchema, await readJson(context))
    const dryRun = flags.dryRun === true
    return withStore(context, options, async (store) => {
      const now = context.clock()
      return {
        dryRun,
        ...inTransaction(store, dryRun, () => markDates(store, request, now, localDay(now))),
      }
    })
  },
}
