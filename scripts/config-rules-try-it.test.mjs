// Tests for try-it mode's settings (`editor.editMode.tryIt`) in scripts/config-rules.mjs. Fixture configs only.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { configProblems, wranglerText } from "./config-rules.mjs";

const ai = (overrides = {}) => ({ enabled: true, model: "claude-haiku-5-5", dailyAsks: 50, visitorAsks: 5, ...overrides });
const tryIt = (overrides = {}) => ({ enabled: true, previews: false, ai: ai(), ...overrides });
const calendar = { calendarId: "bookings@calendar.example.test", busyCalendarIds: [], previewCalendarId: null };
const parse = (text) => JSON.parse(text.replace(/^\s*\/\/.*$/gm, ""));

/** A site with no editor at all: try-it needs neither the editor nor Edit mode. */
function site(extra = {}, editor) {
  return {
    domain: { workerName: "example-site" },
    business: { timeZone: "America/Chicago" },
    contact: { destination: "sheet", pipelineUrl: null, sheetWriter: "apps-script", rateLimitIds: { production: "2001", preview: "2002" }, rateLimit: { limit: 5, periodSeconds: 60 } },
    ...(editor ? { editor } : {}),
    ...extra,
  };
}
const withTryIt = (value, editMode = {}) => site({}, { enabled: false, editMode: { enabled: false, ...editMode, tryIt: value } });

describe("configProblems: editor.editMode.tryIt", () => {
  test("off, on, and on with the demo ask all pass, with or without the editor", () => {
    for (const value of [tryIt({ enabled: false, ai: ai({ enabled: false }) }), tryIt({ ai: ai({ enabled: false }) }), tryIt(), tryIt({ previews: true })]) {
      assert.deepEqual(configProblems(withTryIt(value)), []);
    }
    assert.deepEqual(configProblems(site({}, { enabled: false, editMode: { enabled: false } })), []);
  });

  test("still checked while Edit mode is on without the editor", () => {
    const problems = configProblems(withTryIt(tryIt({ ai: ai({ model: "gpt-9" }) }), { enabled: true }));
    assert.ok(problems.some((p) => /tryIt\.ai\.model must be one of/.test(p)), JSON.stringify(problems));
  });

  test("the demo ask cannot be on while try-it is off", () => {
    const problems = configProblems(withTryIt(tryIt({ enabled: false })));
    assert.equal(problems.length, 1);
    assert.match(problems[0], /ai\.enabled is true, but tryIt\.enabled is not.*live site only/);
  });

  test("each bad value fails with a plain message naming it", () => {
    const cases = [
      [tryIt({ enabled: "yes" }), /tryIt\.enabled must be true or false/],
      [tryIt({ previews: 1 }), /tryIt\.previews must be true or false/],
      [tryIt({ extra: true }), /tryIt\.extra is not a try-it setting/],
      [tryIt({ ai: ai({ model: "gpt-9" }) }), /tryIt\.ai\.model must be one of "claude-haiku-5-5", "claude-sonnet-5-5"/],
      [tryIt({ ai: ai({ dailyAsks: 0 }) }), /tryIt\.ai\.dailyAsks must be a whole number from 1 to 1000/],
      [tryIt({ ai: ai({ dailyAsks: 1001 }) }), /tryIt\.ai\.dailyAsks must be a whole number from 1 to 1000/],
      [tryIt({ ai: ai({ dailyAsks: 5.5 }) }), /tryIt\.ai\.dailyAsks must be a whole number/],
      [tryIt({ ai: ai({ visitorAsks: 0 }) }), /tryIt\.ai\.visitorAsks must be a whole number from 1 to 20/],
      [tryIt({ ai: ai({ visitorAsks: 21, dailyAsks: 100 }) }), /tryIt\.ai\.visitorAsks must be a whole number from 1 to 20/],
      [tryIt({ ai: ai({ visitorAsks: 10, dailyAsks: 5 }) }), /tryIt\.ai\.visitorAsks \(10\) is more than dailyAsks \(5\)/],
      [tryIt({ ai: ai({ extra: 1 }) }), /tryIt\.ai\.extra is not a demo ask box setting/],
      [tryIt({ ai: ai({ enabled: "yes" }) }), /tryIt\.ai\.enabled must be true or false/],
    ];
    for (const [value, pattern] of cases) {
      const problems = configProblems(withTryIt(value));
      assert.equal(problems.length, 1, `${JSON.stringify(value)} gave ${JSON.stringify(problems)}`);
      assert.match(problems[0], pattern);
    }
    assert.match(configProblems(withTryIt("on"))[0], /editor\.editMode\.tryIt must be/);
    assert.match(configProblems(withTryIt(tryIt({ ai: "on" })))[0], /tryIt\.ai must be/);
  });
});

