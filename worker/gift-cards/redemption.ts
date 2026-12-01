import type { PaymentCurrency } from "../../src/payments/config.ts";
import { localParts } from "../../src/booking/zone.ts";
import type { LedgerEntry, Outcome, ValueLedger } from "../payments/types.ts";

/**
 * The only code that opens, reads, takes or gives back the value of a gift certificate (gift certificate redemption design,
 * G2 to G9). The ledger behind it is one Stripe Customer per certificate, found through a Product whose id is made from the
 * code (`worker/payments/stripe-ledger.ts`). Everything here works in VALUE: positive is money left on the certificate.
 *
 * Rules that make it safe without a database or a lock:
 * - The balance is the sum of every entry, read fresh. No remembered figure is ever trusted.
 * - A take is "post, then list": after debiting, the whole ledger is read again, and if the sum of everything is below zero the
 *   take gives itself back. Whoever posts second always sees both, so two takes that cannot both fit never both stand, with or
 *   without a lock, and whatever order Stripe lists them in (it documents none for two entries of one second, so a rule that
 *   picked a winner by place could pick two). Two that race without the lock may both be refused: that is the safe side.
 * - Every write has a key made from what it is for, and a give-back first looks for an earlier give-back of the same take,
 *   because Stripe forgets keys after 24 hours.
 * - A take is never edited into a give-back: a give-back is a new entry that names the take it undoes (`of`).
 * - A ledger that is `atomic` (a PayPal site's Sheet) refuses an overspend inside the one call, so a take there is that call alone.
 * - Nothing here is logged except through the ledger client (fixed event names, status codes). No code, name or amount.
 */

export interface LedgerContext {
  ledger: ValueLedger;
  /** The Worker name of this site: a certificate bought on another site is not found. */
  site: string;
  /** "production" or "preview": a certificate bought in one is not found in the other. */
  mode: string;
  currency: PaymentCurrency;
  /** The business's IANA zone: a certificate's last day is judged in it. */
  timeZone: string;
  /** Milliseconds, like `Date.now`. */
  now: () => number;
}

export interface Account {
  code: string;
  accountId: string;
  /** What the certificate was sold for. */
  faceMinor: number;
  /** The sale's payment id, read again on every lookup so a refund stops the code. */
  paymentId: string;
  /** The last day it works, YYYY-MM-DD in the business's zone, or null when it does not expire. */
  expires: string | null;
}

export interface Balance {
  /** What can be used now (the sum of every entry). */
  availableMinor: number;
  /** Taken by a booking that is not finished: its payment page is open, or its events are being written. */
  heldMinor: number;
  /** Used: finished bookings, the owner's use by hand and any other manual change. */
  spentMinor: number;
  /** What it opened with. `openingMinor = availableMinor + heldMinor + spentMinor`. */
  openingMinor: number;
  /** What it was sold for (the open entry says). More than `openingMinor` when some was used by hand before its account was opened. */
  faceMinor: number;
}

export type CodeProblem = "not_found" | "expired" | "refunded" | "unavailable";

// ---- names and keys -----------------------------------------------------------------------------------------------

/** The Product id that indexes a code: `hl-gift-` and its 12 letters, lower case. Unique across the Stripe account for ever. */
const productId = (code: string): string => `hl-gift-${code.replaceAll("-", "").toLowerCase()}`;

