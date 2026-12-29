import { z } from 'zod'
import { dryRun, fields, requiredText } from '../../invocation/input/input.schema.ts'

export const planPoolSchema = fields({ accounts: z.array(requiredText), dryRun })
