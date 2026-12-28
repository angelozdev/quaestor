import { dryRun, fields, requiredText } from '../../invocation/input/input.schema.ts'

export const planEndSchema = fields({ code: requiredText, dryRun })
