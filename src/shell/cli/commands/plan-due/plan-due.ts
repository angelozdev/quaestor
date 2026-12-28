import { dueDates } from '#shell/db/plans'
import { parsed } from '../../invocation/input/input.ts'
import { localDay } from '../../invocation/today/today.ts'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'
import { planDueSchema } from './plan-due.schema.ts'

export const planDueCommand: CliCommand = {
  name: 'due',
  group: 'plan',
  description: 'what is overdue and what comes in the next 30 days',
  options: [
    { flags: '--overdue', description: 'only the overdue dates' },
    { flags: '--from <date>', description: 'every date from this day on, with --to' },
    { flags: '--to <date>', description: 'every date up to this day, included, with --from' },
  ],
  run: (context, options, _args, flags) => {
    const { overdue, from, to } = parsed(planDueSchema, flags)
    const window =
      from !== undefined && to !== undefined
        ? ({ kind: 'range', from, to } as const)
        : ({ kind: overdue ? 'overdue' : 'upcoming' } as const)
    return withStore(context, options, async (store) =>
      dueDates(store, window, localDay(context.clock())),
    )
  },
}
