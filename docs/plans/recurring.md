# Recurring charges and income: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** plans that repeat (`plan add`, `list`, `due`, `mark`, `edit`, `end`), kept apart from what is
real, with the skills and the hook that tell Angelo what is coming and what is overdue.

**Architecture:** A plan stores its schedule (first date, day, every N months); its dates are computed by a
pure module, `#core/plans`, and only marks are stored: a date with a movement's code, or a skip. The store
side is `#shell/db/plans`, a barrel of its own that reads movements and that nothing real imports. The hook
is a small Node script that runs the installed `quaestor`.

**Tech Stack:** Node 26 (`Temporal`) with type stripping, commander, zod, Drizzle on `node:sqlite`, TOON,
vitest, fast-check. No new dependency.

**Spec:** `docs/features/recurring.md`

## Global Constraints

- `docs/workflow.md` rules every task: test-first; CLI tests through `ledgerCli()`, setup through
  commands, each named after the rule or example it covers; no spy, no SQL in a test. Pure logic may also
  be tested through `#core/plans`.
- **What is real never knows about plans.** No file under `src/core/ledger`, `src/core/report`,
  `src/shell/db/<real concept>` or an existing command changes, and no existing table changes. The only
  shared files that change are `main.ts`, `main.constants.ts`, `main.test.ts`, `.oxlintrc.json` and the
  tests named in a task. A task that needs more stops and asks.
- Every money figure in a test is in USD, except where a rule needs a second currency.
- Never weaken, skip or delete a test. The only existing expectation that changes is the command list in
  `main.test.ts`, which gains `plan` after `rate` (Task 1).
- No code comments. Code, docs and tests in English; the hook's line, which Angelo reads, is in Spanish.
- `pnpm check` is green at the end of every task.
- Commit after each green task on branch `recurring`, Conventional Commits, no Claude attribution. Never on
  `main`, never merge, never push, never `pnpm release`.
- Invented data only (Rent, Gym, Birthday: Lucía, `r7kd`): the repo is public.
- `every` 1 to 120, `notice` 0 to 28, `day` 1 to 31, 30 days ahead, 25%.
- Tests fix today with `ledgerCli({ clock, dataDir })`; two clis on one `dataDir` let the days pass.

## Client output

From the real TOON encoder. stderr is `env: test` on every call that opens a store, and the error object
follows it on a failure. Exit 0 unless stated; a failure leaves stdout empty.

`plan add Rent --kind charge --amount 500 --currency USD --every 1 --next 2027-01-05 --notice 3 --dry-run`:

```
dryRun: true
plan:
  id: r7kd
  kind: charge
  name: Rent
  amount: 500
  currency: USD
  varies: false
  automatic: false
  every: 1
  day: 5
  next: 2027-01-05
  notice: 3
  note: null
  ended: false
```

`plan list` (by next date, then name; ended ones last, with `next: null` and `ended: true`, only with
`--all`):

```
plans[2]{id,kind,name,amount,currency,varies,automatic,every,day,next,notice,note,ended}:
  r7kd,charge,Rent,500,USD,false,false,1,5,2027-01-05,3,null,false
  g2mw,charge,Gym,30,USD,true,true,1,10,2027-01-10,null,shows as SMF,false
```

`plan due` and `plan mark --dry-run` print as in the spec's Commands section. With nothing to show:

```
today: 2027-01-04
dates: []
payments: []
```

`plan mark` with `{"skip":[{"plan":"r7kd","due":"2027-01-05"}]}`; `after` is `null` when a reopen leaves the
plan without that date, because it moved or ended:

```
dryRun: false
dates[1]{plan,name,due,before,after,expected,currency,unusual}:
  r7kd,Rent,2027-01-05,overdue,skipped,500,USD,null
payments: []
```

A refused mark, exit 1:

