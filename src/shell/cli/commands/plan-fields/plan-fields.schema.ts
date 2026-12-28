import { z } from 'zod'
import { MAX_EVERY, MAX_NOTICE } from '#core/plans'
import { amountText, requiredText } from '../../invocation/input/input.schema.ts'
import {
  ABOVE_ZERO_MESSAGE,
  DIGITS_PATTERN,
  EVERY_MESSAGE,
  NOTICE_MESSAGE,
} from './plan-fields.constants.ts'

function wholeNumber(min: number, max: number, message: string) {
  return requiredText.pipe(
    z
      .string()
      .regex(DIGITS_PATTERN, message)
      .transform(Number)
      .refine((number) => number >= min && number <= max, message),
  )
}

export const switchedOn = z.boolean().default(false)

export const planAmount = amountText.refine((cents) => cents > 0, ABOVE_ZERO_MESSAGE)

export const everyText = wholeNumber(1, MAX_EVERY, EVERY_MESSAGE)

export const noticeText = wholeNumber(0, MAX_NOTICE, NOTICE_MESSAGE)

export const noteText = z
  .string()
  .trim()
  .transform((note) => note || null)
