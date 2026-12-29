import { describe, expect, it } from 'vitest'
import {
  expectLine as expectLineOf,
  fakeQuaestor as quaestorAnswering,
  remind as remindWith,
} from '../support/reminders/reminders.ts'

const OVERDUE = 'overdue.ts'

const BROKEN = 'Quaestor: el aviso de pagos vencidos no está funcionando.'

function row(name: string, due: string, overrides: object = {}) {
  return {
    kind: 'charge',
    name,
    due,
    automatic: false,
    expected: 987,
    currency: 'USD',
    ...overrides,
  }
}

function answer(dates: object[]): string {
  return JSON.stringify({ today: '2027-01-09', dates, payments: [] })
}

function fakeQuaestor(stdout: string, exitCode?: number): string {
  return quaestorAnswering('plan due --overdue --json', stdout, exitCode)
}

function remind(quaestor: string) {
  return remindWith(OVERDUE, quaestor)
}

function expectLine(quaestor: string | undefined, line: string) {
  expectLineOf(OVERDUE, quaestor, line)
}

describe('the overdue reminder', () => {
  it('one overdue charge', () => {
    expectLine(
      fakeQuaestor(answer([row('Rent', '2027-01-05')])),
      'Quaestor: no veo el pago de Rent, vencía el 2027-01-05.',
    )
  })

  it('several', () => {
    const dates = [row('Rent', '2027-01-05'), row('Power', '2027-01-07'), row('Rent', '2027-01-08')]

    expectLine(
      fakeQuaestor(answer(dates)),
      'Quaestor: no veo 3 pagos vencidos: Rent (2027-01-05), Power (2027-01-07), Rent (2027-01-08).',
    )
  })

  it('nothing overdue prints nothing', () => {
    expect(remind(fakeQuaestor(answer([])))).toEqual({ status: 0, stdout: '', stderr: '' })
  })

  it('automatic charges and income stay out', () => {
    const left = [
      row('Gym', '2027-01-02', { automatic: true }),
      row('Salary', '2027-01-03', { kind: 'income' }),
    ]

    expect(remind(fakeQuaestor(answer(left)))).toEqual({ status: 0, stdout: '', stderr: '' })
    expectLine(
      fakeQuaestor(answer([...left, row('Rent', '2027-01-05')])),
      'Quaestor: no veo el pago de Rent, vencía el 2027-01-05.',
    )
  })

  it('no amount is ever in the line', () => {
    const { stdout } = remind(
      fakeQuaestor(answer([row('Rent', '2027-01-05'), row('Power', '2027-01-07')])),
    )

    expect(stdout).toContain('Rent')
    expect(stdout).not.toMatch(/987|USD/)
  })

  it.for([
    ['missing', undefined],
    ['failing', fakeQuaestor(answer([]), 1)],
    ['printing no JSON', fakeQuaestor('dates[0]:')],
    ['printing no dates', fakeQuaestor('{}')],
    ['printing a row with no name', fakeQuaestor(answer([row('Rent', '2027-01-05', { name: 7 })]))],
    ['printing a row with no date', fakeQuaestor(answer([row('Rent', 'soon')]))],
  ] as const)('a %s quaestor says that the reminder is not working', ([, quaestor]) => {
    expectLine(quaestor, BROKEN)
  })
})
