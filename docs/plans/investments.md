# Investments: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** titles (`title add`), buys and sales as movements with a title and units,
`holding list`, units that never go below zero, no archive while titles are held, and
`account opening` to rebuild the real account.

**Architecture:** A buy or sale is a `movements` row with `title` and `units` in place of a
category, so recording, dry runs, deletes and balances stay as they are. Units are integer
billionths (hundred-millionths until Task 9), parsed and printed in `#core/ledger` next to
cents. Holdings are sums over live rows, read in a new `src/shell/db/holdings/` module; the
below-zero check runs inside the write's transaction and its items are built by a pure core
function.

**Tech Stack:** Node 26 with type stripping, commander, zod, Drizzle on `node:sqlite`, TOON,
vitest, fast-check.

**Spec:** `docs/features/investments.md`

## Global Constraints

- `docs/workflow.md` rules every task: test-first; CLI tests through `ledgerCli()`, setup
  through commands, named after the rule or example they cover; no spy, no SQL in a test,
  except the migration test, which loads invented rows as `category-groups.test.ts` does.
- Every money figure in a test is in a currency other than COP (USD here).
- Never weaken, skip or delete a test. Changing an expectation because the output changed
  on purpose is allowed and named in its task: every movement row gains `title` and
  `units` (Task 2), every write result gains `holdings` (Task 3), the top-level command list
  in `main.test.ts` gains `title` and `holding` (Tasks 1 and 3), the `account` group's
  commands gain `opening` (Task 6), and `category-groups.test.ts` reads its "before" store
  with `account list` (Task 2, approved by Angelo on 2026-11-28), and the units figures and
  messages that Task 9 names (approved by Angelo on 2026-12-14). Anything else goes to Angelo.
- No code comments. Code, docs and tests in English.
- `pnpm check` is green at the end of every task: test, lint, format:check, typecheck, knip,
  jscpd (fails on any clone, tests included).
- Commit after each green task on branch `investments`, Conventional Commits. Never on `main`,
  never merge, never push, never `pnpm release`.
- Invented data only (Broker, Wallet, `k7f2`, VTI, BTC): the repo is public.
- Units: text matching `/^-?\d+(\.\d{1,9})?$/`, stored as integer billionths, at most
  `999_999_999_999_999` billionths either way (999999.999999999), never 0, printed as a number
  (TOON prints `1e-9` for 0.000000001, and that is accepted). Tasks 2 to 8 built them with 8
  decimals and hundred-millionths; Task 9 widens them, and where its text and theirs differ,
  Task 9 wins.
- A symbol matches `/^[A-Z0-9.-]{1,12}$/`.

## Client output

From the real TOON encoder; stderr is `env: test` on every call that opens a store, and the
error object follows it on a failure. Exit 0 unless stated; a failure leaves stdout empty.

`title add VTI --dry-run` (`dryRun: false` without the flag):

```
dryRun: true
title: VTI
```

`movement write --dry-run` with one buy of 2 VTI for 600 USD in `k7f2`, which held 2,000.00 USD
and 10 VTI:

```
dryRun: true
deleted: []
recorded[1]{id,date,account,payee,amount,currency,category,tags,note,transfer,title,units}:
  m4q8,2026-12-02,k7f2,VTI,-600,USD,null,"",null,null,VTI,2
balances[1]{account,currency,before,after}:
  k7f2,USD,2000,1400
holdings[1]{account,title,before,after}:
  k7f2,VTI,10,12
```

A write with no buy or sale ends in `holdings: []`, and every recorded row carries
`title` and `units` as `null`.

`movement list` rows gain the same two columns before `balance`:

```
total: 1
movements[1]{id,date,account,payee,amount,currency,category,tags,note,transfer,title,units,balance}:
  m4q8,2026-12-02,k7f2,VTI,-600,USD,null,"",null,null,VTI,2,1400
```

`holding list` (and `holding list --account k7f2`):

```
holdings[2]{account,title,units}:
  k7f2,BTC,0.00012345
  k7f2,VTI,9
```

A sale that would leave `k7f2` holding -1 VTI, exit 1:

```
error:
  code: refused
  errors[1]{code,item,message}:
    not_enough_units,"movements[0]",account k7f2 would hold -1 VTI on 2026-12-03
  message: 1 item refused
```

`account archive k7f2` on an account at 0 USD still holding 9 VTI, exit 1:

```
error:
  code: holds_titles
  account: k7f2
  titles[1]{title,units}:
    VTI,9
  message: account k7f2 holds 1 title; only an account holding none can be archived
```

`account opening k7f2 --amount 24700 --date 2026-07-28 --dry-run`:

```
dryRun: true
before:
  id: k7f2
  emoji: 📈
  name: Broker
  type: savings
  currency: USD
  archived: false
  openingAmount: 25000
  openingDate: 2026-07-28
  balance: 2000
after:
  id: k7f2
  emoji: 📈
  name: Broker
  type: savings
  currency: USD
  archived: false
  openingAmount: 24700
  openingDate: 2026-07-28
  balance: 1700
```

Its refusals, exit 1: `opening_after_movements` with `account`, `date`, `firstMovement` and
`message: account k7f2 has a movement on 2026-07-29 before 2026-08-01`; `archived` with
`kind: account`, `value: k7f2`, `message: account k7f2 is archived`; `not_found` with
`kind: account`.

