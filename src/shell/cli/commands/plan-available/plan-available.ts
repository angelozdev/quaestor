import { localDay } from '#core/plans'
import { availableMoney } from '#shell/db/plans'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'

export const planAvailableCommand: CliCommand = {
  name: 'available',
  group: 'plan',
  description: 'what can be spent this month after what is set aside and still to pay',
  run: (context, options) =>
    withStore(context, options, async (store) => availableMoney(store, localDay(context.clock()))),
}
