import { PLAN_KINDS, brokenRules, isMonthEnd, type PlanRule } from '#core/plans'
import { REQUIRED_MESSAGE } from '../../invocation/input/input.constants.ts'
import {
  currencyCode,
  dateText,
  dryRun,
  fields,
  oneOf,
  requiredText,
} from '../../invocation/input/input.schema.ts'
import { MONTH_END_MESSAGE } from '../plan-fields/plan-fields.constants.ts'
import {
  everyText,
  noteText,
  noticeText,
  planAmount,
  switchedOn,
} from '../plan-fields/plan-fields.schema.ts'
import {
  ASIDE_REFUSED_MESSAGE,
  AUTOMATIC_REFUSED_MESSAGE,
  MONTH_END_AND_ONCE_MESSAGE,
  NOTICE_REFUSED_MESSAGE,
  ONCE_AND_EVERY_MESSAGE,
} from './plan-add.constants.ts'

const RULE_ISSUES: Record<PlanRule, [field: string, message: string]> = {
  automaticOnlyOnCharge: ['automatic', AUTOMATIC_REFUSED_MESSAGE],
  noticeMissing: ['notice', REQUIRED_MESSAGE],
  noticeRefused: ['notice', NOTICE_REFUSED_MESSAGE],
  asideRefused: ['aside', ASIDE_REFUSED_MESSAGE],
}

export const planAddSchema = fields({
  name: requiredText,
  kind: oneOf(PLAN_KINDS),
  amount: planAmount,
  currency: currencyCode,
  every: everyText.optional(),
  once: switchedOn,
  next: dateText,
  monthEnd: switchedOn,
  notice: noticeText.optional(),
  varies: switchedOn,
  automatic: switchedOn,
  aside: switchedOn,
  note: noteText.optional(),
  dryRun,
}).superRefine(({ kind, every, once, next, monthEnd, notice, automatic, aside }, context) => {
  const refuse = (field: string, message: string) =>
    context.addIssue({ code: 'custom', path: [field], message })
  for (const rule of brokenRules({ kind, automatic, aside, notice: notice ?? null }))
    refuse(...RULE_ISSUES[rule])
  if (!once && every === undefined) refuse('every', REQUIRED_MESSAGE)
  if (once && every !== undefined) refuse('once', ONCE_AND_EVERY_MESSAGE)
  if (once && monthEnd) refuse('monthEnd', MONTH_END_AND_ONCE_MESSAGE)
  else if (monthEnd && !isMonthEnd(next)) refuse('monthEnd', MONTH_END_MESSAGE)
})
