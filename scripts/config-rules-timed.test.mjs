// Tests for the timed part of scripts/config-rules.mjs: the setting's shape, the time zone it needs, and the one timer wrangler.jsonc gets.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { siteConfig } from "../site.config.ts";
import { configProblems, wranglerText } from "./config-rules.mjs";

const config = (over = {}) => ({ ...siteConfig, business: { ...siteConfig.business, timeZone: "America/Chicago" }, ...over });
// On a site with the editor on, its 5-minute timer stands in the same list (config-rules-watch.test.mjs).
const CRON = '"*/15 * * * *"';
const count = (text) => text.split(CRON).length - 1;
const booking = { calendarId: "shop@group.calendar.google.com", busyCalendarIds: [], previewCalendarId: null };

describe("configProblems: timed", () => {
  test("missing, off and on (with the business's own time zone) pass", () => {
    for (const timed of [undefined, { rebuild: false }, { rebuild: true }]) assert.deepEqual(configProblems(config({ timed })), []);
    assert.deepEqual(configProblems({ ...siteConfig, timed: { rebuild: false } }), []);
  });
  test("on is refused while the time zone is unset, UTC or unknown", () => {
    for (const timeZone of [undefined, "", "UTC", "utc", "Mars/Olympus"]) {
      const problems = configProblems(config({ timed: { rebuild: true }, business: { ...siteConfig.business, timeZone } }));
      assert.equal(problems.length, 1, String(timeZone));
      assert.match(problems[0], /timed\.rebuild is true, but business\.timeZone/);
    }
  });
  test("anything else is refused", () => {
    for (const timed of [null, true, [], {}, { rebuild: "yes" }]) assert.match(configProblems(config({ timed }))[0], /timed must be \{ rebuild/);
    assert.match(configProblems(config({ timed: { rebuild: true, hook: "x" } }))[0], /timed\.hook is not a setting/);
  });
});

describe("wrangler.jsonc: timed", () => {
  test("off, or missing, is the committed file byte for byte", () => {
    const committed = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
    assert.equal(wranglerText({ ...siteConfig, timed: { rebuild: false } }), committed);
    assert.equal(wranglerText({ ...siteConfig, timed: undefined }), committed);
  });
  test("on adds the 15-minute timer, once, and never lists the secret", () => {
    const on = config({ timed: { rebuild: true } });
    const text = wranglerText(on);
    assert.equal(count(text), 1);
    assert.ok(!text.includes("REBUILD_HOOK_URL"));
    const paypal = { payments: { provider: "paypal", currency: "usd" } };
    const stripe = { payments: { provider: "stripe", currency: "usd" }, booking };
    for (const other of [paypal, stripe, { ...paypal, booking }]) {
      assert.equal(count(wranglerText({ ...on, ...other })), 1);
      assert.equal(wranglerText({ ...on, ...other }), wranglerText({ ...on, ...other, timed: { rebuild: false } }), "the timer that is there already runs it");
    }
  });
  test("site.config.ts sets it, off", () => {
    assert.equal(siteConfig.timed.rebuild, false);
  });
});
