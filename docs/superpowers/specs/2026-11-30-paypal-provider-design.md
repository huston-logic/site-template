# PayPal as a second payment provider (FR-23): design

Date: 2026-11-30. The direction and ground rules are Grant's (Nov 30); the rulings P1 to P14 are Claude's, each with its reason.
Builds on the payments, booking and gift certificate redemption designs beside this file.

## Intent

A site can take payment through the client's own PayPal account: the buyer pays on PayPal's page, the Worker captures the money
when they come back, and the client's Google Sheet is the only database. Stripe sites do not change.

## What PayPal's docs say (read 2026-11-30)

| Claim | Page |
|---|---|
| Live `https://api-m.paypal.com`, sandbox `https://api-m.sandbox.paypal.com` | developer.paypal.com/api/rest/requests/ |
| Token: `POST /v1/oauth2/token`, Basic client id and secret, `grant_type=client_credentials`, `expires_in` in seconds | developer.paypal.com/api/rest/authentication/ |
| Live and sandbox credentials are separate; live needs a verified Premier or Business account | developer.paypal.com/api/rest/production/ |
| Create order: `experience_context` (`return_url`, `cancel_url`, `user_action: PAY_NOW`, `shipping_preference: NO_SHIPPING`, `landing_page`, `payment_method_preference`); the buyer goes to the `payer-action` link | developer.paypal.com/api/orders/v2/orders-create and orders-capture |
| `IMMEDIATE_PAYMENT_REQUIRED` accepts only payment that never ends up pending | developer.paypal.com/api/orders/v2/orders-capture |
| An order can be captured for 3 hours after it is made; PayPal can extend it to 72 hours | developer.paypal.com/whats-an-order.md |
| An approved order not captured in time (3 hours by default) is cancelled and the buyer is not charged | developer.paypal.com/v5/checkout/uncaptured-payments |
| `PayPal-Request-Id`: a repeat gives the first answer and does not repeat the action; kept 6 hours | developer.paypal.com/api/rest/reference/idempotency/ and PayPal's OpenAPI file `checkout_orders_v2.json` |
| `ORDER_ALREADY_CAPTURED`: only one capture per order | developer.paypal.com/api/rest/reference/orders/v2/errors/ |
| `custom_id` is at most 255 characters and the payer does not see it | developer.paypal.com/api/orders/v2/orders-create |
| Amounts: two decimals at most; only JPY, HUF and TWD take none | developer.paypal.com/api/rest/reference/currency-codes/ |

**Cards without a PayPal account.** The order schema's `landing_page: GUEST_CHECKOUT` opens a card and billing page, and the account
setting "PayPal account optional" lets a buyer pay without an account (developer.paypal.com/archive/payments/guest-payments.md, an older
product; supported countries only). No current Orders page promises that every guest is offered it, and PayPal's help page could not be
read (403). So it is **documented, not proven**: PAYMENTS.md's sandbox walk and one live card purchase prove it before launch. The same
older page says a guest may have to press the link back to the shop. A guest who does not come back is not charged.

**Not found in the docs, so the code does not rely on it:** the names PayPal adds to the return address; a fixed shape that tells a live
client id from a sandbox one; how long an order can be read; whether refunds show on an order (checked when they do).

## Rulings

- **P1 Setting.** `payments.provider` is `"stripe" | "paypal"`. `"paypal"` needs `contact.destination: "sheet"` and
  `contact.sheetWriter: "apps-script"` (`check:config` says so), because the Apps Script is its database.