```
error:
  code: refused
  errors[2]{code,item,message}:
    wrong_direction,"settle[0]","movement k4tr is money in, and plan r7kd is a charge"
    not_due,"skip[0]",plan r7kd has no date on 2027-01-06
  message: 2 items refused
```

`plan edit r7kd --amount 520 --dry-run`:

```
dryRun: true
before:
  id: r7kd
  kind: charge
  name: Rent
  amount: 500
  currency: USD
  varies: false
  automatic: false
  every: 1
  day: 5
  next: 2027-01-05
  notice: 3
  note: null
  ended: false
after:
  id: r7kd
  kind: charge
  name: Rent
  amount: 520
  currency: USD
  varies: false
  automatic: false
  every: 1
  day: 5
  next: 2027-01-05
  notice: 3
  note: null
  ended: false
```

`plan end r7kd --dry-run`, with 5 January overdue:

```
dryRun: true
plan:
  id: r7kd
  kind: charge
  name: Rent
  amount: 500
  currency: USD
  varies: false
  automatic: false
  every: 1
  day: 5
  next: null
  notice: 3
  note: null
  ended: true
dropped[1]: 2027-01-05
```

Refusals of `edit` and `end`, exit 1:

```
error:
  code: overdue_dates
  plan: r7kd
  dates[1]: 2027-01-05
  message: "plan r7kd has 1 overdue date: settle or skip it first"
```

```
error:
  code: marked_dates
  plan: r7kd
  last: 2027-02-05
  message: "plan r7kd is marked up to 2027-02-05: its next date must be after it"
```

```
error:
  code: invalid_plan
  plan: g2mw
  message: a charge or an occasion paid by hand needs a notice
```

```
error:
  code: ended
  kind: plan
  value: r7kd
  message: plan r7kd has ended
```

The other `invalid_plan` messages: `an automatic plan or an income has no notice` and `only a charge can be
automatic`. Two overdue dates read `plan r7kd has 2 overdue dates: settle or skip them first`.

Messages of a refused mark: `plan zzzz does not exist`, `movement zzzz does not exist` (`not_found`);
`movement k4tr is money out, and plan s3ly is an income` (`wrong_direction`; an occasion reads `an
occasion`); `movement k4tr is already on 2027-01-05 of plan r7kd`, `plan r7kd is already done on
2027-01-05`, `plan r7kd is already skipped on 2027-01-05` (`already_marked`); `plan r7kd skips 2027-01-05:
reopen it first` (`skipped`); `plan r7kd is not marked on 2027-01-05` (`not_marked`).

Input refusals, exit 1, `invalid_input`:

| Input | Issue |
|---|---|
| `--amount 0` or `-5` | `amount: must be above 0` |
| `--every 0`, `1.5` or `121` | `every: must be a whole number of months from 1 to 120` |
| `--notice 29` or `-1` | `notice: must be a whole number of days from 0 to 28` |
| no `--notice` on a charge or an occasion paid by hand | `notice: is required` |
| `--notice` on an income or an automatic charge | `notice: is only for a charge or an occasion paid by hand` |
| `--automatic` on an income or an occasion | `automatic: is only for a charge` |
| `--month-end` with a next date that is not the last day of its month | `monthEnd: needs a next date on the last day of its month` |
| `plan edit` with nothing to change | `nothing to change: give at least one flag` |
| `plan edit --month-end` without `--next` | `monthEnd: needs --next` |
| `--varies` with `--fixed`, `--automatic` with `--manual` | `fixed: must not come with varies`, `manual: must not come with automatic` |
| `plan due --from` without `--to`, or the reverse | `to: is required`, `from: is required` |
| `plan due --overdue` with a range | `overdue: must not come with from or to` |
| `plan mark` with `{}` | `nothing to mark: give settle, skip or reopen` |

## Review Focus

- Today is the Mac's date, not UTC: at 23:30 local on the 5th, rent of the 5th is `pending`. Test in Task 2.
- A charge due today is `pending`; it is `overdue` from tomorrow. Test in Task 2.
- A plan created with a next date in the past is overdue at once, on every date gone by, not only the last.
  Test in Task 2.
