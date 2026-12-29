# Setting money aside: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Angelo sets money aside month by month for the plans he chooses, sees the quota of each and how
much of his money is free, and a payment takes what was set aside for it.

**Architecture:** Entries (plan, signed cents, instant) are the only thing stored about money set aside. What
a plan holds is a running sum of entries and connected payments over all plans at once, computed by a pure
module, `#core/plans`; the quota is computed from it and from the plan's date. The store side stays inside
`#shell/db/plans`, which reads accounts and rates and which nothing real imports.

**Tech Stack:** Node 26 (`Temporal`) with type stripping, commander, zod, Drizzle on `node:sqlite`, TOON,
vitest, fast-check. No new dependency.

**Spec:** `docs/features/setting-money-aside.md`

## Global Constraints

- `docs/workflow.md` rules every task: test-first; CLI tests through `planCli()`, setup through commands, each
  named after the rule or example it covers; no spy, no SQL in a test except the migration test of Task 5.
- **What is real never knows about plans.** No table, command or output of accounts, movements, titles, rates or
  reports changes. The only real module that changes is `src/core/ledger`, which gains a generic division
  (Task 1). A task that needs more stops and asks.
- Every new command is named `plan-*` in `src/shell/cli/commands/`, so the lint rule covers it as it is.
- Every money figure in a test is in USD, except where a rule needs a second currency.
- Never weaken, skip or delete a test. The existing expectations that change on purpose, and no others: a plan's
  row gains `aside` (Task 1), `plan mark` gains `asides` and `plan end` gains `freed` (Task 3), and the output
  of `plan aside` gains `free` (Task 4).
- No code comments. Code, docs and tests in English.
- `pnpm check` is green at the end of every task.
- Commit after each green task on branch `setting-money-aside`, Conventional Commits, no Claude attribution.
  Never on `main`, never merge, never push, never `pnpm release`.
- Invented data only (Car insurance, Camera, Christmas, `w5ns`): the repo is public.
- Entries are ordered with payments by instant; at the same instant, entries first, then payments in the order
  they were stored. `planCli` fixes the clock at noon, so a test that needs an order uses different days.

## Client output

From the real TOON encoder. stderr is `env: test` on every call that opens a store, and the error object
follows it on a failure. Exit 0 unless stated; a failure leaves stdout empty.

`plan quota`, by `due`, then name, a `null` due last. A card that owes subtracts:

```
today: 2027-01-08
plans[2]{plan,name,due,expected,currency,aside,missing,months,quota,pending}:
  k3ch,Camera,2027-03-20,300,USD,0,300,3,100,100
  w5ns,Car insurance,2027-06-10,1200,USD,200,1000,6,200,0
accounts[2]{account,name,currency,balance}:
  b7rt,Bank,COP,900000
  c4rd,Card,USD,-20
rates[1]{currency,rate}:
  USD,4000
totals:
  currency: COP
  accounts: 820000
  aside: 800000
  free: 20000
```

With no plan to set aside for and no accounts chosen:

```
today: 2027-01-08
plans: []
accounts: []
rates: []
totals:
  currency: COP
  accounts: null
  aside: 0
  free: null
```

`plan aside --dry-run` with `{"entries":[{"plan":"k3ch","amount":"100"},{"plan":"w5ns","amount":"-50"}]}`; one row
per plan. `free` is `null` with no accounts chosen:

```
dryRun: true
plans[2]{plan,name,currency,before,after}:
  k3ch,Camera,USD,0,100
  w5ns,Car insurance,USD,200,150
free:
  currency: COP
  before: 20000
  after: -180000
```

A refused `plan aside`, exit 1:

```
error:
  code: refused
  errors[2]{code,item,message}:
    not_aside,"entries[0]","plan r7kd is not one to set aside for: edit it with --aside first"
    not_enough_aside,"entries[1]","plan k3ch holds 100 USD: 150 cannot be taken out"
  message: 2 items refused
```

The other two messages: `plan zzzz does not exist` (`not_found`), `plan k3ch has ended` (`ended`).

`plan pool b7rt c4rd`:

```
dryRun: false
before: []
after[2]{account,name,currency,balance}:
  b7rt,Bank,COP,900000
  c4rd,Card,USD,-20
```

`plan mark` on Christmas, 550 USD set aside. `asides` has every plan with `aside` that the write touches or whose
amount it changes, and is `[]` when there is none:

