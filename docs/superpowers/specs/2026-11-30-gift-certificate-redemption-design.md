# Gift certificates redeemed at booking checkout (FR-20): design

Date: 2026-11-30. Autonomous run: no approval stop; every ruling below is mine unless it says "asked".
Builds on `2026-11-27-payments-and-gift-cards-design.md` and `2026-11-27-booking-design.md`.

## Intent

A customer with a certificate pays for a booking with it, online, without writing to the owner first. The owner can trust
that a code is never worth more than was paid for it, and can still take a phone booking. Anti-goals: a database, a code
spent twice, a customer who loses value because they closed a tab, any change for a site that does not turn this on.

## Approaches considered (the ledger)

Read in Stripe's docs on 2026-11-30: customer balance transactions (object, create, update, list), billing/customer/balance,
products/create, idempotent requests, rate limits (lock timeouts), search, currencies, sessions create/expire, coupons,
metadata, restricted keys, charge object.

1. **A balance in the sale's PaymentIntent metadata.** No new permission. Rejected: a read-then-write with no atomic step, so
   only our in-memory lock stands between two bookings, and a deploy can briefly run two locks.
2. **Coupons or promotion codes.** Rejected: Stripe documents no remaining balance on a coupon (no part use), and does not
   document whether an abandoned Checkout counts as a redemption.
3. **Billing credits (credit grants).** Rejected: documented for metered subscription billing; the page could not be read.
4. **Zero-total Checkout for a fully covered booking.** Rejected: sends the visitor to Stripe to pay nothing; "confirms with
   no card payment" was asked for.
5. **A Durable Object with storage, or D1.** Rejected: a database.
6. **Chosen: one Stripe Customer per certificate, whose balance transactions are the ledger, found through a Product whose
   id is made from the code.** Balance transactions are documented as immutable (only description and metadata can change),
   each has a signed amount and the balance after it, POSTs take idempotency keys, and the Dashboard shows and adjusts the
   balance by hand. The Product is only an index: Stripe allows a custom id that "must be unique across all products", and
   a read by id is immediate. Customer Search was rejected as the index: Stripe says not to use it right after a write.

A customer balance is applied by Stripe only to that customer's invoices. The site makes no invoices and never attaches the
customer to a Checkout page, so nothing but this code and the owner moves it.

## Rulings

- **G1 Setting.** `giftCardRedemption: false` in `site.config.ts` (owner-only). Missing means false. True needs `payments` and
  `booking` (`check:config`). Off: no code field, the lookup route is 404, checkout refuses the code keys as unknown keys, a
  sale opens no account, rows keep 18 cells, the key needs no new permission, no new browser script. Release and
  confirmation of a certificate already in a session's metadata still work after it is turned off.
- **G2 Account.** Opened after a sale is paid (a fulfilment step, mark `hl_account`), and by the backfill script. Fulfilment opens only sales
  stamped `redeem: 1` at checkout while the setting was on: an older sale may have been used by hand, and Stripe can deliver its notice
  again at any time, so only the backfill opens it (found in the security review).
  Customer "Gift certificate <code>" (no email), opening credit (metadata `kind: open`), then the Product
  `hl-gift-<12 characters>` (inactive, metadata customer, face amount, currency, payment, site, mode, sold, expires). The
  Product is written last and its id is unique forever, so a code reaches exactly one account however often this runs. If the
  Product is there, its customer wins. If the payment already has `hl_account`, that customer is reused (a deleted Product
  never mints a second balance). No step trusts a duplicate-error code: after any failed create the Product is read.
- **G3 Balance.** The sum of every balance transaction (all pages), never a remembered figure. Negative for Stripe is credit;
  the code works in value (positive = money left) and converts in one place.
- **G4 What it pays.** The certificate comes off the total: first what is due now, then what is due later. `redeemSplit`
  (`src/gift-cards/redeem.ts`, import-free, used by page and Worker) decides. If the card's share would be more than 0 and
  under Stripe's minimum (0.50; GBP 0.30), the certificate pays less so that the card pays exactly the minimum.