describe("wranglerText: try-it demo ask box", () => {
  const on = (extra = {}) => ({ ...site({}, { enabled: false, editMode: { enabled: false, tryIt: tryIt() } }), ...extra });

  test("with everything off the text is the same as with no try-it setting", () => {
    const off = site({}, { enabled: false, editMode: { enabled: false, tryIt: tryIt({ enabled: false, ai: ai({ enabled: false }) }) } });
    assert.equal(wranglerText(off), wranglerText(site()));
    assert.doesNotMatch(wranglerText(off), /TRY_IT|TryItMeter|migrations/);
  });

  test("try-it on without the demo ask adds nothing", () => {
    const c = site({}, { enabled: false, editMode: { enabled: false, tryIt: tryIt({ ai: ai({ enabled: false }) }) } });
    assert.equal(wranglerText(c), wranglerText(site()));
  });

  test("the demo ask alone adds the secret, the binding and the migration", () => {
    const text = wranglerText(on());
    const parsed = parse(text);
    assert.equal(parsed.secrets.required.at(-1), "TRY_IT_ANTHROPIC_API_KEY");
    assert.deepEqual(parsed.durable_objects, { bindings: [{ name: "TRY_IT_METER", class_name: "TryItMeter" }] });
    assert.deepEqual(parsed.migrations, [{ tag: "try-it-meter-v1", new_sqlite_classes: ["TryItMeter"] }]);
    assert.equal(parsed.triggers, undefined);
    assert.equal(parsed.previews.durable_objects, undefined);
    for (const key of ['"durable_objects"', '"migrations"']) {
      assert.match(text.slice(0, text.indexOf(key)).trimEnd().split("\n").at(-1), /^\s*\/\/ /, key);
    }
  });

  test("with booking, booking's binding and migration come first and its cron stays", () => {
    const parsed = parse(wranglerText(on({ booking: calendar })));
    assert.deepEqual(parsed.durable_objects.bindings.map((b) => b.name), ["BOOKING_LOCK", "TRY_IT_METER"]);
    assert.deepEqual(parsed.migrations, [
      { tag: "booking-lock-v1", new_sqlite_classes: ["BookingLock"] },
      { tag: "try-it-meter-v1", new_sqlite_classes: ["TryItMeter"] },
    ]);
    assert.deepEqual(parsed.triggers, { crons: ["*/15 * * * *"] });
    assert.deepEqual(parsed.previews.durable_objects.bindings.map((b) => b.name), ["BOOKING_LOCK"]);
  });

  test("booking alone is unchanged", () => {
    const parsed = parse(wranglerText({ ...site(), booking: calendar }));
    assert.deepEqual(parsed.durable_objects, { bindings: [{ name: "BOOKING_LOCK", class_name: "BookingLock" }] });
    assert.deepEqual(parsed.migrations, [{ tag: "booking-lock-v1", new_sqlite_classes: ["BookingLock"] }]);
    assert.match(wranglerText({ ...site(), booking: calendar }), /Once deployed, this class cannot be removed/);
  });
});
