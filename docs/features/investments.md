# Investments

Status: built on branch investments, awaiting release. Units widened to nine decimals on
branch units-nine-decimals (decided by Angelo on 2026-12-14), awaiting release.

## Why

Angelo's investment account is a broker: it holds cash, and with that cash he buys titles,
such as ETFs (VTI, VXUS), shares or crypto. Today Quaestor sees it as one USD balance, kept
equal to the app's total with rows that record each rise or fall in value. He wants Quaestor
to know how many of each title he holds, and each buy or sale to record the cash that paid
for it. Later he wants to know whether he gained or lost, comparing what he paid with what
the titles are worth today; that needs a price per title and is not in this feature.

## Done when

- The real investment account is rebuilt from the broker's history: every title's units
  equal the app's to the last decimal and the cash equals the app's cash, each write shown
  as a dry run and approved by Angelo.
- Claude has answered "how much VTI and VXUS do I hold" with the installed release.

## Not in this feature

Prices, what titles are worth in money, gain or loss, what was paid per title, average
cost, a history of prices, a fee inside a buy, splits, a title bought from one account and
held in another, crypto held outside a broker, any total across titles or currencies, and a
change in units with no cash, such as a reinvested dividend, a reward or a fee taken in
units: Angelo knows of none in his broker's history (2026-11-28). If the rebuild finds
one, it stops and this feature is extended before the row is recorded.

## What must never happen

- A buy or a sale counted as spending or income.
- A title held below zero units.
- A quantity rounded: units with more decimals than are kept are refused, never cut.
- An archived account holding titles.
- A row that makes the cash or the units match the app without a real cause behind it.

## The account

- An account's balance is its cash only. Titles are held beside it, in units. Rows that
  recorded a rise or fall in value are not needed any more and are not written in an
  account that holds titles. Decided by Angelo on 2026-11-28.
