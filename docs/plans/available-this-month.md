# Available this month

**Goal:** Claude answers "¿cuánto tengo disponible este mes?" with a figure `quaestor` computes.

**Spec:** `docs/features/available-this-month.md`, approved by Angelo on 2026-12-28.

**How:** a command that only reads, on the plans, the money set aside and the list of accounts there are. No table, no
migration. Built by Claude in the main session, test-first, one commit per slice, on the branch
`available-this-month`; one reviewer reads the whole branch at the end.

## Rules for every slice

- What `docs/workflow.md` says of tests, comments and commits. Only invented names and amounts.
- `pnpm check` is green before each commit.

## Slices

- [x] **1. `quaestor plan available`.** `availableMoney(store, today)` in `src/shell/db/plans/available/`: the accounts,
  what is set aside, the open payments up to the last day of the month, the income not seen, the rates with their
  day, and the totals. `comparison` also takes the money to pay, so that its currencies need a rate. Tests, through
  the command: the last day of the month is in and the next month is not; every overdue one is in; a date done,
  skipped or passed is not; automatic and varying ones are; a card that owes lowers it; it can be negative; income
  is listed and not counted, and needs no rate; no account chosen; a currency with no rate; the day of the rate.
- [x] **2. Money set aside and payments in parts.** What a plan holds covers its dates in order, and what `plan quota`
  still asks for is subtracted. Tests: the example of the spec, to the letter; a payment covered whole; two dates of
  one plan; an occasion paid in part, with and without `aside`; a purchase whose day went by; a payment in another
  currency; and, for any amount, set aside or not, paying exactly what was expected changes nothing.
- [x] **3. The skill.** `setting-aside` answers what is available, says the day of the rate, and proposes a new one when
  it is more than 7 days old.
- [ ] **4. Check on a copy of the real data,** the review, and the hand-over. An exception: it delivers no behaviour.

After the release `docs/backlog.md` drops its line, this plan is deleted, and the spec's Status says released.
