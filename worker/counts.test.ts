import assert from "node:assert/strict";
import { test } from "node:test";
import { countKey, countItem, countOne, itemHash, makeTally, monthOf, readCounts } from "./counts.ts";
import { FakeCountKv } from "./fake-count-kv.ts";

const FakeKv = FakeCountKv;
type FakeKv = FakeCountKv;
const asKv = (kv: FakeKv) => kv as unknown as KVNamespace;
const nov = new Date("2026-11-30T23:59:00Z");

test("counts add one to the UTC month and store only a number", async () => {
  const kv = new FakeKv();
  await countOne(asKv(kv), "contact", nov);
  await countOne(asKv(kv), "contact", nov);
  await countOne(asKv(kv), "form", new Date("2026-12-01T00:00:00Z"));
  assert.equal(kv.data.get("count:contact:2026-11"), "2");
  assert.equal(kv.data.get("count:form:2026-12"), "1");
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

test("a booking or an order is one opaque key, written any number of times, in the item's own month", async () => {
  const kv = new FakeKv();
  await Promise.all([countItem(asKv(kv), "booking", "pi_123", nov), countItem(asKv(kv), "booking", "pi_123", nov), countItem(asKv(kv), "booking", "pi_123", new Date("2026-11-02T00:00:00Z"))]);
  await countItem(asKv(kv), "booking", "pi_456", nov);
  await countItem(asKv(kv), "order", "pi_123", nov);
  const hash = await itemHash("pi_123");
  assert.match(hash, /^[0-9a-f]{16}$/);
  assert.deepEqual([...kv.data.keys()].sort(), [`count:booking:2026-11:${hash}`, `count:booking:2026-11:${await itemHash("pi_456")}`, `count:order:2026-11:${hash}`].sort());
  assert.ok([...kv.data.keys()].every((key) => !key.includes("pi_")));
  assert.ok(kv.puts.every((put) => put.ttl === 400 * 86_400));
  assert.deepEqual(await readCounts(asKv(kv), "2026-11"), { contact: 0, form: 0, booking: 2, order: 1 });
  await countItem(undefined, "booking", "x", nov);
  kv.failPut = true;
  await countItem(asKv(kv), "booking", "pi_789", nov);
});

test("the reader follows the list cursor and still reads contact and form as plain numbers", async () => {
  const kv = new FakeKv();
  kv.pageSize = 3;
  for (let i = 0; i < 8; i++) await countItem(asKv(kv), "booking", `pi_${i}`, nov);
  await countItem(asKv(kv), "booking", "pi_other_month", new Date("2026-10-15T00:00:00Z"));
  kv.data.set(countKey("contact", "2026-11"), "5");
  kv.data.set(countKey("booking", "2026-11"), "99");
  assert.deepEqual(await readCounts(asKv(kv), "2026-11"), { contact: 5, form: 0, booking: 8, order: 0 });
});

test("the tally counts a booking only with its id, in the month of the time it is given", async () => {
  const kv = new FakeKv();
  const waited: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => void waited.push(p) };
  const tally = makeTally(asKv(kv), ctx, true, () => new Date("2026-12-05T00:00:00Z").getTime());
  tally("booking");
  assert.equal(waited.length, 0);
  tally("booking", "pi_1", nov.getTime());
  tally("booking", "pi_1", nov.getTime());
  await Promise.all(waited);
  assert.equal(kv.data.size, 1);
  assert.ok([...kv.data.keys()][0]?.startsWith("count:booking:2026-11:"));
});
