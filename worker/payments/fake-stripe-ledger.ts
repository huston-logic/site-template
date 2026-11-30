// TEST SUPPORT ONLY. Nothing in the shipped Worker imports this file (a test in redemption.test.ts reads the worker sources to prove it).
//
// A Stripe that keeps customer balances in memory, usable two ways:
//   1. directly, as a `ValueLedger` (worker/payments/types.ts), for tests of the redemption rules;
//   2. at the `fetch` level, through `handle(...)`, for tests of whole routes: a test's fetch mock hands every
//      https://api.stripe.com/v1 request for the Product, Customer, balance transaction and PaymentIntent paths to it and
//      falls through to its own fake when it answers `null`.
//
// It behaves like Stripe where the rules depend on it: a custom Product id is unique, balance transactions never change
// except their note and metadata, a listing is newest first and paged, and a POST with an idempotency key made before
// answers with the first result (and is refused if its body differs, as Stripe does). Test knobs:
//   - `gap`: awaited before every direct call, so two tasks really interleave between their calls.
//   - `dropAnswers(n)`: the next n POSTs are applied and then answer as a lost connection. Through `fetch` the client retries
//     once, so use 2 per logical call there.
//   - `failNext(op, n)`: the next n calls of one operation fail before they change anything.
//   - `forgetKeys()`: Stripe forgets idempotency keys after 24 hours; this does it now.
//   - raw state for assertions: `accounts`, `products`, `balanceOf`, `entriesOf`, plus `dashboardEntry` (an owner's manual
//     adjustment, with no metadata) and `deleteProduct`.
import type { PaymentCurrency } from "../../src/payments/config.ts";
import type { LedgerEntry, Outcome, ValueLedger } from "./types.ts";

export type LedgerOp = "readIndex" | "createIndex" | "createAccount" | "entries" | "post" | "annotate" | "readPayment";

interface StoredEntry {
  id: string;
  /** Stripe's sign: negative is credit. */
  amount: number;
  currency: string;
  created: number;
  description: string;
  metadata: Record<string, string>;
  ending: number;
}
interface Account { id: string; name: string; metadata: Record<string, string>; entries: StoredEntry[] }
interface Product { id: string; name: string; metadata: Record<string, string>; active: boolean }
interface Payment { refundedMinor: number; disputed: boolean; metadata: Record<string, string> }
interface Fail { fail: true; status: number; code: string | null }

const isFail = (value: unknown): value is Fail => typeof value === "object" && value !== null && (value as Fail).fail === true;
const failure = (status: number, code: string | null): Fail => ({ fail: true, status, code });

/** Stripe leaves a metadata value set to the empty string out. */
function cleanMetadata(metadata: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(metadata)) if (value !== "") out[key] = value;
  return out;
}

function fromForm(form: URLSearchParams, prefix: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of form) if (key.startsWith(prefix) && key.endsWith("]")) out[key.slice(prefix.length, -1)] = value;
  return cleanMetadata(out);
}

