import { z } from 'zod'
import { PLAN_KINDS, isMonthEnd } from '#core/plans'
import { REQUIRED_MESSAGE } from '../../invocation/input/input.constants.ts'
import {
  currencyCode,
  dateText,
  dryRun,
  fields,
  oneOf,
  requiredText,
} from '../../invocation/input/input.schema.ts'
import { everyText, noteText, noticeText, planAmount } from '../plan-fields/plan-fields.schema.ts'
import {
  AUTOMATIC_REFUSED_MESSAGE,
  MONTH_END_MESSAGE,
  NOTICE_REFUSED_MESSAGE,
} from './plan-add.constants.ts'

const switchedOn = z.boolean().default(false)

export const planAddSchema = fields({
  name: requiredText,
  kind: oneOf(PLAN_KINDS),
  amount: planAmount,
  currency: currencyCode,
  every: everyText,
  next: dateText,
  monthEnd: switchedOn,
  notice: noticeText.optional(),
  varies: switchedOn,
  automatic: switchedOn,
  note: noteText.optional(),
  dryRun,
}).superRefine(({ kind, next, monthEnd, notice, automatic }, context) => {
  const refuse = (field: string, message: string) =>
    context.addIssue({ code: 'custom', path: [field], message })
  const paidByHand = kind === 'occasion' || (kind === 'charge' && !automatic)
  if (automatic && kind !== 'charge') refuse('automatic', AUTOMATIC_REFUSED_MESSAGE)
  if (paidByHand && notice === undefined) refuse('notice', REQUIRED_MESSAGE)
  if (!paidByHand && notice !== undefined) refuse('notice', NOTICE_REFUSED_MESSAGE)
  if (monthEnd && !isMonthEnd(next)) refuse('monthEnd', MONTH_END_MESSAGE)
})