- A movement corrected after its plan moved or ended can still be connected to the old date. Test in Tasks 5
  and 6.
- One movement on two dates, then deleted: both dates open again. Test in Task 3.

---

### Task 1: `plan add` and `plan list`

**Files:**
- Create: `src/core/plans/` (`index.ts`, `plans.ts`, `plans.types.ts`, `plans.constants.ts`, `plans.test.ts`)
- Create: `src/shell/db/plans/` (`index.ts`, `plans.ts`, `plans.schema.ts`, `plans.types.ts`)
- Create: `src/shell/cli/invocation/today/today.ts`
- Create: `src/shell/cli/commands/plan-add/` and `plan-list/` (command, schema, test; `plan-add` also constants)
- Create: `migrations/<timestamp>_plans/` with `pnpm db:generate` (a plain `CREATE TABLE`)
- Create: `tests/support/plans/plans.ts`
- Modify: `main.ts` (after `rateSetCommand`), `main.constants.ts` (`plan: 'charges, occasions and income that
  repeat'`), `main.test.ts`, `.oxlintrc.json`, `tests/lint/lint.test.ts`, `docs/architecture.md`

**Interfaces:**
- Produces in `#core/plans`: `PLAN_KINDS = ['charge', 'occasion', 'income'] as const`, `MAX_EVERY`,
  `MAX_NOTICE`; types `PlanKind`, `Schedule = { first: string; day: number; every: number }`, `Payment = {
  movement: string; date: string; cents: number; currency: string }`, `Mark = { due: string; skipped:
  boolean; payments: Payment[] }` (live movements only), `PlanDates = { kind: PlanKind; schedule: Schedule |
  null; marks: Mark[] }` (`null` once ended), `DateStatus = 'overdue' | 'pending' | 'done' | 'skipped' |
  'passed'`, `PlanDraft = { kind; name; cents; currency; varies; automatic; every; day; first; notice: number
  | null; note: string | null }`.
- Produces: `dateAt(schedule: Schedule, index: number): string`, the `index`-th date: the month of `first` plus
  `index * every` months, on `day` or that month's last day; `isMonthEnd(date: string): boolean`;
  `statusOf(kind: PlanKind, due: string, mark: Mark | undefined, today: string): DateStatus`;
  `nextOpen(plan: PlanDates, today: string): string | null`, the earliest date that is `pending` or
  `overdue`, `null` once ended.
- Produces table `plans`: `id` (the four-character check every table has), `kind`, `name` (not blank), `amount`
  (cents, above 0), `currency`, `varies`, `automatic`, `every`, `day`, `first` (a date), `notice` (null or 0 to
  28), `note`, `created_at`, `updated_at`, `ended_at`; unique `name` where `ended_at IS NULL`.
- Produces in `#shell/db/plans`: `PlanRow = { id, kind, name, amount, currency, varies, automatic, every, day,
  next, notice, note, ended }`; `insertPlan(store: Store, draft: PlanDraft, deps: WriteDeps, today: string):
  PlanRow` (`AlreadyExistsError('plan', name)`, codes through `withFreshCode`); `listPlans(store: Store, today:
  string): PlanRow[]`.
- Produces: `localDay(now: Date): string` in `today.ts`; `planAddCommand`, `planListCommand`.
- Produces in `tests/support/plans/plans.ts`: `planCli(day: string, dataDir?: string): LedgerCli` with the clock
  at noon local on `day`; `addPlan(cli: LedgerCli, name?: string, flags?: Record<string, string | true |
  undefined>): Promise<string>`, Rent of 500 USD by default, returning its code.
- `--month-end` stores `day` 31; without it, `day` is the day of `--next`.

