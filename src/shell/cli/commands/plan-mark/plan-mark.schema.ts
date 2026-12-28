import { z } from 'zod'
import { dateText, fields, requiredText } from '../../invocation/input/input.schema.ts'
import { NOTHING_TO_MARK_MESSAGE } from './plan-mark.constants.ts'

const dateRef = { plan: requiredText, due: dateText }

const settlement = fields({ ...dateRef, movement: requiredText })

export const planMarkSchema = fields({
  settle: z.array(settlement).default([]),
  skip: z.array(fields(dateRef)).default([]),
  reopen: z.array(fields(dateRef)).default([]),
}).check((ctx) => {
  const { settle, skip, reopen } = ctx.value
  if (settle.length + skip.length + reopen.length === 0)
    ctx.issues.push({ code: 'custom', message: NOTHING_TO_MARK_MESSAGE, input: ctx.value })
})
