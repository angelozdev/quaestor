import { z } from 'zod'
import {
  AMOUNT_PATTERN,
  LOCAL_CURRENCY,
  MAX_PRINTED_CENTS,
  MAX_UNITS,
  RATE_PATTERN,
  TAG_PATTERN,
  TITLE_PATTERN,
  UNITS_PATTERN,
  centsOf,
  isCurrency,
  unitsOf,
} from '#core/ledger'
import {
  AMOUNT_MESSAGE,
  AMOUNT_TOO_LARGE_MESSAGE,
  CURRENCY_MESSAGE,
  DATE_MESSAGE,
  EMOJI_MESSAGE,
  EMOJI_PATTERN,
  LOCAL_CURRENCY_MESSAGE,
  RATE_MESSAGE,
  RATE_TOO_LARGE_MESSAGE,
  REQUIRED_MESSAGE,
  TAG_MESSAGE,
  TITLE_MESSAGE,
  UNITS_MESSAGE,
  UNITS_TOO_LARGE_MESSAGE,
  UNKNOWN_KEY_MESSAGE,
  ZERO_AMOUNT_MESSAGE,
} from './input.constants.ts'

export function wrongOr(message: string) {
  return {
    error: (issue: { input?: unknown }) => (issue.input === undefined ? REQUIRED_MESSAGE : message),
  }
}

function listOf(values: readonly string[]): string {
  return `${values.slice(0, -1).join(', ')} or ${values.at(-1)}`
}

export const requiredText = z.string(wrongOr(REQUIRED_MESSAGE)).trim().min(1, REQUIRED_MESSAGE)

export const dateText = z.iso.date(wrongOr(DATE_MESSAGE))

export const amountText = z
  .string(wrongOr(AMOUNT_MESSAGE))
  .regex(AMOUNT_PATTERN, AMOUNT_MESSAGE)
  .transform(centsOf)
  .refine(Number.isSafeInteger, { error: AMOUNT_TOO_LARGE_MESSAGE, abort: true })

export const nonZeroAmount = amountText.refine((cents) => cents !== 0, {
  error: ZERO_AMOUNT_MESSAGE,
  abort: true,
})

export const unitsText = z
  .string(wrongOr(UNITS_MESSAGE))
  .regex(UNITS_PATTERN, UNITS_MESSAGE)
  .transform(unitsOf)
  .refine((units) => units !== 0, { error: ZERO_AMOUNT_MESSAGE, abort: true })
  .refine((units) => Math.abs(units) <= MAX_UNITS, { error: UNITS_TOO_LARGE_MESSAGE, abort: true })

export const currencyCode = z.string(wrongOr(CURRENCY_MESSAGE)).refine(isCurrency, CURRENCY_MESSAGE)

export const foreignCurrency = currencyCode.refine(
  (currency) => currency !== LOCAL_CURRENCY,
  LOCAL_CURRENCY_MESSAGE,
)

export const rateText = z
  .string(wrongOr(RATE_MESSAGE))
  .regex(RATE_PATTERN, RATE_MESSAGE)
  .transform(centsOf)
  .refine((rate) => rate > 0, { error: RATE_MESSAGE, abort: true })
  .refine((rate) => rate <= MAX_PRINTED_CENTS, { error: RATE_TOO_LARGE_MESSAGE, abort: true })

export const emojiText = z.string(wrongOr(EMOJI_MESSAGE)).regex(EMOJI_PATTERN, EMOJI_MESSAGE)

export const tagText = z.string(wrongOr(TAG_MESSAGE)).regex(TAG_PATTERN, TAG_MESSAGE)

export const titleText = z.string(wrongOr(TITLE_MESSAGE)).regex(TITLE_PATTERN, TITLE_MESSAGE)

export const dryRun = z.boolean().default(false)

export function oneOf<const T extends readonly [string, ...string[]]>(values: T) {
  return z.enum(values, wrongOr(`must be one of ${listOf(values)}`))
}

export function fields<T extends z.core.$ZodShape>(shape: T) {
  return z.strictObject(shape, {
    error: (issue) => (issue.code === 'unrecognized_keys' ? UNKNOWN_KEY_MESSAGE : undefined),
  })
}