```
dryRun: false
dates[1]{plan,name,due,before,after,expected,currency,unusual}:
  x9pt,Christmas,2027-12-24,pending,done,600,USD,null
payments[1]{plan,due,movement,date,amount,currency}:
  x9pt,2027-12-24,m3xq,2027-12-03,-250,USD
asides[1]{plan,name,currency,before,after}:
  x9pt,Christmas,USD,550,300
```

`plan add Camera --kind occasion --amount 300 --currency USD --once --next 2027-03-20 --notice 14 --varies --aside`:

```
dryRun: false
plan:
  id: k3ch
  kind: occasion
  name: Camera
  amount: 300
  currency: USD
  varies: true
  automatic: false
  aside: true
  every: null
  day: 20
  next: 2027-03-20
  notice: 14
  note: null
  ended: false
```

`plan end k3ch --dry-run`, bought for less than was set aside; `freed` is 0 on a plan that held nothing:

```
dryRun: true
plan:
  id: k3ch
  kind: occasion
  name: Camera
  amount: 300
  currency: USD
  varies: true
  automatic: false
  aside: true
  every: null
  day: 20
  next: null
  notice: 14
  note: null
  ended: true
dropped: []
freed: 20
```

`plan history x9pt`; with no steps, `steps: []`:

```
plan: x9pt
name: Christmas
currency: USD
steps[3]{recorded,kind,amount,currency,movement,balance}:
  2027-11-01,aside,600,USD,null,600
  2027-11-09,taken,-50,USD,null,550
  2027-12-03,payment,-250,USD,m3xq,300
```

Refusals, exit 1:

```
error:
  code: marked_dates
  plan: k3ch
  last: 2027-03-20
  message: "plan k3ch is skipped on 2027-03-20: reopen it first"
```

```
error:
  code: invalid_plan
  plan: k3ch
  message: take out what is set aside first
```

```
error:
  code: missing_rate
  currencies[1]: USD
  message: no rate for USD; set one with quaestor rate set
```

The other `invalid_plan` messages: `nothing is set aside for an income`, `a plan that happens once has no
frequency` and `a plan that happens once has no month end`. `plan pool` with an unknown or an archived account, and `plan history` with an unknown plan, give the
existing `not_found` and `archived`.

Input refusals, exit 1, `invalid_input`:

| Input | Issue |
|---|---|
| `plan add` with neither `--every` nor `--once` | `every: is required` |
| `--once` with `--every` | `once: must not come with every` |
| `--once` with `--month-end` | `monthEnd: must not come with once` |
| `plan add --aside` on an income | `aside: is only for a charge or an occasion` |
| `plan aside` with `{}` | `entries: is required` |
| `plan aside` with an empty list | `entries: nothing to set aside` |
| an entry of `"0"` | `entries[0].amount: must not be 0` |

## Review Focus

- An entry recorded at 23:30 local on 31 January is January's, though it is February in UTC. Test in Task 2.
- The expected amount goes down below what is held: missing is 0 and nothing is negative. Test in Task 2.
- A birthday goes by with nothing bought: what was set aside stays for next year's. Test in Task 2.
- A payment is deleted after money was set aside for the next date: both are held again. Test in Task 3.
- An account of the list is archived later: it leaves the comparison and nothing fails. Test in Task 4.

---

### Task 1: choose a plan and see its quota

**Files:**
- Create: `src/core/plans/asides/` (`asides.ts`, `asides.types.ts`, `asides.test.ts`), exported by the barrel
  `src/core/plans/index.ts`
- Create: `src/shell/db/plans/asides/` (`asides.ts`, `asides.types.ts`), exported by `src/shell/db/plans/index.ts`
- Create: `src/shell/cli/commands/plan-quota/` (command, test)
- Create: `migrations/<timestamp>_plan_aside/` with `pnpm db:generate` (one `ALTER TABLE ... ADD`, default false)
- Modify: `src/core/ledger/` (`divideCents`), `src/core/plans/`, `src/shell/db/plans/`, `plan-add`, `plan-edit`,
  `main.ts`, `docs/architecture.md`, and the plan rows expected in the tests of `plan-add`, `plan-list`,
  `plan-edit` and `plan-end`

