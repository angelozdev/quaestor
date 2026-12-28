import { z } from 'zod'
import { REQUIRED_MESSAGE } from '../../invocation/input/input.constants.ts'
import { dateText, fields } from '../../invocation/input/input.schema.ts'
import { OVERDUE_RANGE_MESSAGE, RANGE_ORDER_MESSAGE } from './plan-due.constants.ts'

export const planDueSchema = fields({
  overdue: z.boolean().default(false),
  from: dateText.optional(),
  to: dateText.optional(),
}).superRefine(({ overdue, from, to }, context) => {
  const refuse = (field: string, message: string) =>
    context.addIssue({ code: 'custom', path: [field], message })
  const ranged = from !== undefined || to !== undefined
  if (overdue && ranged) refuse('overdue', OVERDUE_RANGE_MESSAGE)
  if (ranged && from === undefined) refuse('from', REQUIRED_MESSAGE)
  if (ranged && to === undefined) refuse('to', REQUIRED_MESSAGE)
  if (from !== undefined && to !== undefined && to < from) refuse('to', RANGE_ORDER_MESSAGE)
})
