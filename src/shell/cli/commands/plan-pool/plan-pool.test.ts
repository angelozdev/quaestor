import { decode, encode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import { addAccount } from '../../../../../tests/support/books/books.ts'
import { planCli, pool, poolOf } from '../../../../../tests/support/plans/plans.ts'
import { notFound } from '../../../../../tests/support/refusals/refusals.ts'
import { expectWrite } from '../../../../../tests/support/writes/writes.ts'

const TODAY = '2027-01-08'

async function threeAccounts() {
  const cli = planCli(TODAY)
  const card = await addAccount(cli, 'Card', 'USD', '-20')
  const bank = await addAccount(cli, 'Bank', 'COP', '900000')
  const empty = await addAccount(cli, 'Alex', 'USD', '0')
  return {
    cli,
    bank,
    card,
    empty,
    bankRow: { account: bank, name: 'Bank', currency: 'COP', balance: 900000 },
    cardRow: { account: card, name: 'Card', currency: 'USD', balance: -20 },
  }
}

async function listedPool(cli: ReturnType<typeof planCli>, account: string) {
  const { stdout } = await pool(cli, [account], '--dry-run')
  return (decode(stdout) as { before: unknown[] }).before
}

function archived(account: string): string {
  const message = `account ${account} is archived`
  const error = { code: 'archived', kind: 'account', value: account, message }
  return `env: test\n${encode({ error })}\n`
}

describe('quaestor plan pool', () => {
  it('plan pool replaces the whole list', async () => {
    const { cli, bank, card, bankRow, cardRow } = await threeAccounts()

    const first = await pool(cli, [card, bank])
    const second = await pool(cli, [card, card])

    expectWrite(first, false, { before: [], after: [bankRow, cardRow] })
    expectWrite(second, false, { before: [bankRow, cardRow], after: [cardRow] })
  })

  it('an unknown account is not_found and an archived one archived, and nothing is written', async () => {
    const { cli, bank, card, empty, bankRow } = await threeAccounts()
    await poolOf(cli, bank)
    await cli.run(['account', 'archive', empty])

    const unknown = await pool(cli, [card, 'zzzz'])
    const closed = await pool(cli, [card, empty])

    expect(unknown).toEqual({ code: 1, stdout: '', stderr: notFound('account', 'zzzz') })
    expect(closed).toEqual({ code: 1, stdout: '', stderr: archived(empty) })
    expect(await listedPool(cli, bank)).toEqual([bankRow])
  })

  it('--dry-run on plan pool writes nothing', async () => {
    const { cli, bank, bankRow } = await threeAccounts()

    const run = await pool(cli, [bank], '--dry-run')

    expectWrite(run, true, { before: [], after: [bankRow] })
    expect(await listedPool(cli, bank)).toEqual([])
  })

  it('an account of the list archived later leaves the comparison', async () => {
    const { cli, bank, empty, bankRow } = await threeAccounts()
    await poolOf(cli, bank, empty)

    await cli.run(['account', 'archive', empty])
    const { stdout } = await cli.run(['plan', 'quota'])

    expect(decode(stdout)).toMatchObject({ accounts: [bankRow], totals: { accounts: 900000 } })
    expect(await listedPool(cli, bank)).toEqual([bankRow])
  })
})
