# The month sets itself aside

**Goal:** the first time Claude is opened in this repo in a month, what is pending of each plan is set aside with
nothing asked, unless `free` would go below zero.

**Spec:** `docs/features/setting-money-aside.md`, "The month sets itself aside", approved by Angelo on 2026-12-28.

**How:** `plan aside --pending` reuses the quota and the entries there are, and a second hook runs it. No table, no
migration. Built by Claude in the main session, test-first, one commit per slice, on the branch `aside-by-itself`;
one reviewer reads the whole branch at the end.

## Rules for every slice

- What `docs/workflow.md` says of tests, comments and commits. Only invented names and amounts.
- The month's own write is the only one with no dry run Angelo approved.
- `pnpm check` is green before each commit.

## Slices

- [ ] **1. `quaestor plan aside --pending`.** `setMonthAside(store, now)` in `src/shell/db/plans/asides/` gives
  `{ month, outcome, plans, free }`. `freeMoney` takes what is held as an argument, so that `short` is known before
  anything is written. Tests, through the command: the month is set aside; once a month, also after taking out; the
  next month again; the last evening of a month is of that month; an entry by hand counts as the month; `free` at
  exactly zero is enough and one cent less is `short` and writes nothing; what he says after `short` is the month's;
  enough again sets it aside; `no_accounts`; `nothing`, also with a skipped plan; `--dry-run`; and, for any balance
  and amounts, all is set aside with `free` not below zero, or nothing is.
- [ ] **2. The line on opening Claude.** `tools/reminder/month.ts`, beside `overdue.ts`; what both do goes to one
  module. Tests as those of `overdue`: a fake `quaestor`, each line of the spec, nothing when there is nothing to
  say, no amount in the line, and a `quaestor` that is missing, fails or prints something else says it is not working.
- [ ] **3. The skills.** `setting-aside`: the month sets itself aside, what to do when it was short, and the month
  first before any other entry. `recurring`: a plan chosen in the middle of a month gets its `pending` proposed.
- [ ] **4. Check on a copy of the real data,** the review, and the hand-over. An exception: it delivers no behaviour.

After the release Claude shows the change to `.claude/settings.local.json` and installs it after Angelo's yes. Then
`docs/backlog.md` drops its line, this plan is deleted, and the spec's Status says released.
