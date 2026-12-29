import { z } from 'zod'
import { REQUIRED_MESSAGE } from '../../invocation/input/input.constants.ts'
import {
  fields,
  nonZeroAmount,
  requiredText,
  wrongOr,
} from '../../invocation/input/input.schema.ts'
import { NOTHING_TO_SET_ASIDE_MESSAGE } from './plan-aside.constants.ts'

const entry = fields({ plan: requiredText, amount: nonZeroAmount }).transform(
  ({ plan, amount }) => ({ plan, cents: amount }),
)

export const planAsideSchema = fields({
  entries: z.array(entry, wrongOr(REQUIRED_MESSAGE)).min(1, NOTHING_TO_SET_ASIDE_MESSAGE),
})