Input refusals, exit 1, `invalid_input`, each one issue `movements[0].<field>: <message>`:

| Input | Issue |
|---|---|
| a title with a category | `title: must not come with a category: a movement has a category or a title` |
| units without a title | `title: is required` |
| a title without units | `units: is required` |
| units with the sign of the amount | `units: must have the opposite sign of amount: units come in when money goes out` |
| units `"0"` | `units: must not be 0` |
| units `"0.0000000001"`, `"1,5"` or `2` | `units: must be units like "2" or "0.00012345": no thousands separator, at most 9 decimals` |
| units `"1000000"` | `units: is too large: at most 999999.999999999 either way` |
| title `"vti"` | `title: must be 1 to 12 uppercase letters, digits, dots and dashes, such as VTI` |

A title nobody added is a `refused` item `not_found`, message `title VXSU does not exist`.

## Review Focus

- A buy in an archived account, or in another currency than its account's, is refused as
  `archived` or `currency_mismatch`, exactly as a spending row is. Test in Task 2.
- `units` given as a JSON number (`2`) instead of text is `invalid_input`, as an amount is. Test
  in Task 2.
- A correction of a buy (delete it and record a smaller one in the same write) that leaves
  every later sale covered is accepted: the check runs on the state after the whole write.
  Test in Task 4.
- A sale recorded on the same day as a buy but in an earlier write counts before it: same
  day, record order. A buy and a sale on one day, the sale recorded first with nothing held,
  is refused. Test in Task 4.
- A dry run of a refused buy or sale is refused the same way, exit 1, and leaves nothing.
  Test in Task 4.

---

### Task 1: `title add`

**Files:**
- Create: `src/shell/db/titles/titles.schema.ts`, `src/shell/db/titles/titles.ts`
- Create: `src/shell/cli/commands/title-add/title-add.ts`, `title-add.schema.ts`,
  `title-add.test.ts`
- Create: `migrations/<timestamp>_titles/` with `pnpm db:generate` (a plain `CREATE TABLE`)
- Modify: `src/core/ledger/ledger.constants.ts`, `src/core/ledger/index.ts`,
  `src/shell/db/index.ts`, `src/shell/cli/invocation/input/input.schema.ts`,
  `input.constants.ts`, `src/shell/cli/main/main.ts` (register after `tagAddCommand`),
  `main.constants.ts`, `main.test.ts` (command list gains `title` after `tag`),
  `docs/architecture.md`

**Interfaces:**
- Produces: `TITLE_PATTERN = /^[A-Z0-9.-]{1,12}$/` from `#core/ledger`; `titleText` in
  `input.schema.ts` with `TITLE_MESSAGE = 'must be 1 to 12 uppercase letters, digits, dots and
  dashes, such as VTI'`.
- Produces: table `titles` (`symbol` text primary key, `created_at`, `updated_at`,
  `deleted_at`; check `titles_symbol`: `length("symbol") BETWEEN 1 AND 12 AND "symbol" NOT
  GLOB '*[^A-Z0-9.-]*'`), exported as `titles`.
- Produces: `listTitles(store: Store): string[]` and `insertTitle(store: Store, symbol: string,
  now: Date): string` (`AlreadyExistsError('title', symbol)`), both from `#shell/db`, as
  `listTags` and `insertTag` do.
- Produces: `titleAddCommand: CliCommand`, `name: 'add'`, `group: 'title'`, description
  `create a title an account can hold`, argument `symbol` (`uppercase letters, digits, dots
  and dashes, such as VTI or BRK.B`), options `[DRY_RUN_OPTION]`, output `{ dryRun, title }`.
  `COMMAND_GROUPS.title = 'titles an account can hold, such as VTI'`.

- [ ] **Step 1: Write the failing tests** in `title-add.test.ts`:
  - `title add creates a title`: `expectWrite(run, false, { title: 'VTI' })`.
  - `--dry-run on title add shows the title and writes nothing`: the dry run, then a second
    `title add VTI` exits 0 (nothing was kept).
  - `a title already there is refused`: `alreadyExists('title', 'VTI')`.
  - `it.for(['vti', 'VT I', 'ABCDEFGHIJKLM', ''])` `a symbol outside 1 to 12 uppercase letters,
    digits, dots and dashes is refused (%j)`: `invalidInput('symbol: ' + TITLE_MESSAGE)`.
  - `BRK.B and BTC-USD are symbols`: both exit 0.
  - `title alone exits 1 as missing_command`: `missingCommand(['add'])`.
- [ ] **Step 2: Run** `pnpm vitest run src/shell/cli/commands/title-add`: they fail with
  `unknown_command`.
- [ ] **Step 3: Implement** the constant, `titleText`, the table and migration, the db functions and
  the command, as `tag add` does.
- [ ] **Step 4:** In `docs/architecture.md`, `already_exists` names its `kind`; add that `kind` can be
  `title` wherever the kinds are listed.
- [ ] **Step 5: Run** `pnpm check`. If jscpd reports a clone between `title-add.ts` and
  `tag-add.ts`, build both from one `addNameCommand({ group, description, argument, schema,
  key, insert })` in a new `src/shell/cli/commands/add-name/add-name.ts`, as
  `markingCommand` serves archive and unarchive; a clone in the tests goes to a helper in
  `tests/support/`. Green.
- [ ] **Step 6: Commit** `feat(titles): add a title`

### Task 2: a buy or a sale is a movement with a title and units

