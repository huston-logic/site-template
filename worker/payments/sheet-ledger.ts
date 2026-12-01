import type { PaymentCurrency } from "../../src/payments/config.ts";
import { getOrder, ORDER_ID, type PayPalKeys } from "./paypal.ts";
import type { CardRow, SheetStore } from "./sheet-store.ts";
import type { LedgerEntry, Outcome, ValueLedger } from "./types.ts";

/**
 * The certificate ledger on the client's Sheet, for a PayPal site (PayPal design P9 to P11). The Gift cards row IS the account:
 * nothing is opened and nothing is backfilled. The uses are rows on their own tab, and the Apps Script adds them up and refuses an
 * overspend in one locked run (`atomic`). `worker/gift-cards/redemption.ts` drives this and Stripe's ledger the same way.
 */

const INDEX = /^hl-gift-([a-z0-9]{12})$/;
const ACCOUNT = /^[A-Z0-9]{4}_[A-Z0-9]{4}_[A-Z0-9]{4}$/;
/** The owner's own word at the start of the Notes cell stops a code (a refund made by hand). */
const STOPPED = /^\s*(?:refund|void|cancel)/i;
const STOPPED_PAYMENT = "stopped";

const fail = (code: string): { ok: false; status: number; code: string } => ({ ok: false, status: 200, code });
const codeOfIndex = (id: string): string | null => {
  const letters = INDEX.exec(id)?.[1]?.toUpperCase();
  return letters ? `${letters.slice(0, 4)}-${letters.slice(4, 8)}-${letters.slice(8)}` : null;
};
/** A code as an account id: a booking's metadata keeps ids of letters, digits and underscores only. */
const accountOf = (code: string): string => code.replaceAll("-", "_");
const codeOfAccount = (id: string): string | null => (ACCOUNT.test(id) ? id.replaceAll("_", "-") : null);
const seconds = (iso: string): number => {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0;
};

export interface SheetLedgerOptions {
  keys: PayPalKeys;
  store: SheetStore;
  site: string;
  mode: string;
  currency: PaymentCurrency;
}

export function createSheetLedger({ keys, store, site, mode, currency }: SheetLedgerOptions): ValueLedger {
  const entriesOf = (card: CardRow): LedgerEntry[] => [
    { id: "open", valueMinor: card.faceMinor, currency, created: seconds(card.sold), metadata: { kind: "open", face: String(card.faceMinor) } },
    ...(card.earlierMinor > 0 ? [{ id: "earlier", valueMinor: -card.earlierMinor, currency, created: seconds(card.sold), metadata: { kind: "earlier" } }] : []),
    ...card.uses.map((use) => ({ id: use.entry, valueMinor: use.backMinor - use.usedMinor, currency, created: seconds(use.when), metadata: use.details })),
  ];

  return {
    atomic: true,

    async readIndex(indexId) {
      const code = codeOfIndex(indexId);
      if (code === null) return { ok: true, value: null };
      const read = await store.readCard(code);
      if (!read.ok) return read;
      const card = read.value;
      if (card === null) return { ok: true, value: null };
      // A last day that cannot be read refuses the code, like any other cell: it must never mean "no last day".
      if (card.until !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(card.until)) return fail("bad_until");
      const { until } = card;
      return {
        ok: true,
        value: { metadata: { customer: accountOf(code), face: String(card.faceMinor), currency, payment: STOPPED.test(card.notes) ? STOPPED_PAYMENT : card.payment || "none", site, mode, ...(until ? { expires: until } : {}) } },
      };
    },

    // A certificate's account is its row, written by the sale, so there is never one to open (worker/gift-cards/fulfil.ts).
    async createIndex() {
      return fail("no_row");
    },
    async createAccount() {
      return fail("no_row");
    },

    async entries(accountId) {
      const code = codeOfAccount(accountId);
      if (code === null) return fail("bad_account");
      const read = await store.readCard(code);
      if (!read.ok) return read;
      return read.value === null ? fail("no_row") : { ok: true, value: entriesOf(read.value) };
    },

    async post(accountId, entry, key) {
      const code = codeOfAccount(accountId);
      if (code === null || entry.currency !== currency) return fail("bad_account");
      const posted = await store.postUse(code, { entry: key, usedMinor: Math.max(0, -entry.valueMinor), backMinor: Math.max(0, entry.valueMinor), what: entry.description, details: entry.metadata });
      return posted.ok ? { ok: true, value: { id: key, balanceMinor: posted.value.balanceMinor } } : posted;
    },

    async annotate(accountId, entryId, description, metadata) {
      const code = codeOfAccount(accountId);
      return code !== null && store.noteUse(code, entryId, description, metadata);
    },

    async readPayment(id): Promise<Outcome<{ refundedMinor: number; disputed: boolean; metadata: Record<string, string> } | null>> {
      const answer = (refunded: boolean) => ({ ok: true as const, value: { refundedMinor: refunded ? 1 : 0, disputed: false, metadata: {} } });
      if (id === STOPPED_PAYMENT) return answer(true);
      // A sale PayPal does not know (sold earlier, or written by the owner) is stopped by its Notes cell only.
      if (!ORDER_ID.test(id)) return answer(false);
      const read = await getOrder(keys, id);
      // An order id PayPal calls malformed is not one of its orders (a word the owner typed): as for one it does not know.
      if (!read.ok) return read.status === 400 || read.status === 422 ? answer(false) : read;
      return answer(read.value?.captures.some((capture) => capture.status === "REFUNDED" || capture.status === "PARTIALLY_REFUNDED") ?? false);
    },
  };
}
