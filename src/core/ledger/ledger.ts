import {
  CENTS_PER_UNIT,
  CURRENCIES,
  DECIMAL_DIGITS,
  DIACRITICS,
  ID_ALPHABET,
  ID_LENGTH,
  MAX_PRINTED_CENTS,
  MAX_UNITS,
  PROBLEM_CODES,
  UNIT_DIGITS,
  UNITS_PER_WHOLE,
} from './ledger.constants.ts'
import type {
  Account,
  Catalog,
  DeletedHolding,
  HalfDraft,
  MovementDraft,
  RandomIndex,
  Shortfall,
  TransferDraft,
  WriteProblem,
  WriteRequest,
} from './ledger.types.ts'

export function drawCode(randomIndex: RandomIndex): string {
  return Array.from({ length: ID_LENGTH }, () =>
    ID_ALPHABET.charAt(randomIndex(ID_ALPHABET.length)),
  ).join('')
}

export function isCurrency(code: string): boolean {
  return CURRENCIES.has(code)
}

function scaledOf(text: string, digits: number): number {
  const [whole = '', decimals = ''] = text.replace('-', '').split('.')
  const scaled = Number(whole) * 10 ** digits + Number(decimals.padEnd(digits, '0'))
  return text.startsWith('-') ? 0 - scaled : scaled
}

export function centsOf(text: string): number {
  return scaledOf(text, DECIMAL_DIGITS)
}

export function unitsOf(text: string): number {
  return scaledOf(text, UNIT_DIGITS)
}

function printed(cents: number, of: string): number {
  if (Math.abs(cents) > MAX_PRINTED_CENTS) throw new RangeError(`${of} is too large to print`)
  return cents
}

export function addCents(a: number, b: number): number {
  return printed(a + b, `${a} + ${b} cents`)
}

function roundedQuotient(dividend: bigint, divisor: bigint): number {
  const magnitude = dividend < 0n ? -dividend : dividend
  const rounded = (magnitude + divisor / 2n) / divisor
  return Number(dividend < 0n ? -rounded : rounded)
}

export function convertCents(cents: number, rate: number): number {
  const converted = roundedQuotient(BigInt(cents) * BigInt(rate), BigInt(CENTS_PER_UNIT))
  return printed(converted, `${cents} cents at ${rate}`)
}

export function divideCents(cents: number, parts: number): number {
  return roundedQuotient(BigInt(cents), BigInt(parts))
}

export function amountOf(cents: number): number {
  return cents / CENTS_PER_UNIT
}

export function quantityOf(units: number): number {
  if (Math.abs(units) > MAX_UNITS) throw new RangeError(`${units} units are too large to print`)
  return units / UNITS_PER_WHOLE
}

function plain(text: string): string {
  return text.normalize('NFD').replace(DIACRITICS, '').toLowerCase()
}

export function matchesPayee(payee: string, text: string): boolean {
  return plain(payee).includes(plain(text))
}

function notFound(item: string, kind: string, id: string): WriteProblem {
  return { code: PROBLEM_CODES.NotFound, item, message: `${kind} ${id} does not exist` }
}

function archived(item: string, kind: string, id: string): WriteProblem {
  return { code: PROBLEM_CODES.Archived, item, message: `${kind} ${id} is archived` }
}

function accountProblems(account: Account, movement: HalfDraft, item: string): WriteProblem[] {
  const problems: WriteProblem[] = []
  if (account.openingDate !== null && movement.date < account.openingDate)
    problems.push({
      code: PROBLEM_CODES.BeforeOpening,
      item,
      message: `account ${account.id} opens on ${account.openingDate}, after ${movement.date}`,
    })
  if (movement.currency !== account.currency)
    problems.push({
      code: PROBLEM_CODES.CurrencyMismatch,
      item,
      message: `account ${account.id} holds ${account.currency}, not ${movement.currency}`,
    })
  return problems
}

