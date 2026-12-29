# Setting money aside

Status: released on 2026-12-28. The month that sets itself aside: approved by Angelo that day and built, not released yet.

## Why

`docs/features/recurring.md` knows when a payment comes and how much it costs. It does not help to
have the money that day. Angelo wants to put a part of it aside month by month, so that it is ready
when the day comes: for what repeats less often than every month, such as the car's insurance, a
birthday or Christmas, and for what is bought once, such as a camera.

## Done when

- Angelo has said "aparta lo de este mes", seen what is proposed for each thing, and approved it with
  one yes.
- A new month has set itself aside when Angelo opened Claude, with nothing asked.
- Claude has answered, with the installed release, how much is set aside for a payment, how much is
  missing, and how much of his money is free.
- A payment has been recorded and marked, and what was set aside for it went down by itself.

## Not in this feature

Envelopes for everyday spending such as groceries, a budget by category, how much is available this
month, whether a trip is affordable, priorities between things when there is not enough money,
something to buy with no date, interest on what is set aside, tying what is set aside to one account,
and any import of the legacy funds or metas.

## What must never happen

- Setting money aside creating, changing or needing something real: a movement, a transfer or a
  balance.
- Money counted as set aside for a plan Angelo did not choose, or that is not there.
- The same month set aside twice.
- The month no longer setting itself aside, and nobody saying so.
- Asking again for money that was already set aside and spent on that same payment.
- More set aside than there is, and nobody saying so.
- What is set aside for a thing falling below zero.

## Only planning

Decided by Angelo on 2026-12-28: setting aside is planning, and what is real is not touched.

- The rule of `docs/architecture.md` holds. Everything here lives in the tables and commands of plans.
  Accounts, movements and reports do not know that anything is set aside.
- Plans may read what is real, and nothing more: a movement connected to a date, as today, and now the
  balance of an account and a rate.

## A plan that happens once

- A plan either repeats or happens once: `plan add --once` in place of `--every`. The camera is a plan
  like any other, with its amount, date, notice and calendar event, and not a goal apart. Decided by
  Angelo on 2026-12-28 (see Approaches).
- It always has a date, even an approximate one, and the date can move. Decided by Angelo on
  2026-12-28.
