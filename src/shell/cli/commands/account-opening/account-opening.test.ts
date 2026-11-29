import { decode, encode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import { addCategory, spend, write } from '../../../../../tests/support/books/books.ts'
import { ledgerCli } from '../../../../../tests/support/ledger/ledger.ts'
import type { LedgerCli } from '../../../../../tests/support/ledger/ledger.types.ts'
import { invalidInput, notFound } from '../../../../../tests/support/refusals/refusals.ts'
import { expectWrite } from '../../../../../tests/support/writes/writes.ts'

const AMOUNT_MESSAGE =
  'must be an amount like "-15000" or "-30.39": no thousands separator, at most 2 decimals'

const DATE_MESSAGE = 'must be a date like 2026-11-24'

function broker(id: string, openingAmount: number, openingDate: string, balance: number) {
  return {
    id,
    emoji: '📈',
    name: 'Broker',
    type: 'savings',
    currency: 'USD',
    archived: false,
    openingAmount,
    openingDate,
    balance,
  }
}

function opening(cli: LedgerCli, code: string, amount: string, date: string, ...flags: string[]) {
  return cli.run(['account', 'opening', code, '--amount', amount, '--date', date, ...flags])
}

async function brokerWithOneMovement() {
  const cli = ledgerCli()
  const added = await cli.run([
    'account',
    'add',
    'Broker',
    '--emoji',
    '📈',
    '--type',
    'savings',
    '--currency',
    'USD',
    '--opening',
    '25000',
    '--opening-date',
    '2026-07-28',
  ])
  const { id } = (decode(added.stdout) as { account: { id: string } }).account
  const food = await addCategory(cli)
  const recorded = await write(cli, {
    movements: [spend({ wallet: id, food }, { amount: '-23000', date: '2026-07-29' })],
  })
  const movement = (decode(recorded.stdout) as { recorded: { id: string }[] }).recorded[0]!.id
  return { cli, id, movement }
}

async function listed(cli: LedgerCli, ...flags: string[]) {
  return decode((await cli.run(['account', 'list', ...flags])).stdout)
}

describe('quaestor account opening', () => {
  it('account opening replaces the opening and shows the account before and after', async () => {
    const { cli, id } = await brokerWithOneMovement()

    const run = await opening(cli, id, '24700', '2026-07-28')

    expect(run).toEqual({
      code: 0,
      stdout: `${encode({
        dryRun: false,
        before: broker(id, 25000, '2026-07-28', 2000),
        after: broker(id, 24700, '2026-07-28', 1700),
      })}\n`,
      stderr: 'env: test\n',
    })
    expect(await listed(cli)).toEqual({ accounts: [broker(id, 24700, '2026-07-28', 1700)] })
  })

  it('--dry-run on account opening changes nothing', async () => {
    const { cli, id } = await brokerWithOneMovement()

    const dry = await opening(cli, id, '24700', '2026-07-28', '--dry-run')

    expectWrite(dry, true, {
      before: broker(id, 25000, '2026-07-28', 2000),
      after: broker(id, 24700, '2026-07-28', 1700),
    })
    expect(await listed(cli)).toEqual({ accounts: [broker(id, 25000, '2026-07-28', 2000)] })
  })

  it('an opening dated after the first movement is refused', async () => {
    const { cli, id } = await brokerWithOneMovement()

    const run = await opening(cli, id, '24700', '2026-08-01')

    const message = `account ${id} has a movement on 2026-07-29 before 2026-08-01`
    const error = {
      code: 'opening_after_movements',
      account: id,
      date: '2026-08-01',
      firstMovement: '2026-07-29',
      message,
    }
    expect(run).toEqual({ code: 1, stdout: '', stderr: `env: test\n${encode({ error })}\n` })
    expect(await listed(cli)).toEqual({ accounts: [broker(id, 25000, '2026-07-28', 2000)] })
  })

  it('an opening on the day of the first movement is accepted', async () => {
    const { cli, id } = await brokerWithOneMovement()

    const run = await opening(cli, id, '24700', '2026-07-29')

    expectWrite(run, false, {
      before: broker(id, 25000, '2026-07-28', 2000),
      after: broker(id, 24700, '2026-07-29', 1700),
    })
  })

  it('a deleted movement no longer holds the opening back', async () => {
    const { cli, id, movement } = await brokerWithOneMovement()
    await write(cli, { delete: [movement] })

    const run = await opening(cli, id, '24700', '2026-08-01')

    expectWrite(run, false, {
      before: broker(id, 25000, '2026-07-28', 25000),
      after: broker(id, 24700, '2026-08-01', 24700),
    })
  })

  it('an archived account takes no new opening', async () => {
    const { cli, id, movement } = await brokerWithOneMovement()
    await write(cli, { delete: [movement] })
    await opening(cli, id, '0', '2026-07-28')
    await cli.run(['account', 'archive', id])

    const run = await opening(cli, id, '24700', '2026-07-28')

    const error = {
      code: 'archived',
      kind: 'account',
      value: id,
      message: `account ${id} is archived`,
    }
    expect(run).toEqual({ code: 1, stdout: '', stderr: `env: test\n${encode({ error })}\n` })
  })

  it('account opening with an unknown code exits 1 as not_found', async () => {
    const run = await opening(ledgerCli(), 'zzzz', '24700', '2026-07-28')

    expect(run).toEqual({ code: 1, stdout: '', stderr: notFound('account', 'zzzz') })
  })

  it('a wrong amount or date is invalid_input', async () => {
    const run = await opening(ledgerCli(), 'k7f2', '15.000', '2026-13-01')

    expect(run).toEqual({
      code: 1,
      stdout: '',
      stderr: invalidInput(`amount: ${AMOUNT_MESSAGE}`, `date: ${DATE_MESSAGE}`),
    })
  })

  it('an amount and a date are both required', async () => {
    const run = await ledgerCli().run(['account', 'opening', 'k7f2'])

    expect(run).toEqual({
      code: 1,
      stdout: '',
      stderr: invalidInput('amount: is required', 'date: is required'),
    })
  })
})