- [ ] **Step 1: Write the failing core tests** in `plans.test.ts`: `a plan of the 31st falls on the last day of a
  shorter month and comes back` (2027-01-31, 2027-02-28, 2027-03-31); `a yearly plan of 29 February falls on
  the 28th in between` (2028-02-29, 2029-02-28, 2032-02-29); property `the dates of a plan are every N months
  apart, on its day or on the month's last`, `numRuns: 50`.
- [ ] **Step 2: Write the failing CLI tests:** `plan add creates a charge` (the row above, `dryRun: false`);
  `--dry-run on plan add writes nothing`; `a plan with a taken name is refused` (`alreadyExists('plan',
  'Rent')`); `an occasion, an income and an automatic charge are plans`; `a month-end plan falls on the last day
  of every month` (next 2027-02-28 with `--month-end` gives `day: 31`); one test per input refusal of `plan
  add`; `plan list shows each plan by its next date`; `a birthday that went by shows next year's date` (yearly
  occasion next on 2027-01-05, listed on 2027-01-08 as 2028-01-05).
- [ ] **Step 3: Write the failing lint test** `fails when the code of what is real imports plans, and passes
  inside plans`: `import '#core/plans'` and `'#shell/db/plans'` fail in `src/core/report/sample.ts`,
  `src/shell/db/movements/sample.ts` and `src/shell/cli/commands/report/sample.ts` with `what is real never
  knows about plans`; they pass in `src/shell/db/plans/sample.ts` and
  `src/shell/cli/commands/plan-add/sample.ts`.
- [ ] **Step 4: Run** `pnpm vitest run src/core/plans src/shell/cli/commands/plan tests/lint`: the new tests fail.
- [ ] **Step 5: Implement.** The lint pattern is `{ "regex": "^#core/plans$|^#shell/db/plans$|/plans/", "message":
  "what is real never knows about plans" }` in the base block and in the overrides of `src/shell/db/**`,
  `src/core/**` and `src/core/utils/**`; overrides placed last for `src/core/plans/**`,
  `src/shell/db/plans/**` and `src/shell/cli/commands/plan-*/**` repeat their block without it.
- [ ] **Step 6:** In `docs/architecture.md`, add the section `What is real and what is planned` with the spec's rule,
  and `kind: plan` on `already_exists`.
- [ ] **Step 7: Run** `pnpm check`: green. **Commit** `feat(plans): add and list what repeats`

### Task 2: `plan due`

**Files:**
- Create: `src/shell/cli/commands/plan-due/` (command, schema, constants, test)
- Modify: `src/core/plans/`, `src/shell/db/plans/`, `main.ts`

**Interfaces:**
- Produces in `#core/plans`: `datesBetween(plan: PlanDates, from: string | null, to: string): string[]`, the
  schedule's dates and the marked ones, once each, oldest first; `DAYS_AHEAD = 30`.
- Produces in `#shell/db/plans`: `DueWindow = { kind: 'upcoming' } | { kind: 'overdue' } | { kind: 'range'; from:
  string; to: string }`; `dueDates(store: Store, window: DueWindow, today: string): { today: string; dates:
  DueRow[]; payments: PaymentRow[] }`, with `DueRow = { plan, kind, name, due, status, automatic, varies,
  expected, currency, unusual }` and `PaymentRow = { plan, due, movement, date, amount, currency }`. `unusual`
  is `null` and `payments` empty until Task 3. Order: due, then name.
- Produces: `planDueCommand` with `--overdue`, `--from` and `--to`.

- [ ] **Step 1: Write the failing tests:** `plan due shows what is overdue and the next 30 days` (a date 30 days
  ahead is in, 31 is out); `a charge due today is pending and overdue tomorrow`; `at 23:30 local the day has not
  changed` (`clock: () => new Date(2027, 0, 5, 23, 30)`); `every missed month is overdue, not only the last`
  (next 2026-11-05, today 2027-01-08: three rows); `an income not seen is overdue`; `an occasion is never
  overdue, and passed only in a range`; `--overdue shows only the overdue ones`; `--from and --to show every date
  in the range`; `nothing to show is two empty lists`; one per input refusal of `plan due`.
