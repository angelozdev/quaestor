---
name: record-movements
description: Use when Angelo sends bank screenshots or a statement, a broker's history of buys and sales, or asks to "anotar", "registrar movimientos", "poner al día la cuenta" or "cuánto tengo de VTI". Transcribes the rows, shows a dry run with each account's balance before and after, and writes through the installed quaestor CLI only after his yes.
---

# record-movements

Keep Quaestor equal to the bank and the broker. Angelo sends screenshots of his bank and broker apps, you read them, `quaestor` stores them. Talk to Angelo in Spanish. Everything you send to `quaestor` follows the formats below.

## How to call quaestor

- Always the installed `quaestor`, the release, which defaults to `prod`. Never through `pnpm`, whose script writes to the test store, and never with `--env`. A store command prints `env: prod` on stderr first; if that line says anything else, stop and tell Angelo.
- Output is TOON; read it as printed. An amount comes back as a number: `45000.5` is 45.000,50.
- Refer to accounts and categories by code (two categories can share a name) and to tags by name. Show Angelo names, never codes.
- `quaestor` is the only way in. Never open the database, write SQL or touch the data folder.

## Rules

- One question per message. Wait for the answer before the next.
- Only an account's own statement (a bank's, or a broker's history of buys and sales) creates a movement. An app's activity list (rides, deliveries, shops) only helps label a bank row: its payee, category, tags or note. A row that only an app shows is never recorded.
- A row the bank marks as pending is asked about, not decided: ask Angelo whether to record it now or wait until it posts.
- No write without a dry run Angelo has seen and approved. The write after his yes is exactly the dry run's JSON; if anything changes, dry run again.
- A difference with the bank's balance is investigated and never adjusted. No balancing row, no made-up category, no amount bent to fit.
- A correction is a delete and a record in one write. A movement is never edited in place.

## The session

1. Read what is there. Match the screenshot to an account by name and currency, and ask if unsure.

   ```sh
   quaestor account list
   quaestor movement list --account n8d3 --from 2026-11-01
   ```

   `account list` gives each active account's code, currency and balance today; `account list --all` adds the archived ones. A correction in an archived account is `account unarchive <code>`, the correction, then `account archive <code>`, each shown as a dry run Angelo approves. Start `--from` a few days before the screenshot's oldest row. `total` counts every match; if it is more than the rows listed, add `--limit <n>`. Each row's `balance` is the account's balance after that movement.

2. Transcribe every row: the date the bank shows, the payee as printed, the signed amount in the account's currency. Note the bank's balance and the day it is for.

3. Drop the overlap and what is already recorded. A row is recorded when account, date and amount match a listed movement (for a buy or sale, title and units too); match one for one, so two identical rows on screen and one recorded leave one to record. Tell Angelo in one line what you dropped.

4. Propose each row's category and tags from how its payee was categorised before, and the plan date it pays, if any ([Plans](#plans)).

   ```sh
   quaestor movement list --payee sunrise
   quaestor category list
   quaestor tag list
   ```

   `--payee` ignores case and accents. Reuse the category and tags of the payee's latest movements. A category or tag that is not listed is refused, and so is an archived category.

5. Ask only what you cannot infer, one question per message, with your best guess in it.

6. Dry run: the JSON goes on stdin, every amount is text. A plain record names only `movements`.

   ```sh
   quaestor movement write --dry-run <<'JSON'
   {
     "movements": [
       {
         "account": "n8d3",
         "date": "2026-11-20",
         "payee": "Sunrise Bakery",
         "amount": "-15000",
         "currency": "COP",
         "category": "r3sb",
         "tags": ["who:alex"],
         "note": "breakfast"
       }
     ]
   }
   JSON
   ```

   `delete`, `movements`, `transfers`, `tags` and `note` may be left out, but a write names at least one change. `movement list` prints `tags` as one space-joined text (`trip:lima-2026 who:alex`), while stdin wants a list (`["trip:lima-2026", "who:alex"]`): split it. Add `delete` only to correct a movement already recorded: it holds the old code, and the corrected record goes in `movements` of the same write.

   ```json
   {
     "delete": ["h4vw"],
     "movements": [
       { "account": "n8d3", "date": "2026-11-20", "payee": "Sunrise Bakery", "amount": "-12000", "currency": "COP", "category": "r3sb" }
     ]
   }
   ```

   The output lists `deleted`, `recorded` and `balances[]` with `account`, `currency`, `before` and `after`. A dry run's codes are not the write's: codes are drawn again on the real write, so never carry a `recorded[].id` from a dry run into a later step.

