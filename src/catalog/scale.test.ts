import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { scaleBase, scaleChoice } from "./scale.ts";
import type { PricingTable } from "./schema.ts";

const table = (): PricingTable & { taxRate: number } => ({
  currency: "USD",
  rounding: 1,
  spread: 0,
  note: "Prices are estimates.",
  groups: [
    { id: "metal", name: "Metal", choices: [{ id: "14k", label: "14k gold", add: 100 }, { id: "18k", label: "18k gold", multiply: 1.25 }] },
    { id: "size", name: "Size", choices: [{ id: "small", label: "Small", add: 0 }, { id: "large", label: "Large", add: 50 }] },
  ],
  perPerson: null,
  exact: { ring: { metal: { "14k": 1000, "18k": 1400 } } },
  amounts: { band: { metal: { "14k": 120, "18k": 200 }, size: { small: 0 } } },
  taxRate: 0.08,
});

describe("scaleChoice", () => {
  test("scales an add to a whole unit, the exact prices to whole units and the amounts to the step", () => {
    const done = scaleChoice(table(), "metal", "14k", 5, 1);
    assert.ok(done.ok);
    assert.equal((done.table.groups[0].choices[0] as { add: number }).add, 105);
    assert.equal(done.table.exact.ring.metal["14k"], 1050);
    assert.equal(done.table.exact.ring.metal["18k"], 1400, "another choice is not touched");
    assert.equal(done.table.amounts?.band.metal["14k"], 126);
    assert.equal(done.table.amounts?.band.metal["18k"], 200);
  });
  test("cents keep two decimals on amounts only", () => {
    const base = table();
    base.amounts = { band: { metal: { "14k": 120.5, "18k": 200 } } };
    const done = scaleChoice(base, "metal", "14k", 3.3, 0.01);
    assert.ok(done.ok);
    assert.equal(done.table.amounts?.band.metal["14k"], 124.48);
    assert.equal(done.table.exact.ring.metal["14k"], 1033, "an exact price stays whole");
  });
  test("a multiplier keeps four decimals", () => {
    const done = scaleChoice(table(), "metal", "18k", 10);
    assert.ok(done.ok);
    assert.equal((done.table.groups[1 - 1].choices[1] as { multiply: number }).multiply, 1.375);
  });
  test("the input is not changed and unknown keys are kept", () => {
    const before = table();
    const copy = structuredClone(before);
    const done = scaleChoice(before, "metal", "14k", 5);
    assert.deepEqual(before, copy);
    assert.ok(done.ok);
    assert.equal((done.table as { taxRate?: number }).taxRate, 0.08);
  });
  test("refuses what leaves a limit, an unknown id, and a change that changes nothing, in the chat tool's words", () => {
    assert.deepEqual(scaleChoice(table(), "metal", "14k", 100000000), { ok: false, problem: "100000000 percent would make the add for 14k 100000100, and an add must be a whole number from -100000 to 1000000." });
    const none = scaleChoice(table(), "nope", "14k", 5);
    assert.deepEqual(none, { ok: false, problem: 'there is no option group "nope" in the pricing table; the groups are: metal, size.' });
    assert.deepEqual(scaleChoice(table(), "metal", "x", 5), { ok: false, problem: 'there is no choice "x" in the group metal; its choices are: 14k, 18k.' });
    assert.deepEqual(scaleChoice(table(), "size", "small", 5), { ok: false, problem: "5 percent changes nothing for small: its price effect, exact prices and added amounts come out the same." });
  });
});

describe("scaleBase", () => {
  test("scales ranges to whole units, leaves ask, keeps low at or under high", () => {
    const out = scaleBase([{ slug: "a", price: { low: 1200, high: 1800 } }, { slug: "b", price: "ask" as const }, { slug: "c", price: { low: 99, high: 99 } }], 5);
    assert.deepEqual(out, [{ slug: "a", price: { low: 1260, high: 1890 } }, { slug: "b", price: "ask" }, { slug: "c", price: { low: 104, high: 104 } }]);
  });
  test("cents when asked, never below 0 or above the limit", () => {
    assert.deepEqual(scaleBase([{ slug: "a", price: { low: 10, high: 20 } }], 12.5, 0.01), [{ slug: "a", price: { low: 11.25, high: 22.5 } }]);
    assert.deepEqual(scaleBase([{ slug: "a", price: { low: 5_000_000, high: 9_900_000 } }], 100), [{ slug: "a", price: { low: 10_000_000, high: 10_000_000 } }]);
    assert.deepEqual(scaleBase([{ slug: "a", price: { low: 10, high: 20 } }], -50), [{ slug: "a", price: { low: 5, high: 10 } }]);
  });
});
