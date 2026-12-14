export const ACCOUNT_TYPES = ['savings', 'debit', 'credit', 'cash'] as const

export const GROUP_KINDS = ['income', 'spending', 'outside'] as const

export const LOCAL_CURRENCY = 'COP'

export const ID_ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz'

export const ID_LENGTH = 4

export const AMOUNT_PATTERN = /^-?\d+(\.\d{1,2})?$/

export const MAX_PRINTED_CENTS = 999_999_999_999_999

export const UNITS_PATTERN = /^-?\d+(\.\d{1,9})?$/

export const MAX_UNITS = 999_999_999_999_999

export const RATE_PATTERN = /^\d+(\.\d{1,2})?$/

export const TAG_PATTERN = /^[a-z0-9:-]+$/

export const TITLE_PATTERN = /^[A-Z0-9.-]{1,12}$/

export const DECIMAL_DIGITS = 2

export const UNIT_DIGITS = 9

export const CENTS_PER_UNIT = 100

export const UNITS_PER_WHOLE = 1_000_000_000

export const CURRENCIES = new Set(Intl.supportedValuesOf('currency'))

export const PROBLEM_CODES = {
  NotFound: 'not_found',
  CurrencyMismatch: 'currency_mismatch',
  BeforeOpening: 'before_opening',
  SameAccountTransfer: 'same_account_transfer',
  Archived: 'archived',
  NotEnoughUnits: 'not_enough_units',
} as const

export const DIACRITICS = /\p{M}/gu
