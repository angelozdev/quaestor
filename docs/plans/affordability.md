# What he can afford

**Goal:** Claude answers "¿me alcanza para un viaje en julio?" with figures `quaestor` computes.

**Spec:** `docs/features/affordability.md`, approved by Angelo on 2026-12-29.

**How:** a command that only reads, `plan ahead`, on the plans, the money set aside, the list of accounts and the
purchases there are. No table, no migration. Built by Claude in the main session, test-first, one commit per slice, on
the branch `affordability`; one reviewer reads the whole branch at the end.

## Rules for every slice

- What `docs/workflow.md` says of tests, comments and commits. Only invented names and amounts.
- `pnpm check` is green before each commit.

## Slices

- [ ] **1. `quaestor plan ahead <day>`.** What the plans alone say of that day. `src/shell/db/plans/ahead/`:
  `projection.ts` walks one plan month by month (its quota is set aside, its dates are paid) and `ahead.ts` adds up
  accounts, income, payments and what is set aside. `owedDates` and the quota of a plan are shared with
  `plan available` and `plan quota`. Tests, through the command: income up to the day and payments up to the end of its
  month; an overdue payment is in and an overdue income is only listed; one row per month; what does not come every
  month; what is set aside for a later date, and again after its date is paid; a day that is today gives what
  `plan available` gives; no account chosen; a currency with no rate; a day out of range. Property: when every plan
  happens as expected and each month sets itself aside, `plan available` on that day gives the same.
- [ ] **2. Everyday spending.** `src/core/everyday/`: the type `EverydayMethod`, from purchases and a period to an
  amount per month and what was left out, one method, `withoutOutliers`, and the one line that chooses it. The shell
  gives it the spending movements connected to no plan. Tests: a normal month is subtracted for each day ahead; a
  purchase connected to a plan is not in it; a transfer and an income are not; a refund lowers it; a purchase far above
  is left out and listed, with its refund; one that repeats stays; equal purchases all stay; less than a year of
  history; never below zero; in USD.
- [ ] **3. A price.** `--price` and `--currency` give `left`, also per month. Tests: the example of the spec, to the
  letter; below zero; one flag without the other.
- [ ] **4. Pausing a plan.** `--pausing` gives how many dates have to be skipped. Tests: the example of the spec; none
  needed; not enough; the plans it refuses; without a price.
- [ ] **5. The skill.** `setting-aside` answers whether he can afford something.
- [ ] **6. Check on a copy of the real data,** the review, and the hand-over. An exception: it delivers no behaviour.
  With Angelo's approval of each dry run, last year's payments are connected and investing becomes a plan.

After the release `docs/backlog.md` drops its line, this plan is deleted, and the spec's Status says released.
