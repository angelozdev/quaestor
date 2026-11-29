import { fields, requiredText } from '../../invocation/input/input.schema.ts'

export const holdingListSchema = fields({ account: requiredText.optional() })