**Interfaces:**
- Produces in `#core/ledger`: `divideCents(cents: number, parts: number): number`, half a centavo away from zero.
  It and `convertCents` share the one rounding function.
- Produces column `aside` on `plans` (boolean, not null, default false); `aside: boolean` in `PlanDraft`,
  `WholePlan`, `PlanChange` and `PlanRow`, after `automatic`; `PlanRule` gains `'asideRefused'`.
- Produces in `#core/plans`: `quotaOf(ask: QuotaAsk): Quota`, with `QuotaAsk = { expected: number; held: number;
  thisMonth: number; due: string; today: string }` and `Quota = { missing: number; months: number; quota: number;
  pending: number }`, all in cents:
  - `missing` = `expected - held`, at least 0;
  - `months` = calendar months from `today` to `due`, both included, at least 1;
  - `put` = `thisMonth`, at least 0; `quota` = `divideCents(min(missing + put, expected), months)`;
  - `pending` = `missing` when `months` is 1, and `quota - put`, at least 0, otherwise.
- Produces in `#shell/db/plans`: `QuotaRow = { plan, name, due: string | null, expected, currency, aside, missing,
  months, quota, pending }`; `planQuotas(store: Store, today: string): { today: string; plans: QuotaRow[] }`. `due`
  is `nextOpen`; `held` and `thisMonth` are 0 until Task 2.
- Produces: `planQuotaCommand`; `--aside` on `plan add`; `--aside` and `--no-aside` on `plan edit` (declared in that
  order, so that neither is the default).

- [ ] **Step 1: Write the failing core tests** in `asides.test.ts`, one per row of the spec's table as `the car insurance
  example, <when>` (amounts in USD: 1,200 and 1,400), and `a quota is rounded to the cent and the last month asks for
  the rest` (100.00 over 3 months: 33.33, then 33.34 with 33.33 held, then 33.33 with 66.67 held). In
  `ledger.test.ts`: `half a centavo is rounded away from zero when a sum is divided`.
- [ ] **Step 2: Write the failing CLI tests** in `plan-quota.test.ts`: `a plan with aside shows its quota` (Car
  insurance, 1200 USD, yearly, next 2027-06-10, on 2027-01-08: `months` 6, `quota` and `pending` 200); `a plan without
  aside and an ended one are not in the quota`; `an overdue date asks for all that is missing`; `a monthly plan can
  have aside`; `a new amount or a new date changes the quota by itself`. They read `plans` and `today` only, because
  Task 4 adds to the output. In `plan-add.test.ts` and
  `plan-edit.test.ts`: `--aside chooses a plan and --no-aside undoes it`; `nothing is set aside for an income`
  (`invalid_input` on `add`, `invalid_plan` on `edit`); `editing something else leaves aside as it was`.
- [ ] **Step 3: Run** `pnpm vitest run src/core src/shell/cli/commands/plan`: the new tests fail.
- [ ] **Step 4: Implement.** In `docs/architecture.md`, `What is real and what is planned` gains: plans may read a
  movement, an account's balance and a rate, and write none of them.
- [ ] **Step 5: Run** `pnpm check`: green. **Commit** `feat(plans): choose what to set money aside for`

### Task 2: `plan aside` sets aside and takes out

**Files:**
- Create: `src/shell/cli/commands/plan-aside/` (command, schema, constants, test),
  `src/shell/db/plans/asides/asides.schema.ts`, `migrations/<timestamp>_plan_asides/` (a plain `CREATE TABLE`)
- Modify: `src/core/plans/`, `src/shell/db/plans/`, `main.ts`, `tests/support/plans/plans.ts`,
  `docs/architecture.md`

**Interfaces:**
- Produces table `plan_asides`: `seq` (integer primary key), `plan_id` (references `plans.id`), `amount` (cents, not
  0), `created_at`.
- Produces in `#core/plans`: `AsideStep = { plan: string; at: string; kind: 'aside' | 'taken' | 'payment'; cents:
  number; currency: string; movement: string | null }`; `runningSteps(steps: AsideStep[], currencies: Map<string,
  string>): (AsideStep & { balance: number })[]`, in the order given, where `currencies` holds each plan's currency and
  a balance never goes below 0; `AsideEntry = { plan: string; cents: number }`; `checkEntries(entries: AsideEntry[],
  plans: Map<string, { currency: string; aside: boolean; ended: boolean; held: number }>): PlanProblem[]`, each
  entry checked with the ones before it applied; codes `not_aside`, `not_enough_aside`, `ended` in
  `PLAN_PROBLEM_CODES`.
- Produces in `#shell/db/plans`: `setAside(store: Store, entries: AsideEntry[], now: Date): { plans: AsideRow[] }`,
  `AsideRow = { plan, name, currency, before, after }`, by name; `heldByPlan(store: Store): Map<string, number>`,
  0 for an ended plan. `thisMonth` adds up the entries whose local day is in the month of `today`.