- **G5 Never twice.** Three layers: (a) all checkouts run inside the booking lock; (b) a take is "post, then list": after
  debiting, every transaction is listed again, and if the sum is below zero this take is given back and refused (no winner is picked by place: Stripe documents no order inside one second). Whoever
  posts second always sees both, so two takes can never both stand, even with no lock. (c) every value POST has an idempotency key
  made from what it is for (`gift-hold-<booking ref>`, `gift-release-<transaction id>`), and a release first looks for an
  earlier release of the same take, because Stripe may forget keys after 24 hours. An unclear answer is a refusal.
- **G6 Part paid by card.** Inside the lock: calendar check, balance, Stripe page for the rest (metadata `gift`), take (metadata
  `kind: hold`, `ref`, `session`), list check, calendar holds. Any failure: close the page, give the value back, remove holds.
  The page's address leaves the Worker only after the take stands, so a paid page always has its take.
- **G7 Fully covered.** Inside the lock: calendar check, balance, take (`kind: hold`, `ref`, `events`), list check, calendar
  bookings. Failure: remove events, give back (a calendar write that never answered keeps the take until it is settled). Then the take is marked `state: spent` and the free booking's row and emails go.
- **G8 Giving back.** A page that expired or was closed: Stripe's expired webhook, the release route, the cron, and, as the last
  net, **settling on read**: whenever a code is looked up (page, checkout, owner tool) each open take is judged. With a
  session: expired gives it back, complete marks it spent, open leaves it. Without one and older than 15 minutes: none of its
  calendar events exist gives it back; any exists marks it spent. At most 10 open takes are settled per read.
- **G9 Refused codes.** Unknown, another site's or mode's, other currency, past its printed last day, empty, or bought with a payment that was refunded (even partly) or
  disputed. The owner settles those by hand.
- **G10 No surprise.** Checkout sends `giftCode` and `giftApplied` (minor units, what the page showed). If the Worker's own figure differs, it
  answers 409 `gift_changed` with the balance; nothing is charged. The browser's figure never decides an amount.
- **G11 Lookup.** `POST /api/booking/gift-certificate { code }`: same-origin, JSON, 1 KB, rate limited per IP, no Turnstile (a
  code is 12 characters of 30; checkout still has Turnstile). Logs never hold a code.
- **G12 Records.** Visitor email: what the certificate paid (last four characters), what the card paid, what is left. Owner email,
  calendar event, Pipeline lead: the same with the full code. Bookings tab: two more cells, S `Paid by card` and T `Paid by
  certificate` ("$249.00 (CODE)"); H `Paid` is the sum. Only bookings on a site with the setting on get 20 cells. The Gift cards tab's Used and
  Balance cells are rewritten for the code after each use, best effort (Stripe is the ledger, the Sheet the copy).
- **G13 Tracking.** `begin_checkout` and `purchase` carry the card's share only (the certificate's sale was reported when sold). A fully
  covered booking reports `lead`, as a free one does.
- **G14 Owner.** Two chat tools, `get_gift_certificate` and `use_gift_certificate` (needs the owner's words and the balance they were
  shown; if it changed, it is refused, so a repeat never takes twice; each call has its own id and undoes only its own entry). Sites without the editor, and giving value back, use the
  Stripe Dashboard (find the code under Customers, Adjust balance). docs/EDITING.md says both in plain words.
- **G15 Backfill.** `scripts/backfill-gift-certificates.mjs`: lists paid gift card PaymentIntents of this site and mode, dry run unless
  `--write`. `--write` needs `--sheet <csv of the Gift cards tab>` (a Balance cell wins; Used without Balance is skipped and
  listed) or `--assume-unused`, because the owner may have redeemed some by hand. Refunded or disputed sales are skipped.
  Safe to run again.
- **G16 Permissions.** Adds Customers write and Products write. Not documented: whether balance transactions fall under Customers;
  the test-mode walk proves it (Needs Grant).
- **G17 Unit.** A service may set `unit` ("ring") and, for an odd plural, `unitPlural`. Missing means person/people and byte-identical
  output everywhere. Page, summary, Stripe's line, emails, calendar, Sheet cell ("2 rings"), Pipeline and change list use it. Carried in metadata `unit`.

## Not built

Redeeming on anything but a booking; several codes on one booking; a give-back chat tool; reversing value automatically when the
owner cancels a booking; showing a balance to the public outside the booking step.

## Left to the builder

File layout inside `worker/gift-cards/` and `worker/payments/`, test support shape, wording (listed in the PR as copy to approve).
