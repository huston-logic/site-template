import type { PaymentCurrency } from "../../src/payments/config.ts";

/** What a product asks of the provider: one hosted payment page for one line. */
export interface CheckoutParams {
  currency: PaymentCurrency;
  amountMinor: number;
  productName: string;
  customerEmail: string;
  /** May hold the provider's session placeholder, `{CHECKOUT_SESSION_ID}`. */
  successUrl: string;
  cancelUrl: string;
  /** Text values only, each at most 500 characters. Copied to the payment, where the step marks also live. */
  metadata: Record<string, string>;
  /** Unix seconds. Booking sets it (the page closes after 30 minutes); omitted, the provider's own default applies. */
  expiresAt?: number;
  /** Booking only: the payment page offers cards and nothing slower, so a payment can only complete before the page closes. */
  cardOnly?: boolean;
}

/** A hosted payment page as the Worker reads it back (only the fields it uses). */
export interface PaymentSession {
  id: string;
  /** "complete" once the buyer has finished, "open" while they are still on the page, "expired" after the time limit. */
  status: string;
  /** "paid" is the only value that releases anything. */
  paymentStatus: string;
  amountTotal: number | null;
  /** Lower case, as Stripe sends it. */
  currency: string | null;
  /** Unix seconds. */
  created: number;
  /** Unix seconds the page closes, or null when the provider did not say. */
  expiresAt: number | null;
  metadata: Record<string, string>;
  payment: { id: string; metadata: Record<string, string>; /** Unix seconds the money was taken, when the provider says. */ paidAt: number | null } | null;
  /** PayPal only: the buyer has said yes on PayPal's page, so the Worker may capture. */
  approved?: boolean;
}

/**
 * What a capture came to (PayPal only). `captured`: the money is taken (or, rarely, pending); `first` is true for the one call that
 * took the order from open. `declined`: PayPal said no, nothing is charged and the order is closed. `closed`: the order was closed first and is never
 * charged. `unclear`: no clear answer, so ask again; a repeat never takes the money twice.
 */
export type CaptureResult = { kind: "captured"; session: PaymentSession; first: boolean } | { kind: "declined" | "closed" | "unclear" };

/** A failed provider call. `status` is the HTTP status, or 0 when the provider could not be reached. `code` is the provider's fixed error code, safe to log. */
export type Failure = { ok: false; status: number; code: string | null };
export type Outcome<T> = { ok: true; value: T } | Failure;

/** One line of a certificate account's ledger. `valueMinor` is positive when it ADDS money to the certificate and negative when it takes some away (the provider's own sign is converted in worker/payments/stripe-ledger.ts only). */
export interface LedgerEntry {
  id: string;
  valueMinor: number;
  currency: string;
  /** Unix seconds. */
  created: number;
  metadata: Record<string, string>;
}

/**
 * A running balance per account, kept by the provider (gift certificate redemption design, "the ledger"): the balance is
 * always the sum of the entries, never a remembered figure. An `index` record, found by a name made from the code, points at
 * the account. Every write takes a key so the provider drops an exact repeat.
 */
export interface ValueLedger {
  /** True when `post` itself refuses an overspend in one locked step (failure code `insufficient`), so a take needs no second look. */
  atomic?: boolean;
  /** `null` inside a successful outcome means no such index record. */
  readIndex(id: string): Promise<Outcome<{ metadata: Record<string, string> } | null>>;
  createIndex(id: string, name: string, metadata: Record<string, string>, key: string): Promise<Outcome<true>>;
  createAccount(name: string, metadata: Record<string, string>, key: string): Promise<Outcome<{ id: string }>>;
  /** Every entry, oldest first, across every page. A listing too long to read in full is a failure, never a partial answer. */
  entries(accountId: string): Promise<Outcome<LedgerEntry[]>>;
  post(accountId: string, entry: { valueMinor: number; currency: PaymentCurrency; description: string; metadata: Record<string, string> }, key: string): Promise<Outcome<{ id: string; balanceMinor: number }>>;
  /** Changes only an entry's note and metadata (the amount of an entry never changes). True when the provider accepted it. */
  annotate(accountId: string, entryId: string, description: string, metadata: Record<string, string>): Promise<boolean>;
  /** A payment's refunds, dispute and metadata. `null` inside a successful outcome means no such payment. */
  readPayment(id: string): Promise<Outcome<{ refundedMinor: number; disputed: boolean; metadata: Record<string, string> } | null>>;
}

export interface PaymentProvider {
  createCheckout(params: CheckoutParams, idempotencyKey: string): Promise<Outcome<{ id: string; url: string }>>;
  /** `null` inside a successful outcome means the provider has no such session. */
  readSession(sessionId: string): Promise<Outcome<PaymentSession | null>>;
  writeMarks(paymentId: string, marks: Record<string, string>): Promise<boolean>;
  /** Closes an open payment page. True when it is closed or was no longer open; false when the provider could not be asked. Callers read the session again to learn its real state. */
  expireSession(sessionId: string): Promise<boolean>;
  /** PayPal only: takes an approved order's money when the visitor is back. A provider without it takes the money on its own page. */
  capture?(session: PaymentSession): Promise<CaptureResult>;
  /** PayPal only: payments that were being captured and whose steps are not all done, for the timer to finish. */
  unfinished?(): Promise<string[]>;
  /** PayPal only: every step of this payment has run. */
  finish?(sessionId: string): Promise<void>;
  /** The certificate ledger. Used only while gift certificate redemption is on. */
  ledger: ValueLedger;
}
