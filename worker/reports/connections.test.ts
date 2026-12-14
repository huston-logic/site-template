import assert from "node:assert/strict";
import { test } from "node:test";
import { reportsConnections } from "./connections.ts";

test("both off: two not connected rows with no id in them", () => {
  const rows = reportsConnections({ ga4PropertyId: null, searchConsoleSite: null }, []);
  assert.deepEqual(rows.map((r) => [r.name, r.connected]), [["Google Analytics", false], ["Google Search Console", false]]);
});

test("connected only with the setting and the secret by name", () => {
  const settings = { ga4PropertyId: "123456789", searchConsoleSite: "sc-domain:example.com" };
  assert.ok(reportsConnections(settings, ["GOOGLE_SERVICE_ACCOUNT_KEY"]).every((r) => r.connected));
  const noKey = reportsConnections(settings, ["RESEND_API_KEY"]);
  assert.ok(noKey.every((r) => !r.connected));
  assert.match(noKey[0]?.line ?? "", /Waiting/);
  const one = reportsConnections({ ga4PropertyId: "123456789", searchConsoleSite: null }, new Set(["GOOGLE_SERVICE_ACCOUNT_KEY"]));
  assert.deepEqual(one.map((r) => r.connected), [true, false]);
  for (const r of [...noKey, ...one]) assert.doesNotMatch(r.line, /123456789|example\.com/);
});
