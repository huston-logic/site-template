import assert from "node:assert/strict";
import { test } from "node:test";
import { countKey, countOne, makeTally, monthOf, readCounts } from "./counts.ts";

class FakeKv {
  data = new Map<string, string>();
  puts: { key: string; ttl?: number }[] = [];
  failGet = false;
  failPut = false;
  async get(key: string): Promise<string | null> {
    if (this.failGet) throw new Error("down");
    return this.data.get(key) ?? null;
  }
  async put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void> {
    if (this.failPut) throw new Error("down");
    this.data.set(key, value);
    this.puts.push({ key, ttl: options?.expirationTtl });
  }
}
const asKv = (kv: FakeKv) => kv as unknown as KVNamespace;
const nov = new Date("2026-11-30T23:59:00Z");

test("counts add one to the UTC month and store only a number", async () => {
  const kv = new FakeKv();
  await countOne(asKv(kv), "contact", nov);
  await countOne(asKv(kv), "contact", nov);
  await countOne(asKv(kv), "booking", new Date("2026-12-01T00:00:00Z"));
  assert.equal(kv.data.get("count:contact:2026-11"), "2");
  assert.equal(kv.data.get("count:booking:2026-12"), "1");
  assert.ok([...kv.data.values()].every((v) => /^\d+$/.test(v)));
  assert.equal(monthOf(nov), "2026-11");
});

test("a damaged value starts again at one; no store does nothing", async () => {
  const kv = new FakeKv();
  kv.data.set(countKey("form", "2026-11"), "oops");
  await countOne(asKv(kv), "form", nov);
  assert.equal(kv.data.get("count:form:2026-11"), "1");
  await countOne(undefined, "form", nov);
});

test("a failing store never throws", async () => {
  const kv = new FakeKv();
  kv.failGet = true;
  await countOne(asKv(kv), "order", nov);
  kv.failGet = false;
  kv.failPut = true;
  await countOne(asKv(kv), "order", nov);
  assert.equal(await readCounts(asKv(Object.assign(new FakeKv(), { failGet: true })), "2026-11"), null);
});

test("readCounts gives every kind, zero where nothing was counted", async () => {
  const kv = new FakeKv();
  await countOne(asKv(kv), "contact", nov);
  assert.deepEqual(await readCounts(asKv(kv), "2026-11"), { contact: 1, form: 0, booking: 0, order: 0 });
  assert.equal(await readCounts(undefined, "2026-11"), null);
});

test("the tally returns at once, hands the work to waitUntil, and only counts live with a store", async () => {
  const kv = new FakeKv();
  const waited: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => void waited.push(p) };
  makeTally(asKv(kv), ctx, true, () => nov.getTime())("contact");
  assert.equal(waited.length, 1);
  await Promise.all(waited);
  assert.equal(kv.data.get("count:contact:2026-11"), "1");
  makeTally(asKv(kv), ctx, false)("contact");
  makeTally(undefined, ctx, true)("contact");
  assert.equal(waited.length, 1);
  // A waitUntil that throws changes nothing for the caller.
  makeTally(asKv(kv), { waitUntil: () => { throw new Error("x"); } }, true)("form");
});
