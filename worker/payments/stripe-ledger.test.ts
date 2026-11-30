import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { createStripeLedger } from "./stripe-ledger.ts";
import { STRIPE_VERSION } from "./stripe.ts";

type Call = { url: string; init: RequestInit };
let calls: Call[] = [];
let replies: (() => Response | Error)[] = [];
let logs: string[] = [];
const realFetch = globalThis.fetch;
const realLog = console.log;
const KEY = "rk_test_fake_key_for_tests";

const reply = (status: number, body: unknown) => () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const headers = (call: Call) => call.init.headers as Record<string, string>;
const form = (call: Call) => new URLSearchParams(String(call.init.body));
const path = (call: Call) => call.url.replace("https://api.stripe.com/v1", "");

beforeEach(() => {
  calls = [];
  replies = [];
  logs = [];
  console.log = (...args: unknown[]) => logs.push(args.join(" "));
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ url: String(input), init });
    const next = replies.shift();
    if (!next) throw new Error("no reply queued");
    const result = next();
    if (result instanceof Error) throw result;
    return result;
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  console.log = realLog;
});

const ledger = () => createStripeLedger(KEY);

describe("the index (a Product whose id is made from the code)", () => {
  test("readIndex reads the Product by id and returns its metadata", async () => {
    replies.push(reply(200, { id: "hl-gift-abc", metadata: { customer: "cus_1", face: "24900", n: 5 } }));
    const result = await ledger().readIndex("hl-gift-abc");
    assert.deepEqual(result, { ok: true, value: { metadata: { customer: "cus_1", face: "24900" } } });
    assert.equal(calls[0]!.init.method, "GET");
    assert.equal(path(calls[0]!), "/products/hl-gift-abc");
    assert.equal(headers(calls[0]!)["authorization"], `Bearer ${KEY}`);
    assert.equal(headers(calls[0]!)["stripe-version"], STRIPE_VERSION);
  });
  test("a 404 is a successful null, any other failure is a failure", async () => {
    replies.push(reply(404, { error: { code: "resource_missing" } }));
    assert.deepEqual(await ledger().readIndex("hl-gift-abc"), { ok: true, value: null });
    replies.push(reply(403, { error: { code: "permission" } }));
    assert.deepEqual(await ledger().readIndex("hl-gift-abc"), { ok: false, status: 403, code: "permission" });
    replies.push(reply(200, { nonsense: true }));
    assert.deepEqual(await ledger().readIndex("hl-gift-abc"), { ok: true, value: { metadata: {} } }, "a Product with no metadata reads as empty metadata");
  });
  test("createIndex posts an inactive Product with the custom id and the idempotency key", async () => {
    replies.push(reply(200, { id: "hl-gift-abc" }));
    const result = await ledger().createIndex("hl-gift-abc", "Gift certificate ABCD-EFGH-JKMN", { customer: "cus_1", face: "24900" }, "gift-index-k1");
    assert.deepEqual(result, { ok: true, value: true });
    const [call] = calls;
    assert.equal(call!.init.method, "POST");
    assert.equal(path(call!), "/products");
    assert.equal(headers(call!)["idempotency-key"], "gift-index-k1");
    const body = form(call!);
    assert.equal(body.get("id"), "hl-gift-abc");
    assert.equal(body.get("name"), "Gift certificate ABCD-EFGH-JKMN");
    assert.equal(body.get("active"), "false");
    assert.equal(body.get("metadata[customer]"), "cus_1");
    assert.equal(body.get("metadata[face]"), "24900");
  });
  test("createIndex fails on a duplicate id: the caller reads, it does not trust the error", async () => {
    replies.push(reply(400, { error: { code: "resource_already_exists" } }));
    assert.deepEqual(await ledger().createIndex("hl-gift-abc", "n", {}, "k"), { ok: false, status: 400, code: "resource_already_exists" });
  });
});

