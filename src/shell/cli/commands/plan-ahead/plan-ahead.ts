import { localDay } from '#core/plans'
import { moneyAhead } from '#shell/db/plans'
import { parsed } from '../../invocation/input/input.ts'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'
import { planAheadSchema } from './plan-ahead.schema.ts'

export const planAheadCommand: CliCommand = {
  name: 'ahead',
  group: 'plan',
  description: 'what will be available on a day ahead, if every plan happens as expected',
  arguments: [{ name: 'day', description: 'up to 24 months ahead, such as 2027-07-15' }],
  options: [
    { flags: '--price <amount>', description: 'what he wants to buy that day, such as "800"' },
    { flags: '--currency <code>', description: 'the currency of the price, such as USD' },
    { flags: '--pausing <plan>', description: 'say how many dates of this plan he would skip' },
  ],
  run: (context, options, args, flags) => {
    const today = localDay(context.clock())
    const request = parsed(planAheadSchema(today), { day: args[0], ...flags })
    return withStore(context, options, async (store) => moneyAhead(store, request, today))
  },
}
