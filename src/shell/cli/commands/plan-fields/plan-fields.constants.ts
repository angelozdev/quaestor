import { MAX_EVERY, MAX_NOTICE } from '#core/plans'

export const MONTH_END_DAY = 31

export const MONTH_END_MESSAGE = 'needs a next date on the last day of its month'

export const DIGITS_PATTERN = /^\d+$/

export const ABOVE_ZERO_MESSAGE = 'must be above 0'

export const EVERY_MESSAGE = `must be a whole number of months from 1 to ${MAX_EVERY}`

export const NOTICE_MESSAGE = `must be a whole number of days from 0 to ${MAX_NOTICE}`