- **P2 One more tab, forced by PayPal.** An order carries 255 characters of ours; a sale is the buyer, the recipient, a message, the form
  answers and the lead source. So at checkout the Worker writes one row to a new tab, "PayPal orders" (and "PayPal orders preview"):
  reference, PayPal order id, time, state, details, steps. It is an existing kind of storage (the client's Sheet). Anything else that
  could hold it (the address, the browser) puts answers in a URL or loses a paid sale when the tab is gone.
- **P3 The reference.** The return address carries our own `pp_` and 32 random hex characters, because PayPal does not document what it adds.
  It is the order's `custom_id` too, and the row's key beside the PayPal order id. The Gift cards row (H) and the Bookings row (J)
  hold the PayPal order id.
- **P4 Capture.** Only `GET /api/gift-cards/confirm` and `GET /api/booking/confirm` capture, when the visitor is back and PayPal says
  APPROVED. First the row moves `open` to `capturing` under the script lock (so a closed order can never be charged), then
  `POST /capture` with `PayPal-Request-Id: capture-<order id>`. Two guards against a double capture: that id and PayPal's own
  `ORDER_ALREADY_CAPTURED`. The call is sent once per ask. Only PayPal's own plain words for "no" (such as `INSTRUMENT_DECLINED`), with an order that
  shows no capture, close the row; a new try is a new checkout. Anything else stays `capturing` and is asked again with the same id.
- **P5 Record.** The existing fulfilment runs unchanged: emails, Gift cards or Bookings row, calendar. Its marks go in the row's Steps cell
  and every email has its Resend key. When all is done the row says `done`. A reload or retry therefore does nothing twice: the marks skip
  done steps, the Gift cards tab refuses a code it holds, the Bookings tab an order id it holds.
- **P6 No webhook.** Nothing is captured without the visitor, so no event is needed to know of a payment. The one gap is a Worker that stops
  between capture and the last step. Two things close it: the confirm request runs on after the tab closes (`waitUntil`), and the existing
  15-minute timer finishes any `capturing` row PayPal says is paid, trying for three days. One not finished after a day is told to the owner once
  (a pending payment is watched for 30 days). A gift-card-only PayPal site gets the timer too.
- **P7 Booking holds.** A hold lasts 31 minutes, as on Stripe, and the order's row is closed when it ends. Before capturing, the holds must all
  still exist and be this checkout's, and no other event may overlap. If not: the row is closed, the holds and any certificate value go back, and the page says the time is no
  longer held and nothing was charged (`status: "lapsed"`). If the calendar cannot be read, nothing is captured and the page asks again.
- **P8 Closing.** PayPal has no call to close an unpaid order. A row marked `closed` is never captured, which is the same thing. Cancel,
  a failed checkout, a lapsed hold and the deadline (the hold's end for a booking, 3 hours for a gift card) close it.
- **P9 Gift codes.** The Gift cards row is the account: its Amount is the face value. Uses are rows on a new tab, "Gift card uses"
  (When, Code, Used, Given back, For, Entry, Details). Balance = Amount - Used + Given back. A spend is one Apps Script call under the script
  lock that adds up, refuses if short, and writes the row; a repeat with the same key is the same row. Code lives in
  `worker/payments/sheet-ledger.ts` behind the same `ValueLedger` interface, so settling, give-backs and the owner's tools are shared.
  A take is one call (`atomic`), not "post, then list".
- **P10 Certificates sold earlier** work with no backfill: every row on the Gift cards tab is an account, whoever took the money. Until the
  site's first use the owner's own cells count: a filled Balance is what was left; a filled Used is taken off; rows the owner adds on the uses
  tab come off as well; unreadable words refuse the code rather than guess. It writes the difference as one "Used before" row, so the sum stays true. The code must have the site's shape
  (12 characters). Owners record a phone use by chat or by adding a row to "Gift card uses".
- **P11 Refunds** are by hand in PayPal. A code stops when its PayPal order shows a refund, or its Notes cell starts with "Refunded", "Void"
  or "Cancelled" (the sure way, and the only one for a sale PayPal does not know). "Works until" is a 17th cell (Q), only when cards expire.
- **P12 Keys.** `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET`. The site's mode picks the host: production talks only to the live one,
  a preview only to the sandbox, so a sandbox key on the live site (or the reverse) gets no token. Checkout then refuses with
  `payments_misconfigured` and makes nothing. The names say nothing about the mode, so this is the refusal Stripe's prefix gave.
- **P13 Words.** Pages, emails and calendar notes name the site's own provider (`src/payments/words.ts`). Stripe's wording is byte-identical.
- **P14 Speed.** A Sheet call takes about a second, so the thank-you page is a few seconds slower than Stripe's. Accepted for simplicity.

## Failure table

| What happens | Result |
|---|---|
| Sheet down at checkout | 502, no payment page; the unseen PayPal order dies in 3 hours |
| Visitor never returns | Nothing charged; holds lapse; PayPal drops the order |
| Card declined at capture | Row closed, holds and certificate value go back; "No payment was taken"; a new checkout makes a new order |
| Capture answer lost | Row stays `capturing`; the page or the timer asks PayPal and finishes |
| Sheet down after capture | Marks fail (logged), emails still go once (Resend keys), the timer finishes |
| Capture pending (rare) | Page says waiting; the owner is told after a day; the timer delivers when PayPal says COMPLETED |
| The Gift cards row cannot be saved | The owner is told at once; the timer adds it later (the script never adds a code twice) |
| Two bookings spend one code at once | One script call wins; the other gets `gift_changed` |

## Not built

Webhooks, refunds from the site, PayPal's script on our pages, storing a buyer's PayPal account, Pipeline-app sites with PayPal, cleaning old
rows off the PayPal orders tab (the owner may delete `closed` and old `open` rows).