describe("accounts", () => {
  test("createAccount posts a Customer with a name, metadata and a key, and returns its id", async () => {
    replies.push(reply(200, { id: "cus_123" }));
    const result = await ledger().createAccount("Gift certificate ABCD-EFGH-JKMN", { site: "example-site" }, "gift-account-k");
    assert.deepEqual(result, { ok: true, value: { id: "cus_123" } });
    const [call] = calls;
    assert.equal(path(call!), "/customers");
    assert.equal(headers(call!)["idempotency-key"], "gift-account-k");
    assert.equal(form(call!).get("name"), "Gift certificate ABCD-EFGH-JKMN");
    assert.equal(form(call!).get("metadata[site]"), "example-site");
    assert.equal(form(call!).get("email"), null, "no email: Stripe sends nothing to anyone");
  });
  test("an answer with no id is a failure", async () => {
    replies.push(reply(200, {}));
    assert.deepEqual(await ledger().createAccount("n", {}, "k"), { ok: false, status: 200, code: "bad_customer" });
  });
});

describe("entries", () => {
  const txn = (id: string, amount: number, created: number, metadata: Record<string, string> = {}) => ({ id, amount, currency: "usd", created, metadata });

  test("converts Stripe's sign (credit is negative) to value (money left is positive), oldest first", async () => {
    replies.push(reply(200, { has_more: false, data: [txn("cbtxn_3", 24900, 30, { kind: "hold" }), txn("cbtxn_2", -5000, 20), txn("cbtxn_1", -29900, 10, { kind: "open" })] }));
    const result = await ledger().entries("cus_1");
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(
      result.value.map((e) => [e.id, e.valueMinor, e.created, e.currency]),
      [["cbtxn_1", 29900, 10, "usd"], ["cbtxn_2", 5000, 20, "usd"], ["cbtxn_3", -24900, 30, "usd"]],
    );
    assert.deepEqual(result.value[2]!.metadata, { kind: "hold" });
    assert.equal(calls[0]!.init.method, "GET");
    assert.equal(path(calls[0]!), "/customers/cus_1/balance_transactions?limit=100");
  });
  test("reads every page with starting_after, and the result is still oldest first", async () => {
    replies.push(reply(200, { has_more: true, data: [txn("cbtxn_4", -1, 4), txn("cbtxn_3", -1, 3)] }), reply(200, { has_more: false, data: [txn("cbtxn_2", -1, 2), txn("cbtxn_1", -1, 1)] }));
    const result = await ledger().entries("cus_1");
    assert.equal(result.ok && result.value.map((e) => e.id).join(","), "cbtxn_1,cbtxn_2,cbtxn_3,cbtxn_4");
    assert.equal(path(calls[1]!), "/customers/cus_1/balance_transactions?limit=100&starting_after=cbtxn_3");
  });
  test("more than 20 pages is a failure, never a wrong balance", async () => {
    for (let i = 0; i < 25; i++) replies.push(reply(200, { has_more: true, data: [txn(`cbtxn_${i}`, -1, i)] }));
    assert.deepEqual(await ledger().entries("cus_1"), { ok: false, status: 200, code: "too_many_entries" });
    assert.equal(calls.length, 20);
  });
  test("a failed page, a malformed list and an entry with no amount are failures", async () => {
    replies.push(reply(200, { has_more: true, data: [txn("cbtxn_2", -1, 2)] }), reply(500, { error: { code: "api_error" } }), reply(500, { error: { code: "api_error" } }));
    assert.equal((await ledger().entries("cus_1")).ok, false);
    replies.push(reply(200, { has_more: false }));
    assert.equal((await ledger().entries("cus_1")).ok, false);
    replies.push(reply(200, { has_more: false, data: [{ id: "cbtxn_1", currency: "usd", created: 1 }] }));
    assert.equal((await ledger().entries("cus_1")).ok, false);
  });
  test("an id with odd characters is encoded into the path", async () => {
    replies.push(reply(200, { has_more: false, data: [] }));
    await ledger().entries("cus_1/../x");
    assert.equal(path(calls[0]!), "/customers/cus_1%2F..%2Fx/balance_transactions?limit=100");
  });
});

