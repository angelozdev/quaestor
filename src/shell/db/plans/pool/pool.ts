import {
  ArchivedError,
  LOCAL_CURRENCY,
  NotFoundError,
  addCents,
  amountOf,
  centsOf,
  convertCents,
} from '#core/ledger'
import { MissingRateError } from '#core/report'
import { listAccounts } from '../../accounts/accounts.ts'
import { database } from '../../database/database.ts'
import type { Store } from '../../database/database.types.ts'
import { listRates } from '../../rates/rates.ts'
import type { Asides } from '../asides/asides.types.ts'
import { isSetAsideFor, loadAsides } from '../asides/held.ts'
import { loadPlans } from '../plans.ts'
import { planPool } from './pool.schema.ts'
import type { Comparison, Money, PoolRow } from './pool.types.ts'

function poolRows(store: Store): PoolRow[] {
  const chosen = new Set(
    database(store)
      .select()
      .from(planPool)
      .all()
      .map(({ account }) => account),
  )
  return listAccounts(store)
    .filter(({ id, archived }) => chosen.has(id) && !archived)
    .map(({ id, name, currency, balance }) => ({ account: id, name, currency, balance }))
}

function refuseUnusable(store: Store, accounts: string[]): void {
  const stored = new Map(listAccounts(store).map((account) => [account.id, account]))
  for (const id of accounts) {
    const account = stored.get(id)
    if (account === undefined) throw new NotFoundError('account', id)
    if (account.archived) throw new ArchivedError('account', id)
  }
}

export function setPool(
  store: Store,
  accounts: string[],
  now: Date,
): { before: PoolRow[]; after: PoolRow[] } {
  refuseUnusable(store, accounts)
  const before = poolRows(store)
  database(store).delete(planPool).run()
  for (const account of new Set(accounts))
    database(store).insert(planPool).values({ account, createdAt: now.toISOString() }).run()
  return { before, after: poolRows(store) }
}

function heldByPlans(store: Store, held: Asides['held']): Money[] {
  return [...loadPlans(store).values()]
    .filter(isSetAsideFor)
    .map(({ id, currency }) => ({ currency, cents: held.get(id) ?? 0 }))
}

function currenciesToConvert(money: Money[], rates: Map<string, number>): string[] {
  const foreign = [...new Set(money.map(({ currency }) => currency))]
    .filter((currency) => currency !== LOCAL_CURRENCY)
    .toSorted()
  const missing = foreign.filter((currency) => !rates.has(currency))
  if (missing.length > 0) throw new MissingRateError(missing)
  return foreign
}

export function localTotal(money: Money[], rates: Map<string, number>): number {
  return money.reduce(
    (total, { currency, cents }) =>
      addCents(
        total,
        currency === LOCAL_CURRENCY ? cents : convertCents(cents, rates.get(currency)!),
      ),
    0,
  )
}

export function comparison(
  store: Store,
  aside = loadAsides(store).held,
  toPay: Money[] = [],
): Comparison {
  const accounts = poolRows(store)
  const balances = accounts.map(({ currency, balance }) => ({
    currency,
    cents: centsOf(String(balance)),
  }))
  const held = heldByPlans(store, aside)
  const rates = listRates(store)
  const currencies = currenciesToConvert([...balances, ...held, ...toPay], rates)
  const total = localTotal(held, rates)
  const inAccounts = accounts.length === 0 ? null : localTotal(balances, rates)
  return {
    accounts,
    rates: currencies.map((currency) => ({ currency, rate: amountOf(rates.get(currency)!) })),
    totals: {
      currency: LOCAL_CURRENCY,
      accounts: inAccounts === null ? null : amountOf(inAccounts),
      aside: amountOf(total),
      free: inAccounts === null ? null : amountOf(addCents(inAccounts, -total)),
    },
  }
}

export function freeMoney(store: Store, held?: Asides['held']): number | null {
  return poolRows(store).length === 0 ? null : comparison(store, held).totals.free
}
