export const PLAN_KINDS = ['charge', 'occasion', 'income'] as const

export const MAX_EVERY = 120

export const MAX_NOTICE = 28

export const DAYS_AHEAD = 30

export const UNUSUAL_PERCENT = 25

export const PERCENT = 100

export const PLAN_PROBLEM_CODES = {
  NotFound: 'not_found',
  WrongDirection: 'wrong_direction',
  NotDue: 'not_due',
  AlreadyMarked: 'already_marked',
  Skipped: 'skipped',
  NotMarked: 'not_marked',
  NotAside: 'not_aside',
  NotEnoughAside: 'not_enough_aside',
  Ended: 'ended',
} as const

export const PLAN_RULE_MESSAGES = {
  automaticOnlyOnCharge: 'only a charge can be automatic',
  noticeMissing: 'a charge or an occasion paid by hand needs a notice',
  noticeRefused: 'an automatic plan or an income has no notice',
  asideRefused: 'nothing is set aside for an income',
} as const

export const ASIDE_HELD_MESSAGE = 'take out what is set aside first'

export const NOT_PAUSED_MESSAGE =
  'only a charge or an occasion that repeats, with no money set aside, can pause'

export const NO_FREQUENCY_MESSAGE = 'a plan that happens once has no frequency'

export const NO_MONTH_END_MESSAGE = 'a plan that happens once has no month end'

export const PLAN_KIND_NAMES = { charge: 'a charge', occasion: 'an occasion', income: 'an income' }
