import { call, encodeForm } from "./stripe.ts";
import type { LedgerEntry, Outcome, ValueLedger } from "./types.ts";

/**
 * The certificate ledger on Stripe (gift certificate redemption design, "Approaches considered"). One Customer per
 * certificate: its balance transactions are the entries, and a Product whose id is made from the code is the index that finds the
 * Customer. This file is the only place Stripe's sign is converted: Stripe counts a CREDIT as negative, the Worker counts value
 * (money left on the certificate) as positive. Reads are always the full listing; a listing longer than `MAX_PAGES` pages is a
 * failure, never a partial sum. Nothing here is logged but what `call` logs: fixed event names and status codes.
 */

const PAGE_SIZE = 100;
const MAX_PAGES = 20;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function textMap(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (isRecord(value)) for (const [key, text] of Object.entries(value)) if (typeof text === "string") out[key] = text;
  return out;
}

const bad = (code: string): { ok: false; status: number; code: string } => ({ ok: false, status: 200, code });
const id = (text: string): string => encodeURIComponent(text);

function toEntry(raw: unknown): LedgerEntry | null {
  if (!isRecord(raw)) return null;
  const { id: entryId, amount, currency, created } = raw;
  if (typeof entryId !== "string" || typeof amount !== "number" || !Number.isSafeInteger(amount) || typeof currency !== "string" || typeof created !== "number") return null;
  return { id: entryId, valueMinor: -amount || 0, currency, created, metadata: textMap(raw["metadata"]) };
}

export function createStripeLedger(key: string): ValueLedger {
  return {
    async readIndex(indexId) {
      const result = await call(key, "GET", `/products/${id(indexId)}`, null);
      if (!result.ok) return result.status === 404 ? { ok: true, value: null } : result;
      return { ok: true, value: { metadata: textMap(result.value["metadata"]) } };
    },

    async createIndex(indexId, name, metadata, idempotencyKey) {
      const result = await call(key, "POST", "/products", encodeForm({ id: indexId, name, active: false, metadata }), idempotencyKey);
      return result.ok ? { ok: true, value: true } : result;
    },

    async createAccount(name, metadata, idempotencyKey) {
      const result = await call(key, "POST", "/customers", encodeForm({ name, metadata }), idempotencyKey);
      if (!result.ok) return result;
      return typeof result.value["id"] === "string" ? { ok: true, value: { id: result.value["id"] } } : bad("bad_customer");
    },

    async entries(accountId) {
      const newestFirst: LedgerEntry[] = [];
      let after: string | null = null;
      for (let page = 1; page <= MAX_PAGES; page++) {
        const query = new URLSearchParams({ limit: String(PAGE_SIZE), ...(after ? { starting_after: after } : {}) });
        const result: Outcome<Record<string, unknown>> = await call(key, "GET", `/customers/${id(accountId)}/balance_transactions?${query.toString()}`, null);
        if (!result.ok) return result;
        const data = result.value["data"];
        if (!Array.isArray(data)) return bad("bad_list");
        for (const raw of data) {
          const entry = toEntry(raw);
          if (!entry) return bad("bad_entry");
          newestFirst.push(entry);
        }
        if (result.value["has_more"] !== true) return { ok: true, value: newestFirst.reverse() };
        const last = newestFirst.at(-1);
        if (!last || last.id === after) return bad("bad_list");
        after = last.id;
      }
      return bad("too_many_entries");
    },

    async post(accountId, entry, idempotencyKey) {
      const body = encodeForm({ amount: -entry.valueMinor, currency: entry.currency, description: entry.description, metadata: entry.metadata });
      const result = await call(key, "POST", `/customers/${id(accountId)}/balance_transactions`, body, idempotencyKey);
      if (!result.ok) return result;
      const { id: entryId, ending_balance: ending } = result.value;
      if (typeof entryId !== "string" || typeof ending !== "number" || !Number.isSafeInteger(ending)) return bad("bad_entry");
      return { ok: true, value: { id: entryId, balanceMinor: -ending || 0 } };
    },

    async annotate(accountId, entryId, description, metadata) {
      const result = await call(key, "POST", `/customers/${id(accountId)}/balance_transactions/${id(entryId)}`, encodeForm({ description, metadata }));
      return result.ok;
    },

    async readPayment(paymentId) {
      const query = new URLSearchParams({ "expand[]": "latest_charge" });
      const result = await call(key, "GET", `/payment_intents/${id(paymentId)}?${query.toString()}`, null);
      if (!result.ok) return result.status === 404 ? { ok: true, value: null } : result;
      const charge = result.value["latest_charge"];
      if (!isRecord(charge) || typeof charge["amount_refunded"] !== "number") return bad("no_charge");
      return { ok: true, value: { refundedMinor: charge["amount_refunded"], disputed: charge["disputed"] === true, metadata: textMap(result.value["metadata"]) } };
    },
  };
}