**Files:**
- Modify: `src/core/ledger/ledger.constants.ts`, `ledger.ts`, `ledger.types.ts`, `index.ts`,
  `ledger.test.ts` (catalog gains `titles`, drafts gain `title`/`units`: shape change, named)
- Modify: `src/shell/db/movements/movements.schema.ts`, `movements.ts`, `movements.types.ts`
- Create: `migrations/<timestamp>_movement_titles/` with `pnpm db:generate`, then its rebuild
  replaced as below
- Create: `tests/support/upgrades/movement-titles.sql`,
  `src/shell/db/migrations/movement-titles.test.ts`
- Modify: `src/shell/db/migrations/category-groups.test.ts`: its `before` runs today's code on
  the old schema, which `movement list` can no longer read. Approved by Angelo on 2026-11-28:
  `the upgrade keeps every movement on its category` creates the store with
  `before(['account', 'list'])` and compares `after(['movement', 'list'])` with the seed's two
  rows written out in full; `a category the list does not name stops the upgrade and leaves
  the store as it was` takes `account list` before, and `untouched` is `before(['account',
  'list'])` equal to it.
- Modify: `src/shell/cli/commands/movement-write/movement-write.schema.ts`,
  `movement-write.test.ts` (`recorded()` gains `title: null, units: null`: shape change,
  named), `src/shell/cli/commands/movement-list/movement-list.test.ts` (same),
  `input.schema.ts`, `input.constants.ts`, `tests/support/books/books.ts`,
  `src/shell/cli/commands/report/report.test.ts`, `tests/support/reports/reports.ts` (a
  trades arbitrary next to `mixedMoves`)
- Modify: `docs/features/recording-movements.md` (Movements: "A movement has an account, a date,
  a payee, an amount, a category or, for a buy or a sale, a title and units (see
  `investments.md`), ..."), `docs/architecture.md` (units under Money; `not_found` items name a
  `title` too)

**Interfaces:**
- Produces in `#core/ledger`: `UNITS_PATTERN = /^-?\d+(\.\d{1,8})?$/`, `MAX_UNITS =
  999_999_999_999_999`, `unitsOf(text: string): number` (hundred-millionths) and
  `quantityOf(units: number): number` (`units / 100_000_000`). `centsOf` and `unitsOf` share
  one private `scaledOf(text: string, digits: number): number`.
- Produces: `MovementDraft` gains `category: string | null`, `title: string | null`,
  `units: number | null` (hundred-millionths); `HalfDraft = Omit<MovementDraft, 'category' |
  'title' | 'units'>`; `Catalog` gains `titles: Set<string>` (from `listTitles`).
  `checkWrite` checks the category only when it is not null and the title only when it is not
  null: an unknown one is `notFound(item, 'title', symbol)`.
- Produces: `movements` gains `title` (text, references `titles.symbol`) and `units`
  (integer); check `movements_category_or_transfer` becomes `movements_one_kind`:
  `(("category_id" IS NOT NULL) + ("transfer" IS NOT NULL) + ("title" IS NOT NULL)) = 1`; new
  check `movements_units`: `("title" IS NULL) = ("units" IS NULL) AND ("units" IS NULL OR
  ("units" <> 0 AND ("units" > 0) = ("amount" < 0)))`.
- Produces: `MovementRow` gains `title: string | null` and `units: number | null` (printed
  through `quantityOf`), after `transfer`; `listMovements` rows carry them before `balance`.
  `countedMovements` keeps `isNotNull(categoryId)`, so `report` never counts a buy.
- Produces in `input.schema.ts`: `unitsText` (pattern, then `unitsOf`, then `!== 0` with
  `ZERO_AMOUNT_MESSAGE`, then `Math.abs(units) <= MAX_UNITS` with `UNITS_TOO_LARGE_MESSAGE`),
  messages exactly as in Client output (`UNITS_MESSAGE`, `UNITS_TOO_LARGE_MESSAGE`,
  `OPPOSITE_SIGN_MESSAGE`, `CATEGORY_OR_TITLE_MESSAGE`).
