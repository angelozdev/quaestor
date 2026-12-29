# What he can afford

Status: approved by Angelo on 2026-12-29, being built.

## Why

Angelo wants to ask Claude "¿me alcanza para un viaje en julio?" and get an answer that counts what will
come in and go out until then. `plan available` answers for something bought now. For something ahead it
says too little, because the months in between bring money and spend it.

## Done when

- Last year's payments of his plans are connected to them, and investing is a plan.
- Claude has answered the question with the installed release, against the real data, with the figure
  checked in cents.

## Not in this feature

A budget by category; how much he can spend per day; a loan or a purchase in instalments; what his
investments will be worth; a rate that changes over time; prices that go up; comparing two purchases;
and a yes or no printed by `quaestor`: it prints the figures, and Claude says what they mean.

## What must never happen

- An estimate given as a fact.
- An answer that hides that it counts no large purchase without a plan.
- A payment subtracted twice: as a plan and as everyday spending.
- Money he invests every month shown as free for something else, and nobody saying so.
- An income that was due and has not been seen counted as money.
- Purchases left out of his everyday spending, and nobody saying which.
- Any write by the command: it only reads.

## The figure

What will be available on a day is what `plan available` will say that day, if every plan happens as
expected and he keeps spending as he does. Decided by Angelo on 2026-12-29: it counts what will come in
until then, and not only what he has today.

It is what he has in the `plan pool` accounts today,

- plus each income of his plans due from today to that day. Bonuses count as any other, because they are
  fixed and expected. Decided by Angelo on 2026-12-29. What does not come every month is also given apart,
  as `notMonthly`, so that Claude can say how much of the answer depends on it;
- less the payments of his plans still open up to the last day of that day's month, as in
  `available-this-month.md`, overdue ones included. Investing is one of them, so the answer is for living
  as he lives now. Decided by Angelo on 2026-12-29;
- less his everyday spending for each day after today up to that day;
- less what will be set aside that day for later dates, if each month sets aside its quota on its first day.

And then:

- A large purchase that is not a plan is not in the figure, because nobody knows it yet: it assumes none until
  that day. `everyday.leftOut` gives what those of the last 12 months add up to, in COP, so that Claude can say
  how much that can be (Claude's call).
- With a price, `left` is what is available less the price. Below zero, it is what is missing.
- An income that is overdue is not counted. It is listed in `unseen` (Claude's call).
- An account out of the list, such as an emergency fund, is not touched.
- Everything is converted to COP with the rate the reports use, shown with its day. A currency with no rate
  is refused as `missing_rate`.
- With no account chosen, `accounts` is empty and every figure that needs it is `null`.

## Everyday spending

What he spends in a normal month outside his plans: groceries, restaurants, taxis, clothes.

- It comes from the last 12 months, or from the first recorded purchase when there is less. Decided by
  Angelo on 2026-12-29, over an amount he would have to keep up to date.
- It counts what the reports count as spending. Transfers and investments are not in it.
- A purchase connected to a plan is not in it, because the plan already counts it. That is why the payments
  of the last year are connected first (see [Before the first answer](#before-the-first-answer)).
- Purchases far above his usual ones are left out, such as a computer or the flights of a trip, because
  an average with them says nothing of a normal month. Decided by Angelo on 2026-12-29. They are listed in
  `leftOut`, so that he can say one is wrong.

How a purchase is found to be far above, by the usual rule for outliers (Tukey's):

- The purchases are put in order of amount, on a logarithmic scale, because most are small and a few are
  many times larger. The limit is the third quartile plus one and a half times the distance between the
  first and the third.
- A purchase above the limit is left out, and so is a refund of that size.
- One that repeats stays, however large: with others of the same category, within 25% of its amount, in at
  least half of the months, and never fewer than two. It is probably a payment that has no plan yet.
- What stays is added up, divided by the days of the period and given per month of 365 / 12 days.

The method is a piece of its own that can be replaced (strategy). It takes the purchases and the period and
returns the amount per month and what it left out. Everything else knows only those two. Decided by Angelo on
2026-12-29, in case a better one is found. There is one method and no option to choose it.

## Command

`quaestor plan ahead <day>`, with `--price` and `--currency` together, and `--pausing <plan>` with a price.

- The day is from today to 24 months ahead, or it is refused as `invalid_input` (Claude's call).
- Without a price it says what will be available that day. That is also how to ask about something that is
  already a plan, because its payment is already subtracted.
- `months` gives the same figure at the end of each month before that day, and on the day itself, so that
  Claude can say from when it fits.
- `payments` and `income` give one row per plan: how many dates and what they add up to, in the plan's
  currency.

Invented, encoded with the real TOON encoder. He wants a trip of 800.00 USD at the end of March:

```
$ quaestor plan ahead 2027-03-31 --price 800 --currency USD
today: 2027-01-08
day: 2027-03-31
everyday:
  from: 2026-01-09
  to: 2027-01-08
  monthly: 730000
  leftOut: 3600000
leftOut[1]{movement,date,payee,amount,currency}:
  c5ch,2026-06-08,Camera shop,900,USD
payments[2]{plan,name,dates,total,currency}:
  v1nv,Investing,3,300,USD
  r7kd,Rent,3,1800000,COP
income[2]{plan,name,every,dates,total,currency}:
  b2qx,Bonus,3,1,1000000,COP
  s9bn,Salary,1,3,1500,USD
unseen: []
accounts[2]{account,name,currency,balance}:
  b7rt,Bank,COP,900000
  d2xm,Dollars,USD,250
rates[1]{currency,rate,updated}:
  USD,4000,2027-01-04
months[3]{day,available,left}:
  2027-01-31,2273000,-927000
  2027-02-28,2526000,-674000
  2027-03-31,3707000,507000
totals:
  currency: COP
  accounts: 1900000
  income: 7000000
  payments: 3000000
  everyday: 1968000
  aside: 225000
  available: 3707000
  price: 3200000
  left: 507000
  notMonthly: 1000000
```

The trip fits and 507,000 are left, but only with the bonus of 1,000,000: without it, 493,000 are missing.
The car's tax of 300,000 is due on 28 April, so by the end of March three of its four months are set aside.
Everyday spending is 24,000 a day for 82 days.

`--pausing` names a plan he could stop for a while, such as investing, and says how many of its dates he
would have to skip to pay the price. With a trip of 1,200.00 USD, 1,093,000 are missing, and the same output
also has:

```
pause:
  plan: v1nv
  name: Investing
  dates: 3
  needed: 3
  left: 107000
```

- `dates` is how many there are until that day, `needed` how many have to be skipped, and `left` what is
  left then. When skipping all of them is not enough, `needed` is `null` and `left` is still below zero.
- A plan he sets money aside for, an income or one that happens once is refused as `invalid_plan`, and an ended
  one as `ended` (Claude's call).

## Before the first answer

Done once with commands that already exist, each write after a dry run Angelo approves:

- Each charge that repeats and has no money set aside gets its first date moved back to its first payment of
  the last 12 months, and its past dates are connected to the movements that paid them. A date with no
  payment is skipped.
- Plans with money set aside are not touched: connecting a past payment to one would lower what it holds
  today. Their large payments are left out as far above the usual, and the small ones stay in everyday
  spending until the year goes by, so the figure is a little low and never high (Claude's call).
- Investing becomes a charge that repeats every month, paid by the transfer to the broker. `plan available`
  then subtracts it until it is done, and it has its reminder on the phone. Decided by Angelo on 2026-12-29.

## The skill

- `setting-aside` answers "¿me alcanza para...?" and "¿cómo voy a estar en junio?" with `plan ahead`, after
  `plan aside --pending`. For something bought today it uses `plan available`.
- It asks for the price and the day when he did not say them, one at a time.
- Claude gives the answer first, always as an estimate: it fits or not, what is left or missing, and how much
  of it depends on income that does not come every month. Then the everyday spending it used and what was left
  out of it.
- Claude always says that the answer counts no large purchase without a plan, and what those of the last year
  added up to. It asks whether he has one in mind, and proposes to note it as a plan that happens once, which
  the figure then subtracts (Claude's call).
- When less is left than one month of everyday spending, Claude says that it is tight (Claude's call).
- When it does not fit, Claude looks for the first month from which it does and never stops fitting, and says how many months he would
  have to stop investing, as a fact and not as advice (Claude's call).
- When it fits and he wants it, Claude proposes a plan that happens once with money set aside.
- The rate follows the rule of `plan available`: older than 7 days, Claude looks up the official one.

## Tests

- As `workflow.md` sets them.
- Property test, oracle another command: with no everyday spending, when every plan happens as expected and
  each month sets itself aside, `plan available` on that day gives what `plan ahead` said before.

## Approaches

What counts, chosen by Angelo on 2026-12-29:

- **What he will have by then**: chosen.
- **What he has today**: dropped. For next year it nearly always says no.

How everyday spending is known, chosen by Angelo on 2026-12-29 after trying each on his own year:

- **The average without purchases far above the usual**: chosen. It came closest to taking out the big
  purchases by hand, and leaving out any one month changed it little.
- **The average of everything**: dropped. A few big purchases raise it far above a normal month.
- **The median month**: dropped. A month with a trip still counts whole.
- **An amount he says**: dropped. He would have to keep it up to date.

How a payment is not counted twice:

- **Connecting last year's payments to their plans**: chosen by Angelo on 2026-12-29. It is exact, also for a plan created later,
  and what is recorded from now on is already connected.
- **Subtracting the amount of each plan from the average**: dropped. A new payment, such as a loan, would
  lower everyday spending by the same amount and seem to cost nothing.
- **A new kind of plan for transfers**: dropped. It was only needed to go with the subtraction above, and it
  would change the database.

How it is built (Claude's call):

- **A command of its own**: chosen.
- **A date on `plan available`**: dropped. That one counts only money that has arrived, and says so.
- **Claude adds it up**: dropped. `quaestor` computes every figure.

Other systems were read on 2026-12-28, in search excerpts only. PocketSmith and Monarch project from today's
balance with the planned income and payments, as here. Simplifi leaves everyday spending out, which makes its
projection look too high.