- It can be of any kind. A purchase nobody charges for, such as the camera, is an `occasion`.
- It has one date. Once that date is done, skipped or, for an occasion, gone by, its `next` is `null`.
- Its date can move at any time, also when it is overdue or part of it is paid, and what is connected to
  it moves with it. Only a skipped one is reopened first, and is refused as `marked_dates` until then
  (Claude's calls).
- It does not end by itself, because one purchase can come in several payments, such as the flight and
  the hotel of a trip. When Claude marks it, it asks whether that was all, and ends it after his yes
  (Claude's call).
- Whether a plan repeats never changes: `--every` on one that happens once is refused as
  `invalid_plan`, and a new plan is created instead. `--month-end` with `--once` is refused as
  `invalid_input`, and on an edit of one that happens once as `invalid_plan` (Claude's calls).
- `every` prints as `null`.

## Which plans

- Only the plans Angelo chooses, with `--aside` on `plan add` or `plan edit`. `--no-aside` undoes it,
  and is refused as `invalid_plan` while something is set aside for the plan: it is taken out first
  (Claude's call).
- A charge or an occasion, automatic or not. An income is refused.
- Nothing stops a monthly plan from having it, but Claude never proposes one: it is paid with the
  money of its month (Claude's call).

## What is set aside

- Each month sets itself aside (see [The month sets itself aside](#the-month-sets-itself-aside)), and Angelo
  adds, takes out or moves what he wants after that.
- Each amount set aside or taken out is an entry: a plan, an amount in the plan's currency and the instant it was
  recorded. A positive amount sets aside and a negative one takes out. Moving money from one plan to
  another is one of each in the same write.
- An entry is never edited or deleted: a mistake is corrected with the opposite one. It has no date of
  its own, and it counts on the day it is recorded (Claude's calls).
- A plan holds its entries less the payments connected to its dates, added up in the order Angelo said
  them: an entry when it was recorded, and a payment when it was connected to the plan. It is never below
  zero at any step. It is computed and never stored.
- A payment takes what it cost. If more was set aside, the rest stays for the next date and lowers its
  quota. If less was, the difference came out of free money, and nothing is owed to the next date.
- A movement never takes more than it cost, however many dates and plans it is connected to. In the order
  they were connected, each gives what it holds until the amount is covered (Claude's call).
- A payment in another currency than the plan's takes nothing by itself, because a later change of the
  rate would move what is set aside. Claude says so and proposes the amount to take out, and on a plan that
  happens once also the lower expected amount (Claude's call). On an occasion that repeats it proposes it only
  once its day has gone by: before, the quota would ask again for what was already set aside and spent. Until
  then `free` is lower than it is by what that payment cost, and Claude says so (Claude's call).
- When a payment's movement is deleted, what it took comes back by itself. A corrected one is connected
  again, and by then it can take what was set aside for the next date: `plan mark` shows what each plan
  holds before and after, and Claude proposes to put it back (Claude's call).
- Ending a plan frees what it held, and shows how much.

Example, invented: 550.00 USD are set aside for Christmas. A present of 250.00 USD is recorded and
connected, and 300.00 USD stay for the others. If the others cost 350.00 USD, nothing is left set aside,
and the next Christmas starts from zero, not from -50.00.

## The quota

- What a plan is missing is its expected amount less what it holds, never below zero, for its `next`
  date.
- A plan that happens once is asked for until it ends or is skipped, also when part of it is paid or its
  date went by: it is missing its expected amount less what was paid on its date and what it holds
  (Claude's call). A trip of 300 with a flight of 100 paid and 50 set aside is missing 150.
- An occasion that repeats is asked for in the same way until its day has gone by, because Angelo buys part of
  it before the day. Decided by him on 2026-12-28. Christmas of 120 with 90 set aside, and a present of 20
  bought in November: 70 are set aside and 30 are missing, 15 in November and 15 in December. From the day
  after, the quota is for the next year.
- A charge that repeats closes with its first payment, and its quota is for the next date.
- The quota is what was missing when this month began, divided by the months left, this month and the
  month of the payment included. That the month of the payment counts was decided by Angelo on
  2026-12-28.
- What was missing when this month began is what is missing now plus the entries of this month, added up
  and never below zero, and it is at most what the plan costs. So the quota stays the same all month.
- What is pending is the quota less the entries of this month, never below zero: half a quota set aside
  leaves the other half pending, and money moved in from another plan counts (Claude's call).
- There is always at least one month left: in the last one, and once the date has gone by, all that is
  missing is pending.
- It is rounded to the cent with the one rounding function. The last month asks for exactly what is
  missing, so no cent is lost.
- Nothing is stored about it: a new expected amount or a new date changes it by itself.
- It is what the month sets aside by itself. Angelo can set aside more or less.

Example, invented: Car insurance, 1,200,000 COP, yearly, next on 2027-06-10.

| When | What happens | Set aside | Missing | Months | Quota | Pending |
|---|---|---|---|---|---|---|
| 8 January | nothing yet | 0 | 1,200,000 | 6 | 200,000 | 200,000 |
| 8 January | he sets aside 200,000 | 200,000 | 1,000,000 | 6 | 200,000 | 0 |
| 1 March | in February there was not enough | 200,000 | 1,000,000 | 4 | 250,000 | 250,000 |
| 1 March | the insurance rises to 1,400,000 | 200,000 | 1,200,000 | 4 | 300,000 | 300,000 |
| 8 June | he set aside 300,000 each month from March to June | 1,400,000 | 0 | 1 | 300,000 | 0 |
| 1 July | he paid 1,400,000 on 8 June | 0 | 1,400,000 | 12 | 116,666.67 | 116,666.67 |

## The month sets itself aside

Decided by Angelo on 2026-12-28, after the first release: he does not want to remember it, and no real money
moves. Until then he confirmed each month.

- The first time Claude is opened in this repo in a month, what is `pending` of each plan is set aside, with
  nothing asked. Nothing runs by itself on the first day: opened on the 10th, it is set aside on the 10th.
- Only the plans he chose with `--aside`.
- Once a month: a month that already has an entry, of any plan, also one that ended since, is left as it is. So
  what he takes out after is not set aside again, and nothing new is stored (Claude's call).
- All or nothing: when it would leave `free` below zero, nothing is set aside, and he is told each time Claude is
  opened until it is settled. Either he says what to set aside, which is that month's, or there is enough again
  and it sets itself aside.
- With no account chosen there is nothing to compare with, so nothing is set aside (Claude's call).
- A month with Claude never opened adds nothing, and the quota is divided among the months left.
- A plan chosen after the month was set aside starts by itself in the next one. When he chooses it, Claude
  proposes what is `pending` (Claude's call).
- Before writing any other entry, Claude sets the month aside: a conversation left open since the month before
  would otherwise make the first entry by hand count as the month (Claude's call).

He sees one line, once a month, with no amounts, because it can show while he shares his screen:

| What happened | Line |
|---|---|
| It was set aside | `Quaestor: aparté lo de febrero para 2 planes.` |
| It would leave `free` below zero | `Quaestor: no alcanza para apartar lo de febrero. Dime cuánto apartar.` |
| No account is chosen | `Quaestor: no aparté lo de febrero. Falta elegir las cuentas.` |
| Already done, or nothing pending | none |
| `quaestor` failed | `Quaestor: el apartado automático no está funcionando.` |

It is a second hook in `.claude/settings.local.json`, beside the one for what is overdue. Claude shows the change,
and installs it after Angelo's yes.

Example, invented: in January 100 USD are set aside for a camera and 200,000 COP for the insurance. On 3 February
he opens Claude: another 100 USD and 200,000 COP are set aside, and `free` goes from 1,300,000 to 700,000. He says
"saca 50.000 del seguro". On 4 February nothing is set aside again. In March the insurance asks for 212,500 and
not 200,000, because what he took out is divided among the months left.

## Compared with the real money

Decided by Angelo on 2026-12-28.

- The total set aside is compared with the accounts Angelo chooses, added up as one pot. It is a list of
  accounts and not a type: his accounts of one type mix those that count with those that do not.
- The list lives with the plans. The account does not know that it is in it. A new account is not in it
  until he says so.
- A credit card in the list subtracts what is owed on it.
- What is free is the sum of those balances less all that is set aside. It can be negative, which means
  that more is set aside than there is. Nothing is refused for it: Claude tells him (Claude's call).
- Everything is converted to COP with the rate the reports use, line by line, as `report` does, and the
  rate is shown. A currency with no rate is refused as `missing_rate`.
- Only cash counts: titles are left out. An archived account of the list is left out too, because it is
  at 0.
- Free is not the same as available to spend: the rent of this month may not be paid yet. Claude says so
  when he asks.

## Commands

- `quaestor plan add` and `quaestor plan edit` gain `--aside`, and `edit` gains `--no-aside`. `add` takes
  exactly one of `--every` and `--once`. The rows of a plan gain `aside`, true or false.
- `quaestor plan quota`: each plan with money to set aside that has not ended, its quota, the accounts of
  the list, the rates used and the totals. `due` is the date it is for. `due`, `missing`, `months`,
  `quota` and `pending` are `null` when the only date of a plan is skipped. With no account
  chosen yet, `accounts` is empty and the `accounts` and `free` of the totals are `null`.
- `quaestor plan aside`, with `--dry-run`: JSON on stdin with `entries` (plan, amount), all or nothing.
  A write that breaks a rule is `refused` with every item at fault: `not_found`, `ended`, `not_aside`
  (the plan is not one he sets money aside for) or `not_enough_aside` (it takes out more than the plan
  holds, counting the entries before it in the same write). An amount of zero is `invalid_input`.
- `quaestor plan aside --pending`, with `--dry-run`: the month's, with nothing on stdin. It gives the `month`, the
  `outcome`, the plans and `free`. `outcome` is `done`; `already`, when the month has an entry; `nothing`, when no
  plan has anything pending; `short`, when `free` would be below zero, with what it would have been; or
  `no_accounts`. Only `done` writes, and all of them exit 0. `plans` is empty and `free` is `null` but in `done` and
  `short`.
- `quaestor plan pool <account>...`, with `--dry-run`: replaces the whole list of accounts and shows it
  before and after. An unknown account is `not_found` and an archived one `archived`.
- `quaestor plan history <code>`: each step of a plan in the order they count, with what it held after
  it: `aside` for an entry that sets aside, `taken` for one that takes out and `payment` for a movement,
  with its whole amount and the day it was connected.
- `quaestor plan mark` also gives, for each plan it touches that has `aside`, what it holds before and
  after. `quaestor plan end` gives what it frees.

Invented, encoded with the real TOON encoder:

```
$ quaestor plan quota
today: 2027-01-08
plans[2]{plan,name,due,expected,currency,aside,missing,months,quota,pending}:
  k3ch,Camera,2027-03-20,300,USD,0,300,3,100,100
  w5ns,Car insurance,2027-06-10,1200000,COP,0,1200000,6,200000,200000
accounts[2]{account,name,currency,balance}:
  b7rt,Bank,COP,900000
  d2xm,Dollars,USD,250
rates[1]{currency,rate}:
  USD,4000
totals:
  currency: COP
  accounts: 1900000
  aside: 0
  free: 1900000
```

```
$ quaestor plan aside --dry-run
{ "entries": [{ "plan": "k3ch", "amount": "100" }, { "plan": "w5ns", "amount": "200000" }] }

dryRun: true
plans[2]{plan,name,currency,before,after}:
  k3ch,Camera,USD,0,100
  w5ns,Car insurance,COP,0,200000
free:
  currency: COP
  before: 1900000
  after: 1300000
```

```
$ quaestor plan aside --pending
dryRun: false
month: 2027-02
outcome: done
plans[2]{plan,name,currency,before,after}:
  k3ch,Camera,USD,100,200
  w5ns,Car insurance,COP,200000,400000
free:
  currency: COP
  before: 1300000
  after: 700000
```

```
$ quaestor plan history w5ns
plan: w5ns
name: Car insurance
currency: COP
steps[4]{recorded,kind,amount,currency,movement,balance}:
  2027-01-08,aside,200000,COP,null,200000
  2027-03-01,aside,300000,COP,null,500000
  2027-03-09,taken,-100000,COP,null,400000
  2027-06-08,payment,-380000,COP,m3xq,20000
```

## The skills

- A skill, `setting-aside`: "aparta lo de este mes", "cuánto llevo para el seguro", "cuánto tengo
  libre", "saca lo de la cámara", "pasa 50 del seguro a Navidad". It shows one list with the proposal for
  each thing, Angelo changes what he wants, and one yes writes it.
- It proposes what is `pending` of each plan when the month was `short`, or for a plan chosen in the middle of a
  month. It says when `free` is negative before and after the write, and asks what to lower.
- Every write but the month's own is still a dry run he approves.
- It proposes to take back money from things only when he asks (Claude's call).
- `recurring` learns plans that happen once: "quiero una cámara para junio". Their calendar event does not
  repeat. It asks whether to set money aside when it creates a plan that is not monthly.
- `recurring` and `record-movements`, after marking, tell what the payment took from what was set aside,
  say when it was in another currency, and ask whether a plan that happens once is finished.
- `record-movements` asks, once per session, whether any new purchase was for an occasion or a plan that happens
  once with money set aside, because the bank shows only the name of the shop. A purchase that is not connected
  takes nothing, and `free` looks lower than it is. Decided by Angelo on 2026-12-28.
- `record-movements` reads `plan quota` after every recording, when any plan has `aside`, and tells him
  when `free` is negative: ordinary spending can leave more set aside than there is.
- When Claude creates an account, it asks whether it goes into the list.
- Until now no total of several plans was given. The only ones Claude gives are those `plan quota` prints.

## Getting the real data ready

After Angelo merges and runs `pnpm release`, with the installed release, each write a dry run he
approves:

1. The list of accounts he chose on 2026-12-28.
2. Claude reads his plans that repeat less often than every month, proposes which ones get `--aside`, and
   says the quota of each. The first cycle asks for more when the date is near.
3. The first "aparta lo de este mes".
4. Claude shows the hook that sets each month aside, and installs it after his yes. A calendar event was offered
   and dropped: there is nothing to remember.

No real name or figure goes into the repo, which is public.

## Changed

- The store: the plans table lets `every` be empty and gains `aside`, false on every existing plan, and
  there are two new tables, the entries and the list of accounts. No table of what is real changes, and
  no existing plan or mark changes.
- `docs/architecture.md`: what plans may read, and the new item codes `not_aside`, `not_enough_aside` and
  `ended`.
- `docs/features/recurring.md`: a plan repeats or happens once.

## Tests

- As `workflow.md` sets them.
- Property tests, oracle the rule itself: for any entries and marks, `account list`, `movement list`,
  `holding list` and `report` print the same as without them; for any plan, setting aside its quota every
  month until its date leaves exactly nothing missing; for any entries and payments, no plan ever holds
  less than zero.

## Approaches

How it is built, chosen by Angelo on 2026-12-28:

- **On the plans**: chosen. The amount and the date are in one place, so a new price changes the quota by
  itself, and the mark that says a payment is done is the one that takes the money. The price is that a
  plan has to learn to happen once.
- **A list of goals apart**, as Firefly III does with its piggy banks: dropped. The insurance would be
  written twice, and the two can disagree: a goal can say it is complete when the price went up.
- **Envelopes for all his money**, as YNAB does: dropped. It also controls everyday spending, but he would
  have to share out all his money every month, which he did not ask for. It can be added later on top.

How Quaestor knows that money was set aside, chosen by Angelo on 2026-12-28:

- **He confirms it**: chosen, and released.
- **It is assumed from the calendar**: dropped. It counts money he never set aside.

Changed by Angelo the same day, after using it:

- **The month sets itself aside when Claude is opened, unless there is not enough**: chosen. Goodbudget has fills
  that repeat each month by themselves; YNAB and Actual keep it as one button. The entries are real ones, so he
  can take out or move any of them.
- **A line that says it is missing, and he confirms**: dropped. It is one more thing to answer each month.

Whether the money moves, settled by Angelo on 2026-12-28: a real transfer to an account apart was proposed
and dropped, because setting aside is planning.

Other systems, read on 2026-12-28 (YNAB, Actual Budget, Goodbudget, Firefly III, Monarch, Simplifi, Quicken
Classic, Lunch Money, PocketSmith, hledger, Ledger, Beancount and GnuCash). Parts of YNAB, Monarch and
Quicken were read only in search excerpts:

- In almost all of them setting aside is a number and no money moves. Quicken Classic writes it as
  transfers in the account, and its users complain of balances that do not match.
- Actual, Goodbudget and Beancount's envelope plugin divide what is missing by the time left, not by 12.
  Actual counts the month of the payment, as here.
- What is left over stays for the next time in YNAB, Actual, Goodbudget, Monarch, Lunch Money and
  PocketSmith, as here.
- YNAB and Monarch warn when more is set aside than there is, and Goodbudget shows a negative figure.
  Firefly refuses it. Here it is shown and not refused.
- In Firefly and Simplifi what is set aside is not linked to the payment, and their users ask for it.
  Firefly also removed the goals that repeat. Both are covered here by the plan.
- Beancount's envelope plugin had a bug that asked again for the money of something bought early. Here a
  payment closes the date of a charge, and on an occasion or a plan that happens once what was paid counts as
  covered.
- Most of them allow one currency. Here each plan keeps its own, and only the totals are converted.

## Left to the builder

The shape of the two tables, the names of the modules, the wording of the messages, and how the command
line takes several accounts.
