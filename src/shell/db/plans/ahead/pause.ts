import { addCents, amountOf } from '#core/ledger'
import { InvalidPlanError, NOT_PAUSED_MESSAGE } from '#core/plans'
import type { Store } from '../../database/database.types.ts'
import { loadRunningPlan } from '../plans.ts'
import type { Pause } from './ahead.types.ts'

export function refuseUnpausable(store: Store, id: string): void {
  const { kind, aside, every } = loadRunningPlan(store, id)
  if (kind === 'income' || aside || every === null)
    throw new InvalidPlanError(id, NOT_PAUSED_MESSAGE)
}

export function pauseOf(
  plan: { id: string; name: string },
  dates: number[],
  left: number | null,
): Pause {
  const row = { plan: plan.id, name: plan.name, dates: dates.length }
  if (left === null) return { ...row, needed: null, left: null }
  const lefts = [left]
  for (const cents of dates) lefts.push(addCents(lefts.at(-1)!, cents))
  const needed = lefts.findIndex((cents) => cents >= 0)
  if (needed === -1) return { ...row, needed: null, left: amountOf(lefts.at(-1)!) }
  return { ...row, needed, left: amountOf(lefts[needed]!) }
}
