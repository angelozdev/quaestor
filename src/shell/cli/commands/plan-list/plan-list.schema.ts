import { z } from 'zod'
import { fields } from '../../invocation/input/input.schema.ts'

export const planListSchema = fields({ all: z.boolean().default(false) })
