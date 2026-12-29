import { decode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import { shippedMigration, upgradeCli } from '../../../../tests/support/upgrades/upgrades.ts'

const UNDER_TEST = shippedMigration('once_plans')

const COMMANDS = [
  ['plan', 'list', '--all'],
  ['plan', 'due', '--from', '2027-01-01', '--to', '2027-12-31'],
  ['plan', 'quota'],
]

describe('the once_plans upgrade', () => {
  it('the once_plans upgrade keeps every plan and its marks', async () => {
    const cli = upgradeCli('once-plans.sql', UNDER_TEST)
    await cli.before(['rate', 'set', 'USD', '4000'])
    const before = []
    for (const command of COMMANDS) before.push(await cli.before(command))

    const after = []
    for (const command of COMMANDS) after.push(await cli.after(command))

    expect(before.map(({ code }) => code)).toEqual([0, 0, 0])
    expect(decode(before[0]!.stdout)).toMatchObject({ plans: [{ id: 'p001' }, { id: 'p002' }] })
    expect(after.map(({ stdout }) => stdout)).toEqual(before.map(({ stdout }) => stdout))
  })
})
