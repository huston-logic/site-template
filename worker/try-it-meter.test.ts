import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, test } from "node:test";
import { createMeterCore, dayIn, type MeterLimits } from "./try-it/meter-core.ts";

const LIMITS: MeterLimits = { dailyAsks: 4, visitorAsks: 3, perMinute: 2 };
const TIME_ZONE = "America/Chicago";

function rig(start = Date.UTC(2026, 11, 11, 18, 0, 0)) {
  const store = new Map<string, unknown>();
  const clock = { now: start };
  let salts = 0;
  const core = createMeterCore({
    storage: {
      get: async (key) => (store.has(key) ? structuredClone(store.get(key)) : undefined),
      put: async (key, value) => {
        store.set(key, structuredClone(value));
      },
    },
    now: () => clock.now,
    timeZone: TIME_ZONE,
    randomSalt: () => `salt-${++salts}`,
    hash: async (text) => createHash("sha256").update(text).digest("hex"),
  });
  return { core, store, clock };
}

const MINUTE = 60_000;

describe("the demo ask meter", () => {
  test("takes asks and reports what is left", async () => {
    const { core } = rig();
    const first = await core.take("203.0.113.1", LIMITS);
    assert.equal(first.ok, true);
    assert.deepEqual(first.status, { visitorLeft: 2, siteLeft: true });
    assert.deepEqual(await core.peek("203.0.113.1", LIMITS), { visitorLeft: 2, siteLeft: true });
    assert.deepEqual(await core.peek("203.0.113.9", LIMITS), { visitorLeft: 3, siteLeft: true });
  });

  test("per minute, then the visitor's day, then the site's day", async () => {
    const { core, clock } = rig();
    const ip = "203.0.113.1";
    assert.equal((await core.take(ip, LIMITS)).ok, true);
    assert.equal((await core.take(ip, LIMITS)).ok, true);
    const fast = await core.take(ip, LIMITS);
    assert.deepEqual(fast.ok === false && fast.reason, "too-fast");
    clock.now += MINUTE;
    assert.equal((await core.take(ip, LIMITS)).ok, true);
    clock.now += MINUTE;
    const mine = await core.take(ip, LIMITS);
    assert.deepEqual(mine.ok === false && mine.reason, "visitor-used-up");
    assert.deepEqual(mine.status, { visitorLeft: 0, siteLeft: true });
    // A second visitor takes the site's last ask, and a third finds the site used up.
    assert.equal((await core.take("203.0.113.2", LIMITS)).ok, true);
    const gone = await core.take("203.0.113.3", LIMITS);
    assert.deepEqual(gone.ok === false && gone.reason, "used-up");
    assert.deepEqual(gone.status, { visitorLeft: 3, siteLeft: false });
  });

  test("the order of the checks: too fast beats visitor used up beats site used up", async () => {
    const { core, clock } = rig();
    const limits = { dailyAsks: 2, visitorAsks: 2, perMinute: 2 };
    await core.take("a", limits);
    await core.take("a", limits);
    const both = await core.take("a", limits);
    assert.equal(both.ok === false && both.reason, "too-fast");
    clock.now += MINUTE;
    const next = await core.take("a", limits);
    assert.equal(next.ok === false && next.reason, "visitor-used-up");
    const other = await core.take("b", limits);
    assert.equal(other.ok === false && other.reason, "used-up");
  });

  test("a refused ask counts nothing", async () => {
    const { core, clock } = rig();
    const ip = "203.0.113.1";
    await core.take(ip, LIMITS);
    await core.take(ip, LIMITS);
    for (let i = 0; i < 3; i++) await core.take(ip, LIMITS);
    clock.now += MINUTE;
    assert.deepEqual(await core.peek(ip, LIMITS), { visitorLeft: 1, siteLeft: true });
  });

  test("two takes for the last site ask: only one passes, one at a time or together", async () => {
    for (const together of [false, true]) {
      const { core } = rig();
      const limits = { dailyAsks: 1, visitorAsks: 3, perMinute: 2 };
      const results = together ? await Promise.all([core.take("a", limits), core.take("b", limits)]) : [await core.take("a", limits), await core.take("b", limits)];
      assert.equal(results.filter((result) => result.ok).length, 1, `together=${together}`);
      assert.equal(results.find((result) => !result.ok)?.ok === false && (results.find((result) => !result.ok) as { reason: string }).reason, "used-up");
    }
  });

  test("a refund gives the site and visitor ask back, but not the minute", async () => {
    const { core } = rig();
    const ip = "203.0.113.1";
    const taken = await core.take(ip, LIMITS);
    assert.ok(taken.ok);
    if (!taken.ok) return;
    await core.give(taken.receipt);
    assert.deepEqual(await core.peek(ip, LIMITS), { visitorLeft: 3, siteLeft: true });
    await core.give(taken.receipt);
    assert.deepEqual(await core.peek(ip, LIMITS), { visitorLeft: 3, siteLeft: true }, "never below zero asks used");
    const tight = { dailyAsks: 1, visitorAsks: 3, perMinute: 1 };
    const { core: other } = rig();
    const one = await other.take("a", tight);
    assert.ok(one.ok);
    if (one.ok) await other.give(one.receipt);
    const again = await other.take("a", tight);
    assert.equal(again.ok === false && again.reason, "too-fast");
  });

  test("a refund after the day rolled changes nothing", async () => {
    const { core, clock } = rig();
    const taken = await core.take("a", LIMITS);
    assert.ok(taken.ok);
    if (!taken.ok) return;
    clock.now += 24 * 60 * MINUTE;
    await core.take("a", LIMITS);
    await core.give(taken.receipt);
    assert.deepEqual(await core.peek("a", LIMITS), { visitorLeft: 2, siteLeft: true });
  });

  test("a new day in the site's time zone drops every count and the salt", async () => {
    // 04:30 UTC on 12 December is still the 11th in Chicago; 06:30 UTC is the 12th.
    const { core, store, clock } = rig(Date.UTC(2026, 11, 12, 4, 30, 0));
    assert.equal(dayIn(TIME_ZONE, clock.now), "2026-12-11");
    for (let i = 0; i < 3; i++) {
      assert.equal((await core.take("a", LIMITS)).ok, true, String(i));
      clock.now += MINUTE;
    }
    assert.equal((await core.take("a", LIMITS)).ok, false);
    const before = JSON.stringify(store.get("state"));
    clock.now = Date.UTC(2026, 11, 12, 6, 30, 0);
    assert.deepEqual(await core.peek("a", LIMITS), { visitorLeft: 3, siteLeft: true });
    assert.equal((await core.take("a", LIMITS)).ok, true);
    const after = store.get("state") as { day: string; salt: string; site: number; visitors: Record<string, unknown> };
    assert.equal(after.day, "2026-12-12");
    assert.equal(after.site, 1);
    assert.equal(Object.keys(after.visitors).length, 1);
    assert.notEqual(after.salt, JSON.parse(before).salt);
  });

  test("the raw IP is never stored", async () => {
    const { core, store } = rig();
    await core.take("203.0.113.77", LIMITS);
    await core.take("2001:db8::7", LIMITS);
    const text = JSON.stringify([...store.entries()]);
    assert.doesNotMatch(text, /203\.0\.113\.77|2001:db8/);
    assert.equal(Object.keys((store.get("state") as { visitors: object }).visitors).length, 2);
  });
});
