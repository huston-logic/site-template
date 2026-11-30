// Tests for the gift certificate redemption part of scripts/config-rules.mjs: the setting is a boolean, it needs payments and
// booking, and it changes nothing in wrangler.jsonc. Fixture configs only.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { configProblems, wranglerText } from "./config-rules.mjs";

function config() {
  return {
    domain: { workerName: "example-site" },
    business: { timeZone: "America/Chicago" },
    contact: { destination: "sheet", pipelineUrl: null, sheetWriter: "apps-script", rateLimitIds: { production: "2001", preview: "2002" }, rateLimit: { limit: 5, periodSeconds: 60 } },
  };
}

const payments = { provider: "stripe", currency: "usd" };
const booking = { calendarId: "bookings@calendar.example.test", busyCalendarIds: [], previewCalendarId: "preview@calendar.example.test" };

describe("configProblems: giftCardRedemption", () => {
  test("missing and false pass with or without payments and booking", () => {
    assert.deepEqual(configProblems(config()), []);
    assert.deepEqual(configProblems({ ...config(), giftCardRedemption: false }), []);
    assert.deepEqual(configProblems({ ...config(), giftCardRedemption: false, payments, booking }), []);
  });
  test("true with payments and booking passes", () => {
    assert.deepEqual(configProblems({ ...config(), giftCardRedemption: true, payments, booking }), []);
  });
  test("a value that is not true or false is refused", () => {
    for (const bad of ["true", 1, 0, null, {}, []]) {
      const problems = configProblems({ ...config(), giftCardRedemption: bad, payments, booking });
      assert.equal(problems.length, 1, JSON.stringify(bad));
      assert.match(problems[0], /giftCardRedemption must be true or false/);
    }
  });
  test("true without payments or without booking is refused in plain words", () => {
    assert.match(configProblems({ ...config(), giftCardRedemption: true, booking })[0], /giftCardRedemption is true, but payments is not set/);
    assert.match(configProblems({ ...config(), giftCardRedemption: true, payments })[0], /giftCardRedemption is true, but booking is not set/);
    assert.equal(configProblems({ ...config(), giftCardRedemption: true }).length, 2);
    assert.equal(configProblems({ ...config(), giftCardRedemption: true, payments: null, booking: null }).length, 2);
  });
});

describe("wranglerText: giftCardRedemption", () => {
  test("the setting changes nothing in wrangler.jsonc", () => {
    for (const extra of [{}, { payments, booking }]) {
      assert.equal(wranglerText({ ...config(), ...extra, giftCardRedemption: true }), wranglerText({ ...config(), ...extra }));
      assert.equal(wranglerText({ ...config(), ...extra, giftCardRedemption: false }), wranglerText({ ...config(), ...extra }));
    }
  });
});
