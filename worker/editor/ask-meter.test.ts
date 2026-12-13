import assert from "node:assert/strict";
import { test } from "node:test";
import { ASK_LIMITS, DEFAULT_ASK_SETTINGS } from "./edit-mode/ask/contract.ts";
import { costMicros, createMeter } from "./edit-mode/ask/meter.ts";
import { FakeKv } from "./test-support.ts";

const settings = { ...DEFAULT_ASK_SETTINGS, enabled: true, monthlyCredits: 5, dailyCredits: 3 };

function rig(timeZone = "UTC", start = "2026-12-10T12:00:00.000Z") {
  const kv = new FakeKv();
  const clock = { at: new Date(start) };
  const meter = createMeter({ kv: kv.asNamespace(), timeZone, settings, now: () => clock.at });
  return { kv, clock, meter };
}

const minutes = (clock: { at: Date }, n: number) => void (clock.at = new Date(clock.at.getTime() + n * 60_000));

test("take raises the month, day and minute counts, with the spec's keys and TTLs", async () => {
  const { kv, meter } = rig();
  assert.equal((await meter.take("abc")).ok, true);
  assert.equal(await kv.get("askday:2026-12-10"), "1");
  assert.equal(kv.ttlOf("askday:2026-12-10"), 3 * 86_400);
  assert.equal(JSON.parse(String(await kv.get("askmonth:2026-12"))).asks, 1);
  assert.equal(kv.ttlOf("askmonth:2026-12"), 400 * 86_400);
  const minuteKey = [...kv.store.keys()].find((key) => key.startsWith("askmin:abc:"));
  assert.ok(minuteKey);
  assert.equal(kv.ttlOf(String(minuteKey)), 120);
  assert.deepEqual(await meter.credits(), { left: 4, monthly: 5, dailyLeft: 2, daily: 3, renews: "tomorrow" });
});

test("the per-minute cap comes first and costs nothing", async () => {
  const { clock } = rig();
  const wide =createMeter({ kv: new FakeKv().asNamespace(), timeZone: "UTC", settings: { ...settings, monthlyCredits: 50, dailyCredits: 50 }, now: () => clock.at });
  for (let i = 0; i < ASK_LIMITS.asksPerMinute; i++) assert.equal((await wide.take("abc")).ok, true);
  assert.deepEqual(await wide.take("abc"), { ok: false, reason: "too-fast" });
  assert.equal((await wide.usage()).asks, ASK_LIMITS.asksPerMinute, "a refusal before the call changes no count");
  assert.equal((await wide.take("other")).ok, true, "another owner has their own minute");
  minutes(clock, 1);
  assert.equal((await wide.take("abc")).ok, true);
});

test("the day cap, then the month cap, with the words for when they renew", async () => {
  const { meter, clock } = rig();
  for (let i = 0; i < 3; i++) {
    assert.equal((await meter.take("abc")).ok, true);
    minutes(clock, 1);
  }
  assert.deepEqual(await meter.take("abc"), { ok: false, reason: "no-credits", which: "day", monthName: "December" });
  assert.equal((await meter.credits()).renews, "tomorrow");
  clock.at = new Date("2026-12-11T12:00:00.000Z");
  assert.equal((await meter.take("abc")).ok, true);
  minutes(clock, 1);
  assert.equal((await meter.take("abc")).ok, true);
  minutes(clock, 1);
  assert.deepEqual(await meter.take("abc"), { ok: false, reason: "no-credits", which: "month", monthName: "December" });
  assert.deepEqual(await meter.credits(), { left: 0, monthly: 5, dailyLeft: 1, daily: 3, renews: "on 1 January" });
});

test("a refund gives the month and day credit back and never goes below zero", async () => {
  const { meter } = rig();
  const taken = await meter.take("abc");
  assert.ok(taken.ok);
  await meter.refund(taken.charged);
  assert.equal((await meter.credits()).left, 5);
  await meter.refund(taken.charged);
  assert.equal((await meter.credits()).left, 5);
  assert.equal((await meter.credits()).dailyLeft, 3);
});

