# Club, annual, and tournament-day pricing

Branch: `feat-club-annual-and-tournament-allowance`

## In scope

Prepaid plans, no auto-renew. Players are not billed. Discount codes still apply. The operator can change every published peso amount.

| Plan            | Price   | What it opens                                                               |
| --------------- | ------- | --------------------------------------------------------------------------- |
| Open play month | ₱699    | Open play and booking for 1 month                                           |
| Open play year  | ₱6,990  | Open play and booking for 12 months                                         |
| Tournament day  | ₱1,799  | One picked tournament date                                                  |
| Club month      | ₱4,500  | Open play, booking, and 9 tournament days in each paid month                |
| Club year       | ₱45,000 | The club plan for 12 months, with 9 tournament days in each of those months |

- The 7-day trial still opens open play only.
- A host on open play, or with no plan, can still buy tournament days.
- Paying early adds the bought duration onto the current paid end.
- Buying the club plan while open play is still paid upgrades immediately and adds the club duration onto that end.
- Buying open play while the club plan is still paid is refused.
- Included tournament days are claimed with no extra charge. Dates already owned are not sold or claimed again.
- Extra tournament days after the 9 in a paid month use the ₱1,799 day rate.
- A claimed or bought date still has to fall on or before the last local date of the paid club period when it comes from the club allowance.
- Annual club allowance is 9 days in each month slice, not 108 days in the first month.
- Existing paid `club` rows stay on the open play plan and keep their remaining time.
- Legacy payment kind `club` remains the open play month.

## Must not change

- Trial length, morning grace, tournament date cap, and the rule that a day that was not picked stays locked.
- PayMongo minimum, GCash receipt review, and allowlist comps.
- Players and public scoreboards stay ungated.

## Acceptance

- Defaults and checkout copy use ₱699, ₱6,990, ₱1,799, ₱4,500, and ₱45,000.
- An annual payment extends `club_period_end` by 12 months.
- A club plan can claim up to 9 tournament dates in the current paid month slice.
- A 10th date in that slice is refused until the host buys a day.
- Landing, host plans, admin catalog, sales labels, and receipts name the plan that was bought.

## Revision: club month ₱4,999

Club month is ₱4,999. Club year stays ₱45,000. Open play, tournament day, the 9-day allowance, and every other rule above stay the same.

### Acceptance

- Defaults and checkout copy use ₱4,999 for the club month and ₱45,000 for the club year.
- Three tournament days at ₱1,799 still cost more than one club month.