- Produces in `movement-write.schema.ts`: the movement fields split into a shared `base` (account,
  date, payee, amount, currency, tags, note) used by `half`; a movement is `base` plus optional
  `category`, `title` (`titleText`), `units` (`unitsText`), checked in this order: title with
  category → issue on `title`; neither → `category: is required` (today's message); title
  without units → `units: is required`; units without title → `title: is required`; same
  signs → `units` `OPPOSITE_SIGN_MESSAGE`. Absent fields become `null`.
- Produces in `tests/support/books/books.ts`: `addTitle(cli: LedgerCli, symbol = 'VTI')` and
  `trade(books: Spender, extra: Json = {}): Json` = `spend` without `category`, with `payee: 'VTI'`,
  `amount: '-600'`, `title: 'VTI'`, `units: '2'`.

The migration: drizzle-kit writes a `PRAGMA foreign_keys=OFF` rebuild, which fails inside the
migrator once `movement_tags` rows point at `movements` (`docs/architecture.md`, Migrations). Replace
it with the shape of `20261125172237_category_groups`: `PRAGMA defer_foreign_keys = ON`, copy to a
temp table, drop, create with the new columns and checks, copy back with `title` and `units`
null, drop the temp table, recreate `movements_account_date`. Keep the snapshot drizzle-kit wrote.

- [ ] **Step 1: Write the failing migration test** `the movement_titles upgrade keeps every
  movement, its tags and its transfer`: `upgradeCli('movement-titles.sql', shippedMigration(
  'movement_titles'))`, the seed holding two invented USD accounts, one category, one tag, a
  tagged spending row and a transfer pair. `before` runs today's code on the old schema, so it
  only creates the store with `account list` (no `movements` column it reads changes);
  `after(['movement', 'list'])` equals the seed's rows written out in full, every field,
  `title` and `units` null, and `after(['account', 'list'])` equals `before`'s.
- [ ] **Step 2: Write the failing CLI tests** in `movement-write.test.ts`, setup `openBooks()` and
  `addTitle`:
  - `a buy takes money out and records its title and units`: `trade(books)`, recorded row
    `category: null, title: 'VTI', units: 2, amount: -600`, Wallet `120.5 → -479.5`.
  - `a sale brings money in and takes units out`: `amount: '640', units: '-2'` after a buy.
  - `units keep 8 decimals`: `units: '0.00012345'` recorded as `0.00012345`; `'0.000000001'`
    is `invalid_input` with `UNITS_MESSAGE`; `'9999999.99999999'` records, `'10000000'` is
    `UNITS_TOO_LARGE_MESSAGE`.
  - one test per input refusal of Client output, and `units given as a number is refused` (`2`).
  - `a title nobody added is refused as not_found`: `refused({ code: 'not_found', item:
    'movements[0]', message: 'title VXSU does not exist' })`.
  - `a buy in an archived account or another currency is refused`: `archived`, and
    `currency_mismatch` with `currency: 'COP'`.
  - `movement list shows a buy with its title and units` (in `movement-list.test.ts`).
  - `a buy or a sale is never spending or income` (in `report.test.ts`): `report` over the
    period is the same stdout before and after a buy and a sale, and a property test, oracle
    the rule, `numRuns: 50`: for any buys and sales (units from `fc.integer` mapped to text,
    amounts of the opposite sign) recorded on top of `recordMixed` books, `report`'s stdout is
    unchanged.
  - Every existing row expectation gains `title: null, units: null` (the named shape change).
- [ ] **Step 3: Run** `pnpm vitest run src/shell`: the new tests fail.
- [ ] **Step 4: Implement** the core, the schema and migration, the store and the input schema.
- [ ] **Step 5:** Update the two docs as listed in Files.
- [ ] **Step 6: Run** `pnpm check`: green.
- [ ] **Step 7: Commit** `feat(movements): a buy or a sale is a movement with a title and units`

### Task 3: `holding list`, and a write shows the units it moved

**Files:**
- Create: `src/shell/db/holdings/holdings.ts`, `holdings.types.ts`
- Create: `src/shell/cli/commands/holding-list/holding-list.ts`, `holding-list.schema.ts`,
  `holding-list.test.ts`
- Modify: `src/shell/db/movements/movements.ts`, `movements.types.ts`, `src/shell/db/index.ts`,
  `main.ts` (register after `movementWriteCommand`), `main.constants.ts`, `main.test.ts` (command
  list gains `holding` after `movement`), `movement-write.test.ts` (every write result gains
  `holdings`: shape change, named)

**Interfaces:**
- Produces: `HoldingRow = { account: string; title: string; units: number }` (printed units) and
  `HoldingChange = { account: string; title: string; before: number; after: number }`.
- Produces: private `unitsHeld(store: Store): { account: string; title: string; units: number }[]`
  (stored hundred-millionths, live rows with a title, grouped by account and title, ordered by
  account code then title); `listHoldings(store: Store, account?: string): HoldingRow[]` (units
  above 0 only), exported from `#shell/db`.
- Produces: `WriteResult` gains `holdings: HoldingChange[]`, last, one per account and title
  that a recorded or deleted row of the write carries, ordered by account then title, 0 for
  none held.
- Produces: `holdingListCommand: CliCommand`, `name: 'list'`, `group: 'holding'`, description
  `list the titles each account holds, with their units`, option `--account <code>` (`only
  the titles of this account`), output `{ holdings }`. `COMMAND_GROUPS.holding = 'the titles each
  account holds'`.

- [ ] **Step 1: Write the failing tests:**
  - `holding list shows each title above zero with its units`: buy 10 VTI, sell 1, buy
    0.00012345 BTC; stdout is the `holding list` block of Client output with the real account
    code.
  - `a title sold back to zero leaves holding list`.
  - `holding list --account shows only that account`, with titles in Wallet and Savings.
  - `deleting a buy takes its units out of holding list`.
  - `a write shows each title's units before and after`: the `movement write --dry-run` block
    of Client output, then `holding list` unchanged by the dry run.
  - `a write with no buy or sale shows no holdings`: `holdings: []`.
  - `holding alone exits 1 as missing_command`: `missingCommand(['list'])`.
- [ ] **Step 2: Run** them: they fail.
- [ ] **Step 3: Implement** `holdings.ts`, the `holdings` of `writeMovements` (read before the
  deletes and after the inserts) and the command, as `movement list` reads its filter.
- [ ] **Step 4: Run** `pnpm check`: green, the existing write tests updated with `holdings: []`.
- [ ] **Step 5: Commit** `feat(holdings): list what each account holds`

### Task 4: no title ever below zero

**Files:**
- Modify: `src/core/ledger/ledger.constants.ts` (`PROBLEM_CODES.NotEnoughUnits = 'not_enough_units'`),
  `ledger.ts`, `ledger.types.ts`, `index.ts`, `ledger.test.ts`
- Modify: `src/shell/db/holdings/holdings.ts`, `src/shell/db/movements/movements.ts`,
  `movement-write.test.ts`, `tests/support/arbitraries/arbitraries.ts`,
  `docs/architecture.md` (`not_enough_units` in the `refused` item codes)

**Interfaces:**
- Produces: `Shortfall = { account: string; title: string; date: string; units: number }` (the
  first point, in date then record order, where the running units fall below 0, in
  hundred-millionths) and `DeletedHolding = { id: string; account: string; title: string }`.
- Produces: `shortfallProblems(request: WriteRequest, deleted: DeletedHolding[], shortfalls:
  Shortfall[]): WriteProblem[]`: for each shortfall, every `delete[i]` whose deleted row
  carries that account and title, then every `movements[i]` that does, each with message
  `account ${account} would hold ${quantityOf(units)} ${title} on ${date}`.
- Produces: `shortfalls(store: Store): Shortfall[]` in `holdings.ts`: `sum(units) over (partition by
  account_id, title order by date, seq)` over live rows with a title, the first negative point
  per account and title.
- `writeMovements` runs `shortfalls` after its inserts, keeps those on an account and title the
  write touched, and throws `RefusedWriteError(shortfallProblems(...))` when any is left; the
  caller's transaction rolls the write back. `checkWrite`'s problems still come first: a write
  that fails them is refused before the shortfall check runs.

- [ ] **Step 1: Write the failing tests:**
  - `the Broker example` (the spec's table): Broker, USD, opening 5,000.00, buys 10 VTI
    for 3,000.00; then buy 2 for 600 → 1,400 and 12; sell 3 for 960 → 2,360 and 9; sell 10 →
    refused `not_enough_units`, still 2,360 and 9; buy 0.00012345 BTC for 12 → 2,348 and both.
  - `a back-dated sale that leaves a later sale short is refused on every item of the
    write for that title`.
  - `two sales that each fit alone but not together are refused, both items named`.
  - `deleting a buy that a later sale needs is refused`: item `delete[0]`.
  - `a correction of a buy that keeps every sale covered is accepted` (Review Focus).
  - `a sale recorded before a buy on the same day with nothing held is refused` (Review
    Focus).
  - `a buy corrected after the day's sales goes after them`: buy 2 VTI, then sell 2 the same
    day in a later write, then correct the buy (delete and record it again): refused, because
    the new buy is recorded after the sale; correcting both in one write is accepted.
  - `a refused buy or sale in a dry run is refused the same way and leaves nothing`.
  - Core tests of `shortfallProblems` through `#core/ledger`: item order, deletes before movements.
  - Property, oracle the rule, `numRuns: 50`: for any list of units (`fc.integer({ min:
    -5_00000000, max: 5_00000000 })` without 0, mapped to text, amounts of the opposite sign),
    each written in its own write on one day, a write is accepted exactly when the running
    sum stays at or above 0, and `holding list` shows the sum of the accepted ones.
- [ ] **Step 2: Run** them: the refusals fail with exit 0.
- [ ] **Step 3: Implement** the types, `shortfallProblems`, `shortfalls` and the check.
- [ ] **Step 4:** Add `not_enough_units` to the `refused` item codes in `docs/architecture.md`.
- [ ] **Step 5: Run** `pnpm check`: green.
- [ ] **Step 6: Commit** `feat(holdings): no title ever below zero`

### Task 5: an account holding titles cannot be archived

**Files:**
- Modify: `src/core/ledger/ledger.errors.ts`, `index.ts`, `src/shell/db/accounts/accounts.ts`,
  `account-archive.test.ts`, `docs/architecture.md`, `docs/features/account-archive.md`

**Interfaces:**
- Produces: `class HoldsTitlesError extends RefusedError`, `constructor(account: string, titles:
  { title: string; units: number }[])`, code `holds_titles`, data `{ account, titles }`, message
  `account ${account} holds ${n} ${n === 1 ? 'title' : 'titles'}; only an account holding none can
  be archived`. `archiveAccount` throws it after the balance check when `listHoldings(store,
  id)` is not empty.

- [ ] **Step 1: Write the failing tests:**
  - `an account at 0 holding titles is refused as holds_titles`: Wallet opened at 0 USD, a
    transfer in of 600 then a buy of 9 VTI for 600; the `holds_titles` block of Client output
    with the real code; `account list --all` still shows it active.
  - `an account that sold every title archives`: buy and sell back the same units for the
    same amount, then archive exits 0.
- [ ] **Step 2: Run** them: the first fails with exit 0.
- [ ] **Step 3: Implement** the error and the check.
- [ ] **Step 4:** `docs/architecture.md` gains `` `holds_titles`, 1, when an account to archive still
  holds a title, with the `account` and its `titles` ``; `docs/features/account-archive.md` Rules
  gain "An account holding a title above zero is refused as `holds_titles` (see
  `investments.md`)."
- [ ] **Step 5: Run** `pnpm check`: green.
- [ ] **Step 6: Commit** `feat(accounts): an account holding titles cannot be archived`

### Task 6: `account opening`

**Files:**
- Create: `src/shell/cli/commands/account-opening/account-opening.ts`, `account-opening.schema.ts`,
  `account-opening.test.ts`
- Modify: `src/core/ledger/ledger.errors.ts`, `index.ts`, `src/shell/db/accounts/accounts.ts`,
  `src/shell/db/index.ts`, `main.ts` (register after `accountUnarchiveCommand`), `account-list.test.ts:44`
  (the `account` group's `commands` gain `opening`), `docs/architecture.md`,
  `docs/features/recording-movements.md` (Commands, Writes: the new command)

**Interfaces:**
- Produces: `class OpeningAfterMovementsError extends RefusedError`, `constructor(account: string,
  date: string, firstMovement: string)`, code `opening_after_movements`, message `account
  ${account} has a movement on ${firstMovement} before ${date}`; `class ArchivedError extends
  RefusedError`, `constructor(kind: string, value: string)`, code `archived`, data `{ kind,
  value }`, message `${kind} ${value} is archived`.
- Produces: `setOpening(store: Store, id: string, opening: { amount: number; date: string }, now:
  Date): { before: AccountRow; after: AccountRow }` from `#shell/db` (amount in cents):
  `liveAccount` or `NotFoundError`, then `ArchivedError('account', id)`, then the earliest live
  movement date of the account and `OpeningAfterMovementsError` when `date` is after it, then
  the update of `openingAmount`, `openingDate` and `updatedAt`.
- Produces: `accountOpeningCommand: CliCommand`, `name: 'opening'`, `group: 'account'`,
  description `replace an account's opening balance and its date`, argument `code`, options
  `--amount <amount>` (`the balance before the first movement, as text such as "-45000.50"`),
  `--date <date>` (`the day of that balance, on or before the first movement`),
  `DRY_RUN_OPTION`; output `{ dryRun, before, after }` inside `inTransaction`.

- [ ] **Step 1: Write the failing tests:**
  - `account opening replaces the opening and shows the account before and after`: the
    Client output block with the real code (Broker, USD, opening 25,000 on 2026-07-28, a
    movement of -23,000 on 2026-07-29); `account list` then shows 1,700.
  - `--dry-run on account opening changes nothing`.
  - `an opening dated after the first movement is refused` (2026-08-01).
  - `an opening on the day of the first movement is accepted`.
  - `an archived account takes no new opening` and `an unknown account is not_found`.
  - `a wrong amount or date is invalid_input` (`"15.000"`, `2026-13-01`).
- [ ] **Step 2: Run** them: they fail with `unknown_command`.
- [ ] **Step 3: Implement** the errors, `setOpening` and the command.
- [ ] **Step 4:** `docs/architecture.md` gains `opening_after_movements` and the top-level `archived`
  with their data; `recording-movements.md` lists the command under Writes.
- [ ] **Step 5: Run** `pnpm check`: green.
- [ ] **Step 6: Commit** `feat(accounts): replace an account's opening`

### Task 7: the skill records buys and sales

**Files:**
- Modify: `.claude/skills/record-movements/SKILL.md`, `tests/skills/skills.test.ts` (`COMMAND`
  gains `title` and `holding` in its group list), `docs/features/investments.md` (Status: built)

A named exception: skill text has no red test. `tests/skills/skills.test.ts` already checks
that every command the skill names exists; it only needs the new groups.

- [ ] **Step 1:** Extend `COMMAND` to `(?:account|category|tag|title|holding|movement|group|rate)
  [a-z]+`.
- [ ] **Step 2: Write a section "Buys and sales"** in the skill, naming `quaestor title add` and
  `quaestor holding list`, as the spec's "The skill" says: buys and sales come from the
  broker's history (date, title, units, amount), never from a price screen; one movement each
  with `title` and `units` and no category; a symbol not in the store gets `title add` with its
  own dry run first; after a write, every touched title's `after` in `holdings` is compared
  with the app as balances are, and a difference is investigated, never adjusted; no row
  records a rise or fall in value in an account that holds titles; a buy corrected on a day
  with later sales of its title re-records those sales in the same write; "cuánto tengo de VTI" is
  answered with `holding list`. A change in units with no cash stops the session and goes
  to Angelo.
- [ ] **Step 3: Run** `pnpm check`: green.
- [ ] **Step 4:** `docs/features/investments.md` Status: `built on branch investments, awaiting
  release`.
- [ ] **Step 5: Commit** `feat(skills): record buys and sales`

### Task 8: the migration on a copy of the real data

A named exception: a check, no code. Nothing it shows goes into the repo.

- [ ] **Step 1:** `quaestor backup` with the installed release, copy the file it names into
  the session's scratchpad, and read `QUAESTOR_DB=<copy> quaestor account list --all` and
  `QUAESTOR_DB=<copy> quaestor movement list --limit 1` (its `total`).
- [ ] **Step 2:** Run `QUAESTOR_DB=<copy> pnpm quaestor account list --all`: stderr shows both
  new migrations applied, and every balance equals Step 1's to the cent; `movement list --limit
  1` gives the same `total`.
- [ ] **Step 3:** Report the comparison to Angelo; delete the copy.

### Task 9: units keep nine decimals

Built on branch `units-nine-decimals`, cut from `main`, not on `investments`. Decided by Angelo on
2026-12-14, because his broker prints units with nine decimals (a buy of 0.999414919 VTI) and
eight could not record its history. One user-visible behaviour through every layer: writing a
buy of 0.999414919 VTI works and a holding prints it to the last decimal. The scale and its
migration land in one commit: sources that read billionths from a store still holding
hundred-millionths would show every stored unit ten times too small.

**Files:**
- Modify: `src/core/ledger/ledger.constants.ts` (`UNITS_PATTERN`, `UNIT_DIGITS`,
  `UNITS_PER_WHOLE`), `src/core/ledger/ledger.test.ts`
- Modify: `src/shell/cli/invocation/input/input.constants.ts` (`UNITS_MESSAGE`,
  `UNITS_TOO_LARGE_MESSAGE`)
- Modify: `src/shell/cli/commands/movement-write/movement-write.test.ts`
- Modify: `tests/support/arbitraries/arbitraries.constants.ts` (`UNIT_DECIMAL_DIGITS`,
  `MAX_TRADED_UNITS`, a new `MAX_STORED_UNITS`) and `arbitraries.ts` (a new `storedUnits`)
- Create: `migrations/<timestamp>_units_nine_decimals/` with `pnpm exec drizzle-kit generate
  --custom --name=units_nine_decimals`: the schema does not change, so `pnpm db:generate` has
  nothing to write; the custom migration is an empty `migration.sql` that the interface below
  fills, with the `snapshot.json` drizzle-kit writes beside it
- Create: `tests/support/upgrades/units-nine-decimals.sql`,
  `src/shell/db/migrations/units-nine-decimals.test.ts`
- Modify: `docs/architecture.md` (units under Money), `.claude/skills/record-movements/SKILL.md`
  (units: at most 9 decimals)

**Interfaces:**
- `UNITS_PATTERN = /^-?\d+(\.\d{1,9})?$/`, `UNIT_DIGITS = 9`, `UNITS_PER_WHOLE = 1_000_000_000`.
  `MAX_UNITS` stays the integer `999_999_999_999_999`, which now means 999999.999999999 units
  either way. `unitsOf` returns billionths, `quantityOf(units)` is `units / UNITS_PER_WHOLE` and
  throws `RangeError` beyond `MAX_UNITS`, as today.
- `UNITS_MESSAGE = 'must be units like "2" or "0.00012345": no thousands separator, at most 9
  decimals'`; `UNITS_TOO_LARGE_MESSAGE = 'is too large: at most 999999.999999999 either way'`.
- The migration is one statement, with no `deleted_at` filter and no table rebuild (no check of
  `movements` mentions the scale): `UPDATE \`movements\` SET \`units\` = \`units\` * 10 WHERE \`units\`
  IS NOT NULL;`. Angelo's real store holds no movement with a title on 2026-12-14, so there is no
  guard for a row beyond the new maximum.
- `UNIT_DECIMAL_DIGITS = 9`, `MAX_TRADED_UNITS = 5_000_000_000` (5 units, as `5_00000000` was),
  `MAX_STORED_UNITS = 999_999_999_999_999` and `storedUnits = fc.integer({ min: 1, max:
  MAX_STORED_UNITS })`.

**Client output**

From the real TOON encoder, as at the top of this plan. Each case was written from the real
output of the sources at hundred-millionths and from the encoder on the new figures, then run
against the finished code (Step 6): stdout, stderr and exit code are as written here, with the
random ids and `env: test` standing for the real ones.

A buy of 0.999414919 VTI for 299.50 USD in `k7f2`, which held 2,000.00 USD and 10 VTI, as
`movement write --dry-run`; stderr `env: test`, exit 0:

```
dryRun: true
deleted: []
recorded[1]{id,date,account,payee,amount,currency,category,tags,note,transfer,title,units}:
  m4q8,2026-12-02,k7f2,VTI,-299.5,USD,null,"",null,null,VTI,0.999414919
balances[1]{account,currency,before,after}:
  k7f2,USD,2000,1700.5
holdings[1]{account,title,before,after}:
  k7f2,VTI,10,10.999414919
```

The same write with `"units": "0.0000000001"`: stdout empty, exit 1, and stderr only the error
object, because the input is refused before a store is chosen:

```
error:
  code: invalid_input
  issues[1]: "movements[0].units: must be units like \"2\" or \"0.00012345\": no thousands separator, at most 9 decimals"
  message: "movements[0].units: must be units like \"2\" or \"0.00012345\": no thousands separator, at most 9 decimals"
```

The same write with `"units": "1000000"`: stdout empty, exit 1, stderr only:

```
error:
  code: invalid_input
  issues[1]: "movements[0].units: is too large: at most 999999.999999999 either way"
  message: "movements[0].units: is too large: at most 999999.999999999 either way"
```

The smallest units, a buy of 0.000000001 VTI for 12.00 USD in the same account, as
`movement write --dry-run`; stderr `env: test`, exit 0, `1e-9` in `units`:

```
dryRun: true
deleted: []
recorded[1]{id,date,account,payee,amount,currency,category,tags,note,transfer,title,units}:
  m4q8,2026-12-02,k7f2,VTI,-12,USD,null,"",null,null,VTI,1e-9
balances[1]{account,currency,before,after}:
  k7f2,USD,2000,1988
holdings[1]{account,title,before,after}:
  k7f2,VTI,10,10.000000001
```

The first call of the new code on a store at the previous migrations prints `migrated:
<timestamp>_units_nine_decimals` on stderr after `env:` (and after `backup:` in `prod`), and every
figure it prints is what it printed before.

**Expectations that change on purpose**, named here as the Global Constraints require, each
because the output changed (nine decimals, a lower maximum, billionths) and with the same
rule behind it:
- `movement-write.test.ts`: `units keep 8 decimals` becomes `units keep 9 decimals`;
  `the smallest units print as 1e-8 and decode to 0.00000001` becomes `the smallest units
  print as 1e-9 and decode to 0.000000001`; `units reach 9999999.99999999 either way` becomes
  `units reach 999999.999999999 either way`; in the refusal table `units with 9 decimals`
  (`'0.000000001'`) becomes `units with 10 decimals` (`'0.0000000001'`) and `units beyond
  9999999.99999999` (`'10000000'`) becomes `units beyond 999999.999999999` (`'1000000'`); its
  local copies of `UNITS_MESSAGE` and `UNITS_TOO_LARGE_MESSAGE` take the new text, which
  `units given as a number is refused` and the whole refusal table read; the property `a title is
  never held below zero: a write is accepted exactly when its units keep the sum at or above 0,
  for any buys and sales` reads its oracle as `held / 1e9` and draws from `tests/support/arbitraries`
  at 9 decimals.
- `ledger.test.ts`: `shortfallProblems names, for each shortfall, the deletes that carry its
  account and title, then the movements that do` writes its stored units in billionths
  (`-100000000` becomes `-1000000000`, and so on for each figure, so its messages still say
  `-3 VTI`) and expects `-1e-9 BTC` where it expected `-1e-8 BTC`; `quantityOf units beyond
  9999999.99999999 either way throw instead of printing off` becomes `units beyond
  999999.999999999 either way throw instead of printing off` and reads `999999.999999999` at
  `MAX_UNITS`.
- Not changed, and said so: `report.test.ts`'s `units: 200000000` now stands for 0.2 units and
  the rule it covers (no buy or sale changes a report) holds at any size; `holding-list.test.ts`
  and `movement-titles.test.ts` read 0.00012345 and null, which print the same.

- [ ] **Step 1: Write the failing tests:**
  - `the units_nine_decimals upgrade multiplies every stored units by 10 and changes nothing
    else`, with the exception `workflow.md` allows:
    `upgradeCli('units-nine-decimals.sql', shippedMigration('units_nine_decimals'))`, the seed
    holding, in hundred-millionths as the old code wrote them, two invented USD accounts, a
    category, a title VTI and a title BTC, a buy of 2 VTI (`200000000`), a sale of 1 VTI
    (`-100000000`), a buy of 0.00012345 BTC (`12345`), a buy of 0.00000001 BTC (`1`), a spending
    row and a transfer pair. `before` only creates the store with `account list` (the new code
    reads units at the new scale, so `holding list` on the old rows is no oracle).
    `after(['movement', 'list'])` equals the seed's rows written out in full, `units` `2`, `-1`,
    `0.00012345`, `1e-8` and `null` (the rows that carry none), `after(['holding', 'list'])`
    shows VTI 1 and BTC 0.00012346, and `after(['account', 'list'])` equals `before`'s stdout.
  - The CLI tests of the section above, and a property named after its rule, `units come back as
    typed, to the ninth decimal, for any units`, `numRuns: 50`: for `fc.integer({ min: 1, max:
    999_999_999_999_999 })` mapped through `unitsTextOf`, a buy of that text records, and
    `holding list` prints a number equal to the text read as a number.
  - `the Broker example with nine decimals`: the first block of Client output, with the real
    account code, then `holding list` unchanged by the dry run.
  - The two named core expectations above.
- [ ] **Step 2: Run** them: the CLI tests and the property fail on the pattern, `shippedMigration`
  throws for the missing migration.
- [ ] **Step 3: Implement** the constants, the messages, the arbitraries' constants and the
  migration (`drizzle-kit generate --custom`, then its SQL).
- [ ] **Step 4:** `docs/architecture.md`, Money: units are text with a dot before at most nine
  decimals, stored as integer billionths (2 units is `2000000000`), `0.000000001` prints as `1e-9`,
  the maximum is 999999.999999999 either way; the skill says at most 9 decimals.
- [ ] **Step 5: Run** `pnpm check`: green.
- [ ] **Step 6:** Run the four Client output cases with the sources against a scratch store
  (`QUAESTOR_DB`), and compare stdout, stderr and exit code with the blocks above; amend this
  plan where the real output differs, in a docs commit of its own.
- [ ] **Step 7: Commit** `feat(movements): units keep nine decimals` (the code, the tests and the
  migration), then `docs: units keep nine decimals in the architecture and the skill`.
- [ ] **Step 8:** A named exception, a check with no code, as Task 8. Copy
  `~/.quaestor/prod.sqlite` with `cp` into the session's scratchpad (never `quaestor backup`,
  which writes under `~/.quaestor`, and never the original), read `quaestor account list --all`
  and `quaestor movement list --limit 1` with the installed release, which reads only, then run
  `QUAESTOR_DB=<copy> pnpm quaestor account list --all` and `movement list --limit 1` with the
  sources: stderr shows `migrated: <timestamp>_units_nine_decimals` (and any earlier migration
  the release has not applied), every balance equals the original's to the cent, and
  `total` is the same. Report it to Angelo; delete the copy.

## After the release

Angelo merges and runs `pnpm release`; then Claude rebuilds the real account with the
installed release as `investments.md`, Getting the real data ready, says. When it matches the
app, the backlog's investments line leaves `docs/backlog.md`, this plan is deleted, and the
spec's Status says released.
