import { z } from 'zod'
import { dateText, fields, requiredText } from '../../invocation/input/input.schema.ts'
import { NOTHING_TO_MARK_MESSAGE } from './plan-mark.constants.ts'

const settlement = fields({ plan: requiredText, due: dateText, movement: requiredText })

export const planMarkSchema = fields({
  settle: z.array(settlement).default([]),
}).check((ctx) => {
  if (ctx.value.settle.length === 0)
    ctx.issues.push({ code: 'custom', message: NOTHING_TO_MARK_MESSAGE, input: ctx.value })
})