describe("post", () => {
  test("posts a negative amount for value added and a positive amount for value taken, with its key", async () => {
    replies.push(reply(200, { id: "cbtxn_1", ending_balance: -29900 }), reply(200, { id: "cbtxn_2", ending_balance: -5000 }));
    const added = await ledger().post("cus_1", { valueMinor: 29900, currency: "usd", description: "Opening credit", metadata: { kind: "open" } }, "gift-open-k");
    assert.deepEqual(added, { ok: true, value: { id: "cbtxn_1", balanceMinor: 29900 } });
    assert.equal(path(calls[0]!), "/customers/cus_1/balance_transactions");
    assert.equal(calls[0]!.init.method, "POST");
    assert.equal(headers(calls[0]!)["idempotency-key"], "gift-open-k");
    assert.equal(form(calls[0]!).get("amount"), "-29900");
    assert.equal(form(calls[0]!).get("currency"), "usd");
    assert.equal(form(calls[0]!).get("description"), "Opening credit");
    assert.equal(form(calls[0]!).get("metadata[kind]"), "open");
    const taken = await ledger().post("cus_1", { valueMinor: -24900, currency: "usd", description: "Booking", metadata: { kind: "hold", ref: "r1" } }, "gift-hold-r1");
    assert.deepEqual(taken, { ok: true, value: { id: "cbtxn_2", balanceMinor: 5000 } });
    assert.equal(form(calls[1]!).get("amount"), "24900");
  });
  test("an answer with no id or no ending balance is a failure", async () => {
    replies.push(reply(200, { id: "cbtxn_1" }));
    assert.deepEqual(await ledger().post("cus_1", { valueMinor: 1, currency: "usd", description: "d", metadata: {} }, "k"), { ok: false, status: 200, code: "bad_entry" });
  });
  test("a failure is typed and its logs hold no key, code or amount", async () => {
    replies.push(reply(500, { error: { code: "api_error", message: `${KEY} 24900` } }), reply(500, { error: { code: "api_error" } }));
    assert.deepEqual(await ledger().post("cus_1", { valueMinor: 24900, currency: "usd", description: "d", metadata: {} }, "k"), { ok: false, status: 500, code: "api_error" });
    for (const line of logs) assert.ok(!line.includes(KEY) && !line.includes("24900") && !line.includes("cus_1"), line);
  });
});

describe("annotate", () => {
  test("updates only the description and metadata of one entry, and is true when Stripe accepts it", async () => {
    replies.push(reply(200, { id: "cbtxn_2" }));
    assert.equal(await ledger().annotate("cus_1", "cbtxn_2", "Booking, paid", { state: "spent" }), true);
    assert.equal(calls[0]!.init.method, "POST");
    assert.equal(path(calls[0]!), "/customers/cus_1/balance_transactions/cbtxn_2");
    assert.equal(form(calls[0]!).get("description"), "Booking, paid");
    assert.equal(form(calls[0]!).get("metadata[state]"), "spent");
    assert.equal(form(calls[0]!).get("amount"), null);
    replies.push(reply(404, {}));
    assert.equal(await ledger().annotate("cus_1", "cbtxn_x", "d", {}), false);
  });
});

describe("readPayment", () => {
  test("reads refunds and a dispute off the latest charge", async () => {
    replies.push(reply(200, { id: "pi_1", metadata: { code: "ABCD-EFGH-JKMN" }, latest_charge: { amount_refunded: 500, disputed: true } }));
    assert.deepEqual(await ledger().readPayment("pi_1"), { ok: true, value: { refundedMinor: 500, disputed: true, metadata: { code: "ABCD-EFGH-JKMN" } } });
    assert.equal(path(calls[0]!), "/payment_intents/pi_1?expand%5B%5D=latest_charge");
  });
  test("no refund and no dispute", async () => {
    replies.push(reply(200, { id: "pi_1", metadata: {}, latest_charge: { amount_refunded: 0, disputed: false } }));
    assert.deepEqual(await ledger().readPayment("pi_1"), { ok: true, value: { refundedMinor: 0, disputed: false, metadata: {} } });
  });
  test("a payment with no charge reads as unknown (a failure), a 404 as null", async () => {
    replies.push(reply(200, { id: "pi_1", metadata: {}, latest_charge: null }));
    assert.equal((await ledger().readPayment("pi_1")).ok, false, "an unpaid payment has no charge to judge");
    replies.push(reply(404, { error: { code: "resource_missing" } }));
    assert.deepEqual(await ledger().readPayment("pi_1"), { ok: true, value: null });
  });
});
