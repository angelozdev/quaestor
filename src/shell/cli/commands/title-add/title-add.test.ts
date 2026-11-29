import { describe, expect, it } from 'vitest'
import { ledgerCli } from '../../../../../tests/support/ledger/ledger.ts'
import {
  alreadyExists,
  invalidInput,
  missingCommand,
} from '../../../../../tests/support/refusals/refusals.ts'
import { expectWrite } from '../../../../../tests/support/writes/writes.ts'

const TITLE = 'VTI'
const TITLE_MESSAGE = 'must be 1 to 12 uppercase letters, digits, dots and dashes, such as VTI'

describe('quaestor title add', () => {
  it('title add creates a title', async () => {
    const run = await ledgerCli().run(['title', 'add', TITLE])

    expectWrite(run, false, { title: TITLE })
  })

  it('--dry-run on title add shows the title and writes nothing', async () => {
    const cli = ledgerCli()

    const dry = await cli.run(['title', 'add', TITLE, '--dry-run'])
    const second = await cli.run(['title', 'add', TITLE])

    expectWrite(dry, true, { title: TITLE })
    expectWrite(second, false, { title: TITLE })
  })

  it('a title already there is refused', async () => {
    const cli = ledgerCli()
    await cli.run(['title', 'add', TITLE])

    const second = await cli.run(['title', 'add', TITLE])

    expect(second).toEqual({ code: 1, stdout: '', stderr: alreadyExists('title', TITLE) })
  })

  it.for(['vti', 'VT I', 'ABCDEFGHIJKLM', ''])(
    'a symbol outside 1 to 12 uppercase letters, digits, dots and dashes is refused (%j)',
    async (symbol) => {
      const run = await ledgerCli().run(['title', 'add', symbol])

      expect(run).toEqual({
        code: 1,
        stdout: '',
        stderr: invalidInput(`symbol: ${TITLE_MESSAGE}`),
      })
    },
  )

  it.for(['BRK.B', 'BTC-USD'])('%s is a symbol', async (symbol) => {
    const run = await ledgerCli().run(['title', 'add', symbol])

    expectWrite(run, false, { title: symbol })
  })

  it('title alone exits 1 as missing_command', async () => {
    const run = await ledgerCli().run(['title'])

    expect(run).toEqual({ code: 1, stdout: '', stderr: missingCommand(['add']) })
  })
})
