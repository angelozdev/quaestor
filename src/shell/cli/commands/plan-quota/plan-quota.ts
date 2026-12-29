import { localDay } from '#core/plans'
import { planQuotas } from '#shell/db/plans'
import { withStore } from '../../invocation/with-store/with-store.ts'
import type { CliCommand } from '../../main/main.types.ts'

export const planQuotaCommand: CliCommand = {
  name: 'quota',
  group: 'plan',
  description: 'what to set aside this month for each plan with aside',
  run: (context, options) =>
    withStore(context, options, async (store) => planQuotas(store, localDay(context.clock()))),
}