test("a refund goes back to the day it was taken on, even after midnight", async () => {
  const { meter, clock } = rig();
  clock.at = new Date("2026-12-10T23:59:50.000Z");
  const taken = await meter.take("abc");
  assert.ok(taken.ok);
  assert.equal((await meter.take("abc")).ok, true);
  clock.at = new Date("2026-12-11T00:00:10.000Z");
  await meter.refund(taken.charged);
  assert.equal((await meter.credits()).dailyLeft, 3, "the new day starts full");
  assert.equal((await meter.credits()).left, 4, "one of the two December asks was given back");
});

test("months and days roll over in the site's time zone", async () => {
  // 01:30 UTC on 1 January is still 31 December in New York.
  const ny = rig("America/New_York", "2026-01-01T01:30:00.000Z");
  await ny.meter.take("abc");
  assert.ok(ny.kv.store.has("askmonth:2025-12"));
  assert.ok(ny.kv.store.has("askday:2025-12-31"));
  assert.equal((await ny.meter.credits()).renews, "tomorrow");
  const utc = rig("UTC", "2026-01-01T01:30:00.000Z");
  await utc.meter.take("abc");
  assert.ok(utc.kv.store.has("askmonth:2026-01"));
  // The month renews on the 1st of the next month, wrapping the year.
  const december = rig();
  for (let i = 0; i < 3; i++) {
    await december.meter.take("abc");
    minutes(december.clock, 1);
  }
  december.clock.at = new Date("2026-12-11T12:00:00.000Z");
  await december.meter.take("abc");
  minutes(december.clock, 1);
  await december.meter.take("abc");
  assert.equal((await december.meter.credits()).renews, "on 1 January");
});

test("usage adds counts and an estimate, and holds no words", async () => {
  const { kv, meter } = rig();
  await meter.take("abc");
  await meter.addUsage("claude-haiku-5-5", { input: 1_000_000, output: 100_000, cacheWrite: 0, cacheRead: 0 });
  await meter.addUsage("claude-haiku-5-5", { input: 0, output: 0, cacheWrite: 800_000, cacheRead: 2_000_000 });
  const usage = await meter.usage();
  assert.deepEqual(usage, { month: "2026-12", asks: 1, tokensIn: 1_000_000, tokensOut: 100_000, cacheRead: 2_000_000, cacheWrite: 800_000, costMicros: 100_000 + 50_000 + 100_000 + 20_000, ended: { done: 0, question: 0, partial: 0, sent: 0 } });
  assert.deepEqual(Object.keys(JSON.parse(String(await kv.get("askmonth:2026-12")))), ["asks"], "the asks counted are written once, when taken");
  await meter.commit();
  assert.deepEqual(Object.keys(JSON.parse(String(await kv.get("askuse:2026-12")))).sort(), ["cacheRead", "cacheWrite", "costMicros", "ended", "refunded", "tokensIn", "tokensOut"]);
});

test("a request writes each key once: take, refund, usage and the ending are held and committed together", async () => {
  const { kv, meter, clock } = rig();
  kv.strict = true;
  const taken = await meter.take("abc");
  assert.ok(taken.ok);
  await meter.addUsage("claude-haiku-5-5", { input: 10, output: 5, cacheWrite: 0, cacheRead: 0 });
  await meter.refund(taken.charged);
  await meter.recordEnd("done");
  assert.equal((await meter.credits()).left, 5, "a held refund already counts");
  await meter.commit();
  kv.resetRequest();
  const next = createMeter({ kv: kv.asNamespace(), timeZone: "UTC", settings, now: () => clock.at });
  assert.equal((await next.credits()).left, 5);
  assert.equal((await next.credits()).dailyLeft, 3);
  assert.equal((await next.usage()).ended.done, 1);
  assert.equal((await next.usage()).tokensIn, 10);
});

test("the cost estimate follows the price table", () => {
  assert.equal(costMicros("claude-haiku-5-5", { input: 1200, output: 60, cacheWrite: 0, cacheRead: 0 }), 150);
  assert.equal(costMicros("claude-sonnet-5-5", { input: 1_000_000, output: 1_000_000, cacheWrite: 0, cacheRead: 0 }), 12_000_000);
});
