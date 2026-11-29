import { decode, encode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import {
  addTitle,
  openBooks,
  spend,
  trade,
  write,
} from '../../../../../tests/support/books/books.ts'
import type { Books, Json } from '../../../../../tests/support/books/books.types.ts'
import { ledgerCli } from '../../../../../tests/support/ledger/ledger.ts'
import type { LedgerCli } from '../../../../../tests/support/ledger/ledger.types.ts'
import { missingCommand } from '../../../../../tests/support/refusals/refusals.ts'
import type { CliRun } from '../../../../../tests/support/run-cli/run-cli.types.ts'

const NO_SUCH_CODE = 'zz99'

type Holder = { account: string; title: string }

type Holding = Holder & { units: number }

function ordered<T extends Holder>(rows: T[]): T[] {
  const key = ({ account, title }: Holder) => `${account} ${title}`
  return rows.toSorted((a, b) => (key(a) < key(b) ? -1 : 1))
}

function bitcoin(books: Books, extra: Json = {}): Json {
  return trade(books, { title: 'BTC', payee: 'BTC', amount: '-12', units: '0.00012345', ...extra })
}

async function booksWithTitles(): Promise<Books> {
  const books = await openBooks()
  await addTitle(books.cli, 'VTI')
  await addTitle(books.cli, 'BTC')
  return books
}

async function recordedIds(cli: LedgerCli, movements: Json[]): Promise<string[]> {
  const { recorded } = decode((await write(cli, { movements })).stdout) as {
    recorded: { id: string }[]
  }
  return recorded.map(({ id }) => id)
}

function holdingList(cli: LedgerCli, ...flags: string[]): Promise<CliRun> {
  return cli.run(['holding', 'list', ...flags])
}

function expectHoldings(run: CliRun, holdings: Holding[]): void {
  expect(run.code).toBe(0)
  expect(run.stderr).toBe('env: test\n')
  expect(run.stdout).toBe(`${encode({ holdings })}\n`)
}

describe('quaestor holding list', () => {
  it('holding list shows each title above zero with its units', async () => {
    const books = await booksWithTitles()
    await write(books.cli, {
      movements: [
        trade(books, { amount: '-3000', units: '10' }),
        trade(books, { amount: '320', units: '-1' }),
        bitcoin(books),
      ],
    })

    const run = await holdingList(books.cli)

    expectHoldings(run, [
      { account: books.wallet, title: 'BTC', units: 0.00012345 },
      { account: books.wallet, title: 'VTI', units: 9 },
    ])
  })

  it('a title sold back to zero leaves holding list', async () => {
    const books = await booksWithTitles()
    await write(books.cli, {
      movements: [trade(books), trade(books, { amount: '640', units: '-2' }), bitcoin(books)],
    })

    const run = await holdingList(books.cli)

    expectHoldings(run, [{ account: books.wallet, title: 'BTC', units: 0.00012345 }])
  })

  it('holding list --account shows only that account', async () => {
    const books = await booksWithTitles()
    await write(books.cli, {
      movements: [trade(books), bitcoin(books, { account: books.savings })],
    })

    const wallet = await holdingList(books.cli, '--account', books.wallet)
    const savings = await holdingList(books.cli, '--account', books.savings)
    const all = await holdingList(books.cli)

    expectHoldings(wallet, [{ account: books.wallet, title: 'VTI', units: 2 }])
    expectHoldings(savings, [{ account: books.savings, title: 'BTC', units: 0.00012345 }])
    expectHoldings(
      all,
      ordered([
        { account: books.wallet, title: 'VTI', units: 2 },
        { account: books.savings, title: 'BTC', units: 0.00012345 },
      ]),
    )
  })

  it('an unknown --account matches nothing', async () => {
    const books = await booksWithTitles()
    await write(books.cli, { movements: [trade(books)] })

    const run = await holdingList(books.cli, '--account', NO_SUCH_CODE)

    expectHoldings(run, [])
  })

  it('deleting a buy takes its units out of holding list', async () => {
    const books = await booksWithTitles()
    const [first, second] = await recordedIds(books.cli, [
      trade(books, { amount: '-3000', units: '10' }),
      trade(books),
    ])

    await write(books.cli, { delete: [second] })
    const afterSecond = await holdingList(books.cli)
    await write(books.cli, { delete: [first] })
    const afterFirst = await holdingList(books.cli)

    expectHoldings(afterSecond, [{ account: books.wallet, title: 'VTI', units: 10 }])
    expectHoldings(afterFirst, [])
  })

  it("a write shows each title's units before and after", async () => {
    const books = await booksWithTitles()
    await write(books.cli, { movements: [trade(books, { amount: '-3000', units: '10' })] })
    const held = await holdingList(books.cli)
    const block = [
      ...encode({
        holdings: [{ account: books.wallet, title: 'VTI', before: 10, after: 12 }],
      }).split('\n'),
      '',
    ]

    const dry = await write(books.cli, { movements: [trade(books)] }, '--dry-run')
    const unchanged = await holdingList(books.cli)
    const real = await write(books.cli, { movements: [trade(books)] })

    expect(dry.code).toBe(0)
    expect(dry.stdout.split('\n')[0]).toBe('dryRun: true')
    expect(decode(dry.stdout)).toMatchObject({
      balances: [{ account: books.wallet, currency: 'USD', before: -2879.5, after: -3479.5 }],
    })
    expect(dry.stdout.split('\n').slice(-3)).toEqual(block)
    expect(unchanged).toEqual(held)
    expect(real.stdout.split('\n').slice(-3)).toEqual(block)
    expectHoldings(await holdingList(books.cli), [
      { account: books.wallet, title: 'VTI', units: 12 },
    ])
  })

  it('a write with no buy or sale shows no holdings', async () => {
    const books = await booksWithTitles()
    await write(books.cli, { movements: [trade(books)] })

    const run = await write(books.cli, { movements: [spend(books)] })

    expect(run.code).toBe(0)
    expect(run.stdout.split('\n').slice(-2)).toEqual(['holdings: []', ''])
  })

  it('a write lists every title a recorded or deleted row carries once, by account code then title', async () => {
    const books = await booksWithTitles()
    const [bought] = await recordedIds(books.cli, [trade(books)])

    const run = await write(books.cli, {
      delete: [bought],
      movements: [
        trade(books, { amount: '-900', units: '3' }),
        trade(books, { amount: '-300', units: '1' }),
        bitcoin(books, { amount: '-100', units: '0.5' }),
        bitcoin(books, { account: books.savings, amount: '-100', units: '0.25' }),
      ],
    })

    expect((decode(run.stdout) as { holdings: unknown }).holdings).toEqual(
      ordered([
        { account: books.wallet, title: 'BTC', before: 0, after: 0.5 },
        { account: books.wallet, title: 'VTI', before: 2, after: 4 },
        { account: books.savings, title: 'BTC', before: 0, after: 0.25 },
      ]),
    )
  })

  it('holding alone exits 1 as missing_command', async () => {
    const run = await ledgerCli().run(['holding'])

    expect(run).toEqual({ code: 1, stdout: '', stderr: missingCommand(['list']) })
  })
})
