import { REQUIRED_MESSAGE } from '../../invocation/input/input.constants.ts'
import { currencyCode, dateText, fields } from '../../invocation/input/input.schema.ts'
import { planAmount } from '../plan-fields/plan-fields.schema.ts'
import { DAY_AHEAD_MESSAGE, MAX_MONTHS_AHEAD } from './plan-ahead.constants.ts'

export function planAheadSchema(today: string) {
  const last = Temporal.PlainDate.from(today).add({ months: MAX_MONTHS_AHEAD }).toString()
  return fields({
    day: dateText.refine((day) => day >= today && day <= last, DAY_AHEAD_MESSAGE),
    price: planAmount.optional(),
    currency: currencyCode.optional(),
  })
    .refine(({ price, currency }) => currency === undefined || price !== undefined, {
      path: ['price'],
      error: REQUIRED_MESSAGE,
    })
    .refine(({ price, currency }) => price === undefined || currency !== undefined, {
      path: ['currency'],
      error: REQUIRED_MESSAGE,
    })
    .transform(({ day, price: cents, currency }) => ({
      day,
      price: cents === undefined || currency === undefined ? null : { cents, currency },
    }))
}
