import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { redemptionForBuild } from "./redeem-config.ts";

const domain = { productionBranch: "main" };
const payments = { provider: "stripe", currency: "usd" } as const;
const booking = { calendarId: "cal@example.test", busyCalendarIds: [], previewCalendarId: null };

describe("redemptionForBuild", () => {
  test("is on only when the setting is true and payments and booking are both set", () => {
    assert.equal(redemptionForBuild({ giftCardRedemption: true, payments, booking, domain }, {}), true);
    assert.equal(redemptionForBuild({ giftCardRedemption: true, payments: null, booking, domain }, {}), false);
    assert.equal(redemptionForBuild({ giftCardRedemption: true, payments, booking: null, domain }, {}), false);
    assert.equal(redemptionForBuild({ giftCardRedemption: false, payments, booking, domain }, {}), false);
  });
  test("a missing setting is off", () => assert.equal(redemptionForBuild({ payments, booking, domain }, {}), false));
  test("the local test fixtures supply payments and booking but never the setting itself", () => {
    const env = { PAYMENTS_FIXTURE: "1", BOOKING_FIXTURE: "1" };
    assert.equal(redemptionForBuild({ giftCardRedemption: true, payments: null, booking: null, domain }, env), true);
    assert.equal(redemptionForBuild({ giftCardRedemption: false, payments: null, booking: null, domain }, env), false);
  });
  test("a fixture on a Workers Builds build still throws", () => {
    assert.throws(() => redemptionForBuild({ giftCardRedemption: true, payments, booking, domain }, { PAYMENTS_FIXTURE: "1", WORKERS_CI: "1" }), /local test builds only/);
  });
});