function accountChecks(
  half: HalfDraft,
  item: string,
  accounts: Catalog['accounts'],
): WriteProblem[] {
  const account = accounts.get(half.account)
  if (account === undefined) return [notFound(item, 'account', half.account)]
  return account.archived
    ? [archived(item, 'account', account.id)]
    : accountProblems(account, half, item)
}

function categoryChecks(
  id: string | null,
  item: string,
  categories: Catalog['categories'],
): WriteProblem[] {
  if (id === null) return []
  const category = categories.get(id)
  if (category === undefined) return [notFound(item, 'category', id)]
  return category.archived ? [archived(item, 'category', category.id)] : []
}

function titleChecks(
  symbol: string | null,
  item: string,
  titles: Catalog['titles'],
): WriteProblem[] {
  return symbol === null || titles.has(symbol) ? [] : [notFound(item, 'title', symbol)]
}

function tagChecks(half: HalfDraft, item: string, tags: Catalog['tags']): WriteProblem[] {
  return half.tags.filter((tag) => !tags.has(tag)).map((tag) => notFound(item, 'tag', tag))
}

function movementProblems(
  movement: MovementDraft,
  item: string,
  { accounts, categories, tags, titles }: Catalog,
): WriteProblem[] {
  return [
    ...accountChecks(movement, item, accounts),
    ...categoryChecks(movement.category, item, categories),
    ...titleChecks(movement.title, item, titles),
    ...tagChecks(movement, item, tags),
  ]
}

function halfProblems(half: HalfDraft, item: string, { accounts, tags }: Catalog): WriteProblem[] {
  return [...accountChecks(half, item, accounts), ...tagChecks(half, item, tags)]
}

function transferProblems(
  { from, to }: TransferDraft,
  item: string,
  catalog: Catalog,
): WriteProblem[] {
  return [
    ...(from.account === to.account
      ? [
          {
            code: PROBLEM_CODES.SameAccountTransfer,
            item,
            message: `a transfer needs two different accounts, not ${from.account} twice`,
          },
        ]
      : []),
    ...halfProblems(from, `${item}.from`, catalog),
    ...halfProblems(to, `${item}.to`, catalog),
  ]
}

function deleteProblems(
  id: string,
  item: string,
  { accounts, movements }: Catalog,
): WriteProblem[] {
  const touched = movements.get(id)
  if (touched === undefined) return [notFound(item, 'movement', id)]
  return touched
    .filter((account) => accounts.get(account)?.archived)
    .map((account) => archived(item, 'account', account))
}

export function checkWrite(request: WriteRequest, catalog: Catalog): WriteProblem[] {
  return [
    ...request.delete.flatMap((id, index) => deleteProblems(id, `delete[${index}]`, catalog)),
    ...request.movements.flatMap((movement, index) =>
      movementProblems(movement, `movements[${index}]`, catalog),
    ),
    ...request.transfers.flatMap((transfer, index) =>
      transferProblems(transfer, `transfers[${index}]`, catalog),
    ),
  ]
}

export function shortfallProblems(
  request: WriteRequest,
  deleted: DeletedHolding[],
  shortfalls: Shortfall[],
): WriteProblem[] {
  return shortfalls.flatMap(({ account, title, date, units }) => {
    const message = `account ${account} would hold ${quantityOf(units)} ${title} on ${date}`
    const problem = (item: string): WriteProblem => ({
      code: PROBLEM_CODES.NotEnoughUnits,
      item,
      message,
    })
    const carries = (holder: { account: string; title: string | null }) =>
      holder.account === account && holder.title === title
    return [
      ...request.delete.flatMap((id, index) =>
        deleted.some((row) => row.id === id && carries(row)) ? [problem(`delete[${index}]`)] : [],
      ),
      ...request.movements.flatMap((movement, index) =>
        carries(movement) ? [problem(`movements[${index}]`)] : [],
      ),
    ]
  })
}
