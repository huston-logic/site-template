import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CARD_MINIMUM, redeemSplit } from "./redeem.ts";

const MIN = 50;
const split = (now: number, later: number, balance: number, minimum = MIN) => redeemSplit({ dueNowMinor: now, dueLaterMinor: later }, balance, minimum);

describe("redeemSplit: a price of 249.00 due now", () => {
  test("no balance: the card pays it all", () => assert.deepEqual(split(24900, 0, 0), { appliedMinor: 0, cardMinor: 24900, laterMinor: 0 }));
  test("a small balance comes off the card's share", () => assert.deepEqual(split(24900, 0, 100), { appliedMinor: 100, cardMinor: 24800, laterMinor: 0 }));
  test("leaves exactly the minimum for the card", () => assert.deepEqual(split(24900, 0, 24850), { appliedMinor: 24850, cardMinor: 50, laterMinor: 0 }));
  test("when the card would owe under the minimum, the certificate pays less so the card pays the minimum", () => {
    assert.deepEqual(split(24900, 0, 24860), { appliedMinor: 24850, cardMinor: 50, laterMinor: 0 });
    assert.deepEqual(split(24900, 0, 24899), { appliedMinor: 24850, cardMinor: 50, laterMinor: 0 });
  });
  test("an exact balance covers it with no card", () => assert.deepEqual(split(24900, 0, 24900), { appliedMinor: 24900, cardMinor: 0, laterMinor: 0 }));
  test("more than enough applies only the price", () => assert.deepEqual(split(24900, 0, 49800), { appliedMinor: 24900, cardMinor: 0, laterMinor: 0 }));
});

describe("redeemSplit: a deposit and an amount due later", () => {
  test("a balance covering the deposit goes on to the later amount", () => assert.deepEqual(split(11250, 33750, 20000), { appliedMinor: 20000, cardMinor: 0, laterMinor: 25000 }));
  test("a balance covering everything leaves nothing later", () => assert.deepEqual(split(11250, 33750, 45000), { appliedMinor: 45000, cardMinor: 0, laterMinor: 0 }));
  test("a balance under the deposit leaves the later amount alone", () => assert.deepEqual(split(11250, 33750, 10000), { appliedMinor: 10000, cardMinor: 1250, laterMinor: 33750 }));
  test("the minimum rule never touches the later amount", () => assert.deepEqual(split(11250, 33750, 11230), { appliedMinor: 11200, cardMinor: 50, laterMinor: 33750 }));
});

describe("redeemSplit: pay later and edge cases", () => {
  test("a service paid later: 0 now, the balance comes off the later amount", () => assert.deepEqual(split(0, 8000, 3000), { appliedMinor: 3000, cardMinor: 0, laterMinor: 5000 }));
  test("a free booking applies nothing", () => assert.deepEqual(split(0, 0, 5000), { appliedMinor: 0, cardMinor: 0, laterMinor: 0 }));
  test("a price under the card minimum is left alone rather than made negative", () => assert.deepEqual(split(40, 0, 10), { appliedMinor: 0, cardMinor: 40, laterMinor: 0 }));
  test("a negative or fractional balance counts as nothing or is rounded down", () => {
    assert.deepEqual(split(24900, 0, -5), { appliedMinor: 0, cardMinor: 24900, laterMinor: 0 });
    assert.deepEqual(split(24900, 0, 100.9), { appliedMinor: 100, cardMinor: 24800, laterMinor: 0 });
  });
  test("applied plus card plus later always equals the price", () => {
    for (const balance of [0, 1, 49, 50, 51, 11199, 11200, 11250, 20000, 44999, 45000, 90000]) {
      const s = split(11250, 33750, balance);
      assert.equal(s.appliedMinor + s.cardMinor + s.laterMinor, 45000, String(balance));
      assert.ok(s.cardMinor === 0 || s.cardMinor >= MIN || s.cardMinor === 11250, String(balance));
    }
  });
});

test("CARD_MINIMUM: 0.50 in every currency but pounds, 0.30 in pounds", () => {
  assert.deepEqual(CARD_MINIMUM, { usd: 50, cad: 50, eur: 50, aud: 50, nzd: 50, gbp: 30 });
});