- Produces in `tests/support/plans/plans.ts`: `setAsideFor(cli: LedgerCli, ...entries: [plan: string, amount:
  string][])`, which throws on a refusal.
- `updatePlan` refuses `--no-aside` while the plan holds something.

- [ ] **Step 1: Write the failing tests** in `plan-aside.test.ts`: `setting aside is added up and leaves nothing pending
  this month` (200 of 1200: `aside` 200, `missing` 1000, `quota` 200, `pending` 0); `half a quota leaves the other
  half pending` (100: `pending` 100); `a skipped month raises the quota` (on 2027-03-01: `months` 4, 250); `taking out
  lowers what is held`; `money moves from one plan to another in one write`; `--dry-run on plan aside writes nothing`;
  `a write with a problem writes nothing and lists every item at fault` (one per code); `taking out counts the entries
  before it in the same write`; `aside is not undone while something is held`; one per input refusal; and the first
  three of Review Focus: `an entry late on the last day is of that month` (clock `new Date(2027, 0, 31, 23, 30)`),
  `a lower expected amount leaves nothing missing`, `a birthday that went by keeps what was set aside`.
- [ ] **Step 2: Write the failing property test** in `asides.test.ts`, `numRuns: 50`: `setting aside what is pending
  every month leaves exactly nothing missing on its date`, for any amount and any 1 to 24 months ahead, on the core
  functions.
- [ ] **Step 3: Run** `pnpm vitest run src/shell/cli/commands/plan-aside`: they fail with `unknown_command`.
- [ ] **Step 4: Implement**; the new item codes in `docs/architecture.md`; `pnpm check`: green. **Commit**
  `feat(plans): set money aside and take it out`

### Task 3: a payment takes what was set aside

**Files:** Modify `src/core/plans/asides/`, `src/shell/db/plans/`, `plan-mark.test.ts`, `plan-end.test.ts`,
`tests/plans/real-is-untouched.test.ts`

**Interfaces:**
- `runningSteps` applies `payment` steps: a movement carries its absolute amount once over all steps, each step takes
  the lower of what the plan holds and what is left of the movement, and a step whose currency is not the plan's
  takes nothing and uses up nothing.
- The steps of a store are its entries by `created_at` and `seq`, and its marks with a live movement by
  `plan_marks.created_at` and `rowid`, merged as Global Constraints says. Plans without `aside` take no part.
- `markDates` also returns `asides: AsideRow[]`; `endPlan` also returns `freed: number`.

- [ ] **Step 1: Write the failing tests** in `plan-mark.test.ts`: `a payment takes what was set aside, and the rest stays`
  (the Christmas example: 550, a present of 250, 300 left; then 350 paid, 0 left, and the next quota starts from
  0); `a payment above what was set aside leaves no debt`; `a payment of two dates takes its amount once`; `a movement
  shared by two plans takes no more than it cost` (100 on two plans that hold 80 each: 0 and 60 left); `a payment in
  another currency takes nothing`; `a payment recorded late takes what was set aside before it was connected`;
  `reopening gives back what a payment took`; `deleting a payment gives back what it took, beside what was set aside
  since`; `a plan without aside is not in asides`. In `plan-end.test.ts`: `ending a plan frees what it held`.
- [ ] **Step 2: Extend the property test** `no plan or mark changes what is real`: the plan `Out` has `aside`, and any
  entries are written before and after the marks. Add to `asides.test.ts` `no plan ever holds less than zero`, on
  `runningSteps` with any entries and payments, `numRuns: 50`.
- [ ] **Step 3: Run** them: they fail. **Step 4: Implement**; `pnpm check`: green. **Commit** `feat(plans): a payment
  takes what was set aside for it`

### Task 4: `plan pool`, and how much is free