/** A fixed-length stand-in for the code inside an idempotency key (Stripe advises against sensitive data in keys). */
async function codeHash(code: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`gift-certificate:${code}`)));
  return Array.from(bytes.subarray(0, 12), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const cap = (text: string, max: number): string => (text.length > max ? text.slice(0, max) : text);
const kindOf = (entry: LedgerEntry): string => entry.metadata["kind"] ?? "";
const sum = (entries: LedgerEntry[]): number => entries.reduce((total, entry) => total + entry.valueMinor, 0);

/** Every entry, or a failure. An entry in another currency (a Dashboard adjustment) is a failure too: it must never be summed as ours. */
async function entriesOf(ctx: LedgerContext, accountId: string): Promise<Outcome<LedgerEntry[]>> {
  const listed = await ctx.ledger.entries(accountId);
  if (listed.ok && listed.value.some((entry) => entry.currency !== ctx.currency)) return { ok: false, status: 200, code: "mixed_currency" };
  return listed;
}

/** The take for a ref that has not been given back, if any. */
function holdOf(entries: LedgerEntry[], ref: string): LedgerEntry | undefined {
  return entries.find((entry) => kindOf(entry) === "hold" && entry.metadata["ref"] === ref);
}
const releaseOf = (entries: LedgerEntry[], holdId: string): LedgerEntry | undefined => entries.find((entry) => kindOf(entry) === "release" && entry.metadata["of"] === holdId);

// ---- opening ------------------------------------------------------------------------------------------------------

export interface OpenInput {
  code: string;
  faceMinor: number;
  openingMinor: number;
  currency: PaymentCurrency;
  paymentId: string;
  /** ISO time of the sale. */
  soldIso: string;
  expires: string | null;
  /** The account the sale already has (its `hl_account` mark): reused, so a deleted Product can never mint a second balance. */
  existingAccountId?: string;
}

/**
 * Opens the certificate's account once, however often this runs. If the index Product exists its Customer wins. Otherwise the
 * Customer is created (or reused), given its opening credit unless it already has one, and the Product is written LAST: its id
 * is unique, so of two runs that race, exactly one writes it and the other reads it and uses its Customer. After any failed
 * create the Product is read; a duplicate-error code is never trusted.
 */
export async function openAccount(ctx: LedgerContext, input: OpenInput): Promise<{ ok: true; accountId: string; opened: boolean } | { ok: false }> {
  const index = productId(input.code);
  const hash = await codeHash(input.code);
  const winner = async (): Promise<{ ok: true; accountId: string; opened: boolean } | { ok: false }> => {
    const read = await ctx.ledger.readIndex(index);
    const customer = read.ok ? read.value?.metadata["customer"] : undefined;
    return customer ? { ok: true, accountId: customer, opened: false } : { ok: false };
  };

  const existing = await ctx.ledger.readIndex(index);
  if (!existing.ok) return { ok: false };
  if (existing.value) {
    const customer = existing.value.metadata["customer"];
    return customer ? { ok: true, accountId: customer, opened: false } : { ok: false };
  }

  let accountId = input.existingAccountId;
  if (!accountId) {
    const created = await ctx.ledger.createAccount(`Gift certificate ${input.code}`, { kind: "gift_certificate", site: ctx.site, mode: ctx.mode, payment: input.paymentId }, `gift-account-${hash}`);
    if (!created.ok) return { ok: false };
    accountId = created.value.id;
  }

  const listed = await entriesOf(ctx, accountId);
  if (!listed.ok) return { ok: false };
  if (!listed.value.some((entry) => kindOf(entry) === "open")) {
    const credit = await ctx.ledger.post(accountId, { valueMinor: input.openingMinor, currency: input.currency, description: `Gift certificate ${input.code}: opening balance`, metadata: { kind: "open", payment: input.paymentId, face: String(input.faceMinor) } }, `gift-open-${hash}`);
    if (!credit.ok) return { ok: false };
  }

  const metadata: Record<string, string> = {
    customer: accountId,
    face: String(input.faceMinor),
    currency: input.currency,
    payment: input.paymentId,
    site: ctx.site,
    mode: ctx.mode,
    sold: input.soldIso,
    ...(input.expires ? { expires: input.expires } : {}),
  };
  const written = await ctx.ledger.createIndex(index, `Gift certificate ${input.code}`, metadata, `gift-index-${hash}`);
  if (written.ok) return { ok: true, accountId, opened: true };
  return winner();
}

// ---- finding ------------------------------------------------------------------------------------------------------

type Located = { ok: true; account: Account; problem: "expired" | "refunded" | null } | { ok: false; problem: "not_found" | "unavailable" };

/**
 * The one lookup behind `findAccount` and `findAccountForOwner`. It finds the account and names what stops it working, if anything:
 * an expired certificate is judged before the sale is read (as ever), then a sale refunded in any amount or disputed.
 */
async function locate(ctx: LedgerContext, code: string): Promise<Located> {
  const index = await ctx.ledger.readIndex(productId(code));
  if (!index.ok) return { ok: false, problem: "unavailable" };
  if (!index.value) return { ok: false, problem: "not_found" };
  const md = index.value.metadata;
  if (md["site"] !== ctx.site || md["mode"] !== ctx.mode || md["currency"] !== ctx.currency) return { ok: false, problem: "not_found" };
  const face = Number(md["face"]);
  const accountId = md["customer"];
  const paymentId = md["payment"];
  if (!accountId || !paymentId || !Number.isSafeInteger(face) || face < 0) return { ok: false, problem: "unavailable" };
  const expires = md["expires"] && /^\d{4}-\d{2}-\d{2}$/.test(md["expires"]) ? md["expires"] : null;
  const account: Account = { code, accountId, faceMinor: face, paymentId, expires };
  if (expires && localParts(ctx.now(), ctx.timeZone).date > expires) return { ok: true, account, problem: "expired" };
  const payment = await ctx.ledger.readPayment(paymentId);
  if (!payment.ok || payment.value === null) return { ok: false, problem: "unavailable" };
  return { ok: true, account, problem: payment.value.refundedMinor > 0 || payment.value.disputed ? "refunded" : null };
}

/**
 * The certificate a visitor's code names, or why not (G9). Another site's, another mode's and another currency's are "not_found",
 * so a code never says which. "refunded" covers a refund of any size and a dispute on the sale. Any call that fails, and a sale
 * the ledger cannot read, is "unavailable": a refusal, never a guess.
 */
export async function findAccount(ctx: LedgerContext, code: string): Promise<{ ok: true; account: Account } | { ok: false; problem: CodeProblem }> {
  const found = await locate(ctx, code);
  if (!found.ok) return found;
  return found.problem ? { ok: false, problem: found.problem } : { ok: true, account: found.account };
}

/** What the owner sees (G14): the account even when visitors are refused it, with the reason named, so the owner can still read it and settle it by hand. Nothing else differs from `findAccount`. */
export function findAccountForOwner(ctx: LedgerContext, code: string): Promise<Located> {
  return locate(ctx, code);
}

// ---- reading ------------------------------------------------------------------------------------------------------

/** Splits entries into what is available, held and spent. A take that was given back, and its give-back, cancel and count as neither. */
function balanceOf(entries: LedgerEntry[]): Balance {
  const holdIds = new Set(entries.filter((entry) => kindOf(entry) === "hold").map((entry) => entry.id));
  const undone = new Set(entries.filter((entry) => kindOf(entry) === "release" && holdIds.has(entry.metadata["of"] ?? "")).map((entry) => entry.metadata["of"] ?? ""));
  let opening = 0;
  let face = 0;
  let held = 0;
  let spent = 0;
  for (const entry of entries) {
    const kind = kindOf(entry);
    if (kind === "open") {
      opening += entry.valueMinor;
      const sold = Number(entry.metadata["face"]);
      face += Number.isSafeInteger(sold) && sold >= entry.valueMinor ? sold : entry.valueMinor;
    }
    else if (kind === "hold" && undone.has(entry.id)) continue;
    else if (kind === "release" && undone.has(entry.metadata["of"] ?? "")) continue;
    else if (kind === "hold" && entry.metadata["state"] !== "spent") held -= entry.valueMinor;
    else spent -= entry.valueMinor;
  }
  return { availableMinor: sum(entries), heldMinor: held, spentMinor: spent, openingMinor: opening, faceMinor: face };
}

export async function readBalance(ctx: LedgerContext, accountId: string): Promise<Outcome<Balance>> {
  const listed = await entriesOf(ctx, accountId);
  return listed.ok ? { ok: true, value: balanceOf(listed.value) } : listed;
}

// ---- taking and giving back ------------------------------------------------------------------------------------------

/** Posts the give-back of one entry (a take or an owner's use). Safe to repeat: a key for the entry, and an earlier give-back is looked for first. */
async function undo(ctx: LedgerContext, accountId: string, entries: LedgerEntry[], target: LedgerEntry, description: string, ref: string): Promise<boolean> {
  if (releaseOf(entries, target.id)) return true;
  const posted = await ctx.ledger.post(accountId, { valueMinor: -target.valueMinor, currency: ctx.currency, description, metadata: { kind: "release", of: target.id, ref } }, `gift-release-${target.id}`);
  return posted.ok;
}

/**
 * Gives a take back. True when no take of this ref still stands: it never existed, it was already given back, or it is given back
 * now. False when the ledger could not be read or written (the caller leaves it; settling on the next read finishes it), and for a
 * take that is marked spent, which is final.
 */
export async function giveBack(ctx: LedgerContext, accountId: string, ref: string): Promise<boolean> {
  const listed = await entriesOf(ctx, accountId);
  if (!listed.ok) return false;
  const hold = holdOf(listed.value, ref);
  if (!hold) return true;
  if (releaseOf(listed.value, hold.id)) return true;
  if (hold.metadata["state"] === "spent") return false;
  return undo(ctx, accountId, listed.value, hold, `Given back to the certificate: booking ${ref}`, ref);
}

/** Marks a take as spent: the booking it paid for is finished. Changes only the entry's note and metadata. False when there is no standing take of this ref. */
export async function markSpent(ctx: LedgerContext, accountId: string, ref: string, description: string): Promise<boolean> {
  const listed = await entriesOf(ctx, accountId);
  if (!listed.ok) return false;
  const hold = holdOf(listed.value, ref);
  if (!hold || releaseOf(listed.value, hold.id)) return false;
  if (hold.metadata["state"] === "spent") return true;
  return ctx.ledger.annotate(accountId, hold.id, description, { state: "spent" });
}

export interface Take {
  /** The booking's reference: the same ref is the same take, and a ref that was given back is never taken again. */
  ref: string;
  valueMinor: number;
  /** The Stripe payment page the take waits on, or the calendar events it is writing (comma-joined ids). One or the other. */
  session?: string;
  events?: string[];
  /** Plain words the owner reads in the Stripe Dashboard. The same ref always gives the same text, so no time. */
  description: string;
}

/**
 * Takes value for a booking. "Post, then list" (see the top of this file): refuses when the balance is under the value, posts the
 * debit with its key, lists the ledger again and keeps the take only if it is there and the sum of everything is not below zero.
 * A failed post, a post whose answer is lost and a failed second listing all give this take back (best effort) and answer
 * "unavailable": nothing the caller was told can have been spent twice.
 */
export async function takeValue(ctx: LedgerContext, account: Account, take: Take): Promise<{ ok: true; entryId: string; leftMinor: number } | { ok: false; reason: "insufficient" | "unavailable" }> {
  if (!Number.isSafeInteger(take.valueMinor) || take.valueMinor <= 0 || !take.ref) return { ok: false, reason: "unavailable" };
  const metadata: Record<string, string> = { kind: "hold", ref: take.ref, ...(take.session ? { session: take.session } : {}), ...(take.events?.length ? { events: cap(take.events.join(","), 500) } : {}) };
  const key = cap(`gift-hold-${take.ref}`, 250);
  if (ctx.ledger.atomic) {
    // The ledger adds up and writes in one locked step (the Sheet, PayPal design P9), so one call is the whole take.
    const posted = await ctx.ledger.post(account.accountId, { valueMinor: -take.valueMinor, currency: ctx.currency, description: take.description, metadata }, key);
    if (posted.ok) return { ok: true, entryId: posted.value.id, leftMinor: posted.value.balanceMinor };
    if (posted.code === "insufficient") return { ok: false, reason: "insufficient" };
    await giveBack(ctx, account.accountId, take.ref);
    return { ok: false, reason: "unavailable" };
  }
  const before = await entriesOf(ctx, account.accountId);
  if (!before.ok) return { ok: false, reason: "unavailable" };
  const earlier = holdOf(before.value, take.ref);
  if (earlier) {
    // The same take again: it stands (its answer was lost, or the caller repeated itself), or it was given back and is gone for good.
    if (releaseOf(before.value, earlier.id) || sum(before.value) < 0) return { ok: false, reason: "unavailable" };
    return { ok: true, entryId: earlier.id, leftMinor: sum(before.value) };
  }
  if (sum(before.value) < take.valueMinor) return { ok: false, reason: "insufficient" };

  const posted = await ctx.ledger.post(account.accountId, { valueMinor: -take.valueMinor, currency: ctx.currency, description: take.description, metadata }, key);
  if (!posted.ok) {
    await giveBack(ctx, account.accountId, take.ref);
    return { ok: false, reason: "unavailable" };
  }
  const after = await entriesOf(ctx, account.accountId);
  if (!after.ok) {
    await giveBack(ctx, account.accountId, take.ref);
    return { ok: false, reason: "unavailable" };
  }
  if (!after.value.some((entry) => entry.id === posted.value.id)) {
    await giveBack(ctx, account.accountId, take.ref);
    return { ok: false, reason: "unavailable" };
  }
  if (sum(after.value) < 0) {
    await giveBack(ctx, account.accountId, take.ref);
    return { ok: false, reason: "insufficient" };
  }
  return { ok: true, entryId: posted.value.id, leftMinor: sum(after.value) };
}

// ---- settling -----------------------------------------------------------------------------------------------------

export interface SettleHooks {
  /** What Stripe says of a payment page: "open", "complete", "expired", or "unknown" when it could not be told. */
  session(id: string): Promise<"open" | "complete" | "expired" | "unknown">;
  /** True when any of these calendar events exists, false when none does, null when the calendar could not be asked. */
  eventsExist(ids: string[]): Promise<boolean | null>;
}

/** At most this many open takes are judged in one read. */
const SETTLE_LIMIT = 10;
/** A take with no payment page is left this long, so a booking being written is never given back under it. */
const SETTLE_AFTER_SECONDS = 15 * 60;

/**
 * The last net for a take nobody gave back: whenever a code is looked up, each open take is judged (G8). With a page: expired
 * gives it back, complete marks it spent, open and unknown leave it. Without one and older than 15 minutes: none of its calendar
 * events exists gives it back, any exists marks it spent, and a calendar that cannot be asked leaves it. Best effort and silent.
 */
export async function settleTakes(ctx: LedgerContext, accountId: string, hooks: SettleHooks): Promise<void> {
  const listed = await entriesOf(ctx, accountId);
  if (!listed.ok) return;
  const open = listed.value.filter((entry) => kindOf(entry) === "hold" && entry.metadata["state"] !== "spent" && !releaseOf(listed.value, entry.id)).slice(0, SETTLE_LIMIT);
  for (const hold of open) {
    const ref = hold.metadata["ref"] ?? "";
    const session = hold.metadata["session"];
    if (session) {
      const state = await hooks.session(session);
      if (state === "complete") await ctx.ledger.annotate(accountId, hold.id, `Booking ${ref}, paid`, { state: "spent" });
      else if (state === "expired") await giveBack(ctx, accountId, ref);
      continue;
    }
    if (ctx.now() / 1000 - hold.created <= SETTLE_AFTER_SECONDS) continue;
    const ids = (hold.metadata["events"] ?? "").split(",").filter((id) => id !== "");
    const exist = ids.length === 0 ? false : await hooks.eventsExist(ids);
    if (exist === null) continue;
    if (exist) await ctx.ledger.annotate(accountId, hold.id, `Booking ${ref}, written to the calendar`, { state: "spent" });
    else await giveBack(ctx, accountId, ref);
  }
}

// ---- the owner ----------------------------------------------------------------------------------------------------

/**
 * The owner uses some of a certificate by hand (a phone booking, G14). The owner states the balance they were shown; if it is
 * not the balance now, nothing happens, so repeating the same words never takes twice. The key names how many entries the ledger
 * held (it only ever grows), so of two calls made at once Stripe accepts one: the other's body differs (each call writes its own
 * random id) and is refused. A later use that happens to see the same balance again (a top-up in the Dashboard, a use that was
 * given back) is a new one. Post-then-list as for a booking. A call undoes only the entry with its own id, so a refused or unlucky
 * call can never give back a use the owner was told stands.
 */
export async function useByHand(ctx: LedgerContext, account: Account, input: { valueMinor: number; balanceSeenMinor: number; note: string; /** Which owner, as an id that is not their email. */ by?: string }): Promise<{ ok: true; leftMinor: number } | { ok: false; reason: "changed" | "insufficient" | "unavailable" }> {
  if (!Number.isSafeInteger(input.valueMinor) || input.valueMinor <= 0) return { ok: false, reason: "unavailable" };
  const before = await entriesOf(ctx, account.accountId);
  if (!before.ok) return { ok: false, reason: "unavailable" };
  const balance = sum(before.value);
  if (balance !== input.balanceSeenMinor) return { ok: false, reason: "changed" };
  if (balance < input.valueMinor) return { ok: false, reason: "insufficient" };

  const at = String(before.value.length);
  const call = crypto.randomUUID();
  const ours = (entries: LedgerEntry[]): LedgerEntry | undefined => entries.find((entry) => kindOf(entry) === "owner" && entry.metadata["call"] === call);
  const giveUp = async (reason: "insufficient" | "unavailable"): Promise<{ ok: false; reason: "insufficient" | "unavailable" }> => {
    const listed = await entriesOf(ctx, account.accountId);
    const mine = listed.ok ? ours(listed.value) : undefined;
    if (listed.ok && mine) await undo(ctx, account.accountId, listed.value, mine, `Used by hand, given back: ${cap(input.note, 200)}`, "");
    return { ok: false, reason };
  };

  const posted = await ctx.ledger.post(
    account.accountId,
    { valueMinor: -input.valueMinor, currency: ctx.currency, description: `Used by hand: ${cap(input.note, 200)}`, metadata: { kind: "owner", call, note: cap(input.note, 200), ...(input.by ? { by: input.by } : {}) } },
    `gift-owner-${account.accountId}-${at}-${input.valueMinor}`,
  );
  if (!posted.ok) return giveUp("unavailable");
  const after = await entriesOf(ctx, account.accountId);
  if (!after.ok) return giveUp("unavailable");
  if (!after.value.some((entry) => entry.id === posted.value.id) || releaseOf(after.value, posted.value.id)) return giveUp("unavailable");
  if (sum(after.value) < 0) return giveUp("insufficient");
  return { ok: true, leftMinor: sum(after.value) };
}
