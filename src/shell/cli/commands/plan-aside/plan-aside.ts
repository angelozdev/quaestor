import { inTransaction } from '#shell/db'
import { setAside } from '#shell/db/plans'
import { DRY_RUN_OPTION } from '../../invocation/input/input.constants.ts'
import { parsed } from '../../invocation/input/input.ts'
import { readJson } from '../../invocation/stdin/stdin.ts'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'
import { planAsideSchema } from './plan-aside.schema.ts'

export const planAsideCommand: CliCommand = {
  name: 'aside',
  group: 'plan',
  description: 'set money aside or take it out from JSON on stdin, all or nothing',
  options: [DRY_RUN_OPTION],
  run: async (context, options, _args, flags) => {
    const { entries } = parsed(planAsideSchema, await readJson(context))
    const dryRun = flags.dryRun === true
    return withStore(context, options, async (store) => ({
      dryRun,
      ...inTransaction(store, dryRun, () => setAside(store, entries, context.clock())),
    }))
  },
}