const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export class FakeStripeLedger implements ValueLedger {
  accounts = new Map<string, Account>();
  products = new Map<string, Product>();
  payments = new Map<string, Payment>();
  /** Awaited before every direct call. Replace it with `FakeStripeLedger.tick` to let other tasks run between calls. */
  gap: () => Promise<void> = async () => {};
  /** Entries per listing page through `fetch`, when the request does not ask for fewer. */
  pageSize = 100;
  /** Every operation applied, as "op", in order (replays and failures included), for call-list assertions. */
  calls: string[] = [];
  /** Seconds. Moved by the test. */
  clock = 1_800_000_000;

  private idem = new Map<string, { fingerprint: string; value: unknown }>();
  private dropped = 0;
  private failing = new Map<LedgerOp, number>();
  private seq = 0;

  static tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

  dropAnswers(count: number): void {
    this.dropped = count;
  }
  failNext(op: LedgerOp, count = 1): void {
    this.failing.set(op, count);
  }
  forgetKeys(): void {
    this.idem.clear();
  }

  // ---- raw state ----------------------------------------------------------------------------------------------

  /** Value left: positive is money on the certificate. */
  balanceOf(accountId: string): number {
    return -(this.accounts.get(accountId)?.entries.reduce((sum, entry) => sum + entry.amount, 0) ?? 0) || 0;
  }
  entriesOf(accountId: string): LedgerEntry[] {
    return (this.accounts.get(accountId)?.entries ?? []).map(toEntry);
  }
  /** What the owner does in the Stripe Dashboard ("Adjust balance"): an entry with no metadata of ours. Positive adds value. */
  dashboardEntry(accountId: string, valueMinor: number, currency = "usd"): void {
    this.addEntry(accountId, -valueMinor, currency, "Manual adjustment", {});
  }
  deleteProduct(id: string): void {
    this.products.delete(id);
  }
  setPayment(id: string, payment: Partial<Payment> = {}): void {
    this.payments.set(id, { refundedMinor: 0, disputed: false, metadata: {}, ...payment });
  }
  /** The account a Product's `customer` metadata names. */
  accountOfProduct(id: string): Account | undefined {
    const customer = this.products.get(id)?.metadata["customer"];
    return customer ? this.accounts.get(customer) : undefined;
  }

  // ---- the one place every operation goes through ---------------------------------------------------------------

  private apply<T>(op: LedgerOp, isPost: boolean, key: string | undefined, fingerprint: string, run: () => T | Fail): { ok: true; value: T } | Fail {
    this.calls.push(op);
    const planned = this.failing.get(op) ?? 0;
    if (planned > 0) {
      this.failing.set(op, planned - 1);
      return failure(500, "api_error");
    }
    let value: T | Fail;
    const before = key !== undefined ? this.idem.get(key) : undefined;
    if (before) {
      if (before.fingerprint !== fingerprint) return failure(400, "idempotency_error");
      value = before.value as T;
    } else {
      value = run();
      if (key !== undefined && !isFail(value)) this.idem.set(key, { fingerprint, value });
    }
    if (isPost && this.dropped > 0) {
      this.dropped -= 1;
      return failure(0, null);
    }
    return isFail(value) ? value : { ok: true, value };
  }

  private addEntry(accountId: string, amount: number, currency: string, description: string, metadata: Record<string, string>): StoredEntry | Fail {
    const account = this.accounts.get(accountId);
    if (!account) return failure(404, "resource_missing");
    this.seq += 1;
    const ending = account.entries.reduce((sum, entry) => sum + entry.amount, 0) + amount;
    const entry: StoredEntry = { id: `cbtxn_${this.seq}`, amount, currency, created: this.clock, description, metadata: cleanMetadata(metadata), ending };
    account.entries.push(entry);
    return entry;
  }

  private doReadIndex(id: string): { metadata: Record<string, string> } | null {
    const product = this.products.get(id);
    return product ? { metadata: { ...product.metadata } } : null;
  }
  private doCreateIndex(id: string, name: string, metadata: Record<string, string>): true | Fail {
    if (this.products.has(id)) return failure(400, "resource_already_exists");
    this.products.set(id, { id, name, metadata: cleanMetadata(metadata), active: false });
    return true;
  }
  private doCreateAccount(name: string, metadata: Record<string, string>): { id: string } {
    this.seq += 1;
    const id = `cus_${this.seq}`;
    this.accounts.set(id, { id, name, metadata: cleanMetadata(metadata), entries: [] });
    return { id };
  }
  private doAnnotate(accountId: string, entryId: string, description: string, metadata: Record<string, string>): true | Fail {
    const entry = this.accounts.get(accountId)?.entries.find((candidate) => candidate.id === entryId);
    if (!entry) return failure(404, "resource_missing");
    entry.description = description;
    entry.metadata = cleanMetadata({ ...entry.metadata, ...metadata });
    return true;
  }
  private doReadPayment(id: string): Payment | null | Fail {
    const payment = this.payments.get(id);
    return payment ? { ...payment, metadata: { ...payment.metadata } } : null;
  }
  private doEntries(accountId: string): LedgerEntry[] | Fail {
    const account = this.accounts.get(accountId);
    return account ? account.entries.map(toEntry) : failure(404, "resource_missing");
  }

  // ---- ValueLedger ---------------------------------------------------------------------------------------------

  private async direct<T>(op: LedgerOp, isPost: boolean, key: string | undefined, fingerprint: string, run: () => T | Fail): Promise<Outcome<T>> {
    await this.gap();
    const result = this.apply(op, isPost, key, fingerprint, run);
    return "fail" in result ? { ok: false, status: result.status, code: result.code } : { ok: true, value: result.value };
  }

  readIndex(id: string): Promise<Outcome<{ metadata: Record<string, string> } | null>> {
    return this.direct("readIndex", false, undefined, "", () => this.doReadIndex(id));
  }
  createIndex(id: string, name: string, metadata: Record<string, string>, key: string): Promise<Outcome<true>> {
    return this.direct("createIndex", true, key, JSON.stringify([id, name, cleanMetadata(metadata)]), () => this.doCreateIndex(id, name, metadata));
  }
  createAccount(name: string, metadata: Record<string, string>, key: string): Promise<Outcome<{ id: string }>> {
    return this.direct("createAccount", true, key, JSON.stringify([name, cleanMetadata(metadata)]), () => this.doCreateAccount(name, metadata));
  }
  entries(accountId: string): Promise<Outcome<LedgerEntry[]>> {
    return this.direct("entries", false, undefined, "", () => this.doEntries(accountId));
  }
  post(accountId: string, entry: { valueMinor: number; currency: PaymentCurrency; description: string; metadata: Record<string, string> }, key: string): Promise<Outcome<{ id: string; balanceMinor: number }>> {
    const fingerprint = JSON.stringify([accountId, entry.valueMinor, entry.currency, entry.description, cleanMetadata(entry.metadata)]);
    return this.direct("post", true, key, fingerprint, () => {
      const stored = this.addEntry(accountId, -entry.valueMinor, entry.currency, entry.description, entry.metadata);
      return isFail(stored) ? stored : { id: stored.id, balanceMinor: -stored.ending };
    });
  }
  async annotate(accountId: string, entryId: string, description: string, metadata: Record<string, string>): Promise<boolean> {
    const result = await this.direct("annotate", true, undefined, "", () => this.doAnnotate(accountId, entryId, description, metadata));
    return result.ok;
  }
  readPayment(id: string): Promise<Outcome<{ refundedMinor: number; disputed: boolean; metadata: Record<string, string> } | null>> {
    return this.direct("readPayment", false, undefined, "", () => this.doReadPayment(id));
  }

  // ---- fetch level ---------------------------------------------------------------------------------------------

  /**
   * One Stripe REST request. `path` is the part after `/v1` and without a query string. Returns null for a path that is not one of
   * the ledger's (the caller's own fake handles it). A lost answer throws, as `fetch` does when the connection drops.
   */
  handle(method: string, path: string, searchParams: URLSearchParams, form: URLSearchParams, headers: Record<string, string>): Response | null {
    const key = headers["idempotency-key"];
    const fingerprint = form.toString();
    const reply = (op: LedgerOp, isPost: boolean, run: () => unknown, wire: (value: never) => unknown): Response => {
      const result = this.apply(op, isPost, isPost ? key : undefined, fingerprint, run as () => never);
      if ("fail" in result) {
        if (result.status === 0) throw new Error("socket closed");
        return json(result.status, { error: { code: result.code } });
      }
      const body = wire(result.value as never);
      return body === null ? json(404, { error: { code: "resource_missing" } }) : json(200, body);
    };

    if (method === "POST" && path === "/products") {
      const id = form.get("id") ?? "";
      return reply("createIndex", true, () => this.doCreateIndex(id, form.get("name") ?? "", fromForm(form, "metadata[")), () => ({ id }));
    }
    const product = /^\/products\/([^/]+)$/.exec(path);
    if (method === "GET" && product) {
      const id = decodeURIComponent(product[1] ?? "");
      return reply("readIndex", false, () => this.doReadIndex(id), (found: { metadata: Record<string, string> } | null) => (found ? { id, metadata: found.metadata } : null));
    }
    if (method === "POST" && path === "/customers") {
      return reply("createAccount", true, () => this.doCreateAccount(form.get("name") ?? "", fromForm(form, "metadata[")), (account: { id: string }) => ({ id: account.id }));
    }
    const list = /^\/customers\/([^/]+)\/balance_transactions$/.exec(path);
    if (list) {
      const accountId = decodeURIComponent(list[1] ?? "");
      if (method === "GET") {
        const limit = Math.min(Number(searchParams.get("limit") ?? this.pageSize) || this.pageSize, this.pageSize);
        const after = searchParams.get("starting_after");
        return reply("entries", false, () => this.doEntries(accountId), (all: LedgerEntry[]) => {
          const newestFirst = [...all].reverse();
          const start = after ? newestFirst.findIndex((entry) => entry.id === after) + 1 : 0;
          const data = newestFirst.slice(start, start + limit).map((entry) => ({ id: entry.id, amount: -entry.valueMinor || 0, currency: entry.currency, created: entry.created, metadata: entry.metadata }));
          return { object: "list", data, has_more: start + limit < newestFirst.length };
        });
      }
      if (method === "POST") {
        return reply(
          "post",
          true,
          () => {
            const entry = this.addEntry(accountId, Number(form.get("amount")), form.get("currency") ?? "", form.get("description") ?? "", fromForm(form, "metadata["));
            return isFail(entry) ? entry : { id: entry.id, ending: entry.ending };
          },
          (made: { id: string; ending: number }) => ({ id: made.id, ending_balance: made.ending }),
        );
      }
    }
    const one = /^\/customers\/([^/]+)\/balance_transactions\/([^/]+)$/.exec(path);
    if (method === "POST" && one) {
      const [accountId, entryId] = [decodeURIComponent(one[1] ?? ""), decodeURIComponent(one[2] ?? "")];
      return reply("annotate", true, () => this.doAnnotate(accountId, entryId, form.get("description") ?? "", fromForm(form, "metadata[")), () => ({ id: entryId }));
    }
    const payment = /^\/payment_intents\/([^/]+)$/.exec(path);
    if (method === "GET" && payment && this.payments.has(decodeURIComponent(payment[1] ?? ""))) {
      const id = decodeURIComponent(payment[1] ?? "");
      return reply("readPayment", false, () => this.doReadPayment(id), (found: Payment | null) => (found ? { id, metadata: found.metadata, latest_charge: { amount_refunded: found.refundedMinor, disputed: found.disputed } } : null));
    }
    return null;
  }
}

function toEntry(entry: StoredEntry): LedgerEntry {
  return { id: entry.id, valueMinor: -entry.amount || 0, currency: entry.currency, created: entry.created, metadata: { ...entry.metadata } };
}
