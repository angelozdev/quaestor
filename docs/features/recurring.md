# Recurring charges and income

Status: released on 2026-12-28.

## Why

Quaestor only looks back: `report` says what a yearly payment cost last time, and nothing
knows that it will come again. Angelo wants no payment to take him by surprise: rent,
utilities, the car's insurance and tax, Christmas presents, the birthdays that matter to
him, and also the income he expects.

This is the first of two features. The second, setting money aside every month so that it is
ready on the day, needs the dates and amounts this one records, and is in `docs/backlog.md`.

## Done when

- Angelo's recurring charges, occasions and income are recorded, each shown as a dry run and
  approved by him.
- His phone has warned him of a charge before its date.
- A new Claude Code conversation in this repo has shown a charge that is overdue, and shows
  nothing when none is.

## Not in this feature

Setting money aside and something bought once (a camera) came with `setting-money-aside.md`.
How much is available this month came with `available-this-month.md`.
Still not built: totals of what is coming in any other period, repeating by days or
weeks, a history of expected amounts, guessing which movement pays which charge, a credit card's
cut and payment dates, reminders sent by `quaestor` itself, and any import of the legacy planned
payments or repeating rules.

## What must never happen

- A plan changing a real figure: a balance, a report, a holding or a list of movements.
- A charge shown as paid by a movement that no longer exists.
- An expected amount that changes without Angelo's yes.
- A reminder that has stopped working and says nothing.

## What is real never knows about plans

Decided by Angelo on 2026-12-28, for all of Quaestor and not only for this feature: what is
real is never joined to plans or budgets.

- Accounts, movements, transfers, categories, tags, titles, holdings, rates and reports hold,
  read and print nothing about plans. Their tables, commands and output do not change in this
  feature.
- Plans live in tables and commands of their own. Deleting every plan leaves every balance and
  every report identical to the cent.
