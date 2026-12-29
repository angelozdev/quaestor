import { decode } from '@toon-format/toon'
import { addAccount, openBooks, spend, write } from '../books/books.ts'
import { ledgerCli } from '../ledger/ledger.ts'
import type { LedgerCli } from '../ledger/ledger.types.ts'

type Flags = Record<string, string | true | undefined>

const RENT: Flags = {
  kind: 'charge',
  amount: '500',
  currency: 'USD',
  every: '1',
  next: '2027-01-05',
  notice: '3',
}

export function planCli(day: string, dataDir?: string): LedgerCli {
  const cli = ledgerCli({
    clock: () => new Date(`${day}T12:00:00`),
    ...(dataDir !== undefined && { dataDir }),
  })
  return { ...cli, dataDir: dataDir ?? cli.dataDir }
}

export function planArgv(name = 'Rent', flags: Flags = {}): string[] {
  const given = Object.entries({ ...RENT, ...flags }).flatMap(([flag, value]) => {
    if (value === undefined) return []
    return value === true ? [`--${flag}`] : [`--${flag}`, value]
  })
  return ['plan', 'add', name, ...given]
}

export function markPlans(cli: LedgerCli, body: unknown, ...flags: string[]) {
  const stdin = typeof body === 'string' ? body : JSON.stringify(body)
  return cli.run(['plan', 'mark', ...flags], stdin)
}

export async function recordedCodes(cli: LedgerCli, ...movements: unknown[]): Promise<string[]> {
  const { code, stdout, stderr } = await write(cli, { movements })
  if (code !== 0) throw new Error(`movement write exited ${code}: ${stderr}`)
  return (decode(stdout) as { recorded: { id: string }[] }).recorded.map(({ id }) => id)
}

type AsideEntry = [plan: string, amount: string]

export function setAside(cli: LedgerCli, entries: AsideEntry[], ...flags: string[]) {
  const body = { entries: entries.map(([plan, amount]) => ({ plan, amount })) }
  return cli.run(['plan', 'aside', ...flags], JSON.stringify(body))
}

export async function setAsideFor(cli: LedgerCli, ...entries: AsideEntry[]): Promise<void> {
  const { code, stderr } = await setAside(cli, entries)
  if (code !== 0) throw new Error(`plan aside exited ${code}: ${stderr}`)
}

export async function setUsdRate(cli: LedgerCli): Promise<void> {
  const { code, stderr } = await cli.run(['rate', 'set', 'USD', '4000'])
  if (code !== 0) throw new Error(`rate set exited ${code}: ${stderr}`)
}

export async function ratedPlanCli(day: string): Promise<LedgerCli> {
  const cli = planCli(day)
  await setUsdRate(cli)
  return cli
}

export async function buying(today: string) {
  const books = await openBooks(planCli(today))
  const { cli } = books
  await setUsdRate(cli)
  const on = (day: string) => planCli(day, cli.dataDir)
  const buy = async (day: string, plan: string, due: string, amount: string, extra = {}) => {
    const spent = spend(books, { date: day, amount: `-${amount}`, ...extra })
    const [movement] = await recordedCodes(cli, spent)
    await markPlans(on(day), { settle: [{ plan, due, movement }] })
  }
  return { books, cli, on, buy }
}

export function pool(cli: LedgerCli, accounts: string[], ...flags: string[]) {
  return cli.run(['plan', 'pool', ...accounts, ...flags])
}

export async function poolOf(cli: LedgerCli, ...accounts: string[]): Promise<void> {
  const { code, stderr } = await pool(cli, accounts)
  if (code !== 0) throw new Error(`plan pool exited ${code}: ${stderr}`)
}

export async function addPlan(cli: LedgerCli, name?: string, flags?: Flags): Promise<string> {
  const { code, stdout, stderr } = await cli.run(planArgv(name, flags))
  if (code !== 0) throw new Error(`plan add exited ${code}: ${stderr}`)
  return (decode(stdout) as { plan: { id: string } }).plan.id
}

export async function bankedCli(today: string, opening = '1000000') {
  const cli = await ratedPlanCli(today)
  const bank = await addAccount(cli, 'Bank', 'COP', opening)
  await poolOf(cli, bank)
  return { cli, bank, on: (day: string) => planCli(day, cli.dataDir) }
}
