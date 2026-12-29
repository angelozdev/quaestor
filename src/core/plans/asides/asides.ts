import { amountOf, divideCents } from '#core/ledger'
import { PLAN_PROBLEM_CODES } from '../plans.constants.ts'
import { missingPlan, problemList } from '../plans.ts'
import type { PlanProblem } from '../plans.types.ts'
import type { AsideEntry, AsidePlan, AsideStep, Quota, QuotaAsk } from './asides.types.ts'

function changeOf(step: AsideStep, held: number, uncovered: Map<string, number>): number {
  if (step.movement === null) return step.cents
  const left = uncovered.get(step.movement) ?? Math.abs(step.cents)
  const taken = Math.min(held, left)
  uncovered.set(step.movement, left - taken)
  return -taken
}

export function runningSteps(
  steps: AsideStep[],
  currencies: Map<string, string>,
): (AsideStep & { balance: number })[] {
  const held = new Map<string, number>()
  const uncovered = new Map<string, number>()
  return steps.map((step) => {
    const before = held.get(step.plan) ?? 0
    const counts = step.currency === currencies.get(step.plan)
    const balance = Math.max(before + (counts ? changeOf(step, before, uncovered) : 0), 0)
    held.set(step.plan, balance)
    return { ...step, balance }
  })
}

function entryRefusal(
  { plan, cents }: AsideEntry,
  found: AsidePlan | undefined,
): readonly [code: string, message: string] | null {
  if (found === undefined) return missingPlan(plan)
  const { currency, aside, ended, held } = found
  if (ended) return [PLAN_PROBLEM_CODES.Ended, `plan ${plan} has ended`] as const
  if (!aside)
    return [
      PLAN_PROBLEM_CODES.NotAside,
      `plan ${plan} is not one to set aside for: edit it with --aside first`,
    ] as const
  if (held + cents >= 0) return null
  return [
    PLAN_PROBLEM_CODES.NotEnoughAside,
    `plan ${plan} holds ${amountOf(held)} ${currency}: ${amountOf(-cents)} cannot be taken out`,
  ] as const
}

export function checkEntries(entries: AsideEntry[], plans: Map<string, AsidePlan>): PlanProblem[] {
  const running = new Map(plans)
  return entries.flatMap((entry, index) => {
    const found = running.get(entry.plan)
    const refusal = entryRefusal(entry, found)
    const { problems, refuse } = problemList(`entries[${index}]`)
    if (refusal) refuse(...refusal)
    else running.set(entry.plan, { ...found!, held: found!.held + entry.cents })
    return problems
  })
}

export function coverInOrder(owed: number[], held: number): number[] {
  let rest = held
  return owed.map((cents) => {
    const covered = Math.min(cents, rest)
    rest -= covered
    return covered
  })
}

function monthOf(date: string) {
  return Temporal.PlainDate.from(date).toPlainYearMonth()
}

function monthsLeft(today: string, due: string): number {
  const { months } = monthOf(today).until(monthOf(due), { largestUnit: 'months' })
  return Math.max(months + 1, 1)
}

export function quotaOf({ expected, held, thisMonth, due, today }: QuotaAsk): Quota {
  const missing = Math.max(expected - held, 0)
  const months = monthsLeft(today, due)
  const put = Math.max(thisMonth, 0)
  const quota = divideCents(Math.min(missing + put, expected), months)
  const pending = months === 1 ? missing : Math.max(quota - put, 0)
  return { missing, months, quota, pending }
}
