import { describe, expect, it } from 'vitest'
import { SILENT, expectLine, fakeQuaestor, remind } from '../support/reminders/reminders.ts'

const MONTH = 'month.ts'

const BROKEN = 'Quaestor: el apartado automático no está funcionando.'

function answering(answer: object, exitCode?: number): string {
  return fakeQuaestor('plan aside --pending --json', JSON.stringify(answer), exitCode)
}

function plan(name: string) {
  return { plan: 'k3ch', name, currency: 'USD', before: 0, after: 987 }
}

function month(outcome: string, plans: object[] = [], day = '2027-02') {
  return { dryRun: false, month: day, outcome, plans, free: null }
}

describe('the line of the month', () => {
  it('says what was set aside, with no amount and no name', () => {
    const quaestor = answering(month('done', [plan('Camera'), plan('Car insurance')]))

    expectLine(MONTH, quaestor, 'Quaestor: aparté lo de febrero para 2 planes.')
  })

  it('one plan', () => {
    const quaestor = answering(month('done', [plan('Camera')], '2027-01'))

    expectLine(MONTH, quaestor, 'Quaestor: aparté lo de enero para 1 plan.')
  })

  it('there is not enough', () => {
    expectLine(
      MONTH,
      answering(month('short', [plan('Camera')], '2027-12')),
      'Quaestor: no alcanza para apartar lo de diciembre. Dime cuánto apartar.',
    )
  })

  it('no account is chosen', () => {
    expectLine(
      MONTH,
      answering(month('no_accounts')),
      'Quaestor: no aparté lo de febrero. Falta elegir las cuentas.',
    )
  })

  it.for(['already', 'nothing'])('%s prints nothing', (outcome) => {
    expect(remind(MONTH, answering(month(outcome)))).toEqual(SILENT)
  })

  it.for([
    ['missing', undefined],
    ['failing', answering(month('done'), 1)],
    ['printing no JSON', fakeQuaestor('plan aside --pending --json', 'month: 2027-02')],
    ['printing no month', answering({ outcome: 'done', plans: [] })],
    ['printing a month that is not one', answering(month('done', [plan('Camera')], '2027-13'))],
    ['printing no plans', answering({ month: '2027-02', outcome: 'done' })],
    ['printing an unknown outcome', answering(month('later'))],
  ] as const)('a %s quaestor says that it is not working', ([, quaestor]) => {
    expectLine(MONTH, quaestor, BROKEN)
  })
})
