import { decode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import { shippedMigration, upgradeCli } from '../../../../tests/support/upgrades/upgrades.ts'

const UNDER_TEST = shippedMigration('movement_titles')

describe('the movement_titles upgrade', () => {
  it('the movement_titles upgrade keeps every movement, its tags and its transfer', async () => {
    const cli = upgradeCli('movement-titles.sql', UNDER_TEST)
    const before = await cli.before(['account', 'list'])

    const movements = await cli.after(['movement', 'list'])
    const accounts = await cli.after(['account', 'list'])

    expect(before.code).toBe(0)
    expect(movements.code).toBe(0)
    expect(decode(movements.stdout)).toEqual({
      total: 3,
      movements: [
        {
          id: 'm003',
          date: '2026-11-21',
          account: 'a002',
          payee: 'From Wallet',
          amount: 10,
          currency: 'USD',
          category: null,
          tags: '',
          note: null,
          transfer: 'm002',
          title: null,
          units: null,
          balance: 10,
        },
        {
          id: 'm002',
          date: '2026-11-21',
          account: 'a001',
          payee: 'To Savings',
          amount: -10,
          currency: 'USD',
          category: null,
          tags: '',
          note: null,
          transfer: 'm003',
          title: null,
          units: null,
          balance: 98,
        },
        {
          id: 'm001',
          date: '2026-11-20',
          account: 'a001',
          payee: 'Uber',
          amount: -12.5,
          currency: 'USD',
          category: 'c001',
          tags: 'trip:lima-2026',
          note: 'airport',
          transfer: null,
          title: null,
          units: null,
          balance: 108,
        },
      ],
    })
    expect(accounts.stdout).toBe(before.stdout)
  })
})
