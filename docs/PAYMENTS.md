# Payments and gift cards

This explains how a site takes payment, sells gift cards and takes paid bookings, and how Huston Logic sets it up for one site.
Stripe is the default payment company. A site can use the client's own PayPal account instead: see "PayPal" near the end.
The first product is gift cards. Booking is the second, and it uses the same base (see "Booking" below). Other products will
use the same base later. A gift certificate can also pay for a booking, once the owner turns that on (see "Gift certificates
at booking").

Terms used below:

- **Stripe** is the payment company. Its hosted Checkout page is the page where the buyer pays.
- **Restricted key** is a Stripe key that can do only the things you tick when you make it.
- **Webhook** is a message Stripe sends to the site's address when something happens, such as a payment.
- **Test mode** is Stripe's practice mode. Test cards take no real money. Test keys start with `rk_test_`, live keys with `rk_live_`.
- **Customer** is Stripe's record for one account. Each gift certificate that can be used at booking has one, and its value is held on it.
- **Product** is Stripe's catalog item. Here each certificate has one, used only to find its Customer from its code.
- **Balance transaction** is one entry on a Customer's balance. It adds or takes value and records the balance after it. Stripe never edits an entry.
- **Idempotency key** is a label sent with a Stripe request. If the same label comes again, Stripe gives the first answer back, and it keeps the label for at least 24 hours.

## What it does and does not do

- The buyer pays on Stripe's own page. The site never sees a card number, and it loads no Stripe script.
- The money goes to the client's own Stripe account. Huston Logic does not hold it.
- After payment the buyer gets a printable gift certificate (a PDF with a code) by email. The owner gets an email, and
  one row in the ledger: the client's Google Sheet, or their Pipeline app.
- The ledger is the record of sales. With gift certificate redemption off (the default), the site does not check balances
  and does not redeem certificates. The business redeems them by hand.
- With redemption on, a certificate can pay part or all of a booking, online. The site checks its balance and takes the value.
  See "Gift certificates at booking".
- Refunds are done in Stripe, by hand. See "Refunds" below.
- Not included, on any site: scheduled delivery, automatic refunds, tax, subscriptions and payment companies other than Stripe and PayPal.
  Certificates can be used only for bookings, one code per booking.

Payments are off by default. While `payments` in `site.config.ts` is `null`, nothing about payments is in the build:
no payment route answers, no Stripe secret is listed, the thank-you page is not built, and a live page with a gift card
block fails the content check. Gift certificate redemption is a second setting, also off by default.

## How a sale flows

1. The visitor picks an amount on the gift card block, fills in the buyer's name and email, and presses the button.
2. The Worker (the site's server code, on Cloudflare) checks the amount against the owner's settings and creates a
   Stripe Checkout page for it. The browser never sends a price the Worker trusts.
3. The visitor pays on Stripe's page.
4. Stripe tells the Worker, by webhook. The Worker asks Stripe again whether the payment is real and paid, then sends the
   certificate, writes the ledger row and emails the owner.
5. The visitor lands on the thank-you page, which confirms the payment with Stripe.

Each step writes a mark on Stripe's payment record when it succeeds. A repeated webhook skips the steps already marked,
so a sale is never sent or recorded twice.

With redemption on, step 4 also opens the certificate's account in Stripe, once. Its mark is the same kind of mark as the
others. See "Where the balance lives, and why".

## Set up one site (Huston Logic, in this order)

**1. The client's Stripe account.** The client opens a Stripe account in their own name, and their bank details go there.
Huston Logic does not own the account and does not hold its money.

**2. A restricted key.** In the Stripe Dashboard, make a restricted key with the permissions in the table under
"Permissions the restricted key needs". Without gift certificate redemption, that is exactly three: Checkout Sessions
write, PaymentIntents write and Charges read (the Worker reads the payment's latest charge to date the sale). With
redemption, add Customers write and Products write. Nothing else. Use a test-mode key for previews (`rk_test_...`) and a
live-mode key for production (`rk_live_...`). The Worker refuses a key whose mode does not match the site: a test key on
production, or a live key on a preview, makes the checkout fail with `payments_misconfigured` and creates nothing.

**3. The webhook endpoint.** In the Stripe Dashboard, add a webhook endpoint with the address
`https://<site domain>/api/payments/stripe`. Choose these two events:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`

Stripe then shows the endpoint's signing secret (it starts with `whsec_`). Copy it into the next step. Do the same in
test mode for previews. Test mode has its own endpoint and its own signing secret.

**4. The two Worker secrets.** Names and places only (the values are never written down in the repo or in chat):

- `STRIPE_SECRET_KEY`: the restricted key from step 2.
- `STRIPE_WEBHOOK_SECRET`: the signing secret from step 3.

Production: `npx wrangler secret put STRIPE_SECRET_KEY` and `npx wrangler secret put STRIPE_WEBHOOK_SECRET`, with the live values.
Previews: `npx wrangler preview base-config secret put STRIPE_SECRET_KEY` and the same for `STRIPE_WEBHOOK_SECRET`, with the
test values. A preview copies the base secrets when it is created, so set them before pushing the branch.
Full table: [SECRETS.md](SECRETS.md).

**5. Turn payments on in `site.config.ts`.** Set:

```ts
payments: { provider: "stripe", currency: "usd" },
```

Currency is one of `usd`, `cad`, `gbp`, `eur`, `aud` or `nzd` (two-decimal currencies only). Then run:

```bash
npm run sync:config
```

This adds the two Stripe secret names to `wrangler.jsonc` and, because payments need it for the certificate's logo, the
Images binding. Then run `npx wrangler types worker/worker-configuration.d.ts`, as the README asks after any change to
`wrangler.jsonc`. Commit the result in the branch's pull request.

**6. The ledger.** Pick the ledger the client uses:

- *Google Sheet (default).* In the Sheet, add two tabs named exactly `Gift cards` and `Gift cards preview`. Put this
  header row in row 1 of each tab, in this order:

  `Sold (UTC) | Code | Amount | Buyer | Buyer email | Recipient | Message | Stripe payment | Came from | Campaign | Click ID | First seen (UTC) | Days to note | Used | Balance | Notes`

  Then update the Apps Script. Open `docs/apps-script/contact-sheet.gs` in the repo, copy its new contents into the
  script editor in place of the old code, and save. The two new Script Properties are `TAB_GIFT_CARDS` and
  `TAB_GIFT_CARDS_PREVIEW`. Set them only if the tabs are named differently from the defaults above. Then deploy a new
  version of the same web app, so the address the Worker uses does not change. The script skips a sale whose code is
  already in its tab, so a repeated notice never lists a sale twice.
- *Pipeline app.* If the client uses their Pipeline app copy (`contact.destination` set to `"pipeline"`), each sale becomes
  a lead there, with the code, amount, recipient and Stripe payment reference in the message. Previews never post to the app.

**7. A page with the gift card block.** Add a page with the `gift-card` block (see [EDITING.md](EDITING.md), "Gift
cards"). The block sits on a live page only once payments are on. The thank-you page at `/gift-cards/thanks` is part of the
build while payments are on.

**8. Turn selling on, by chat.** Ask the owner's chat tools to start selling gift cards. The change is refused until
payments are set up on the site, and the refusal says so. Selling starts when the owner publishes the change.

**9. Gift certificates at booking, only if the client wants them.** See "Set up redemption on one site" below.

**Certificate fonts (Huston Logic only).** The certificate uses the site's own fonts as small subsets in
`src/brand/certificate-fonts/`. Run `node scripts/fetch-certificate-fonts.mjs` only when the curated fonts change
(`CURATED_FONTS` in `src/brand/fonts.ts`). A normal build never fetches fonts.

## Booking

Booking is the second product on this base. It uses the same Stripe keys, the same webhook endpoint and the same marks on the
payment record. It adds one event to the webhook: `checkout.session.expired`, so Stripe tells the site when a checkout closes
unpaid and its hold can be removed. Booking takes card payments only, and a payment can only complete while its checkout is
open. The emails, the ledger and the calendar are described in [BOOKING.md](BOOKING.md).

A booking can also be paid in part or in full with a gift certificate, when `giftCardRedemption` is on. The rules are in
"Gift certificates at booking" below.

## Gift certificates at booking (off by default)

**What it does.** A visitor with a gift certificate enters its code on the booking page. The site looks the code up and
shows what is left. The certificate pays first what is due now, then what is due later. The rest of the price, if any, is
paid by card on Stripe's page. A booking that the certificate fully covers opens no Stripe page: it is confirmed at once,
and nothing is charged to a card. A certificate can pay for several bookings, until nothing is left on it. A booking takes one
code.

**The setting.** In `site.config.ts`:

```ts
giftCardRedemption: true,
```

It needs `payments` and `booking` to be set too. The configuration check refuses it otherwise. While it is `false` (the
default, or the key is missing), nothing else changes:

- the booking page has no code field;
- the lookup route answers 404;
- checkout refuses the code fields as unknown;
- a sale opens no account in Stripe;
- the booking rows in the Sheet keep their 18 cells;
- the code field's script is not shipped (only its wording and a few lines inside the booking script that already ships with booking).

`wrangler.jsonc` does not change, and no new secret is needed. The Stripe key needs two more permissions (see the table
below). Turning the setting off later stops new codes being accepted. A booking that was already paid by certificate is
still finished, and any value still held for an open booking is still given back.

**The wording.** The owner can change the sentence on the certificate (`redeemWording`, in the gift card settings) and the
sentence on the booking page (`giftCardLine`, in the booking settings), by chat.

## Permissions the restricted key needs

| Permission | Needed | What it is for |
|---|---|---|
| Checkout Sessions write | Always | Creates the Stripe payment page. |
| PaymentIntents write | Always | Marks each payment step as done, so a repeated webhook adds nothing. |
| Charges read | Always | Reads the payment's latest charge to date the sale. |
| Customers write | Only with `giftCardRedemption` | Opens one Stripe Customer per certificate and writes its balance entries. |
| Products write | Only with `giftCardRedemption` | Writes the Product that finds a Customer from its code. |

With Customers write, the key can read every Customer in that Stripe account, not only the certificates. Use a Stripe
account that belongs to this business only.

Stripe's documents do not say whether balance entries fall under Customers write. The test walk below checks this in test
mode before any live sale. A key's permissions can be edited in the Dashboard. The secret value stays the same unless a new
key is made.

## Where the balance lives, and why

**The design.** Each certificate that can be used at booking has its own Stripe Customer, named `Gift certificate` and its
code. Its balance entries are the ledger:

- the sale opens the Customer with a credit for the full amount;
- each booking takes value with a debit that names the booking;
- a give-back is a new credit that names the debit it undoes. An entry is never edited.

The balance is the sum of every entry, read fresh each time. The site works in value, where a positive number is money left.
Stripe counts a credit as negative, and the Worker converts that in one place.

The code is found through a Product. Its id is `hl-gift-` and the code's 12 letters in lower case. The Product is inactive
and holds the Customer's id, the amount sold, the currency, the sale's payment, the site, the mode, the sale time and the
last day. Stripe requires a custom Product id to be unique across the account, so one code opens one account, however many
times the opening step runs.

Never delete or merge a Customer or a Product. Do not create an invoice for a certificate's Customer. Stripe applies a
Customer's balance to that Customer's invoices, so an invoice would spend the value. The site makes no invoices and never
attaches a Customer to a Checkout page, so nothing but this code and the owner moves the balance.

**Ways that were rejected.** Each was read in Stripe's documents on 2026-11-30.

- A balance kept in the sale's payment record: a read then a write is not one step, so only the lock stands between two bookings.
- Coupons or promotion codes: Stripe documents no remaining balance on a coupon and no part use, and does not say whether an abandoned Checkout counts as a use.
- Billing credit grants: documented for metered subscription billing. Their page could not be read, so they were not relied on.
- A zero-total Checkout for a fully covered booking: it sends the visitor to Stripe to pay nothing.
- A database, or a Durable Object with its own storage: the site has no database.
- Customer search as the index: Stripe says not to use search right after a write.

**What Stripe documents.** Balance transactions are immutable, except their description and metadata. Each one has a signed
amount and the balance after it. POST requests take idempotency keys. A custom Product id must be unique across the account.
Restricted keys, search, rate limits and Checkout Sessions behave as the API reference describes.

**What Stripe does not document, so the code does not rely on it:**

- whether two writes to one balance at the same moment are ordered;
- whether balance transactions fall under the Customers write permission (the test walk checks it);
- which error code a duplicate Product id returns (the code never reads that code; after any failed create it reads the Product).

**"Post, then list".** This is how the code stays safe without relying on those gaps. After it posts a booking's debit, it
reads every entry again. If the total is below zero, it gives its own debit back and refuses the booking. Whoever posts
second always sees both debits, so two bookings that cannot both fit never both stand, in whatever order Stripe lists
them. Two checkouts that race without the lock may both be refused. That is the safe side, and the visitor can try again.

## Never spent twice

Three layers protect the value:

1. Every checkout runs inside the booking lock, one request at a time. The lock is the same one that stops two visitors
   taking one time.
2. Post, then list (above).
3. Every Stripe write has an idempotency key made from what it is for. A booking's debit uses the booking's reference. A
   give-back uses the entry it undoes. A give-back first looks for an earlier give-back of the same debit, because Stripe
   may forget keys after 24 hours. An unclear answer from Stripe is a refusal, never a guess.

The owner's use by hand (see [EDITING.md](EDITING.md), "Gift cards") is checked the same way. It refuses if the balance
is not the one the owner was shown, so repeating the same words never takes twice.

## When the value comes back

A booking holds value while its Stripe page is open, or while its calendar events are being written. Held value is not
available to use. The value comes back in these ways:

- **The page expires or is closed.** Stripe says so, and the site gives the value back. When the visitor goes back from
  Stripe's page, the site releases it at once.
- **The cron.** The 15-minute cron checks open holds and gives back the ones that have ended.
- **Settling on read.** Each time a code is looked up (on the booking page, at checkout or by the owner), each open hold is
  judged (the owner's chat tool judges only holds that have a Stripe page). With a Stripe page: expired gives the value back, and a completed payment marks it used. Without one: a hold older
  than 15 minutes is given back if none of its calendar events exists, and marked used if any exists. At most 10 open holds
  are judged per look-up.

A page left open holds the value for up to 31 minutes. A fully covered booking that failed halfway settles after 15
minutes, on the next look-up. Settling never gives back value while a booking may still stand.

## Set up redemption on one site

Do these in this order. Huston Logic does them, not the owner.

1. **Widen both restricted keys.** In Stripe, edit the restricted key's permissions (test mode and live mode) and add
   Customers write and Products write. The secret value stays the same unless a new key is made.
2. **Sheet sites: the two new cells.** On the `Bookings` and `Bookings preview` tabs, add two header cells after Notes:
   `Paid by card` (S) and `Paid by certificate` (T). Then paste the new contents of `docs/apps-script/contact-sheet.gs` into
   the Apps Script, save, and deploy a new version of the same web app.
3. **Balances already used by hand.** On the `Gift cards` tab, fill in the Balance cell of every certificate that was used
   by hand before this. The backfill takes each balance from this cell.
4. **Set the setting on a branch.** Set `giftCardRedemption: true` in `site.config.ts` (payments and booking must be on).
   Run `npm run check:config`. `wrangler.jsonc` does not change.
5. **Test walk on a preview.** Run the walk in "Test walk: gift certificates at booking" below, in test mode.
6. **Merge.** Grant merges the pull request. From now on every new sale opens its own account. A certificate sold earlier says
   "I could not find that code" until the next step.
7. **Backfill, right after the deploy.** Export the Gift cards tab, run the backfill as a dry run, read its output, then run it
   with `--write`. See "Backfill" below.
8. **Wording, by chat.** Ask the owner to check `redeemWording` (gift card settings) and `giftCardLine` (booking settings).
   The wording written before may not fit, for example if it says a certificate is shown on the day.

**Order matters for the backfill.** Export the Gift cards tab as CSV right before the live backfill (in Google Sheets: File,
Download, Comma-separated values). Do not honour a certificate by hand between that export and the end of the backfill. The
backfill takes each balance from the CSV, so a use made after the export would be missed and the value could be used again
online. A row with both Used and Balance empty counts as unused. A sale made after the deploy opens itself, so it does not matter
that it is not in the CSV.

## Test walk: gift certificates at booking (Stripe test mode, on a preview)

Use test mode only. Before you start, the preview must be built from a branch with `payments`, `booking` and
`giftCardRedemption: true` set, with the test keys and their new permissions in place, the test booking calendar set, a service of 249.00 paid in full, and the
Sheet preview tabs updated. Sell certificates of 498.00, 100.00 and 249.00 for the walk. Use the any-amount choice, or add
498 to the amounts in the branch's `src/content/gift-cards.json`. Do not merge that change.

1. **Sell 498.00.** Buy a 498.00 certificate on the preview and pay with `4242 4242 4242 4242`. Expect: the thank-you page
   confirms the payment and the certificate email arrives with a code.
2. **Find the Customer.** In the Stripe test Dashboard, go to Customers and search for the code. Expect: one Customer named
   `Gift certificate` and the code, with a credit of 498.00. This also shows that Customers write covers the balance entries.
3. **Book 249.00 with the code.** Enter the code on the booking page and book a 249.00 service. Expect: no Stripe page opens,
   the booking is confirmed, and the balance left is 249.00.
4. **Book again.** Book a second 249.00 service with the same code. Expect: booked, and the balance left is 0.00.
5. **Try a third time.** Enter the code for a third booking. Expect: refused, because nothing is left. No booking is made.
6. **Part paid.** Buy a 100.00 certificate. Book a 249.00 service with it. Expect: the Stripe page shows 149.00 to pay, and
   the page says "the rest after your gift certificate".
7. **Pay the rest.** Pay on Stripe's page with `4242 4242 4242 4242`. Expect: the booking is confirmed. The visitor email and
   the owner email show the amount paid by certificate and the amount paid by card. The calendar has the booking. On the
   `Bookings preview` tab, S shows the card amount and T shows the certificate amount with its code. On the `Gift cards
   preview` tab, the code's Used is 100.00 and its Balance is 0.00.
8. **Go back from Stripe.** Buy a 100.00 certificate. Start a booking with it, and press the back link on Stripe's page
   instead of paying. Expect: no booking. Look the code up: the balance is 100.00 again.
9. **Leave the page open.** Start a booking with the same code and leave Stripe's page open for 31 minutes. Then look the
   code up. Expect: the balance is 100.00 again, because the page has expired.
10. **Two browsers at once.** Buy a 249.00 certificate. In two browsers, apply its code to a 249.00 booking on two different
    days, then press "Confirm booking" in both at the same moment. Expect: at most one booking is made. The other says the
    balance changed. In Stripe the balance is 0.00 and the calendar has one booking.
11. **Refund.** Buy a 100.00 certificate, then refund its sale in Stripe. Look the code up. Expect: refused as refunded.
12. **A key without Customers write.** On a preview, use a test key that lacks Customers write, and buy a certificate.
    Expect: the webhook answers 500, so Stripe retries it, and the log says `certificate_account_failed`. Put the full key
    back. Expect: Stripe's retry opens the account, and the code works.
13. **Declined card.** Start a booking that needs a card payment and pay with the declined card `4000 0000 0000 9995`.
    Expect: the Stripe page stays open, and the value is held until the page expires. In another browser, look the code up while
    the page is open: the held amount is not available.

## Backfill: certificates sold before redemption was on

A certificate sold before the setting was on has no Stripe account, so its code is refused. The site never opens one for it by
itself, even if Stripe sends that sale's notice again, because some of it may have been used by hand. The backfill script
(`scripts/backfill-gift-certificates.mjs`) opens an account for every paid sale of this site and mode. It is safe to run
again. A certificate that is already open is left as it is.

Before you run it:

- It needs `giftCardRedemption: true` (with payments and booking). Without it, it refuses to run.
- It needs each certificate's balance. Give `--sheet` with the Gift cards tab saved as CSV, where a Balance cell wins. Give
  `--assume-unused` only if no certificate was ever used by hand, because then every sale opens at its full amount.
- The key is read from the `STRIPE_SECRET_KEY` variable only. Never paste a key into chat, a file or a commit. Use a live key
  with `--mode production` and a test key with `--mode preview`.

Put the key in the terminal without showing it or saving it in the command history. After this command, paste the key and press
Enter (nothing appears):

```bash
read -rs STRIPE_SECRET_KEY && export STRIPE_SECRET_KEY
```

Dry run first. It writes nothing and lists what it would open:

```bash
npm run backfill:certificates -- --mode production --sheet gift-cards.csv
```

Then run it for real:

```bash
npm run backfill:certificates -- --mode production --sheet gift-cards.csv --write
```

On a preview, with test data and no sheet:

```bash
npm run backfill:certificates -- --mode preview --assume-unused
```

Then remove the key from the terminal, and delete the CSV:

```bash
unset STRIPE_SECRET_KEY
```

The script prints the last four characters of each code only. Each line says what happened:

| Line says | What it means | What to do |
|---|---|---|
| `would open with $X` (dry run) or `opened with $X` (write) | The certificate's account is new, with X as its opening balance. | Nothing. |
| `already open` | The account exists and is left as it is. | Nothing. |
| `skipped: the purchase was refunded or disputed` | The sale was refunded or disputed, so the code is refused. | Settle it by hand. |
| `skipped: the same code is on more than one payment` | Two sales share one code, so neither is opened. | Settle both by hand. |
| `skipped: the payment did not take the certificate's amount` | The payment and the sale do not match, so the site never issued it. | Settle it by hand. |
| `skipped: closed by an earlier run` | Its Balance was zero in an earlier run, so it stays closed. | Nothing. |
| `skipped: the code is not in the sheet` | The CSV has no row for the code. It is never assumed unused. | Check the Gift cards tab, export again. |
| `skipped: the code appears more than once in the sheet` | The CSV repeats the code, so every row with it is skipped. | Fix the sheet. |
| `skipped: the sheet has a Used amount but no Balance` | Used is filled in and Balance is empty. | Fill in the Balance cell. |
| `skipped: the sheet's Balance is not an amount` | The Balance cell is not a money amount. | Correct the cell. |
| `skipped: the sheet's Balance is more than the certificate's amount` | The Balance is above what was sold. | Correct the cell. |
| `skipped: nothing left (the sheet's Balance is zero)` | Everything was used by hand. Nothing is opened, so the code is refused, and with `--write` the sale is closed for good. | Nothing. |
| `needs a balance source` | Neither `--sheet` nor `--assume-unused` was given (dry run). | Give one. |
| `failed: the payment's charge could not be read` | Stripe did not answer clearly. | Run it again. |
| `failed: the payment's mark could not be written (safe to run again)` | The account is open, but the script could not save its mark. | Run it again. It is safe. |
| `failed: opened, but the payment's mark could not be written (safe to run again)` | The same, after the account was opened. | Run it again. It is safe. |
| `failed: Stripe did not answer clearly (safe to run again)` | A Stripe call failed. Nothing is known to be wrong. | Run it again. |

The last lines show the totals: what would open or was opened, how many were already open, how many were skipped and how
many failed.

## Refunds

Refunds are made by hand, in the Stripe Dashboard: find the payment and refund it there. The site does not refund
automatically.

With redemption on, refunding a certificate's sale, in any amount, or a dispute on that sale, stops the code at once. The next
look-up refuses it. Nothing else is needed for the code to stop.

After a refund, write it in the ledger: put a note in the Notes cell and set Balance to 0. With redemption on, the Sheet cell
is only a copy. The refund is what stops the code.

**Giving value back after a booking is cancelled.** The site gives back value only for a booking that is not finished. For a
finished booking, the owner puts the value back by hand in Stripe, because the site never does it:

1. In the Stripe Dashboard, open Customers and search for the code.
2. Open the Customer and choose **Customer invoice balance**.
3. Choose **Adjust balance**, then **Credit**.
4. Enter the amount, and an internal note that names the booking.
5. In the Sheet, write in the booking's Notes cell that it was cancelled.

Do not create an invoice to do this (see "Where the balance lives, and why").

## Go-live list

Do these in order, on the live site, before you hand it over:

- [ ] The client's Stripe account is in their name, with bank details added.
- [ ] A live restricted key (`rk_live_...`) with the permissions in "Permissions the restricted key needs" is set as `STRIPE_SECRET_KEY` for production.
- [ ] A live webhook endpoint for `https://<site domain>/api/payments/stripe` with the two events is set, and its
      signing secret is set as `STRIPE_WEBHOOK_SECRET` for production.
- [ ] `payments` is set in `site.config.ts` on the main branch, and the sync and wrangler steps are committed.
- [ ] The ledger is ready: the two Sheet tabs with their header rows and the updated Apps Script, or the Pipeline app.
- [ ] One real, low-value purchase (a small amount, from a real card you own), checked the same way as the test walk.
      Then refund it in Stripe (see "Refunds") and note the refund in the ledger.
- [ ] In the Stripe Dashboard, the email alerts for failing webhook endpoints are on, so Stripe emails the account
      owner if the site stops receiving events.
- [ ] The privacy page says that Stripe is the payment processor and that it takes the card details.
- [ ] The launch checklist's gift card lines are ticked, with the date ([LAUNCH-CHECKLIST.md](LAUNCH-CHECKLIST.md)).
- [ ] If gift certificates pay for bookings: the test walk above passed, and the backfill ran (see "Set up redemption on one site").

## When something fails after payment

A buyer who has paid always gets the certificate, or the owner is told.

- **The buyer's email fails** (after one retry). The owner gets an alert at once. It has the certificate attached and says
  what to do: forward it to the buyer if it has not arrived within the hour. Stripe then retries the webhook for up to 3
  days. When the email finally goes out, the owner gets a note that it was delivered late.
- **The ledger row fails.** The owner's email says the row was NOT saved and gives the row cell by cell. Add it to the
  tab by hand. The site will not add it a second time.
- **A paid session does not match its sale** (the amount, the currency or the payment itself). No certificate is issued and no
  code is given out. You get one email, "Action needed: gift card payment did not match", with the Stripe payment id and
  amount; refund it in Stripe if needed.
- **Two sites on one Stripe account.** Each sale carries its site's Worker name (`domain.workerName`); a site ignores any
  payment that names another site.
- **The owner's email fails.** Stripe retries the webhook. Steps already done are skipped.
- **The certificate's account cannot be opened** (with redemption on). The webhook answers 500, so Stripe retries it, and the
  log says `certificate_account_failed`. Steps already done are skipped on the retry.
- **The webhook never arrives** (for example, the endpoint is wrong). When the buyer returns to the thank-you page and the
  payment is more than 90 seconds old, the page sends the certificate and the owner's email says so in a neutral note (a slow
  payment method that has only just cleared looks the same); if that note appears often, check the webhook as below. The page asks again at 30 and 100 seconds while the certificate has not gone out.

If a payment is not in the ledger or the owner's inbox, check Stripe's webhook log for the endpoint first. Then check the
site's Worker logs (Cloudflare Workers Logs) for the fixed event names: `webhook_refused`, `payments_misconfigured`,
`stripe_failed` and `payment_mismatch`. The logs hold no card data and no personal data.

The certificate log names are listed in [BOOKING.md](BOOKING.md), "Gift certificates".

## Known limits

- With redemption off, the site does not check balances and does not redeem gift cards. The ledger's Used and Balance cells are for the owner.
- With redemption on, a certificate pays only for bookings. It can pay for several bookings until nothing is left, but one booking takes only one code.
- Stripe's smallest card charge is 0.50 (in most currencies) or 0.30 (GBP). If the card's share would be above 0 and below that, the certificate pays a little less so the card pays exactly the minimum. A certificate can keep some cents.
- Two checkouts that race without the lock may both be refused. Nothing is spent twice, and the visitor can try again.
- A Customer or a Product is never deleted by the site. If someone deletes a certificate's index Product, its code is refused as not found, and its Customer and balance stay in Stripe. A new opening of the same sale reuses the same Customer, so it never makes a second balance.
- Stripe keeps the answer to a request for 24 hours. A request that failed and was saved as an error can give the same answer again, which can delay a give-back by up to 24 hours.
- The backfill works out a certificate's last day from today's setting and the payment's date. If the setting changed since the sale, it can differ from the day printed on the certificate. Correct it by changing `expires` in the Product's metadata in Stripe.
- If the Product cannot be written for more than a day (for example a key without Products write), Stripe can end up with two Customers for one code. Only the one the Product names can be used. Do not adjust the other.
- A certificate with a very long history of entries is refused, rather than guessed at.
- On a Pipeline site, a repeated notice for the same sale in the same second can add the lead twice. The app's intake has
  no idempotency key yet (a request that is safe to repeat), so this is a thing to watch.
- Gift card expiry: the settings allow none, or 60 to 240 months (see [EDITING.md](EDITING.md), "Gift cards").
- The site does not calculate tax.

## PayPal

A site can use the client's own PayPal account instead of Stripe. Pick one per site. Everything above describes Stripe; this section
says what is different. The design and the PayPal pages it rests on: `docs/superpowers/specs/2026-11-30-paypal-provider-design.md`.

**How it works.** The buyer pays on PayPal's own page (no PayPal script and no card field on the site). When they come back, the site takes
the money once, then writes the Sheet row and sends the emails. If they never come back, nothing is charged. There is no webhook. The money
goes straight to the client's PayPal account. Refunds are made by hand in PayPal.

**The Google Sheet is the only database.** It needs `contact.destination: "sheet"` and `contact.sheetWriter: "apps-script"`. Two more tabs,
each with a preview twin:

- `PayPal orders`: one row per checkout. The site writes all of it; leave it alone. Names and emails of people who started to pay are in
  its Details column. You may delete `closed`, `open` and `done`
  rows older than two months. Never delete a `capturing` row.
- `Gift card uses`: one row per use of a certificate. A certificate's balance is its Amount, minus Used, plus Given back.

### Set up PayPal on one site (Huston Logic with the client, in this order)

1. **Business account.** The client has a PayPal Business account, verified, with their bank linked. Live keys need one.
2. **Cards without a PayPal account.** In the client's PayPal: Account Settings, Website payments, Website preferences, turn on "PayPal
   account optional". PayPal decides for each buyer whether it offers the card form; steps 9 and 11 prove it on this account.
3. **The REST app.** In the [PayPal Developer Dashboard](https://developer.paypal.com/dashboard/), signed in as the client: Apps &
   Credentials, the **Sandbox** tab, make an app (type Merchant). Then the same on the **Live** tab. Each app shows a client ID and a secret.
4. **The secrets.** `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET`: live values for production, sandbox values for previews
   ([SECRETS.md](SECRETS.md)). Production talks only to live PayPal and a preview only to the sandbox, so keys of the wrong kind are refused
   (`payments_misconfigured`) and nothing is made or charged. The Sheet secrets must be set too.
5. **The tabs.** Add these tabs to the client's Sheet, with these header rows in row 1. Leave every column plain text and at least 17 columns
   wide on the gift card tabs.

   `PayPal orders` and `PayPal orders preview`:

   `Reference | PayPal order | Started (UTC) | State | Details | Steps`

   `Gift card uses` and `Gift card uses preview`:

   `When (UTC) | Code | Used | Given back | For | Entry | Details`

   Also have `Gift cards` and `Gift cards preview` (step 6 of "Set up one site"), with a 17th header, `Works until`, and for a booking site
   `Bookings` and `Bookings preview` with the two certificate columns (docs/BOOKING.md). Column H of Gift cards and J of Bookings hold the
   PayPal order id; their headers may say PayPal. Anyone the Sheet is shared with can read the buyers' details on the orders tab.
6. **The Apps Script.** Paste the new `docs/apps-script/contact-sheet.gs` over the old code, save, and deploy a **new version of the same web
   app**, so the address does not change. Set `TAB_PAYPAL_ORDERS`, `TAB_PAYPAL_ORDERS_PREVIEW`, `TAB_GIFT_CARD_USES` and
   `TAB_GIFT_CARD_USES_PREVIEW` only if the tabs have other names.
7. **Certificates sold earlier.** Put each one on the `Gift cards` tab if it is not there: Sold (UTC), Code, Amount. For one that was partly
   used, fill in Balance (what is left). For one that was refunded, start its Notes cell with "Refunded". Codes must have 12 characters of
   the site's alphabet; a code of another shape cannot be typed on the booking page. No backfill is needed, and the Stripe backfill script is
   not used. After this, write a use by hand as a row on `Gift card uses` (leave When, Entry and
   Details empty or as you like), not in the Used or Balance cells.
8. **Turn it on.** A site moving from Stripe: first stop selling and taking bookings for an hour, so no Stripe page is still open, and leave
   Stripe's account and webhook alone until that hour is over. On a branch: `payments: { provider: "paypal", currency: "usd" }`, and `giftCardRedemption: true` if certificates pay for
   bookings. Run `npm run sync:config` and `npx wrangler types worker/worker-configuration.d.ts`, commit, open the PR.
9. **The sandbox walk** on the branch preview (below).
10. **Merge.** Grant merges.
11. **One real purchase** on the live site, as a guest, with a real card and no PayPal account. Then refund it in PayPal, write "Refunded" at
    the start of its Notes cell, and check the code is refused.

### The sandbox walk

In the Developer Dashboard, Testing Tools, Sandbox Accounts: a Business account (the shop) and a Personal one (the buyer) are made for you.
Turn on "PayPal account optional" in the sandbox Business account too. Dashboard, Testing Tools also makes test card numbers.

1. Buy a gift card as the Personal account. Expect: the thank-you page, the certificate by email to the site's own address, one row on
   `Gift cards preview`, and the row on `PayPal orders preview` says `done`.
2. Reload the thank-you page twice. Expect: no new email, no new row, one payment in the sandbox Business account.
3. Buy one **as a guest with a test card**. Expect: the card form opens without an account, and you come back to the thank-you page. If no
   card form is offered, stop and check step 2 of the set-up.
4. Start one, approve it, and close the tab before it comes back. Expect: no payment in the sandbox Business account.
5. Start a booking and press cancel on PayPal's page. Expect: the hold leaves the test calendar and the row says `closed`.
6. Start a booking, wait 32 minutes, then pay. Expect: "That time is no longer held", and no payment.
7. Book a service. Expect: the calendar, both emails and `Bookings preview` as in docs/BOOKING.md, with the PayPal order id in column J.
8. Apply a certificate to a booking in part, and to one in full. Expect: PayPal asks only for the rest; `Gift card uses preview` has a row
   for each; the second look-up shows what is left.
9. In two browsers, apply one certificate's whole value to two bookings and confirm both at once. Expect: one booking; the other is told the
   balance changed.
10. Refund the first purchase in the sandbox. Look its code up. Expect: refused. (This proves PayPal shows a refund on the order. If the code
    still works, the Notes cell is the only stop, and write that in docs/STATUS.md.)
11. Put the sandbox keys aside and set a wrong secret on the preview. Expect: checkout fails, and the log says `paypal_token_failed`.
12. Make a payment fail: in the sandbox Business account, turn on Negative Testing, or use a declined test card. Expect: "No payment was
    taken", the row `closed`, and a booking's time free again.

### When something fails (PayPal)

- **The money is taken and a step fails** (email, Sheet, calendar): the owner is told as on Stripe, and the timer tries again every 15
  minutes for three days. The timer runs on production only.
- **A payment is not finished a day later** (pending, or a step that keeps failing): the owner gets one email, "Action needed: a PayPal payment
  is not finished". A pending payment is still delivered by itself, for up to 30 days, once PayPal completes it.
- **PayPal does not answer at the capture:** the page says it could not check and asks again by itself. Nothing is taken twice.
- **Where to look:** the row on `PayPal orders` (its State), PayPal's Activity page, and the Worker log names `paypal_failed`,
  `paypal_token_failed`, `capture_refused`, `sheet_store_failed`, `booking_hold_lapsed`, `finish_payments`.

### Refunds and certificates (PayPal)

Refund in PayPal, by hand: find the payment in Activity (by buyer, date and amount). For a gift card's sale, also start its Notes cell with
"Refunded". To give value back after a cancelled booking, add a row on `Gift card uses` with the code and the amount under Given back. To
record a phone booking, ask the chat, or add a row with the code and the amount under Used.

### Known limits (PayPal)

- A dispute or chargeback does not stop a code by itself. When PayPal tells you of one on a gift card's sale, start its Notes cell with "Void".
- Codes are refused when "Works until" is not YYYY-MM-DD as plain text.
- Two sites must not share one Sheet's PayPal tabs.
- A guest may have to press PayPal's "return to shop" link. Until they do, nothing is charged and they get nothing.
- Each Sheet call takes about a second, so the pages that pay or look up a code are a few seconds slower than with Stripe.
- A code whose cells cannot be read as money is refused, never guessed at.
- PayPal may allow a payment to stay pending in rare cases; the page says so and the timer delivers when PayPal says it is complete.

## Adding another payment provider

Products never call Stripe directly. They use a small provider interface (`worker/payments/types.ts`). The one place a
provider is chosen is `worker/payments/provider.ts`, marked "OTHER PROVIDER GOES HERE". A new provider needs:

- its name added to the payments setting in `src/payments/config.ts`, and to `scripts/config-rules.mjs` (its secret names);
- its client next to `worker/payments/stripe.ts`;
- a branch in `paymentProvider` and in `verifyPaymentWebhook`;
- tests like `worker/payments/stripe.test.ts` (or `worker/paypal.test.ts`, which runs the whole Worker against a mocked PayPal).

Currencies must have two decimal places. A currency with none needs a change in `worker/payments/money.ts`.
