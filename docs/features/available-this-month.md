# Available this month

Status: approved by Angelo on 2026-12-28 and built, not released yet.

## Why

Angelo wants to ask Claude "¿cuánto tengo disponible este mes?" and get what he can spend without
running short for what is still to pay. What `plan quota` calls `free` is his money less what is set
aside, and the rent of this month may still be in it.

## Done when

- Claude has answered the question with the installed release, against the real data, with the figure
  checked in cents.

## Not in this feature

Whether something is affordable, such as a trip next year; how much he can spend per day; an amount
kept for groceries and other everyday spending; a budget by category; a guess of future income or
spending; and a credit card's cut and payment dates.

## What must never happen

- Money that has not arrived counted as available.
- A payment subtracted twice: once as set aside and again as a payment to come.
- An overdue payment left out.
- A figure at an old rate, and nobody saying so.
- Any write by the command: it only reads.

## The figure

Available is the balances of the accounts Angelo chose, less all that is set aside, less what is still
to pay this month.

- It counts all the money in those accounts, also what was left from earlier months, and not only what
  he earned this month. Decided by Angelo on 2026-12-28. Money he does not want to spend is set aside,
  or kept in an account out of the list.
- The accounts are those of `plan pool`. A credit card in the list subtracts what is owed on it, so a
  purchase with the card has already lowered the figure.
- Still to pay are the dates of charges and occasions up to the last day of this calendar month that
  are `pending`, and every `overdue` one, of any month. Decided by Angelo on 2026-12-28. The rent of
  5 January is not subtracted on 28 December; it is from 1 January on.
- Automatic charges count as any other. Each payment counts for its expected amount, also when it
  varies.
- Of a plan with money set aside, only what is missing is subtracted, because the rest already is. What
  it holds covers its dates in order. On an occasion or a plan that happens once and is paid in part,
  or a purchase that happens once and whose day went by, it is what `plan quota` gives as `missing`
  (Claude's call).
- A payment in another currency than the plan's does not count as paid, as in `setting-money-aside.md`, so
  after one the figure can be lower than it is, and never higher. Claude says so (Claude's call).
- Any other date that is done, skipped or passed is not subtracted.
- An income that has not been seen is not counted. It is listed apart, because at the start of a month
  it explains a low figure (Claude's call).
- Everyday spending is not subtracted: groceries come out of what is available (Claude's call).
- It can be negative: there is not enough for what is still to pay. Claude says so.
- Everything is converted to COP with the rate the reports use, and the rate is shown with the day it was
  set, because it does not follow the market and most of the money can be in another currency. A currency
  with no rate is refused as `missing_rate`.
- With no account chosen, `accounts` is empty, and `accounts`, `free` and `available` of the totals are
  `null`.

## Command

`quaestor plan available`, with no options. Invented, encoded with the real TOON encoder: a camera
holds 100.00 USD, the car's insurance 200,000 COP and the car's tax 250,000 COP.

```
$ quaestor plan available
today: 2027-01-08
until: 2027-01-31
payments[3]{plan,name,due,status,expected,currency,paid,aside,left}:
  j4mp,Phone,2027-01-05,overdue,10,USD,0,0,10
  r7kd,Rent,2027-01-15,pending,600000,COP,0,0,600000
  t2vh,Car tax,2027-01-28,pending,300000,COP,0,250000,50000
income[1]{plan,name,due,status,expected,currency}:
  s9bn,Salary,2027-01-31,pending,1200,USD
accounts[2]{account,name,currency,balance}:
  b7rt,Bank,COP,900000
  d2xm,Dollars,USD,250
rates[1]{currency,rate,updated}:
  USD,4000,2027-01-04
totals:
  currency: COP
  accounts: 1900000
  aside: 850000
  free: 1050000
  payments: 690000
  available: 360000
```

The tax costs 300,000 and 250,000 are set aside for it, so only 50,000 are subtracted. `paid` is what was
already paid of that date in the plan's currency, and `aside` what is set aside for it: `left` is
`expected` less both, never below zero.

## The skill

- `setting-aside` answers "cuánto tengo disponible" and "cuánto tengo libre" with `available`. `free` is
  used only to talk about setting money aside (Claude's call).
- Claude gives the figure first, then what was subtracted, the rate with its day, and any income still to
  come.
- When the rate was set more than 7 days ago, Claude looks up the official one (TRM) and proposes to set it.
  It is set only after Angelo's yes, and Claude says that the COP totals of past months change with it.
  `quaestor` itself still fetches nothing from outside (Claude's calls).
- It runs `plan aside --pending` before it answers, so that a conversation open since last month does not
  show as available what this month sets aside (Claude's call).

## Tests

- As `workflow.md` sets them.
- Property test, oracle the rule itself: marking a payment of this month as done, with a movement of
  exactly its expected amount from an account of the list, leaves `available` the same, whatever is set
  aside for it.

## Approaches

What is available, chosen by Angelo on 2026-12-28:

- **What he has**: chosen. It always matches the money in the accounts. Simple, a bank now closed, did it
  this way with its "Safe-to-Spend".
- **What he earned this month, less what he spent**: dropped. PocketGuard does it this way. A month with one
  big purchase shows as negative although there is money, and `report` already gives that figure as `left`.

Which payments are subtracted, chosen by Angelo on 2026-12-28:

- **Those of this calendar month**: chosen. It is what he asks.
- **Those of the next 30 days**: dropped. At the end of a month it subtracts the next rent without counting
  the salary that pays it.

How it is built (Claude's call):

- **A command of its own**: chosen. One question, one answer.
- **More lines in `plan quota`**: dropped. That one is about what to set aside, and is read after every
  recording.
- **Claude adds it up from `plan quota` and `plan due`**: dropped. `quaestor` computes every figure.

Other systems were read on 2026-12-28, in search excerpts only (Simple, PocketGuard, Copilot, YNAB). YNAB
also counts only money that has already arrived.
