import assert from "node:assert/strict";
import { test } from "node:test";
import { endOfDay, moments, rebuildDue, type MomentsInput } from "./moments.ts";

const at = (iso: string): number => Date.parse(iso);
const MINUTE = 60_000;

test("a day ends at the next midnight in the business's zone, on days the clocks change too", () => {
  assert.equal(endOfDay("2026-12-26", "UTC"), at("2026-12-27T00:00:00Z"));
  assert.equal(endOfDay("2026-12-26", "America/Chicago"), at("2026-12-27T06:00:00Z"));
  assert.equal(endOfDay("2026-12-31", "Pacific/Auckland"), at("2026-12-31T11:00:00Z"));
  assert.equal(endOfDay("2026-12-31", "Pacific/Kiritimati"), at("2026-12-31T10:00:00Z"));
  assert.equal(endOfDay("2026-12-31", "Pacific/Pago_Pago"), at("2027-01-01T11:00:00Z"));
  assert.equal(endOfDay("2026-12-31", "Asia/Kathmandu"), at("2026-12-31T18:15:00Z"));
  // Spring forward and fall back in Chicago: 8 March and 1 November 2026.
  assert.equal(endOfDay("2026-03-07", "America/Chicago"), at("2026-03-08T06:00:00Z"));
  assert.equal(endOfDay("2026-03-08", "America/Chicago"), at("2026-03-09T05:00:00Z"));
  assert.equal(endOfDay("2026-10-31", "America/Chicago"), at("2026-11-01T05:00:00Z"));
  assert.equal(endOfDay("2026-11-01", "America/Chicago"), at("2026-11-02T06:00:00Z"));
  // Santiago skips midnight itself: 6 September 2026 starts at 01:00.
  assert.equal(endOfDay("2026-09-05", "America/Santiago"), at("2026-09-06T04:00:00Z"));
});

const input = (over: Partial<MomentsInput> = {}): MomentsInput => ({ notice: { text: "", endsOn: null }, specialHours: undefined, events: [], pages: [], registry: [], timeZone: "UTC", ...over });
const NOW = at("2026-12-01T12:00:00Z");

test("nothing dated gives nothing", () => {
  assert.deepEqual(moments(input(), NOW), []);
  assert.deepEqual(moments(input({ notice: null, specialHours: "x", events: [null, {}, { status: "live", start: "2026-12-05T99:99" }], pages: [null, {}] }), NOW), []);
});

test("the announcement's last day, each last special day, and each live event, soonest first, only ahead of now and each once", () => {
  const found = moments(
    input({
      notice: { text: "Closed for the holidays", endsOn: "2026-12-26" },
      specialHours: [{ from: "2026-12-31", to: "2026-12-31", opens: "09:00", closes: "13:00" }, { from: "2026-12-24", to: "2026-12-26", closed: true }, { from: "2026-11-26", to: "2026-11-26", closed: true }],
      events: [
        { status: "live", start: "2026-12-05T18:00", end: "2026-12-05T20:30" },
        { status: "live", start: "2026-12-10T18:00" },
        { status: "live", start: "2026-11-10T18:00" },
        { status: "draft", start: "2026-12-11T18:00" },
        { status: "archived", start: "2026-12-12T18:00" },
      ],
    }),
    NOW,
  );
  // An event stays on the page through its last minute (event-time.ts), so the page changes one minute after it.
  assert.deepEqual(found, [at("2026-12-05T20:31:00Z"), at("2026-12-10T18:01:00Z"), at("2026-12-27T00:00:00Z"), at("2027-01-01T00:00:00Z")]);
});

test("an announcement with no words or no last day lists nothing", () => {
  assert.deepEqual(moments(input({ notice: { text: " ", endsOn: "2026-12-26" } }), NOW), []);
  assert.deepEqual(moments(input({ notice: { text: "Always", endsOn: null } }), NOW), []);
});

test("an event's time is local, and one inside the hour the clocks skip still gets a moment", () => {
  const event = (start: string) => input({ timeZone: "America/Chicago", events: [{ status: "live", start }] });
  assert.deepEqual(moments(event("2026-12-10T18:00"), NOW), [at("2026-12-11T00:01:00Z")]);
  assert.deepEqual(moments(event("2027-03-14T02:30"), NOW), [at("2027-03-14T08:00:00Z")]);
});

test("a section whose definition names a last-day field counts while it is on a live page and not hidden", () => {
  const registry = [{ type: "offer", endsOn: "endsOn" }, { type: "hero" }];
  const offer = (endsOn: unknown, extra = {}) => ({ type: "offer", content: { endsOn }, ...extra });
  const pages = [
    { status: "live", blocks: [{ type: "hero", content: { endsOn: "2026-12-02" } }, offer("2026-12-20"), offer("2026-12-21", { hidden: true }), offer(undefined), offer("soon")] },
    { status: "archived", blocks: [offer("2026-12-22")] },
  ];
  assert.deepEqual(moments(input({ registry, pages }), NOW), [at("2026-12-21T00:00:00Z")]);
});

test("a rebuild is due once at the first tick after a moment, and once more six hours later", () => {
  const moment = at("2026-12-27T06:00:00Z");
  const due = (minutes: number) => rebuildDue([moment], moment + minutes * MINUTE);
  assert.equal(due(-15), false);
  assert.equal(due(0), true, "the tick at the moment itself");
  assert.equal(due(7), true);
  assert.equal(due(15), false);
  assert.equal(due(360), true);
  assert.equal(due(375), false);
  assert.equal(due(1440), false);
  // Whatever the ticks' offset, exactly two of a day's ticks are due.
  for (const offset of [0, 1, 7, 14]) assert.equal(Array.from({ length: 96 }, (_, i) => due(i * 15 + offset)).filter(Boolean).length, 2);
  assert.equal(rebuildDue([], moment), false);
});