- [ ] **Step 2: Run** `pnpm vitest run src/shell/cli/commands/plan-due`: they fail with `unknown_command`.
- [ ] **Step 3: Implement**, then `pnpm check`: green. **Commit** `feat(plans): show what is due and overdue`

### Task 3: `plan mark` connects a movement

**Files:**
- Create: `src/shell/cli/commands/plan-mark/` (command, schema, constants, test), `migrations/<timestamp>_plan_marks/`
- Create: `tests/plans/real-is-untouched.test.ts`
- Modify: `src/core/plans/`, `src/shell/db/plans/`, `main.ts`, `docs/architecture.md`

**Interfaces:**
- Produces table `plan_marks`: `plan_id` (references `plans.id`), `due` (a date), `movement` (text, null for a skip,
  no foreign key), `created_at`; unique (`plan_id`, `due`, `movement`), and unique (`plan_id`, `due`) where
  `movement IS NULL`.
- Produces in `#core/plans`: `UNUSUAL_PERCENT = 25`; `isUnusual(plan: { kind; cents; currency; varies }, payments:
  Payment[]): boolean | null`, comparing the absolute sum of the payments; exactly 25% off is usual;
  `MarkRequest = { settle: { plan; due; movement }[]; skip: { plan; due }[]; reopen: { plan; due }[] }`;
  `PLAN_PROBLEM_CODES`.
- Produces in `#shell/db/plans`: `markDates(store: Store, request: MarkRequest, now: Date, today: string): {
  dates: MarkedRow[]; payments: PaymentRow[] }`, one row per touched date with its status before and after and
  every payment it now has; problems go in `RefusedWriteError`, items `settle[0]`, `skip[0]`, `reopen[0]`.
- A mark whose movement is deleted stays stored and counts for nothing: its date is open again.
- This task accepts `settle` only; `skip` and `reopen` join in Task 4.

- [ ] **Step 1: Write the failing tests** in `plan-mark.test.ts`: `a movement makes a date done` (and `plan list` moves
  to 2027-02-05); `paying late moves nothing`; `a charge paid early is done`; `a date takes several movements`;
  `one movement pays two dates, and deleting it opens both`; `a corrected movement is connected again`; `a
  transfer half pays a plan`; `a movement in another currency is shown and not converted` (`unusual: null`); `a
  fixed amount that came different is unusual, and one that varies only beyond 25%` (200 USD expected: 250 is
  usual, 250.01 is not, 150 is, 149.99 is not); `an occasion is never unusual`; `--dry-run on plan mark writes
  nothing`; `a mark with a problem writes nothing and lists every item at fault`; one per code: `not_found` (plan,
  movement, deleted movement), `wrong_direction` (three kinds), `not_due`, `already_marked`; `{}` and a wrong
  JSON are refused.
- [ ] **Step 2: Write the failing property test** `no plan or mark changes what is real`, `numRuns: 50`: on
  `recordMixed` books, for any plans and marks, `account list`, `movement list --limit 100`, `holding list` and
  `report` print the same stdout before and after.
- [ ] **Step 3: Run** `pnpm vitest run src/shell/cli/commands/plan-mark tests/plans`: they fail.
- [ ] **Step 4: Implement**; add the new item codes to `docs/architecture.md`; `pnpm check`: green. **Commit**
  `feat(plans): connect a movement to its date`

### Task 4: skip a date, and reopen one

**Files:** Modify `plan-mark` (schema, constants, test), `src/core/plans/`, `src/shell/db/plans/`,
`docs/architecture.md`

**Interfaces:** `markDates` applies `reopen`, then `settle`, then `skip`. A reopen removes every mark of the date. A
skip over marks whose movements are all deleted replaces them.

