import { dryRun, fields, titleText } from '../../invocation/input/input.schema.ts'

export const titleAddSchema = fields({ symbol: titleText, dryRun })
