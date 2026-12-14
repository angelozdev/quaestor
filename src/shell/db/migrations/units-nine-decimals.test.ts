import { decode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import { shippedMigration, upgradeCli } from '../../../../tests/support/upgrades/upgrades.ts'

const UNDER_TEST = shippedMigration('units_nine_decimals')

type Listed = {
  id: string
  date: string
  account: string
  payee: string
  amount: number
  category: string | null
  transfer: string | null
  title: string | null
  units: number | null
  balance: number
}

function listed(
  row: Partial<Listed> & Pick<Listed, 'id' | 'date' | 'account' | 'payee' | 'amount'>,
) {
  return {
    currency: 'USD',
    category: null,
    tags: '',
    note: null,
    transfer: null,
    title: null,
    units: null,
    balance: 0,
    ...row,
  }
}

describe('the units_nine_decimals upgrade', () => {
  it('the units_nine_decimals upgrade multiplies every stored units by 10 and changes nothing else', async () => {
    const cli = upgradeCli('units-nine-decimals.sql', UNDER_TEST)
    const before = await cli.before(['account', 'list'])

    const movements = await cli.after(['movement', 'list'])
    const holdings = await cli.after(['holding', 'list'])
    const accounts = await cli.after(['account', 'list'])

    expect(before.code).toBe(0)
    expect(decode(movements.stdout)).toEqual({
      total: 7,
      movements: [
        listed({
          id: 'm007',
          date: '2026-11-25',
          account: 'a002',
          payee: 'From Broker',
          amount: 10,
          transfer: 'm006',
          balance: 10,
        }),
        listed({
          id: 'm006',
          date: '2026-11-25',
          account: 'a001',
          payee: 'To Savings',
          amount: -10,
          transfer: 'm007',
          balance: 4685.49,
        }),
        listed({
          id: 'm005',
          date: '2026-11-24',
          account: 'a001',
          payee: 'Uber',
          amount: -12.5,
          category: 'c001',
          balance: 4695.49,
        }),
        listed({
          id: 'm004',
          date: '2026-11-23',
          account: 'a001',
          payee: 'BTC',
          amount: -0.01,
          title: 'BTC',
          units: 1e-8,
          balance: 4707.99,
        }),
        listed({
          id: 'm003',
          date: '2026-11-22',
          account: 'a001',
          payee: 'BTC',
          amount: -12,
          title: 'BTC',
          units: 0.00012345,
          balance: 4708,
        }),
        listed({
          id: 'm002',
          date: '2026-11-21',
          account: 'a001',
          payee: 'VTI',
          amount: 320,
          title: 'VTI',
          units: -1,
          balance: 4720,
        }),
        listed({
          id: 'm001',
          date: '2026-11-20',
          account: 'a001',
          payee: 'VTI',
          amount: -600,
          title: 'VTI',
          units: 2,
          balance: 4400,
        }),
      ],
    })
    expect(decode(holdings.stdout)).toEqual({
      holdings: [
        { account: 'a001', title: 'BTC', units: 0.00012346 },
        { account: 'a001', title: 'VTI', units: 1 },
      ],
    })
    expect(accounts.stdout).toBe(before.stdout)
  })
})