- [ ] **Step 1: Write the failing tests:** `a skipped date is not overdue and the next one follows`; `a skipped date
  takes no movement until it is reopened`; `reopening gives the date back as it was`; `reopen and settle in one
  write connect the corrected movement`; `skipping a done or a skipped date is refused`; `reopening an unmarked
  date is refused`; `the movement of a reopened date is still there` (`movement list`).
- [ ] **Step 2: Run** them: they fail. **Step 3: Implement**; `pnpm check`: green. **Commit** `feat(plans): skip a
  date and reopen it`

### Task 5: `plan edit`

**Files:**
- Create: `src/shell/cli/commands/plan-edit/` (command, schema, constants, test), `src/core/plans/plans.errors.ts`
- Modify: `src/core/plans/`, `src/shell/db/plans/`, `main.ts`, `docs/architecture.md`

**Interfaces:**
- Produces: `OverdueDatesError(plan, dates)`, `MarkedDatesError(plan, last)`, `InvalidPlanError(plan, message)`,
  `EndedError(plan)`, each a `RefusedError` with the code and data above.
- Produces: `updatePlan(store: Store, id: string, change: PlanChange, now: Date, today: string): { before: PlanRow;
  after: PlanRow }`, `PlanChange` holding the changed fields only. A new next date or frequency sets `first` to
  the new next date, or to the current one when only `every` changes. `--automatic` clears the notice.
  `--note ""` clears the note.

- [ ] **Step 1: Write the failing tests:** `a new amount shows the plan before and after`; `a new next date moves every
  one after it, and what is marked stays` (the car insurance example); `only the frequency changes from the next
  date on`; `moving a plan with an overdue date is refused`, and `its amount can still change`; `a next date on or
  before the last one marked is refused`; `after a move, the old date whose movement is corrected can be connected
  again`; `automatic drops the notice, and manual needs one` (`invalid_plan`); `renaming to a taken name is
  refused`; `an unknown plan is not_found`; `--dry-run on plan edit writes nothing`; one per input refusal.
- [ ] **Step 2: Run** them: they fail. **Step 3: Implement**; the new codes in `docs/architecture.md`; `pnpm check`:
  green. **Commit** `feat(plans): change a plan`

### Task 6: `plan end`

**Files:** Create `src/shell/cli/commands/plan-end/` (command, schema, test). Modify `plan-list` (`--all`),
`src/shell/db/plans/`, `main.ts`, `docs/architecture.md`

**Interfaces:** `endPlan(store: Store, id: string, now: Date, today: string): { plan: PlanRow; dropped: string[] }`;
`listPlans` takes `{ all: boolean; today: string }`.

- [ ] **Step 1: Write the failing tests:** `ending a plan drops its overdue dates and shows them`; `an ended plan is
  only in plan list --all, and has no next date`; `what was done stays done` (`plan due` with a range); `an ended
  plan whose movement is corrected can be connected again`; `the name of an ended plan can be taken`; `an ended
  plan can be neither edited nor ended`; `--dry-run on plan end writes nothing`.
- [ ] **Step 2: Run** them: they fail. **Step 3: Implement**; `pnpm check`: green. **Commit** `feat(plans): end a
  plan`

### Task 7: the skills

**Files:** Create `.claude/skills/recurring/SKILL.md`. Modify `.claude/skills/record-movements/SKILL.md`,
`tests/skills/skills.test.ts` (`SKILLS` gains `recurring`, the `COMMAND` pattern gains `plan`)

- [ ] **Step 1:** Extend `skills.test.ts` and run it: it fails, there is no `recurring` skill.
- [ ] **Step 2: Write `recurring`**, in the shape of `spending-and-income`: how to call `quaestor`, one question per
  message, no write without a dry run Angelo approved; the triggers of the spec; creating a plan (Claude proposes
  the notice), changing, ending, marking and skipping; reading `plan due` ("no lo veo", never "no lo pagaste");
  `unusual`; what each refusal means. Its Calendar section: the event as the spec describes it, `quaestor:<code>`
  in the description, one yes for the plan and its event, `notificationLevel: NONE`, and the comparison with
  `plan list` after every change.
