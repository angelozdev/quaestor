import { z } from 'zod'
import { isMonthEnd } from '#core/plans'
import { dateText, dryRun, fields, requiredText } from '../../invocation/input/input.schema.ts'
import { MONTH_END_MESSAGE } from '../plan-fields/plan-fields.constants.ts'
import {
  everyText,
  noteText,
  noticeText,
  planAmount,
  switchedOn,
} from '../plan-fields/plan-fields.schema.ts'
import {
  AUTOMATIC_AND_MANUAL_MESSAGE,
  NEXT_NEEDED_MESSAGE,
  NOTHING_TO_CHANGE_MESSAGE,
  VARIES_AND_FIXED_MESSAGE,
} from './plan-edit.constants.ts'

export const planEditSchema = fields({
  code: requiredText,
  name: requiredText.optional(),
  amount: planAmount.optional(),
  every: everyText.optional(),
  next: dateText.optional(),
  monthEnd: switchedOn,
  notice: noticeText.optional(),
  varies: switchedOn,
  fixed: switchedOn,
  automatic: switchedOn,
  manual: switchedOn,
  note: noteText.optional(),
  aside: z.boolean().optional(),
  dryRun,
}).superRefine(({ code: _code, dryRun: _dryRun, aside, ...flags }, context) => {
  const refuse = (path: string[], message: string) =>
    context.addIssue({ code: 'custom', path, message })
  const { next, monthEnd, varies, fixed, automatic, manual } = flags
  const unchanged = Object.values(flags).every((flag) => flag === undefined || flag === false)
  if (unchanged && aside === undefined) refuse([], NOTHING_TO_CHANGE_MESSAGE)
  if (varies && fixed) refuse(['fixed'], VARIES_AND_FIXED_MESSAGE)
  if (automatic && manual) refuse(['manual'], AUTOMATIC_AND_MANUAL_MESSAGE)
  if (monthEnd && next === undefined) refuse(['monthEnd'], NEXT_NEEDED_MESSAGE)
  if (monthEnd && next !== undefined && !isMonthEnd(next)) refuse(['monthEnd'], MONTH_END_MESSAGE)
})
