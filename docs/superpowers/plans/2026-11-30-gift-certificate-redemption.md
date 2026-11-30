# Gift certificate redemption Implementation Plan

> **For agentic workers:** superpowers:subagent-driven-development, with one review at the end of the branch (docs/PROCESS.md rule 5), not one per task. TDD for every code step. Agents do not commit; the planner commits each task after `npm run check:fast`.

**Goal:** A customer pays for a booking with a gift certificate code; Stripe holds the balance; off by default.

**Architecture:** One Stripe Customer per certificate (balance transactions are the ledger), indexed by a Product whose id is the code. `worker/gift-cards/redemption.ts` is the only code that takes or gives value. Booking checkout takes inside the lock; release, cron, webhook and reads give back.

**Tech Stack:** TypeScript, Cloudflare Worker, Stripe REST over `fetch` (no library), Next static export, node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-gift-certificate-redemption-design.md` (rulings G1 to G17). Read it first.

## Global Constraints

- No new dependency, no database, no secret in the repo; mocks and fake values only (`example.test`, `rk_test_fake...`).
- AGENTS.md: strict TypeScript, no `any`; `worker/` imports only the listed import-free `src/` modules with explicit `.ts`; logs are fixed event names and status codes, never a code, name, email or amount.
- Money is minor units. Value is positive = money left; Stripe's sign (negative = credit) is converted only in `stripe-ledger.ts`.
- Setting off or missing = byte-identical behaviour. Unit missing = byte-identical output.
- All wording lives in `src/content/*.ts`; first person, plain, no "redeem your unlock" style; listed in the PR as copy to approve.

## Review Focus

- Two bookings race for one code with no lock at all: at most one take stands, balance never below zero (T1).
- A take whose HTTP answer is lost (timeout after Stripe did it): refused, and the value comes back on the next read (T1, T3).
- Webhook expired event delivered twice, and once more 25 hours later with forgotten idempotency keys: value comes back once (T1).
- Owner refunds the certificate's purchase in Stripe, then the code is used: refused (T1).
- Visitor types the code in lower case with spaces, or pastes it with a trailing newline: works (T1, T4).

### Task 1: Ledger, rules and setting

**Files:** create `src/gift-cards/redeem.ts`, `src/gift-cards/redeem-config.ts`, `worker/payments/stripe-ledger.ts`, `worker/gift-cards/redemption.ts`, `worker/payments/fake-stripe-ledger.ts` (test support), tests beside each; modify `src/gift-cards/code.ts`, `worker/payments/{types,provider,marks,stripe}.ts`, `worker/gift-cards/fulfil.ts`, `worker/config.ts`, `site.config.ts`, `scripts/config-rules.mjs` (+ tests).

**Produces:**
```ts
// src/gift-cards/code.ts
export function normalizeGiftCode(text: string): string | null; // "abcd efgh-jkmn\n" -> "ABCD-EFGH-JKMN"; null if not a code
// src/gift-cards/redeem.ts
export const CARD_MINIMUM: Record<PaymentCurrency, number>; // usd cad eur aud nzd 50, gbp 30
export interface Split { appliedMinor: number; cardMinor: number; laterMinor: number }
export function redeemSplit(price: { dueNowMinor: number; dueLaterMinor: number }, balanceMinor: number, minimumMinor: number): Split;
// src/gift-cards/redeem-config.ts
export function redemptionForBuild(config, env): boolean; // setting true and paymentsForBuild and bookingForBuild both non-null
// worker/payments/types.ts
export interface LedgerEntry { id: string; valueMinor: number; currency: string; created: number; metadata: Record<string, string> }
export interface ValueLedger {
  readIndex(id: string): Promise<Outcome<{ metadata: Record<string, string> } | null>>;
  createIndex(id: string, name: string, metadata: Record<string, string>, key: string): Promise<Outcome<true>>;
  createAccount(name: string, metadata: Record<string, string>, key: string): Promise<Outcome<{ id: string }>>;
  entries(accountId: string): Promise<Outcome<LedgerEntry[]>>; // every page
  post(accountId: string, entry: { valueMinor: number; currency: PaymentCurrency; description: string; metadata: Record<string, string> }, key: string): Promise<Outcome<{ id: string; balanceMinor: number }>>;
  annotate(accountId: string, entryId: string, description: string, metadata: Record<string, string>): Promise<boolean>;
  readPayment(id: string): Promise<Outcome<{ refundedMinor: number; disputed: boolean; metadata: Record<string, string> } | null>>;
}
// PaymentProvider gains `ledger: ValueLedger`
// worker/gift-cards/redemption.ts
export interface LedgerContext { ledger: ValueLedger; site: string; mode: string; currency: PaymentCurrency; timeZone: string; now: () => number }
export interface Account { code: string; accountId: string; faceMinor: number; paymentId: string; expires: string | null }
export interface Balance { availableMinor: number; heldMinor: number; spentMinor: number; openingMinor: number }
export type CodeProblem = "not_found" | "expired" | "refunded" | "unavailable";
export function openAccount(ctx, input: { code; faceMinor; openingMinor; currency; paymentId; soldIso; expires: string | null; existingAccountId?: string }): Promise<{ ok: true; accountId: string; opened: boolean } | { ok: false }>;
export function findAccount(ctx, code: string): Promise<{ ok: true; account: Account } | { ok: false; problem: CodeProblem }>;
export function readBalance(ctx, accountId: string): Promise<Outcome<Balance>>;
export interface SettleHooks { session(id: string): Promise<"open" | "complete" | "expired" | "unknown">; eventsExist(ids: string[]): Promise<boolean | null> }
export function settleTakes(ctx, accountId: string, hooks: SettleHooks): Promise<void>;
export function takeValue(ctx, account: Account, take: { ref: string; valueMinor: number; session?: string; events?: string[]; description: string }): Promise<{ ok: true; entryId: string; leftMinor: number } | { ok: false; reason: "insufficient" | "unavailable" }>;
export function giveBack(ctx, accountId: string, ref: string): Promise<boolean>; // true when no take of this ref still stands
export function markSpent(ctx, accountId: string, ref: string, description: string): Promise<boolean>;
export function useByHand(ctx, account, input: { valueMinor: number; balanceSeenMinor: number; note: string }): Promise<{ ok: true; leftMinor: number } | { ok: false; reason: "changed" | "insufficient" | "unavailable" }>;
```
- [ ] Tests first, `worker/gift-cards/redemption.test.ts`, on the fake ledger (async gaps between post and list so races really interleave; can drop answers; can forget idempotency keys): the five Review Focus lines; `498.00` pays `249.00` twice then refuses `0.01`; open twice, and after the Product is deleted by hand, mints once; give back with no take is true; take then give back twice restores once; a second take with the same ref after a give-back is refused; settle: expired gives back, complete marks spent, open and unknown leave, a session-less take under 15 minutes is left, older with no events comes back, with events is spent; refunded, disputed, other site, other mode, other currency, expired-yesterday refused, last day itself accepted; `useByHand` repeated with the same `balanceSeenMinor` takes once; a manual Dashboard entry (no metadata) counts.
- [ ] `redeem.test.ts`: `redeemSplit` for 24900 due now: balance 0, 100, 24850 (applied 24850, card 50), 24860 (applied 24850, card 50), 24900 (card 0), 49800; deposit 11250 now + 33750 later with 20000 (applied 20000, card 0, later 25000), with 45000 (0, 0); pay-later service 0 now + 8000 later with 3000 (later 5000).
- [ ] Sale: `fulfil` opens the account once when `config.giftCardRedemption` is on (mark `hl_account`; failure = not done, buyer already has the email); off = no extra Stripe call (assert call list).
- [ ] `stripe-ledger.test.ts`: paths, form bodies, sign conversion, paging, 404 index = null, idempotency headers. `config-rules`: non-boolean refused; true without payments or booking refused; missing passes; `wrangler.jsonc` unchanged either way.

### Task 2: A service names its unit (G17)

**Files:** `src/booking/{schema,validate,example}.ts`, new `src/booking/unit.ts`, `src/content/{booking,booking-emails}.ts`, `src/lib/booking-flow.ts`, `src/components/hl/BookingFlow.tsx`, `src/components/hl/booking/PartyStepper.tsx`, `worker/booking/{metadata,emails,events,ledger,checkout,unhandled}.ts`, `worker/editor/change-list-booking.ts`, tests beside, `docs/blocks.json` if generated.

**Produces:** `unit?: string; unitPlural?: string` on `Service` (lower-case letters, spaces, hyphens, 2 to 20, letters at both ends; `unitPlural` only with `unit`); `unitWords(service: { unit?: string; unitPlural?: string }): { one: string; many: string; custom: boolean }` (default person/people; plural: y after a consonant -> ies, s/x/z/ch/sh -> es, else s); `Booking.unit: { one: string; many: string } | null` from metadata key `unit` = "one|many", absent by default.
- [ ] Tests: "ring" -> "per ring", "How many rings?", "Fewer rings", "2 rings", summary label "Rings", email "Rings: 2", calendar "Rings: 2" and "(2 rings)", Sheet cell "2 rings", Pipeline "Rings: 2", Stripe line "... booking, 2 rings (deposit)"; default output equals today's strings exactly; bad units refused in the owner's words; change list shows the unit and "per ring". "box" -> boxes, "baby" -> babies.

### Task 3: Booking takes certificates (Worker)

**Files:** `src/booking/api.ts`, `src/content/booking-emails.ts`, `worker/booking/{checkout,metadata,fulfil,release,cleanup,confirm,routes,events,emails,ledger,unhandled,deps}.ts`, new `worker/booking/certificate.ts` (the booking side of redemption: context, hooks, lookup route), `worker/gift-cards/sheet-copy.ts`, `worker/{sheets,apps-script,contact}.ts`, `docs/apps-script/contact-sheet.gs`, new `worker/booking-certificates.test.ts` (copy the harness style of `worker/booking.test.ts`, with the fake ledger).

**Consumes:** Task 1, Task 2. **Produces (api.ts):**
```ts
export const GIFT_CERTIFICATE_PATH = "/api/booking/gift-certificate";
export type GiftCertificateAnswer = { ok: true; ending: string; balanceMinor: number; currency: string } | { ok: false; error: "not_found" | "expired" | "refunded" | "empty" | "rate_limited" | "rejected" | "unavailable" };
// CheckoutRequest gains giftCode?: string; giftApplied?: number
// CheckoutAnswer gains { ok: false; error: "gift_changed"; balanceMinor: number } and { ok: false; error: "gift_refused"; problem: "not_found" | "expired" | "refunded" | "empty" }
// BookingSummary gains certificateText: string ("" default; e.g. "$249.00 from gift certificate ending JKMN, $249.00 left on it")
// Booking gains gift: { code: string; appliedMinor: number; leftMinor: number; accountId: string } | null, metadata key `gift` = "CODE:applied:left:account"
// worker/booking/metadata.ts: cardMinor(booking), laterMinor(booking)
```
- [ ] Behaviour G6 to G13. Tests (real routes): part paid, fully covered (no Stripe page, booked answer, marked spent), pay-later service, deposit plus later, minimum rule, `gift_changed`, each refusal, two at once for one code on different times (one 200, one refused, balance right), same race with a lock that grants everyone, expired webhook twice, release route, cron, abandoned checkout then immediate reuse, take answer lost, session create fails, calendar hold fails, calendar write fails on a covered booking, webhook amount = card share (mismatch if not), clash keeps the take and the owner email says what the certificate paid, setting turned off mid-flight, off = 18 cells and unknown-key refusal and 404 lookup, on = 20 cells, emails and lead text, at most 50 metadata keys in the worst case, no code in any log line.
- [ ] Apps Script: `{ secret, tab, use: { code, used, balance } }` on the two gift card tabs updates columns N and O of the row whose column B is the code, as plain text; anything else as today. Service account: read column B, PUT `N<row>:O<row>` RAW. Failure only logs `certificate_copy_failed`.

### Task 4: The checkout step (page)

**Files:** `src/content/booking.ts`, `src/lib/booking-flow.ts`, `src/lib/booking.ts`, `src/blocks/types.ts`, showcase wiring, `src/components/hl/BookingFlow.tsx`, new `src/components/hl/booking/GiftCode.tsx` with `gift-code-slot.tsx`/`gift-code-slot-on.tsx`, `BookingSummary.tsx`, `BookingThanks.tsx`, `next.config.ts`, `tests/a11y/booking.spec.ts`.
- [ ] `BookingView.giftCodes: boolean`. A labelled input and "Apply" button inside the details form (its Enter does not submit the booking), shown when the service has a price; states: applied with "Remove", each problem as a field error tied with `aria-describedby`, status announced. Amounts follow the service and party live through `redeemSplit`. Button: "Pay $X now" or "Confirm booking"; note "Nothing is charged to a card." when covered. `gift_changed` and `gift_refused` handled.
- [ ] Off in production: the slot renders nothing and ships no code (check the build's chunks). Axe clean at 390 and 1440 in every state; keyboard-only walk.

### Task 5: Owner's tools

**Files:** `worker/editor/{tools,tool-schemas,types,factory,service,instructions}.ts`, new `worker/editor/certificates.ts` + test.
- [ ] `get_gift_certificate { code }`; `use_gift_certificate { code, amount, balance_seen, note, owner_confirmation }` (G14). Amount is "all" or "249.00". Not set up, no key, wrong code, changed balance, too much: plain sentences. Both update the Sheet copy. Neither settles with a calendar (no event hook): such takes show as "held by a booking in progress".

### Task 6: Backfill script

**Files:** `scripts/backfill-gift-certificates.mjs`, test, `package.json` script `backfill:certificates`.
- [ ] G15. Tests with a fake fetch: dry run sends no POST; `--write` without a balance source refused; CSV parsing (quoted cells, "$1,250.00"); Balance wins; Used only = skipped; refunded skipped; other site or mode skipped; second run opens nothing; a live key with `--mode preview` refused; prints only the last four characters of a code.

### Task 7: Docs

`docs/PAYMENTS.md` (ledger choice and reason, permissions, set-up, test walk, refunds, limits), `docs/BOOKING.md`, `docs/EDITING.md`, `docs/SECRETS.md`, `docs/LAUNCH-CHECKLIST.md`, `AGENTS.md`, README line, `docs/STATUS.md`.
