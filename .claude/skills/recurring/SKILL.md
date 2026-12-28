---
name: recurring
description: Use when Angelo asks what he has to pay or what is coming, says he paid something that repeats, or wants to add, change or end a repeating charge, birthday or present, or income, such as "qué tengo que pagar", "qué viene este mes", "ya pagué el arriendo" or "agrega un pago que se repite". Creates, changes, ends and marks plans through the installed quaestor CLI only after his yes, and keeps their Google Calendar reminders.
---

# recurring

A plan is a charge, an occasion (a birthday, a Christmas present) or an income that repeats. `quaestor` keeps the plans and computes their dates; you write their reminders in Angelo's Google Calendar, which `quaestor` knows nothing of. Talk to Angelo in Spanish.

## How to call quaestor

- Always the installed `quaestor`, the release, which defaults to `prod`. Never through `pnpm`, and never with `--env`. A store command prints `env: prod` on stderr first; if that line says anything else, stop and tell Angelo.
- Output is TOON; read it as printed. An amount comes back as a number: `45000.5` is 45.000,50.
- Refer to plans and movements by code. Show Angelo names, never codes.
- `quaestor` is the only way in. Never open the database, write SQL or touch the data folder.

## Rules

- One question per message. Wait for the answer before the next.
- No write without a dry run Angelo has seen and approved. The write after his yes is exactly the dry run's command (and JSON) without `--dry-run`.
- An expected amount changes only with his yes.
- Never add amounts of different plans into a total: nothing in `quaestor` does.

## What is coming

```sh
quaestor plan due
quaestor plan due --from 2027-01-01 --to 2027-01-31
quaestor plan list
```

- `plan due` alone gives every overdue date and the next 30 days, so it answers what he still has to pay or see ("qué tengo que pagar"); a past date once marked is not there. A range gives every date in it: "qué viene este mes". `plan list` gives each plan with its next date; `--all` adds the ended ones.
- `overdue` means only that no recorded movement is connected: say "no lo veo", never "no lo pagaste". An overdue income has not been seen arriving.
- `passed` is an occasion whose date went by: it is not overdue, do not chase it.
- `payments` has the real movements of each date. Another currency is shown as it is, never converted. What a past date already had is read with a range around it.
- `unusual: true`, read in a range or in the output of `plan mark`: a fixed amount came different, or one that varies came more than 25% above or below. Tell him, and for a fixed one ask whether it has a new value.

## Creating a plan

```sh
quaestor plan add Rent --kind charge --amount 500 --currency USD --every 1 --next 2027-01-05 --notice 3 --note "shows as ACME HOMES" --dry-run
quaestor plan add "Christmas: Lucía" --kind occasion --amount 60 --currency USD --every 12 --next 2027-12-20 --notice 28 --varies --dry-run
quaestor plan add Salary --kind income --amount 3000 --currency USD --every 1 --next 2027-01-31 --month-end --dry-run
```

- `--every` is in months, 1 to 120: 1 monthly, 3 quarterly, 12 yearly.
- `--notice` is the days of warning, 0 to 28, only for a charge or an occasion paid by hand. Propose one and say why.
- `--automatic` is a charge a card pays by itself. `--varies` is an amount that changes from one date to the next. `--note` is how the bank names it.
- `--month-end` means the last day of every month. When `--next` is the last day of its month, ask which he means: the last day, or that day number.
- A present is one plan per person, such as "Christmas: Lucía", or one plan for everybody if Angelo prefers it.

## Changing and ending

```sh
quaestor plan edit r7kd --amount 520 --dry-run
quaestor plan edit r7kd --name "Rent: new flat" --dry-run
quaestor plan edit g2mw --manual --notice 2 --dry-run
quaestor plan end r7kd --dry-run
```

- `edit` renames with `--name <new name>` and takes the other flags of `add` but the kind and the currency; `--fixed` and `--manual` undo `--varies` and `--automatic`. Show `before` and `after`.
- A new `--next` sets the day too: give `--month-end` with it to stay on the last day.
- `end` is final. Show the overdue dates it lists in `dropped` before he says yes.

## Marking, skipping, reopening

A date is done only when a recorded movement is connected to it. "Ya pagué el arriendo": find the date with `plan due` and the movement with `quaestor movement list --payee <text>`. If the movement is not recorded, record it first with `record-movements`; there is no "paid" without it.

```sh
quaestor plan mark --dry-run <<'JSON'
{
  "settle": [{ "plan": "r7kd", "due": "2027-01-05", "movement": "k4tr" }],
  "skip": [{ "plan": "g2mw", "due": "2027-01-10" }],
  "reopen": [{ "plan": "x9pt", "due": "2027-01-20" }]
}
JSON
```