**Files:**
- Create: `src/shell/cli/commands/plan-pool/` (command, schema, test), `src/shell/db/plans/pool/` (`pool.ts`,
  `pool.schema.ts`, `pool.types.ts`), `migrations/<timestamp>_plan_pool/` (a plain `CREATE TABLE`)
- Modify: `src/shell/db/plans/`, `plan-quota`, `plan-aside`, `main.ts`

**Interfaces:**
- Produces table `plan_pool`: `account` (text primary key, no foreign key), `created_at`.
- Produces: `setPool(store: Store, accounts: string[], now: Date): { before: PoolRow[]; after: PoolRow[] }`,
  `PoolRow = { account, name, currency, balance }`, by name, archived accounts left out; a code given twice counts
  once. `comparison(store: Store): { accounts: PoolRow[]; rates: { currency, rate }[]; totals: { currency: 'COP';
  accounts: number | null; aside: number; free: number | null } }`, reading `listAccounts` and `listRates`.
- Each account and each plan is converted on its own with `convertCents` and then added with `addCents`. The
  currencies that need a rate are those of the accounts and of the plans in the quota, else `MissingRateError`.
- `planQuotas` spreads `comparison` after `plans`; `setAside` returns `free: { currency, before, after } | null`.
- The command's argument is `account...`, which commander reads as one or more.

- [ ] **Step 1: Write the failing tests** in `plan-pool.test.ts`: `plan pool replaces the whole list`; `an unknown account
  is not_found and an archived one archived, and nothing is written`; `--dry-run on plan pool writes nothing`;
  `an account of the list archived later leaves the comparison`. In `plan-quota.test.ts`: `free is what the accounts
  hold less what is set aside` (the first output above, whole); `a card that owes subtracts`; `free is negative when
  more is set aside than there is`; `a new account is not in the list`; `the titles of an account do not count`; `with
  no accounts chosen there is no free`; `a currency with no rate is refused`. In `plan-aside.test.ts`: `free is shown
  before and after`.
- [ ] **Step 2: Run** them: they fail. **Step 3: Implement**; `pnpm check`: green. **Commit** `feat(plans): compare what
  is set aside with the money there is`

### Task 5: a plan that happens once, and one bought in parts

**Files:**
- Create: `migrations/<timestamp>_once_plans/` (`plans` rebuilt with `every` nullable, as `docs/architecture.md` says
  for a table others reference), `src/shell/db/migrations/once-plans.test.ts`,
  `tests/support/upgrades/once-plans.sql`
- Modify: `src/core/plans/`, `src/shell/db/plans/`, `plan-add`, `plan-edit` and their tests, `plan-mark.test.ts`,
  `plan-quota.test.ts`, `docs/features/recurring.md` (a plan repeats or happens once)

**Interfaces:**
- `every` is `number | null` in `Schedule`, `PlanDraft` and `PlanRow`; `null` is a plan whose only date is `first`.
  `datesBetween` gives that one date, and `nextScheduled` is `null` when it is not open.
- Produces in `#core/plans`: `asideDate(dates: PlanDates, today: string): string | null`, the date a plan's money is for:
  on a plan that happens once, its date, also when it is done or went by, and `null` when it is skipped; on an occasion
  that repeats, its earliest date from `today` on, today included, that is not skipped, also when it is done; on a
  charge that repeats, `nextOpen`.
- `quotaOf` does not change. The caller gives it `asideDate` as `due`, and as `expected` the plan's amount less the
  payments on that date in the plan's currency, at least 0; the row still prints the whole expected amount. With a
  `null` date, `due`, `missing`, `months`, `quota` and `pending` are `null`, and the row goes last.
- `updatePlan` on a plan that happens once: a new `first` moves the `due` of its marks in the same transaction, and
  neither `overdue_dates` nor the rule of the last mark applies; skipped, it is `SkippedDateError(plan, last)`, code
  `marked_dates`; `every` is `InvalidPlanError`.

- [ ] **Step 1: Write the failing migration test** `the once_plans upgrade keeps every plan and its marks`: a store with a
  rent plan with one done and one skipped date, and an ended plan; `plan list --all` and `plan due` with a range print
  the same before and after.
