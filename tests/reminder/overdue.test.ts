import { spawnSync } from 'node:child_process'
import { copyFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { REPO_ROOT } from '#shell/cli'
import { tempDir } from '../support/temp-dir/temp-dir.ts'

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

function fakeQuaestor(stdout: string, exitCode = 0): string {
  return `#!/bin/sh
[ "$*" = "plan due --overdue --json" ] || exit 64
echo 'env: test' >&2
printf '%s' '${stdout}'
exit ${exitCode}
`
}

function remind(quaestor?: string) {
  const dir = tempDir('quaestor-reminder-')
  const copy = join(dir, 'overdue.ts')
  copyFileSync(join(REPO_ROOT, 'tools', 'reminder', 'overdue.ts'), copy)
  if (quaestor !== undefined) writeFileSync(join(dir, 'quaestor'), quaestor, { mode: 0o755 })

  const { status, stdout, stderr } = spawnSync(process.execPath, [copy], {
    cwd: dir,
    env: { PATH: dir },
    encoding: 'utf8',
  })

  return { status, stdout, stderr }
}

function shown(line: string) {
  const hookSpecificOutput = { hookEventName: 'SessionStart', additionalContext: line }
  return { systemMessage: line, hookSpecificOutput }
}

function expectLine(quaestor: string | undefined, line: string) {
  const { status, stdout, stderr } = remind(quaestor)

  expect({ status, stderr }).toEqual({ status: 0, stderr: '' })
  expect(JSON.parse(stdout)).toEqual(shown(line))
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