- [ ] **Step 3: Extend `record-movements`:** the review table shows the plan and date of each movement; after his yes,
  the movements are written first, then `plan mark --dry-run` is compared with what he approved, then written; a
  mark that differs goes back to him. After recording, `plan due` and the calendar comparison; after a delete,
  the dates that opened again are connected to the new codes.
- [ ] **Step 4:** `pnpm check`: green. **Commit** `feat(skills): what repeats, and which movement pays it`

### Task 8: the overdue line in Claude Code

**Files:** Create `tools/reminder/overdue.ts`, `tests/reminder/overdue.test.ts`

**Interfaces:** run by `node` as a `SessionStart` hook. It runs `quaestor plan due --overdue --json` with a 10 s limit,
keeps the rows with `kind: charge` and `automatic: false`, and prints nothing when none is left. Otherwise it prints
`{ "systemMessage": <line>, "hookSpecificOutput": { "hookEventName": "SessionStart", "additionalContext": <line> } }`
and always exits 0. It uses only Node's own modules, so a copy of the file works alone.

- One: `Quaestor: no veo el pago de Rent, vencía el 2027-01-05.`
- Several: `Quaestor: no veo 2 pagos vencidos: Rent (2027-01-05), Power (2027-01-07).`
- Any failure (not installed, exit other than 0, output that is not the expected JSON, the time limit):
  `Quaestor: el aviso de pagos vencidos no está funcionando.`

- [ ] **Step 1: Write the failing tests**, running the script with a `PATH` that holds a fake `quaestor`: `one overdue
  charge`, `several`, `nothing overdue prints nothing`, `automatic charges and income stay out`, `no amount is ever
  in the line`, `a failing, missing or broken quaestor says that the reminder is not working`.
- [ ] **Step 2: Run** them: they fail. **Step 3: Implement**; `pnpm check`: green. **Commit** `feat(reminder): one line
  when a charge is overdue`

### Task 9: check on a copy of the real data

An exception: it delivers no behaviour. Done by Claude in the main session, never by a subagent.

- [ ] **Step 1:** `quaestor backup`, copy the backup to the scratchpad and point `QUAESTOR_DB` at the copy.
  `account list`, `movement list --limit 2000` and `holding list` from the installed release on the backup and from
  the sources on the copy print the same.
- [ ] **Step 2:** On the copy: add a charge that is overdue, connect it to a real movement, delete and record that
  movement again, see the date open, connect it again, and compare `account list` with Step 1.
- [ ] **Step 3:** Run the hook against the copy: with one overdue, with none, and with `quaestor` out of the `PATH`.
- [ ] **Step 4:** Whole-branch review, then hand the branch to Angelo to merge and release.

## After the release

Tasks 1 to 9 were built and reviewed on 2026-12-28, on branch `recurring`. In Task 9 the copy came from
`prod.sqlite` itself and not from `quaestor backup`, because a sixth backup deletes the oldest of the five kept.

What is left is the spec's "Getting the real data ready", each step with Angelo's yes. Nothing of the calendar could
run before a real event exists, so the first one also checks what the `recurring` skill says of the connector:

- `create_event` accepts the repeat rule and both reminders, and one reminder reaches his phone.
- `list_events` with `fullText: "quaestor:<code>"` finds it, and shows its reminders.
- The id of an occurrence is the series id, `_`, and its date and time, and `update_event` on the series id changes
  the whole series.

The hook runs a copy of `tools/reminder/overdue.ts` kept outside the repo, so a branch without that file does not
break it, with `node` by its absolute path and the matcher `startup|resume|clear`.

Then `docs/backlog.md` drops its line, this plan is deleted, and the spec's Status says released.