- The arrow goes one way: a plan may name the code of a movement, and the movement does not
  know. It is a plain code, with no foreign key, so no later change to the real tables has to
  think of plans (Claude's call).
- A lint rule fails when the code of what is real imports the code of plans, beside the
  boundary rules in `.oxlintrc.json`. The only place that knows both is the entry point that
  registers the commands (Claude's call).
- The rule goes into `docs/architecture.md`.

## A plan

A plan is one thing that repeats, or that happens once (see `setting-money-aside.md`). It has:

- A **kind**, which decides what happens after its date:
  - `charge`, such as rent: overdue from the day after its date until it is done or skipped.
  - `occasion`, such as a birthday or a Christmas present: nobody charges for it, so once its
    date passes it is never overdue and nothing mentions it.
  - `income`, such as a salary: overdue in the same way as a charge, meaning it has not been
    seen.
- A **name**, unique among the plans that have not ended. A present is one plan per person,
  such as "Birthday: Lucía", or one plan for everybody, such as "Christmas". Decided by Angelo on
  2026-12-28.
- An **expected amount**, positive, in any ISO currency, written as every amount is. Only
  Angelo changes it.
- A mark that the amount **varies**, or none. It decides when a payment is `unusual`, below.
- A mark that it is **automatic**, or none: charged to a card by itself. Only a charge can be.
  Automatic charges are in the list, decided by Angelo on 2026-12-28. They get no calendar event.
- **Every** how many months, from 1 to 120: 1 is monthly, 3 quarterly, 12 yearly, 48 every
  four years. Or it happens **once**, with one date, as `setting-money-aside.md` says; its
  `every` is `null`.
- Its **next** date. On a month without that day it falls on the last one: a plan of the 31st
  falls on 28 February and again on 31 March. `--month-end` marks a plan of the last day of every
  month, because "28 February" alone does not say whether March falls on the 28th or the 31st
  (Claude's call).
- Its **notice**: how many days before the date the calendar warns, from 0 to 28, each plan
  with its own. Decided by Angelo on 2026-12-28; Claude proposes one when the plan is created.
  The limit is Google Calendar's, four weeks. Automatic plans and income have none.
- A **note**, optional, such as how the bank names it, so Claude recognises its movement.

Codes and the instants of creation and update work as in `recording-movements.md`. A plan is ended,
never deleted.

## Dates

- The dates of a plan are its next date and every one after it, computed and never stored. Only
  what Angelo says about a date is stored: which movements belong to it, or that it is skipped.
- Paying late moves nothing: rent of the 5th paid on the 11th is next due on the 5th.
- The **next** date a plan shows is its earliest one that is still open: not done, not skipped, and
  not an occasion that already went by. A birthday nobody marked shows next year's date.
- Changing the next date or the frequency is refused as `overdue_dates` while the plan has an overdue
  date: it is marked first, so an overdue charge never disappears in silence. The change applies from
  the next date on, and what is already marked stays as it was. A new next date on or before the last
  one marked is refused as `marked_dates` (Claude's calls).
- A date that was marked stays a date of the plan, even when the plan moves or ends. If its movement
  is deleted it is open again, and it can be marked again (Claude's call).
- Ending a plan drops its dates that are not marked, overdue ones included, and shows which. It gets
  no new dates and does not come back; a new plan is created instead (Claude's call).

Example, invented: Car insurance, yearly, next on 2027-06-10, is paid on 2027-06-02. Its next
date is 2028-06-10. The new policy starts on 2027-06-02, so Claude asks, and Angelo moves it to
2028-06-02; the date of 2027 stays done.

## Marking a date

- A date is **done** when at least one movement that is not deleted is connected to it. There is no
  partial state.
- Only a recorded movement makes a date done. There is no "I already paid it" without one, so a
  charge paid and not recorded yet still shows as overdue. Decided by Angelo on 2026-12-28: the
  record must always exist.
- A done date is **unusual** when a fixed amount came different at all, or when one that varies came
  more than 25% above or below what was expected: 200,000 COP expected is usual from 150,000 to
  250,000. Claude tells Angelo of each unusual one, and asks whether a fixed amount has a new value.
  It is `null` on a date that is not done, on an occasion, which can take several purchases, and when
  a movement is in another currency (Claude's calls).
- A date takes several movements, such as the cake and the present of one birthday, and one
  movement can belong to several dates, such as two months of internet paid together.
- A `charge` and an `occasion` take only money out, and an `income` only money in; anything else
  is refused as `wrong_direction`. A transfer half counts as any movement does, so a plan can be
  paid by a transfer (Claude's call).
- The movement can be in another currency: a plan of 30.00 USD paid with 121,000.00 COP shows
  both amounts and converts neither.
- When every movement of a date is deleted, the date goes back to pending or overdue by itself.
  A correction gives the movement a new code, so Claude connects the new one.
- A date can be **skipped**: this month does not apply. A skipped date takes no movement until it
  is reopened.
- A future date can be marked, so a charge paid early is done.
- Reopening a date removes its movements or its skip from the plan, never from what is real.

## Commands

- `quaestor plan add <name> --kind <kind> --amount <amount> --currency <currency> --every <months>
  --next <date>`, or `--once` in place of `--every`, with `--month-end`, `--notice <days>`,
  `--varies`, `--automatic`, `--note <text>` and `--dry-run`. `--notice` is required for a charge or
  an occasion that is not automatic, and refused otherwise. A name already taken is
  `already_exists` with `kind: plan`.
- `quaestor plan edit <code>` changes any of those but the kind and the currency, at least one,
  with `--dry-run`, and shows the plan before and after. `--fixed` and `--manual` undo `--varies`
  and `--automatic`. A change that leaves the plan against its own rules, such as a charge paid by
  hand with no notice, is refused as `invalid_plan`.
- `quaestor plan end <code>`, with `--dry-run`, shows the overdue dates it drops. An ended plan can
  be neither edited nor ended again: `ended`.
- `quaestor plan list`, with `--all` for the ended ones too: every plan with its next date.
- `quaestor plan due`: by default every overdue date, however old, and every date of the next 30
  days, today included, whatever its status. `payments` holds one row per movement connected to a
  date of the list, with its real amount. With `--from` and `--to`, every date in the range with its
  status: `overdue`, `pending`, `done`, `skipped`, or `passed` for an occasion whose date went by
  unmarked. `--overdue` gives only the overdue ones. Oldest first.
- `quaestor plan mark`, with `--dry-run`: JSON on stdin with `settle` (plan, date, movement),
  `skip` (plan, date) and `reopen` (plan, date), any number of each, all or nothing, as
  `movement write` works. A write that breaks a rule is `refused` with every item at fault:
  `not_found`, `wrong_direction`, `not_due` (the plan has no such date), `already_marked` (the same
  movement twice on one date, or a skip on a date that is done or skipped), `skipped` (a movement on
  a skipped date) or `not_marked` (a reopen of a date with no mark). Reopens are applied first.

Today is the Mac's local date.

Invented, encoded with the real TOON encoder:

```
$ quaestor plan due
today: 2027-01-08
dates[3]{plan,kind,name,due,status,automatic,varies,expected,currency,unusual}:
  r7kd,charge,Rent,2027-01-05,overdue,false,false,1500000,COP,null
  g2mw,charge,Gym,2027-01-10,pending,true,true,30,USD,null
  x9pt,occasion,"Birthday: Lucía",2027-01-20,done,false,true,200000,COP,null
payments[1]{plan,due,movement,date,amount,currency}:
  x9pt,2027-01-20,m3xq,2027-01-07,-80000,COP
```

```
$ quaestor plan mark --dry-run
dryRun: true
dates[1]{plan,name,due,before,after,expected,currency,unusual}:
  r7kd,Rent,2027-01-05,overdue,done,1500000,COP,true
payments[1]{plan,due,movement,date,amount,currency}:
  r7kd,2027-01-05,k4tr,2027-01-08,-1560000,COP
```

## How Angelo is told

Before the date, his calendar. Decided by Angelo on 2026-12-28.

- Each charge and occasion that is not automatic has one repeating event in his Google Calendar,
  at 8:00 on its date, 15 minutes long and marked as free, with two reminders on the phone: its
  notice, and the hour of the event (Claude's call for the hour and for the second reminder).
- Claude writes it through the calendar connector; `quaestor` knows nothing of Google. The title is
  the plan's name, with no amount, and the description holds the plan's code, which is how Claude
  finds the event again (Claude's call).
- Adding, moving, changing the notice of or ending a plan changes its event too. Claude shows both
  changes together, and one yes covers them.
- The event does not know whether the charge is paid, so it rings even when it was paid early.
- `quaestor` cannot notice a missing event, so Claude compares the calendar with `plan list` after
  every change to a plan and every time it records movements, and tells Angelo what is missing or
  out of date (Claude's call).

After the date, Claude Code. Decided by Angelo on 2026-12-28.

- Opening a conversation in this repo shows one line when a charge he pays himself is overdue, and
  nothing when none is. It is a hook that runs the installed `quaestor plan due --overdue`. Angelo
  sees the line without asking, and Claude has it in its context. It was designed for every project;
  Angelo limited it to this one when it was installed.
- The line gives names and dates and no amounts, because it can show while he shares his screen
  (Claude's call).
- Automatic charges and income stay out of that line: they look late every time he has not recorded
  his movements for some days. Claude mentions them after recording, when the account is up to date
  (Claude's call).
- Claude says "I do not see it", never "you did not pay": it only knows what is recorded. The line
  shows from the day after the date, with no days of grace, until the movement is recorded with
  Claude open in this repo. Angelo kept it so on 2026-12-28, knowing that it also shows for what he
  paid and has not recorded yet.
- When `quaestor` fails, the hook says in one line that the reminder is not working.
- The hook is in `.claude/settings.local.json`, which git ignores, and runs `tools/reminder/overdue.ts`.
  Claude shows the change, and installs it after Angelo's yes.

## The skills

- A new skill, `recurring`: "qué tengo que pagar", "qué viene este mes", "ya pagué el arriendo",
  "agrega un pago que se repite". It creates, changes, ends and marks plans, and keeps the calendar.
- `record-movements` proposes, in the review Angelo already approves, which movement belongs to which
  plan. One yes covers both. Claude then writes the movements, reads their codes, and marks the dates
  with a second command: what is real is saved first, and stays saved if the mark fails.
- After recording, it runs `plan due` and tells what has not been seen, what came twice and what came
  with another amount. After a correction, it connects the new code.
- Like the others, both work only with Claude open in this repo.

## Getting the real data ready

After Angelo merges and runs `pnpm release`, with the installed release:

1. Claude reads the last year of movements and proposes the plans, a few at a time, with their
   amounts, dates and notice. Each is a dry run Angelo approves.
2. Claude creates their calendar events, and Angelo checks that one reaches his phone.
3. Claude shows the hook, and installs it after his yes.

No real name or figure goes into the repo, which is public.

## Changed

- The store: two new tables, plans and what is marked on their dates. No existing table changes.
- `docs/architecture.md`: the rule on what is real, and the new codes `wrong_direction`, `not_due`,
  `already_marked`, `skipped`, `not_marked`, `overdue_dates`, `marked_dates`, `invalid_plan` and
  `ended`, with `kind: plan` on `not_found` and `already_exists`.

## Tests

- As `workflow.md` sets them.
- Property tests, oracle the rule itself: for any plans and marks, `account list`, `movement list`,
  `holding list` and `report` print the same as without them; for any plan, its dates are each
  `every` months apart and never skip a month's end.
- The lint rule has its own test, beside the boundary rules.

## Approaches

How a plan knows that a date is done, chosen by Angelo on 2026-12-28:

- **The plan names the movement**: chosen. What is real stays clean, and a plan cannot say "done"
  on a payment that was deleted. The price is that a corrected movement has to be connected again.
- **The plan keeps its own note**, "paid on the 4th, 1,500,000": dropped. The two never touch, but it
  is a second version of the same fact, and nobody notices when they differ.
- **Quaestor matches by name and amount**: dropped. One company can appear under several names, and a
  fine can come from the same payee as the rent.
- **A separate data file for plans**: dropped. It separates no better than tables of their own, and
  brings two backups and two sets of migrations.

Other systems, read on 2026-12-28 (Actual Budget, YNAB, Firefly III, Monarch, Lunch Money, Copilot,
Rocket Money, Simplifi, GnuCash, hledger, Ledger, Beancount and PocketSmith):

- Actual, Firefly, Lunch Money and PocketSmith also keep what is expected apart from real
  transactions. GnuCash and Beancount write real entries before the payment.
- Actual, Firefly and GnuCash count the next date from the schedule, as here, not from the payment.
- Actual, Firefly and Lunch Money store the link on the transaction. Quaestor does the opposite,
  because what is real never knows about plans.
- PocketSmith shows a bill paid early as overdue, and says it is a problem. Skipping one date is the
  most requested change in Lunch Money. Both work here.
- A varying amount is tolerated by 7.5% in Actual and 15% in Simplifi. A utility bill can pass
  15% in an ordinary month, so it is 25% here.
- Almost all repeat by weeks too. That is left out until Angelo has something weekly.

How Angelo is told, chosen by Angelo on 2026-12-28: the calendar before the date and Claude Code after
it, when he opens a conversation in this repo.

## Left to the builder

The shape of the two tables, the names of the modules, the wording of the messages, how the hook is
written, and how the calendar rule expresses the last day of a month.
