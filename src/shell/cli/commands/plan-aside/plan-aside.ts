import { inTransaction, type Store } from '#shell/db'
import { setAside, setMonthAside } from '#shell/db/plans'
import { DRY_RUN_OPTION } from '../../invocation/input/input.constants.ts'
import { parsed } from '../../invocation/input/input.ts'
import { readJson } from '../../invocation/stdin/stdin.ts'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand, CliContext } from '../../main/main.types.ts'
import { planAsideSchema } from './plan-aside.schema.ts'

async function entriesGiven(context: CliContext) {
  const { entries } = parsed(planAsideSchema, await readJson(context))
  return (store: Store, now: Date) => setAside(store, entries, now)
}

export const planAsideCommand: CliCommand = {
  name: 'aside',
  group: 'plan',
  description: 'set money aside or take it out from JSON on stdin, all or nothing',
  options: [
    {
      flags: '--pending',
      description: 'in place of JSON, what is pending of every plan, once a month',
    },
    DRY_RUN_OPTION,
  ],
  run: async (context, options, _args, flags) => {
    const write = flags.pending === true ? setMonthAside : await entriesGiven(context)
    const dryRun = flags.dryRun === true
    return withStore(context, options, async (store) => ({
      dryRun,
      ...inTransaction(store, dryRun, () => write(store, context.clock())),
    }))
  },
}