- Titles belong to an account: VTI held in two brokers shows in each (Claude's call).
- Any account can hold titles; nothing depends on its type, as no type has behaviour yet
  (Claude's call).
- Dividends stay income into the cash, as today. A fee is a movement of its own with its
  category (Claude's call).

## Titles

- A title is named by its symbol: `VTI`, `VXUS`, `BTC`. A symbol is 1 to 12 characters:
  uppercase letters, digits, `.` and `-`, such as `BRK.B` (Claude's call).
- An unknown title is refused. `quaestor title add <symbol>`, with `--dry-run`, creates
  one, as `tag add` does, so a misspelt `VXSU` never becomes a holding (Claude's call,
  the rule categories and tags follow). An existing symbol is `already_exists` with
  `kind: title`.

## Units

- Units are written as text, as amounts are: `"2"`, `"0.5"`, `"0.00012345"`, a dot before
  at most 9 decimals and no thousands separator, and given back as a number. Decided by
  Angelo on 2026-12-14: his broker prints units with nine decimals, such as a buy of
  0.123456789 VTI, so the eight decimals first chosen could not record its history. A tenth
  decimal is refused as `invalid_input`, never rounded or cut. TOON and JSON print a number
  below 0.000001 in exponent form: 0.000000001 units comes back as `1e-9` (Claude's call: a
  model reads it as well as a plain decimal).
- They are stored as integer billionths: 2 units is `2000000000`. Units beyond
  999999.999999999 either way are refused: it is the most that prints to the last decimal,
  15 significant digits, as money's limit is set (Claude's call). That keeps the integer
  limit it had in hundred-millionths, so the most units a write can carry falls from
  9999999.99999999 to 999999.999999999, decided by Angelo on 2026-12-14.
- Zero units are refused.

Example, invented: Broker holds 2,000.00 USD and 10 VTI. Buying 0.123456789 VTI for 299.50
USD leaves 1,700.50 USD and 10.123456789 VTI. Writing 0.0000000001 VTI is refused: ten
decimals.

## Buying and selling

- A buy is a movement in the account that pays for it, with a `title` and `units` in place
  of a category: money out, units in. A sale is the mirror: money in, units out. Decided by
  Angelo on 2026-11-28 (see Approaches); the sale is Claude's call, so units can go down.
- The amount and the units always have opposite signs; anything else is refused as
  `invalid_input` (Claude's call, so a sign typed wrong never slips in).
- A movement has exactly one of a category, a transfer or a title. A buy or a sale moves
  Angelo's money between cash and titles, so like a transfer it is never spending or
  income and `report` never counts it.
- Everything else is a movement's: date, payee, tags, note, `--dry-run`, all or nothing,
  delete, and a correction as a delete and a new record in the same write.
- An account holds of a title the sum of the units of its buys and sales. A write that
  would leave any title of any account below zero at any point, in date order and, within a
  day, in the order recorded, is refused whole as `refused`, with code `not_enough_units`
  on every item of the write, deletes included, for that account and title (Claude's
  call: a back-dated sale can push an older one below zero, and so can two sales that each
  fit alone). This covers a sale bigger than what is held and a
  delete of a buy that a later sale needed.
- Archiving an account that holds any title above zero is refused as `holds_titles`
  (exit 1), with the `account` and its `titles` and their units (Claude's call): an
  archived account holds nothing.

Example, invented: Broker, a USD account, holds 2,000.00 USD and 10 VTI.

| Write | Cash | VTI |
|---|---|---|
| Buy 2 VTI for 600.00 USD: `amount "-600.00"`, `title VTI`, `units "2"` | 1,400.00 | 12 |
| Sell 3 VTI for 960.00 USD: `amount "960.00"`, `units "-3"` | 2,360.00 | 9 |
| Sell 10 VTI | refused, `not_enough_units` | 9 |
| Buy 0.00012345 BTC for 12.00 USD | 2,348.00 | 9, and BTC 0.00012345 |

## Reading

- `quaestor holding list`, with an optional `--account <code>`: every title above zero
  units, one row per account and title, with its units (Claude's call for the name).
- `quaestor movement list` rows gain `title` and `units`, null on every other movement.
- `quaestor movement write` shows each touched account's balance before and after, as
  today, and each touched title's units before and after, so Claude can check them against
  the app.

## Changing an account's opening

- `quaestor account opening <code> --amount <amount> --date <date>`, with `--dry-run`,
  replaces the account's opening and shows the account before and after, balance included.
  A date after the account's first movement is refused, as a movement before its opening
  is. The real account needs it once (below); `account-archive.md` left an `account edit`
  out because no edit was asked for, and this one is (Claude's call for the command).

## Getting the real data ready

After Angelo merges and runs `pnpm release`, with the installed release, each write a dry
run Angelo approves:

1. Add the titles the account holds or held since its opening.
2. Delete the rows that recorded a rise or fall in the account's value.
3. Record, dated on the opening date, one buy per title with the units held on that day and
   the cash paid for them, net of earlier sales: the account's history before its opening
   in one row per title (Claude's call; a movement before the opening is refused, and what
   was paid is what a later gain or loss is measured against). A title whose earlier sales
   brought in as much as or more than was paid for it has no such row: the rebuild stops and
   goes to Angelo.
4. Record every buy and sale after the opening date from the broker's history; a sale of a
   title held at the opening needs step 3 first.
5. Change the opening amount so that the cash today equals the app's cash: the cash held on
   the opening date plus what had been paid for the titles held then. Angelo approves the
   figure as he approved the opening it replaces.
6. Check every title's units with `holding list` against the app, to the last decimal. A
   difference is investigated with Angelo, never adjusted.

## The skill

- `record-movements` learns buys and sales: Claude transcribes them from the broker's
  history (date, title, units, amount), adds a title it has not seen with its own dry run,
  and after a write compares each touched title's units with the app as it compares
  balances. It answers "how much VTI do I hold" with `holding list` (Claude's call: no new
  skill for one read).

## Changed

- The store: a `titles` table, and `title` and `units` on `movements`, each null on every
  existing row; a movement holds exactly one of a category, a transfer or a title. Its
  check changes, so `movements` is rebuilt as `architecture.md` describes. No existing row
  changes.
- The units scale, decided by Angelo on 2026-12-14: a migration multiplies every stored
  `units` that is not null by 10, because rows written before it hold hundred-millionths and
  the store now keeps billionths. No other column changes. His real store holds no movement
  with a title on 2026-12-14, so no row can fall beyond the new maximum and the migration
  has no guard for one.
- `docs/features/recording-movements.md`: a movement has a category, a transfer or a title.
- `docs/features/account-archive.md`: an account holding titles cannot be archived.
- `docs/architecture.md`: `holds_titles`, `not_enough_units`, `kind: title` on
  `not_found` and `already_exists`, and how units are written and stored.

## Tests

- As `workflow.md` sets them: CLI tests through the entry point, each named after its rule
  or example, setup through commands, every money figure in a currency other than COP.
- Units with 9 decimals, and one more refused.
- Property tests, oracle the rule itself: for any buys and sales, a title's units are the
  sum of its rows and never below zero; no buy or sale changes any `report` figure.

## Approaches

How a buy is stored, chosen by Angelo on 2026-11-28:

- **A movement with a title and units**, as Beancount writes units and their cost on one
  line: chosen. It reuses everything recording already does, and the buy sits in the
  account the cash left.
- **Each title an account of its own**, as GnuCash does: dropped. The account list fills
  with titles, and the rules of an account (an ISO currency, two decimals, archiving at 0)
  do not fit units with 9 decimals.
- **A record of trades apart**, as Ghostfolio does: dropped. The cash would come from two
  places, for more code that pays off only with fees inside a trade or splits.
- **A balance only**, as YNAB and Actual Budget do: what the account is today, which Angelo
  wants to leave.

The account's balance while there are no prices, chosen by Angelo on 2026-11-28:

- **Cash only**, titles in units beside it: chosen. The worth of the titles in money comes
  with prices.
- **The app's total**, kept with rows for each rise or fall: dropped. It mixes cash with
  market value, and a buy would not show in the balance.

Where the rebuilt history starts, agreed by Angelo on 2026-11-28: at the account's opening
date, with what was held then, not at the first buy, because the cash that reached the
account before its opening is not in Quaestor.
