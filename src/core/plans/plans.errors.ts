import { RefusedError } from '#core/errors'

export class EndedError extends RefusedError {
  constructor(plan: string) {
    super('ended', `plan ${plan} has ended`, { kind: 'plan', value: plan })
  }
}

export class InvalidPlanError extends RefusedError {
  constructor(plan: string, message: string) {
    super('invalid_plan', message, { plan })
  }
}

export class MarkedDatesError extends RefusedError {
  constructor(plan: string, last: string) {
    super('marked_dates', `plan ${plan} is marked up to ${last}: its next date must be after it`, {
      plan,
      last,
    })
  }
}

export class SkippedDateError extends RefusedError {
  constructor(plan: string, last: string) {
    super('marked_dates', `plan ${plan} is skipped on ${last}: reopen it first`, { plan, last })
  }
}

export class OverdueDatesError extends RefusedError {
  constructor(plan: string, dates: string[]) {
    const count = dates.length
    super(
      'overdue_dates',
      `plan ${plan} has ${count} overdue ${count === 1 ? 'date: settle or skip it' : 'dates: settle or skip them'} first`,
      { plan, dates },
    )
  }
}
