// Tests for the stopped-change parts of scripts/config-rules.mjs: `editor.agencyEmail`, its warning, and the 5-minute timer.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { siteConfig } from "../site.config.ts";
import { configProblems, configWarnings, wranglerText } from "./config-rules.mjs";

const config = (editor = {}, over = {}) => ({ ...siteConfig, business: { ...siteConfig.business, timeZone: "America/Chicago" }, editor: { ...siteConfig.editor, ...editor }, ...over });
const agency = (c) => configProblems(c).filter((line) => line.includes("agencyEmail"));
const booking = { calendarId: "shop@group.calendar.google.com", busyCalendarIds: [], previewCalendarId: null };
const crons = (text) => [...text.matchAll(/"triggers": \{ "crons": (\[[^\]]*\]) \}/g)].map((match) => JSON.parse(match[1]));

describe("editor.agencyEmail", () => {
  test("null, missing or an email address passes; anything else is refused", () => {
    for (const agencyEmail of [null, undefined, "hello@agency.example"]) assert.deepEqual(agency(config({ agencyEmail })), []);
    for (const agencyEmail of ["", "hello", 5, false]) assert.match(agency(config({ agencyEmail }))[0], /editor\.agencyEmail must be null or an email address/);
  });
  test("warns, and does not fail, while the editor is on and it is null", () => {
    assert.deepEqual(configWarnings(config({ enabled: false })), []);
    assert.deepEqual(configWarnings(config({ enabled: true, agencyEmail: "hello@agency.example" })), []);
    const warnings = configWarnings(config({ enabled: true, agencyEmail: null }));
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /editor\.agencyEmail is null/);
    assert.deepEqual(agency(config({ enabled: true, agencyEmail: null })), []);
  });
});

describe("wrangler.jsonc: the 5-minute timer", () => {
  test("with the editor off the committed file is byte for byte what it was", () => {
    assert.equal(wranglerText(siteConfig), readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  });
  test("with the editor on it is there once, under one triggers key, beside the 15-minute one where there is one", () => {
    assert.deepEqual(crons(wranglerText(config({ enabled: true }))), [["*/5 * * * *"]]);
    const paypal = { payments: { provider: "paypal", currency: "usd" } };
    const stripe = { payments: { provider: "stripe", currency: "usd" }, booking };
    for (const over of [paypal, stripe, { ...paypal, booking }, { timed: { rebuild: true } }]) {
      assert.deepEqual(crons(wranglerText(config({ enabled: true }, over))), [["*/15 * * * *", "*/5 * * * *"]], JSON.stringify(Object.keys(over)));
      assert.deepEqual(crons(wranglerText(config({ enabled: false }, over))), [["*/15 * * * *"]]);
    }
  });
  test("its expression is the one the Worker tells the two timers apart by", () => {
    const watch = readFileSync(new URL("../worker/editor/watch.ts", import.meta.url), "utf8");
    assert.match(watch, /export const WATCH_CRON = "\*\/5 \* \* \* \*";/);
  });
});
