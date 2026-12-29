import { dateText, fields } from '../../invocation/input/input.schema.ts'
import { DAY_AHEAD_MESSAGE, MAX_MONTHS_AHEAD } from './plan-ahead.constants.ts'

export function planAheadSchema(today: string) {
  const last = Temporal.PlainDate.from(today).add({ months: MAX_MONTHS_AHEAD }).toString()
  return fields({
    day: dateText.refine((day) => day >= today && day <= last, DAY_AHEAD_MESSAGE),
  })
}
