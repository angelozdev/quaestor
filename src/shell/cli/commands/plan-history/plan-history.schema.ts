import { fields, requiredText } from '../../invocation/input/input.schema.ts'

export const planHistorySchema = fields({ code: requiredText })
