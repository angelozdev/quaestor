---
name: setting-aside
description: Use when Angelo wants to set money aside for something ahead, or asks what he has set aside, how much he has available this month or whether he can afford something, such as "aparta lo de este mes", "cuánto llevo para el seguro", "cuánto tengo disponible", "cuánto tengo libre", "cuánto puedo gastar", "me alcanza para un viaje en julio", "cómo voy a estar en junio", "saca lo de la cámara" or "pasa 50 del seguro a Navidad", or when Quaestor's line on opening Claude says that the month was not set aside or that it is not working. Each month sets itself aside; every other write goes through the installed quaestor CLI only after his yes.
---

# setting-aside

Part of a plan's amount is set aside month by month, so that it is there on the day. Each month sets itself aside, and Angelo adds, takes out or moves what he wants. It is only planning: no money moves and no movement is recorded. "Aparta 50" is never a transfer. The `recurring` skill has the rules of plans, also which ones take `--aside`. Talk to Angelo in Spanish.

## How to call quaestor

As in "How to call quaestor" of the `recurring` skill: the installed `quaestor`, on `env: prod`, and nothing else.

## Rules

- One question per message. Wait for the answer before the next.
- No write without a dry run Angelo has seen and approved. The write after his yes is exactly the dry run's command (and JSON) without `--dry-run`; if he changes anything, dry run again. `plan aside --pending` is the only exception: he decided that each month sets itself aside.
- The only totals of several plans you give are those `plan quota`, `plan available` and `plan ahead` print.
- `free` is what is left of the chosen accounts after what is set aside. It is not what he can spend, because the bills to come are not taken out of it: use it only to talk about setting money aside, and answer "cuánto tengo libre" with [what is available](#what-is-available).
- A negative `free` means more is set aside than there is. Nothing refuses it: when it is negative before or after a write, tell him and ask what to lower.

## What he has

```sh
quaestor plan quota
quaestor plan history w5ns
```

- `plan quota` gives each plan with money to set aside: `aside` is what it holds, `missing` what is left for its `due` date, `quota` this month's part and `pending` what of it is not set aside yet. It answers "cuánto llevo para el seguro". A skipped plan that happens once has `due`, `missing`, `months`, `quota` and `pending` `null`.
- `accounts` is the list it compares with and `totals.free` what is left, in COP at the `rates` shown: name the rate.
- `plan history` gives each step of one plan: `aside`, `taken` and `payment`, with what it held after. An ended plan holds 0, whatever its last step shows.

## What is available

"Cuánto tengo disponible", "cuánto tengo libre" and "cuánto puedo gastar" have one answer:

```sh
quaestor plan aside --pending
quaestor plan available
```

The first sets the month aside when it was not yet, as in [This month](#this-month): tell him what it did unless it was `already` or `nothing`. With `accounts: []`, choose [the list](#the-list-of-accounts) first.

- `totals.available` is the answer: all he has in `accounts`, less `aside`, less `payments`, what is still to pay up to `until` and what is overdue. Give it first, then what was subtracted: what is set aside, and each payment with its `left`. One with `left` 0 is already covered.
- In a payment, `paid` is what was already paid of that date and `aside` what is set aside for it.
- An `overdue` one is "no lo veo", as in the `recurring` skill. If he says he paid one, also a `pending` one paid early, record it and mark it, and run the command again: until then it is subtracted twice.
- One with status `done` is already paid in part, and `left` is what the plan still expects. With `paid` 0 it was paid in another currency, which the plan does not count, so the figure is too low by up to `left`. Say so and ask whether that purchase is finished. When it is, and the plan happens once, end it with `plan end` (`recurring`) and run the command again.
- `income` is not counted, because it has not been seen. Name it apart: it explains a low figure at the start of a month.
- Groceries and everyday spending come out of what is available. Say so when he plans to spend most of it.
- Below zero, there is not enough for what is still to pay. Tell him, and ask what to lower.
- Name the rate and its day: "a 3.900, tasa del 4 de enero". It does not follow the market. When `updated` is more than 7 days ago, answer first, then look up the official rate on the web (the TRM for USD), searching only for the rate and never with his figures. Give both, show `quaestor rate set USD 3912.45 --dry-run`, and say that the COP totals of past months in his reports change with it. Set it after his yes and run the command again.

## What he can afford

For something he would buy today, compare it with [what is available](#what-is-available). For a later day, ask for the price and the day if he did not say them, one at a time, and then:

```sh
quaestor plan aside --pending
quaestor plan ahead 2027-07-15 --price 1200 --currency USD
```

It gives what `plan available` will say that day if every plan happens as expected and he keeps spending as he does. The day goes up to 24 months ahead. Without a price it answers "cómo voy a estar en junio", and also whether something that is already a plan still fits: its payment is already subtracted, so never give its price again.

- It is an estimate, and you say so every time: "te alcanzaría, y te sobrarían unos…". Round what you say.
- `totals.left` is the answer. Below zero, it is what is missing. When it is above zero but less than `everyday.monthly`, say that it is tight.
- `totals.notMonthly` is the income that does not come every month, such as a bonus. When it is more than `left`, the purchase depends on it: name it and say so.
- Say the `everyday.monthly` it used, what an ordinary month costs outside his plans, and from when it counts if `from` is less than a year ago. With less than three months, say that it is a weak figure.
- `leftOut` lists the purchases far above his usual ones that are not in that month, and `everyday.leftOut` what they add up to, less the large refunds listed with them. Always say that the answer counts no large purchase without a plan and what those of the last year added up to, naming any that will not come again, such as the last payment of a loan. Ask whether he has one in mind, and propose to add it as a plan that happens once (`recurring`): the answer then subtracts it. If he says that one in the list is ordinary, tell him that the figure is too high by it.
- `unseen` is income that was due and has not been seen: it is not counted. Say "no lo veo", and record it if it arrived.
- What is recorded and not marked counts twice: a payment makes the figure too low, and an income that came early makes it too high. Before answering, look at `quaestor plan due` for overdue dates and for income of the next days that is already in `quaestor movement list`, and mark them (`recurring`).
- When it does not fit, run it again with a later day and read `months` for the first day from which `left` is never below zero again: a month that fits before one that does not is no answer. Then say how long he would have to stop investing, as a fact and not as advice: the same command with `--pausing` and the code of the investing plan. `pause.needed` is how many of its `dates` he would skip, and `null` means that skipping all is not enough.
- When it fits and he wants it, propose a plan that happens once with money set aside (`recurring`).
- Name the rate and its day, and check its age, as in [What is available](#what-is-available).

## This month

```sh
quaestor plan aside --pending
```

It sets aside what is `pending` of every plan, once a month: a month that has any entry is left as it is. A hook runs it when Claude is opened in this repo, and its line says what happened. Run it yourself, with no question, before every other entry, because a conversation can stay open from one month to the next, and when he says "aparta lo de este mes". Then its `outcome`:

- `done`: tell him what was set aside for each plan, and `free`. If he had asked for an amount, ask whether he wants it on top of that.
- `already` or `nothing`: say that the month is done. If he asked to set money aside and `plan quota` shows a `pending` above 0, such as a plan chosen this month, propose it [by hand](#by-hand).
- `short`: nothing was set aside, because `free` would be `after`, below zero. Show him the plans with what each asks for, and `free`, and ask how much to set aside. What he says is written [by hand](#by-hand) and is the month's. If he wants nothing now, leave it: it is set aside by itself when there is enough.
- `no_accounts`: choose [the list](#the-list-of-accounts) and run it again.

## By hand

1. `quaestor plan quota`.
2. Dry run with what he asked for, or with the `pending` of each plan, leaving out those at 0 or `null`.

   ```sh
   quaestor plan aside --dry-run <<'JSON'
   { "entries": [{ "plan": "k3ch", "amount": "100" }, { "plan": "w5ns", "amount": "200000" }] }
   JSON
   ```

3. Show one list: each plan with its date, what it holds, what is missing and what you propose, and `free` before and after. He changes what he wants: an amount, more, less or nothing for a plan.
4. After his yes, the same write without `--dry-run`.

An amount is text in the plan's currency, with a dot before at most two decimals and no thousands separator.

## Taking out and moving

The same write. A negative amount takes out: "saca lo de la cámara" is minus all it holds. "Pasa 50 del seguro a Navidad" is one of each in the same write:

```json
{ "entries": [{ "plan": "w5ns", "amount": "-50" }, { "plan": "x9pt", "amount": "50" }] }
```

- Nothing converts: between two currencies, ask how much goes to the second plan.
- Propose to take money back from plans only when he asks.
- An entry is never edited or deleted. A mistake is corrected with the opposite one.

## The list of accounts

The accounts that what is set aside is compared with, added up as one pot. Only cash counts, and a credit card subtracts what is owed.

```sh
quaestor account list
quaestor plan pool b7rt c4rd --dry-run
```

- `plan pool` replaces the whole list: to add or remove one, give every code that stays, from the `accounts` of `plan quota`.
- Angelo chooses them. A new account is not in the list until he says so.

## When a command fails

Exit 1 means nothing was written; stderr has `error:` with a `code`.

- `refused`, from `aside`, lists every item at fault: `not_found`, `ended`, `not_aside` (not a plan he sets money aside for: `plan edit` with `--aside` first) and `not_enough_aside` (it takes out more than the plan holds). Fix them all, dry run again and show him.
- `not_found`: no such account or plan code. `archived`, from `pool`: that account cannot be in the list.
- "El apartado automático no está funcionando", on opening Claude: run `quaestor plan aside --pending` and read its error.
- `missing_rate` names the `currencies` with no rate. Ask him the COP per unit of each, show `quaestor rate set USD 3912.45 --dry-run`, set it after his yes and run again.
- Any other code, and exit 2, as in "When a command fails" of the `recurring` skill.
