import assert from "node:assert/strict";
import { test } from "node:test";
import { connectionRows, presentSecretNames, type ConnectionsConfig } from "./connections.ts";

const off: ConnectionsConfig = { destination: "sheet", sheetWriter: "apps-script", payments: null, booking: null, editor: { ask: { enabled: false } } };
const by = (rows: ReturnType<typeof connectionRows>, name: string) => rows.find((row) => row.name === name);

test("six rows in a fixed order", () => {
  assert.deepEqual(connectionRows(off, new Set()).map((row) => row.name), ["Form messages", "Google Analytics", "Google Search Console", "Payments", "Booking", "Ask box"]);
});

test("form messages are connected only when every secret of the destination is present", () => {
  const sheet = new Set(["RESEND_API_KEY", "TURNSTILE_SECRET_KEY", "SHEET_WEBHOOK_URL"]);
  assert.equal(by(connectionRows(off, sheet), "Form messages")?.connected, false);
  sheet.add("SHEET_WEBHOOK_SECRET");
  assert.equal(by(connectionRows(off, sheet), "Form messages")?.connected, true);
  const account = { ...off, sheetWriter: "service-account" as const };
  assert.equal(by(connectionRows(account, sheet), "Form messages")?.connected, false);
  const pipeline = { ...off, destination: "pipeline" as const };
  assert.equal(by(connectionRows(pipeline, new Set(["RESEND_API_KEY", "TURNSTILE_SECRET_KEY", "INTAKE_SECRET"])), "Form messages")?.connected, true);
});

test("payments, booking and the ask box need their setting and their secrets", () => {
  const on: ConnectionsConfig = { ...off, payments: { provider: "paypal", currency: "usd" }, booking: { calendarId: "c", busyCalendarIds: [], previewCalendarId: null }, editor: { ask: { enabled: true } } };
  assert.equal(by(connectionRows(on, new Set()), "Payments")?.connected, false);
  assert.equal(by(connectionRows(on, new Set(["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"])), "Payments")?.connected, false, "paypal needs paypal keys");
  assert.equal(by(connectionRows(on, new Set(["PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET"])), "Payments")?.connected, true);
  assert.equal(by(connectionRows(on, new Set(["GOOGLE_SERVICE_ACCOUNT_KEY"])), "Booking")?.connected, true);
  assert.equal(by(connectionRows(off, new Set(["GOOGLE_SERVICE_ACCOUNT_KEY", "ANTHROPIC_API_KEY"])), "Booking")?.connected, false, "a key alone does not turn a feature on");
  assert.equal(by(connectionRows(on, new Set(["ANTHROPIC_API_KEY"])), "Ask box")?.connected, true);
  assert.equal(by(connectionRows(off, new Set(["ANTHROPIC_API_KEY"])), "Ask box")?.connected, false);
});

test("the Google rows: Connected only with the setting and the service account secret, never showing an id", () => {
  assert.equal(by(connectionRows(off, new Set()), "Google Analytics")?.connected, false);
  const reports = { ...off, reports: { ga4PropertyId: "123456", searchConsoleSite: null } };
  assert.equal(by(connectionRows(reports, new Set()), "Google Analytics")?.connected, false);
  const key = new Set(["GOOGLE_SERVICE_ACCOUNT_KEY"]);
  assert.equal(by(connectionRows(reports, key), "Google Analytics")?.connected, true);
  assert.equal(by(connectionRows(reports, key), "Google Search Console")?.connected, false);
  assert.ok(!connectionRows(reports, key).some((row) => row.line.includes("123456")));
});

test("presentSecretNames keeps names only, and only non-empty strings", () => {
  const set = presentSecretNames({ RESEND_API_KEY: "re_secret_value", TURNSTILE_SECRET_KEY: "", INTAKE_SECRET: 5, OTHER: "x" });
  assert.deepEqual([...set], ["RESEND_API_KEY"]);
});
