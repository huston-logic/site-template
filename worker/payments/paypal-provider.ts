import type { PaymentCurrency } from "../../src/payments/config.ts";
import { log } from "../env.ts";
import { captureOrder, createOrder, getOrder, type PayPalKeys, type PayPalOrder } from "./paypal.ts";
import { createSheetLedger } from "./sheet-ledger.ts";
import type { OrderRow, SheetStore } from "./sheet-store.ts";
import type { CaptureResult, CheckoutParams, Outcome, PaymentProvider, PaymentSession } from "./types.ts";

/**
 * PayPal as a `PaymentProvider` (PayPal design P2 to P8). PayPal holds the money and the order; the "PayPal orders" row in the
 * client's Sheet holds what the sale is, its state and its step marks. The Worker is the only one that can capture, and only from a
 * row that is not `closed`, so a closed row can never be charged.
 */

/** PayPal lets an order be captured for three hours. */
const ORDER_SECONDS = 3 * 3600;
/** A row left `capturing` is closed only this long after its deadline: no capture call is still running by then. */
const CAPTURING_EXTRA_SECONDS = 15 * 60;
/** How far back the timer looks: a pending payment can take weeks, and the owner is told after a day (worker/payments/finish.ts). */
const UNFINISHED_DAYS = 30;

interface Details {
  metadata: Record<string, string>;
  /** Unix seconds after which the row is closed. */
  deadline: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function parseDetails(json: string): Details | null {
  try {
    const data: unknown = JSON.parse(json);
    if (!isRecord(data) || typeof data["deadline"] !== "number" || !isRecord(data["metadata"])) return null;
    const metadata: Record<string, string> = {};
    for (const [key, value] of Object.entries(data["metadata"])) if (typeof value === "string") metadata[key] = value;
    return { metadata, deadline: data["deadline"] };
  } catch {
    return null;
  }
}

/** `pp_` and 32 hex characters. */
export function newReference(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  return `pp_${Array.from(random(16), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

const TAKEN = new Set(["COMPLETED", "PENDING", "REFUNDED", "PARTIALLY_REFUNDED"]);
/** The capture that took (or is taking) the money, if any. */
const taken = (order: PayPalOrder | null) => order?.captures.find((capture) => TAKEN.has(capture.status)) ?? null;
/** True only when PayPal's own record says plainly that no money moved. Anything it words in a way this code does not know is not that. */
const untaken = (order: PayPalOrder) => order.status !== "COMPLETED" && order.captures.every((capture) => capture.status === "DECLINED" || capture.status === "FAILED");
/** PayPal's words for a capture that did not and will not happen. Any other refusal is unclear, and an unclear capture is never called off. */
const REFUSALS = new Set(["INSTRUMENT_DECLINED", "ORDER_NOT_APPROVED", "PAYER_ACTION_REQUIRED", "ORDER_EXPIRED", "PAYMENT_DENIED"]);

export interface PayPalOptions {
  keys: PayPalKeys;
  store: SheetStore;
  site: string;
  currency: PaymentCurrency;
  now?: () => number;
}

export function createPayPalProvider({ keys, store, site, currency, now = Date.now }: PayPalOptions): PaymentProvider {
  const nowSeconds = () => Math.floor(now() / 1000);

  const figures = (capture: PayPalOrder["captures"][number] | null) => ({ paymentStatus: capture?.status === "COMPLETED" ? "paid" : "unpaid", amountTotal: capture?.amountMinor ?? null, currency: capture?.currency ?? null });

  function toSession(row: OrderRow, details: Details, order: PayPalOrder | null, status: "open" | "complete" | "expired"): PaymentSession {
    const capture = taken(order);
    return {
      id: row.reference,
      status,
      ...figures(capture),
      created: row.started,
      expiresAt: details.deadline,
      metadata: details.metadata,
      payment: { id: row.order, metadata: row.steps, paidAt: capture?.at ?? null },
      approved: order?.status === "APPROVED",
    };
  }

  /** The row and PayPal's own word on the order, or a failure. PayPal's order must carry this row's reference. */
  async function load(reference: string): Promise<Outcome<{ row: OrderRow; details: Details; order: PayPalOrder | null } | null>> {
    const read = await store.readOrder(reference);
    if (!read.ok) return read;
    const row = read.value;
    if (row === null) return { ok: true, value: null };
    const details = parseDetails(row.details);
    if (!details) return { ok: false, status: 200, code: "bad_row" };
    const found = await getOrder(keys, row.order);
    if (!found.ok) return found;
    if (found.value && found.value.customId !== null && found.value.customId !== reference) return { ok: false, status: 200, code: "bad_order" };
    return { ok: true, value: { row, details, order: found.value } };
  }

  const provider: PaymentProvider = {
    async createCheckout(params: CheckoutParams) {
      const reference = newReference();
      const created = await createOrder(keys, { reference, currency: params.currency, amountMinor: params.amountMinor, description: params.productName, returnUrl: params.successUrl.replace("{CHECKOUT_SESSION_ID}", reference), cancelUrl: params.cancelUrl });
      if (!created.ok) return created;
      // A booking's order is over when its hold is (31 minutes, as Stripe's page is); a gift card's when PayPal's own is.
      const deadline = params.expiresAt ?? nowSeconds() + ORDER_SECONDS;
      const saved = await store.openOrder({ reference, order: created.value.id, startedIso: new Date(now()).toISOString(), details: JSON.stringify({ deadline, metadata: params.metadata }) });
      // Without its row the order could not be finished, so its page is never shown; unapproved, it dies by itself.
      if (!saved) return { ok: false, status: 0, code: "row_not_saved" };
      return { ok: true, value: { id: reference, url: created.value.url } };
    },

    async readSession(reference) {
      const loaded = await load(reference);
      if (!loaded.ok) return loaded;
      if (loaded.value === null) return { ok: true, value: null };
      const { row, details, order } = loaded.value;
      if (taken(order) || row.state === "done") return { ok: true, value: toSession(row, details, order, "complete") };
      if (row.state === "closed") return { ok: true, value: toSession(row, details, order, "expired") };
      // Past its deadline the row is closed here, under the script lock, before anyone is told it is over: a capture that started first wins.
      // A row whose capture may have gone through is closed only on PayPal's plain word that it did not.
      const over = row.state === "open" ? order === null || untaken(order) : order !== null && untaken(order);
      if (over && nowSeconds() > details.deadline + (row.state === "capturing" ? CAPTURING_EXTRA_SECONDS : 0)) {
        const closed = await store.moveOrder(reference, [row.state], "closed");
        if (closed.ok && closed.value.moved) return { ok: true, value: toSession(row, details, order, "expired") };
      }
      return { ok: true, value: toSession(row, details, order, "open") };
    },

    writeMarks: (paymentId, marks) => store.markOrder(paymentId, marks),

    async expireSession(reference) {
      const moved = await store.moveOrder(reference, ["open"], "closed");
      return moved.ok;
    },

    async capture(session): Promise<CaptureResult> {
      const orderId = session.payment?.id;
      if (!orderId) return { kind: "unclear" };
      // Claimed under the script lock first: from here no cancel, deadline or timer can close the row under the capture.
      const claimed = await store.moveOrder(session.id, ["open", "capturing"], "capturing");
      if (!claimed.ok) return { kind: "unclear" };
      if (!claimed.value.moved) {
        // Not ours to claim: another tab may have finished it all a moment ago, which must never read as "closed".
        const again = await provider.readSession(session.id);
        if (!again.ok || again.value === null) return { kind: "unclear" };
        return again.value.status === "complete" ? { kind: "captured", session: again.value, first: false } : { kind: "closed" };
      }
      const result = await captureOrder(keys, orderId);
      const refused = result.ok || (result.code !== null && REFUSALS.has(result.code));
      let order: PayPalOrder | null;
      if (result.ok) order = result.value;
      else {
        const again = await getOrder(keys, orderId);
        if (!again.ok) return { kind: "unclear" };
        order = again.value;
      }
      const capture = taken(order);
      if (capture) return { kind: "captured", session: { ...session, status: "complete", ...figures(capture), approved: false, payment: { ...session.payment, id: orderId, metadata: session.payment?.metadata ?? {}, paidAt: capture.at } }, first: claimed.value.was === "open" };
      if (!refused || order === null || !untaken(order)) return { kind: "unclear" };
      // A refused order is over: closed, so it can never be charged later. A new try is a new checkout.
      const closed = await store.moveOrder(session.id, ["capturing"], "closed");
      log("capture_refused");
      return closed.ok ? { kind: "declined" } : { kind: "unclear" };
    },

    async unfinished() {
      const found = await store.unfinished(new Date(now() - UNFINISHED_DAYS * 86_400_000).toISOString());
      return found.ok ? found.value : [];
    },

    async finish(reference) {
      const moved = await store.moveOrder(reference, ["capturing"], "done");
      if (!moved.ok) log("order_finish_failed");
    },

    ledger: createSheetLedger({ keys, store, site, mode: keys.mode, currency }),
  };
  return provider;
}