7. Compare before asking for the yes. For every touched account, set `balances[].after` beside the bank's or broker's balance, to the cent. `after` counts every movement the account has, whatever its date: if some are newer than the bank's balance, take them out of `after` first (`quaestor movement list --account n8d3 --from <next day>`).
   - Equal: show Angelo each movement (date, payee, amount, category, or title and units, tags, and the plan and date it pays), each deletion, and each account's balance before and after next to the bank's or broker's, and ask for the yes.
   - Different: do not ask for the yes. Recheck your transcription first: a row missed or dropped wrongly, a wrong sign, a thousands dot read as a decimal, a pending row. Fix it and dry run again.
   - Still different: the cause is unknown, so there is no yes yet. Do not conclude that the gap predates this write: only a balance the bank itself showed for an earlier point, such as a running-balance column or an earlier statement, can show that, and the bank's balance minus these rows is not one. Investigate with Angelo what is missing, one question per message: a fee, interest, a refund, a movement no screenshot shows. Once found, record it as a real movement with its category (bank interest, a refund, a fee) in the same write, and dry run again. Never add a balancing row and never write with a known difference.

8. After the yes, run the same `quaestor movement write` without `--dry-run`, with the same JSON. The codes in its output are the real ones, and every later step (a mark, a correction, a deletion) uses them. Then mark the plan dates ([Plans](#plans)).

9. Compare the final balance with the bank's.

   ```sh
   quaestor account list
   quaestor movement list --account n8d3 --to 2026-11-20 --limit 1
   ```

   The first gives the balance today; the second gives the `balance` after the last movement on or before the bank's day. A difference is investigated with Angelo; once its cause is found it is recorded as a real movement with its category, never adjusted.

10. After every recording, also when no date was marked, run `quaestor plan due` and compare the calendar ([Plans](#plans)).

## Plans

A plan is a charge, an occasion or an income that repeats or happens once. A movement can pay one or more of its dates; the `recurring` skill has the rules of plans.

```sh
quaestor plan list
quaestor plan due
quaestor plan due --from 2026-09-01 --to 2027-01-31
```

- Match rows to dates by the plan's name, `note`, amount and direction. `plan due` has every overdue date; a range around the rows' dates also has occasions that passed and dates paid early. Ask when unsure.
- A shop's name does not say what a present was for. Once per session, when there are new purchases and `plan quota` shows an `aside` above 0 for an occasion or a plan that happens once (`kind` and `every` of `plan list`), ask before the review of step 7, in one message naming those plans, never row by row: "¿Alguna de estas compras fue para Navidad o la cámara?".
- The review of step 7 shows the plan and date of each movement, and says when that date is already done. One yes covers the movements and their marks.
- After his yes, write the movements first. Then run `plan mark --dry-run` with the real codes and compare it with what he approved: same plans, dates and movements. His one yes covers a mark that matches: this is the dry run he approved, so write it without `--dry-run` and without asking again. A mark that differs or is refused goes back to him; the movements stay saved.

  ```sh
  quaestor plan mark --dry-run <<'JSON'
  { "settle": [{ "plan": "r7kd", "due": "2027-01-05", "movement": "k4tr" }] }
  JSON
  ```

- Tell what each mark took from what was set aside, its `asides`, as in "What a mark takes" of the `recurring` skill, also the "¿era todo?" of a plan that happens once.
- Before a write with `delete`, note the `aside` of each plan in `quaestor plan quota`. A deleted payment gives back what it took, and the new one can take what was set aside for the next date: if a plan holds less after the mark than it did, beyond what the amount changed, propose to put it back with `setting-aside`.
- Before a write with `delete`, find in `payments` of a wide `plan due` range (a year each side) the dates that hold a deleted code, both halves of a transfer included. Those dates open again: after the write, connect them to the new codes in the same mark, shown in the same review.
- Read what came twice and each `unusual` amount in the output of `plan mark`: its `dates`, and its `payments`, which list every movement of those dates, earlier ones included. For a fixed unusual one, ask whether it has a new value. A date already done is seen with a `plan due --from … --to …` range around the recorded rows.
- `plan due` alone answers what he still has to pay or see: after every recording, tell him what you do not see ("no lo veo", never "no lo pagaste"), automatic charges and income included.
- Then compare the calendar with `plan list --all`, as in "Comparing with the calendar" of the `recurring` skill.
- When any plan of `plan list` has `aside`, run `quaestor plan quota` after every recording: ordinary spending can leave more set aside than there is. Tell him only a negative `free`. For an occasion whose day has gone by, look also for a payment still to take out ("What a mark takes" of the `recurring` skill).

## Amounts

- Write the amount as the bank shows it, with a dot before at most two decimals and no thousands separator. Positive is money in, negative is money out, and zero is refused.

  | The bank shows | Write |
  | --- | --- |
  | COP $45.000,50 | `"45000.50"` |
  | COP -$15.000 | `"-15000"` |
  | USD $10,85 | `"10.85"` |
  | KRW ₩15.000 | `"15000"` |

- On a COP or KRW screen the dot separates thousands. `"-15.000"` is refused for its three decimals, but `"-15.00"` passes silently as 15 pesos; only the balance comparison catches it.
- On a credit account the bank shows what is owed as a positive number, and the balance is minus that: owing 1.000.000 is `-1000000`. A purchase is negative and a payment into the card is positive.
- A movement is always in its account's currency, and `currency` must match it. A purchase in another currency is what the account was charged: 500 MXN paid from a USD account that was charged 28.00 is `"-28.00"` in `USD`. Put the original amount in `note` when Angelo wants it.
- Nothing converts between currencies and nothing adds two currencies together.

## Transfers

Paying a card, moving money to savings and lending are transfers: two halves, each in its own account, currency, date and payee, with no category. `from` is negative and `to` is positive.

```json
{
  "transfers": [
    {
      "from": { "account": "w2k9", "date": "2026-11-21", "payee": "To Bank", "amount": "-100", "currency": "USD" },
      "to": { "account": "n8d3", "date": "2026-11-21", "payee": "From Wallet", "amount": "400000", "currency": "COP" }
    }
  ]
}
```

- Both halves go in one write. If only one half is on a statement in hand, ask Angelo for the other account's statement, or whether the other half has posted.
- Across currencies, `quaestor` compares nothing. Check the rate the two amounts imply (400000 / 100 = 4.000 COP per USD) against the statements.
- Deleting one half deletes both. To correct a transfer, delete it and record both halves again, in one write.

## Buys and sales

A broker account holds cash and titles (VTI, VXUS, BTC). Its balance is the cash only; each title is counted in units beside it.

- The source is the broker's history: date, title, units and the amount that left or entered the cash. A price screen (what a title is worth today, the account's total, a gain or loss) records nothing.
- One movement per buy or sale, with `title` and `units` and no category. Units are text, a dot before at most 9 decimals, no thousands separator. A buy is money out and units in; a sale is money in and units out, so the amount and the units always have opposite signs. Neither is spending or income: `report` never counts them.

  ```json
  {
    "movements": [
      { "account": "k7f2", "date": "2026-11-20", "payee": "Broker", "amount": "-600.00", "currency": "USD", "title": "VTI", "units": "2" },
      { "account": "k7f2", "date": "2026-11-22", "payee": "Broker", "amount": "320.00", "currency": "USD", "title": "VTI", "units": "-1" }
    ]
  }
  ```

- A symbol (uppercase letters, digits, `.` and `-`, up to 12) that is not in the store is added first, with its own dry run and Angelo's yes, before the movement write. Write it as the broker prints it. There is no title list: if unsure it exists, the dry run answers `already_exists` and the existing title is used.

  ```sh
  quaestor title add VTI --dry-run
  ```

- The dry run adds `holdings[]` with `account`, `title`, `before` and `after` for every touched title. Compare each `after` with the units the broker's app shows, to the last decimal, as balances are in step 7, and the cash with the app's cash. `after` counts every movement of that title, whatever its date: take newer ones out first.
- A difference is investigated with Angelo, one question per message, and never adjusted: no row, no changed units to make the cash or the units match. Recheck the transcription first: a sign, a decimal, a trade missed.
- After the real write, compare again. A title sold back to zero is missing from `holding list`: read a missing row as 0 units.

  ```sh
  quaestor holding list --account k7f2
  quaestor account list
  ```

- No row records a rise or fall in value in an account that holds titles. A dividend is income into the cash with its category, a fee is a movement of its own with its category, and cash Angelo sends to the broker is a transfer.
- A change in units with no cash (a reinvested dividend, a reward, a fee taken in units) is not recorded and not worked around: stop the session and tell Angelo what the history shows.
- `not_enough_units` means a sale is bigger than what the account holds then, or a delete takes a buy that a later sale needed. Do not lower the units: ask Angelo what is missing, such as an earlier buy the history in hand does not show.
- A buy corrected on a day that also has sales of its title: delete those sales too, and record the buy first and then the sales, in the same write. The order in `movements` is the order within the day.
- "Cuánto tengo de VTI" is answered with `quaestor holding list`, with `--account <code>` for one account: a row per account and title above zero, with its units. Answer in units and name the account. Quaestor has no prices, so never give a value in money.

## Something does not exist yet

An unknown category or tag is never invented to make a write pass. Creating one is its own write, with its own dry run and Angelo's yes, before the movement write.

```sh
quaestor tag add trip:lima-2026 --dry-run
quaestor group list
quaestor category add Bakery --emoji 🥐 --group 1aae --dry-run
quaestor account add Savings --emoji 🏦 --type savings --currency COP --opening 500000 --opening-date 2026-11-01 --dry-run
```

After the yes, run the same command without `--dry-run`. The dry run's code for a new account or category is not the real one: use the code the real command prints in the movement write. A category is an emoji, an English name and the code of its group from `group list` (Bakery goes in 🍽️ Food & Dining). A tag is lowercase letters, digits, colons and dashes. An account's opening balance is what the bank showed the day before the first row you will record; ask Angelo for it.

After creating an account, ask whether it goes into the list that what is set aside is compared with (`setting-aside`).

## When a command fails

- Exit 1, with stdout empty: nothing was written. stderr has `error:` with a `code`.
  - `refused` and `invalid_input` list every item at fault, such as `movements[2]` or `transfers[0].from`. Fix every listed item, dry run again, and show Angelo the new dry run.
  - `invalid_json` carries one parser message and no list of items: the JSON on stdin does not parse. Fix it, dry run again, and show Angelo the new dry run.
  - `already_exists` means the account, category or tag name is taken: use the existing one, and read its code from the matching `list`. For an account, use `account list --all`: if it is archived, `account unarchive` it first, as a dry run Angelo approves. A title (`kind: title`) has no list: the symbol in the error is the one to use.
  - The usage codes (`unknown_option`, `unknown_command`, `option_missing_argument`, `missing_command`) mean the command line is wrong: read the message, fix it and run again.
- A command that fails before opening a store (`invalid_input`, `invalid_json`, the usage codes) prints no `env:` line. No `env:` line means no store was opened, not that the wrong store was.
- `missing_rate`, from `plan quota`: as in "When a command fails" of the `setting-aside` skill.
- Exit 2: stop and tell Angelo what stderr said. Do not retry or work around it.

## Not part of a session

`quaestor backup` copies the store to its backups folder; run it only when Angelo asks.