- [ ] **Step 2: Write the failing CLI tests:** `plan add --once creates a plan with one date` (the output above); `its date
  done, skipped or gone by leaves no next date` (three cases); `an unpaid charge that happens once is overdue`; `its date
  moves when it is overdue, and what is connected moves with it`; `a skipped one is reopened before it moves`; `a plan
  that happens once has no frequency`; one per input refusal of `--once`. In `plan-quota.test.ts`: `a plan paid in parts
  asks for the rest` (the trip of 300: 100 paid, 50 held, missing 150); `one that went by still asks for what is
  missing`; `a skipped one asks for nothing`; `one bought for less asks for nothing after it ends`; `an occasion bought in parts asks for the rest
  until its day` (Christmas of 120 on 24 December, 90 held; on 2027-11-05 a present of 20: `aside` 70, `missing` 30,
  `months` 2, `quota` 15; on 24 December still that date, on the 25th the one of 2028); `a charge closes with its first
  payment`; `a payment of this month is not money set aside this month`.
- [ ] **Step 3: Run** them: they fail. **Step 4: Implement**; `pnpm check`: green. **Commit** `feat(plans): a plan that
  happens once`

### Task 6: `plan history`

**Files:** Create `src/shell/cli/commands/plan-history/` (command, test). Modify `src/shell/db/plans/asides/`, `main.ts`

**Interfaces:** `asideHistory(store: Store, plan: string): { plan; name; currency; steps: { recorded; kind; amount;
currency; movement; balance }[] }`. `recorded` is the local day of the step's instant; `amount` is signed, and on a
payment it is the movement's whole amount in its own currency.

- [ ] **Step 1: Write the failing tests:** `plan history shows each step and what was held after it` (the output above);
  `a payment in another currency is there and changes nothing`; `a plan with nothing set aside has no steps`; `an ended
  plan still has its history`; `an unknown plan is not_found`.
- [ ] **Step 2: Run** them: they fail. **Step 3: Implement**; `pnpm check`: green. **Commit** `feat(plans): the history
  of what was set aside`

### Task 7: the skills

**Files:** Create `.claude/skills/setting-aside/SKILL.md`. Modify `.claude/skills/recurring/SKILL.md`,
`.claude/skills/record-movements/SKILL.md`, `tests/skills/skills.test.ts` (`SKILLS` gains `setting-aside`),
`docs/architecture.md` (Skills)

- [ ] **Step 1:** Extend `skills.test.ts` and run it: it fails, there is no `setting-aside` skill.
- [ ] **Step 2: Write `setting-aside`**, in the shape of `recurring`: how to call `quaestor`, one question per message, no
  write without a dry run he approved; the triggers of the spec; the monthly list from `pending`, changed by him and
  written with one yes; taking out and moving; `free` negative before or after, and that free is not available to
  spend; a mistake is corrected with the opposite entry; the list of accounts; what each refusal means.
- [ ] **Step 3: Extend `recurring`:** `--once` and its calendar event with no `recurrenceData`, whose id has no suffix, and
  which `update_event` can move; `--aside`, asked when a new plan is not monthly; `asides` after a mark, a payment in
  another currency (the amount to take out, and on a plan that happens once the lower expected amount), and "¿era
  todo?" before ending one that happens once; the only totals given are those of `plan quota`.
- [ ] **Step 4: Extend `record-movements`:** what a mark took; after a correction, compare `asides` before and after and
  propose to put back what it took from the next date; `plan quota` after every recording when any plan has `aside`,
  telling him only a negative `free`; a new account, asked whether it goes into the list.
- [ ] **Step 5:** `pnpm check`: green. **Commit** `feat(skills): set money aside`

### Task 8: check on a copy of the real data

An exception: it delivers no behaviour. Done by Claude in the main session, never by a subagent.

- [ ] **Step 1:** Copy `prod.sqlite` to the scratchpad and point `QUAESTOR_DB` at the copy. `account list --all`,
  `movement list --limit 5000`, `holding list`, a `report` of the year and `plan due` with a range print the same from
  the installed release on one copy and from the sources on another. `plan list --all` differs only by `aside`.
- [ ] **Step 2:** On the copy: choose two plans, set the list of accounts, set aside, connect a real movement, delete it
  and record it again, and compare `account list` with Step 1 to the cent.
- [ ] **Step 3:** Whole-branch review, then hand the branch to Angelo to merge and release.

## After the release

What is left is the spec's "Getting the real data ready", each step with Angelo's yes. Then `docs/backlog.md` drops its
line, this plan is deleted, and the spec's Status says released.