- Give any of `settle`, `skip` and `reopen`, any number of each, all or nothing. Reopens are applied first.
- A date takes several movements, and one movement can pay several dates. A date ahead can be marked.
- The output's `payments` lists every movement of the marked dates, earlier ones included: two on one date may mean it was paid twice. Each `unusual` is in its `dates`.
- `skip` is "this time it does not apply". `reopen` removes the mark, never the movement.
- A marked date of a charge or an income whose movement was deleted is open again and stays, even after `end` or a new day: `plan due --overdue` shows it once past, `end` does not list it in `dropped`, and it blocks a new `--next` or `--every`. A payment recorded again is settled with the new code. If the date no longer applies, `reopen` removes it when the schedule no longer has it (an ended plan too), and `skip` closes it.

## Calendar

Each charge and occasion that is not automatic has one repeating event. Income and automatic charges have none. Marking or skipping a date never changes it: it rings even when paid early. Use the Google Calendar connector (`mcp__claude_ai_Google_Calendar__*`). If it is missing or a call fails, say so plainly: the plan is saved, its event is not.

Show the plan's dry run and its event change together (title, first date, repeat, reminders): one yes covers both. Then write the plan, and then the event, with the code the real command printed: a dry run's code is not the real one.

`create_event`:

- `summary`: the plan's name, with no amount. `description`: `quaestor:<code>`.
- `startTime` and `endTime`: `next` at 08:00 and 08:15, as `2027-01-05T08:00:00`, with no offset, no `Z` and no `timeZone`.
- `recurrenceData`: a list with one rule, `RRULE:FREQ=MONTHLY;INTERVAL=<every>;BYMONTHDAY=<day>` for a `day` of 1 to 28. A calendar skips a month without the day and `quaestor` does not, so the end of the rule is:

  | `day` | End of the rule |
  | --- | --- |
  | 29 | `BYMONTHDAY=28,29;BYSETPOS=-1` |
  | 30 | `BYMONTHDAY=28,29,30;BYSETPOS=-1` |
  | 31 | `BYMONTHDAY=-1` |

- `availability`: `AVAILABILITY_FREE`. `notificationLevel`: `NONE`.
- `overrideReminders`: `{ "method": "popup", "minutes": <notice × 1440> }` and the same with `0` minutes. With a notice of 0, only the second.

What a plan change does to its event:

| Change | Event |
| --- | --- |
| Name or notice | `update_event` |
| Next date, month-end or frequency | `create_event` of the new one, then `delete_event` of the old one, in that order |
| End, or `--automatic` | `delete_event` |
| `--manual` | `create_event` |

`update_event` cannot change the repeat rule. Before `update_event` or `delete_event`, find the series with the search of [Comparing with the calendar](#comparing-with-the-calendar), and do it before writing the plan: its old `next` and `every` give the right window. For a new date or frequency, keep the old series id before `create_event`, because afterwards both series hold the same code. `eventId` is the series id: a listed occurrence's id is the series id, `_`, and its date and time, so drop that suffix. Both writes take `notificationLevel: NONE` where they accept it.

## Comparing with the calendar

After every change to a plan, and every time movements are recorded:

1. `quaestor plan list --all`.
2. For each plan, one `list_events` with `fullText: "quaestor:<code>"`, `startTime` today at 00:00, and `endTime` one month after the later of its `next` and today plus its `every` months (always give both: the default is 7 days), `pageSize: 250`, following every `pageToken`.
3. A charge or occasion that is not automatic and has not ended has exactly one series, with the plan's name as title, its notice as a reminder, and, when `next` is today or later, an occurrence on `next`. After a plan moved, `next` can be a date left from a deleted movement that the schedule no longer has. It has no event, and that is right: compare the series with the plan's `day` and `every`, and start a new one on the first open date the schedule does have.
4. An ended or automatic plan and an income have none.

Tell Angelo what is missing or out of date, and fix it only after his yes.

## When a command fails

Exit 1 means nothing was written; stderr has `error:` with a `code`.

- `already_exists` with `kind: plan`: a plan that has not ended has that name. `not_found`: no such code; read `plan list`.
- `ended`: the plan has ended and takes no change. Offer a new one.
- `overdue_dates`: the next date or frequency cannot change while the listed `dates` are overdue. Ask him first whether he paid them. A paid one is recorded with `record-movements` and marked; skip one only when that date does not apply. One that stays from a deleted movement can be reopened instead ([Marking](#marking-skipping-reopening)).
- `marked_dates`: the new next date must be after `last`, the latest one marked.
- `invalid_plan`: the change breaks a rule of the plan, such as a charge paid by hand with no notice; the message says which.
- `refused`, from `mark`, lists every item at fault: `not_found`, `wrong_direction` (charges and occasions take money out, income takes money in), `not_due` (the plan has no date that day), `already_marked` (that movement is already on the date, or the date to skip is done or skipped), `skipped` (reopen it first), `not_marked` (nothing to reopen). Fix them all, dry run again and show him.
- `invalid_input` lists every problem as `<field>: <what is wrong>`. Fix the call and run again.
- `invalid_json`: the JSON on stdin does not parse. It carries one parser message and no list of items: fix the JSON and dry run again.
- The usage codes (`unknown_option`, `unknown_command`, `option_missing_argument`, `missing_command`) mean the command line is wrong: read the message, fix it and run again.
- Exit 2: stop and tell Angelo what stderr said. Do not retry or work around it.
