import { decode, encode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import {
  addAccount,
  addCategory,
  addTitle,
  spend,
  trade,
  transfer,
  write,
} from '../../../../../tests/support/books/books.ts'
import { ledgerCli } from '../../../../../tests/support/ledger/ledger.ts'
import type { LedgerCli } from '../../../../../tests/support/ledger/ledger.types.ts'
import { alreadyExists, notFound } from '../../../../../tests/support/refusals/refusals.ts'
import { expectWrite } from '../../../../../tests/support/writes/writes.ts'

function archive(cli: LedgerCli, code: string, ...flags: string[]) {
  return cli.run(['account', 'archive', code, ...flags])
}

function unarchive(cli: LedgerCli, code: string, ...flags: string[]) {
  return cli.run(['account', 'unarchive', code, ...flags])
}

function alex(id: string, archived: boolean) {
  return {
    id,
    emoji: '🏦',
    name: 'Alex',
    type: 'debit',
    currency: 'USD',
    archived,
    openingAmount: 0,
    openingDate: '2026-01-05',
    balance: 0,
  }
}

function balanceNotZero(account: string): string {
  const message = `account ${account} holds 120.5 USD; only an account at 0 can be archived`
  const error = { code: 'balance_not_zero', account, currency: 'USD', balance: 120.5, message }
  return `env: test\n${encode({ error })}\n`
}

function holdsTitles(account: string): string {
  const message = `account ${account} holds 1 title; only an account holding none can be archived`
  const titles = [{ title: 'VTI', units: 9 }]
  return `env: test\n${encode({ error: { code: 'holds_titles', account, titles, message } })}\n`
}

async function walletHoldingVti() {
  const cli = ledgerCli()
  const wallet = await addAccount(cli, 'Wallet', 'USD', '0')
  const savings = await addAccount(cli, 'Savings', 'USD', '600')
  const food = await addCategory(cli)
  await addTitle(cli)
  const funding = transfer(
    { wallet, savings },
    { account: savings, amount: '-600' },
    { account: wallet, amount: '600' },
  )
  await write(cli, { transfers: [funding] })
  await write(cli, { movements: [trade({ wallet, food }, { units: '9' })] })
  return { cli, wallet, savings, food }
}

async function listed(cli: LedgerCli, ...flags: string[]) {
  return decode((await cli.run(['account', 'list', ...flags])).stdout)
}

describe('quaestor account archive', () => {
  it('account archive marks an account archived and account list --all shows it', async () => {
    const cli = ledgerCli()
    const id = await addAccount(cli, 'Alex', 'USD', '0')

    const run = await archive(cli, id)

    expect(run).toEqual({
      code: 0,
      stdout: `${encode({ dryRun: false, account: alex(id, true) })}\n`,
      stderr: 'env: test\n',
    })
    expect(await listed(cli, '--all')).toEqual({ accounts: [alex(id, true)] })
  })

  it('--dry-run on account archive shows it archived and changes nothing', async () => {
    const cli = ledgerCli()
    const id = await addAccount(cli, 'Alex', 'USD', '0')

    const dry = await archive(cli, id, '--dry-run')

    expectWrite(dry, true, { account: alex(id, true) })
    expect(await listed(cli)).toEqual({ accounts: [alex(id, false)] })
  })

  it('archiving an archived account changes nothing', async () => {
    const cli = ledgerCli()
    const id = await addAccount(cli, 'Alex', 'USD', '0')
    await archive(cli, id)

    const again = await archive(cli, id)

    expectWrite(again, false, { account: alex(id, true) })
  })

  it('account archive with an unknown code exits 1 as not_found', async () => {
    const run = await archive(ledgerCli(), 'zzzz')

    expect(run).toEqual({ code: 1, stdout: '', stderr: notFound('account', 'zzzz') })
  })

  it('an archived account keeps its name', async () => {
    const cli = ledgerCli()
    const id = await addAccount(cli, 'Alex', 'USD', '0')
    await archive(cli, id)
    expect(await listed(cli)).toEqual({ accounts: [] })

    const run = await cli.run([
      'account',
      'add',
      'Alex',
      '--emoji',
      '🤝',
      '--type',
      'cash',
      '--currency',
      'COP',
      '--opening',
      '0',
      '--opening-date',
      '2026-07-02',
    ])

    expect(run).toEqual({ code: 1, stdout: '', stderr: alreadyExists('account', 'Alex') })
  })

  it('an account that is not at 0 is refused as balance_not_zero (USD)', async () => {
    const cli = ledgerCli()
    const id = await addAccount(cli, 'Wallet', 'USD', '120.50')

    const run = await archive(cli, id)

    expect(run).toEqual({ code: 1, stdout: '', stderr: balanceNotZero(id) })
    expect(await listed(cli)).toMatchObject({ accounts: [{ id, archived: false }] })
  })

  it('a dry run of an archive that is refused is refused the same way', async () => {
    const cli = ledgerCli()
    const id = await addAccount(cli, 'Wallet', 'USD', '120.50')

    const run = await archive(cli, id, '--dry-run')

    expect(run).toEqual({ code: 1, stdout: '', stderr: balanceNotZero(id) })
  })

  it('an account back at 0 after movements archives', async () => {
    const cli = ledgerCli()
    const wallet = await addAccount(cli, 'Alex', 'USD', '0')
    const food = await addCategory(cli)
    await write(cli, {
      movements: [
        spend({ wallet, food }, { amount: '5' }),
        spend({ wallet, food }, { amount: '-5' }),
      ],
    })

    const run = await archive(cli, wallet)

    expectWrite(run, false, { account: alex(wallet, true) })
  })

  it('an account at 0 holding titles is refused as holds_titles', async () => {
    const { cli, wallet } = await walletHoldingVti()

    const run = await archive(cli, wallet)

    expect(run).toEqual({ code: 1, stdout: '', stderr: holdsTitles(wallet) })
    expect(await listed(cli, '--all')).toMatchObject({
      accounts: expect.arrayContaining([expect.objectContaining({ id: wallet, archived: false })]),
    })
  })

  it('an account that sold every title archives', async () => {
    const { cli, wallet, savings, food } = await walletHoldingVti()
    await write(cli, {
      movements: [trade({ wallet, food }, { amount: '600', units: '-9' })],
      transfers: [transfer({ wallet, savings }, { amount: '-600' }, { amount: '600' })],
    })

    const run = await archive(cli, wallet)

    expect(run.code).toBe(0)
    expect(decode(run.stdout)).toMatchObject({ account: { id: wallet, archived: true } })
  })

  it('account unarchive opens an archived account and account list shows it again', async () => {
    const cli = ledgerCli()
    const id = await addAccount(cli, 'Alex', 'USD', '0')
    await archive(cli, id)

    const run = await unarchive(cli, id)

    expect(run).toEqual({
      code: 0,
      stdout: `${encode({ dryRun: false, account: alex(id, false) })}\n`,
      stderr: 'env: test\n',
    })
    expect(await listed(cli)).toEqual({ accounts: [alex(id, false)] })
  })

  it('--dry-run on account unarchive shows it active and changes nothing', async () => {
    const cli = ledgerCli()
    const id = await addAccount(cli, 'Alex', 'USD', '0')
    await archive(cli, id)

    const dry = await unarchive(cli, id, '--dry-run')

    expectWrite(dry, true, { account: alex(id, false) })
    expect(await listed(cli, '--all')).toEqual({ accounts: [alex(id, true)] })
  })

  it('unarchiving an active account changes nothing', async () => {
    const cli = ledgerCli()
    const id = await addAccount(cli, 'Alex', 'USD', '0')

    const run = await unarchive(cli, id)

    expectWrite(run, false, { account: alex(id, false) })
  })

  it('account unarchive with an unknown code exits 1 as not_found', async () => {
    const run = await unarchive(ledgerCli(), 'zzzz')

    expect(run).toEqual({ code: 1, stdout: '', stderr: notFound('account', 'zzzz') })
  })

  it('a correction in an archived account is unarchive, correct, archive again', async () => {
    const cli = ledgerCli()
    const wallet = await addAccount(cli, 'Alex', 'USD', '0')
    const food = await addCategory(cli)
    const gifts = await addCategory(cli, 'Gifts', 'Gifts', '🎁')
    const first = await write(cli, {
      movements: [
        spend({ wallet, food }, { amount: '5' }),
        spend({ wallet, food }, { amount: '-5' }),
      ],
    })
    const refund = (decode(first.stdout) as { recorded: { id: string }[] }).recorded[0]!.id
    await archive(cli, wallet)

    await unarchive(cli, wallet)
    const corrected = await write(cli, {
      delete: [refund],
      movements: [spend({ wallet, food: gifts }, { amount: '5' })],
    })
    const archived = await archive(cli, wallet)

    expect(corrected.code).toBe(0)
    expectWrite(archived, false, { account: alex(wallet, true) })
  })
})
