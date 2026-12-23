import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatEventWhen, movedEnd, nowIn, upcomingEvents, whenWords } from "../blocks/event-time.ts";
import type { Context } from "../blocks/validate.ts";
import { collectionFor } from "./definitions.ts";
import { sortItems, validateItems } from "./validate.ts";
import { ITEM_ADD, newItemFor } from "../edit-mode/item-forms.ts";
import type { ItemFile } from "./schema.ts";

const ctx: Context = { repo: { imageExists: () => true, fileExists: () => true }, pages: null };
const event = (slug: string, data: Record<string, unknown> = {}): ItemFile => ({
  kind: "events",
  slug,
  data: { status: "live", name: "Open studio", start: "2026-05-01T18:30", place: "The shop", description: "Come and see.", ...data },
});
const has = (problems: string[], text: string) => assert.ok(problems.some((p) => p.includes(text)), `${text} in ${JSON.stringify(problems)}`);

describe("an event moved to another day", () => {
  it("keeps its length: the end moves with the start", () => {
    assert.equal(movedEnd("2026-12-26T18:30", "2027-01-08T10:00", "2026-12-26T20:00"), "2027-01-08T11:30");
    assert.equal(movedEnd("2026-12-26T18:30", "2026-12-26T23:30", "2026-12-26T20:00"), "2026-12-27T01:00");
    assert.equal(movedEnd("2026-12-26T18:30", "2026-12-20T18:30", "2026-12-28T09:05"), "2026-12-22T09:05");
  });
  it("moves by whole days when either start has no time", () => {
    assert.equal(movedEnd("2026-12-26T18:30", "2026-12-28", "2026-12-26T20:00"), "2026-12-28T20:00");
    assert.equal(movedEnd("2026-12-26", "2027-01-02T09:00", "2026-12-26T20:00"), "2027-01-02T20:00");
  });
});

describe("events collection", () => {
  it("passes a good event, with and without an end and a link", () => {
    assert.deepEqual(validateItems([event("a"), event("b", { end: "2026-05-01T20:00", link: "/contact" })], ctx), []);
  });
  it("takes a day alone, and an event with no place and no words", () => {
    assert.deepEqual(validateItems([event("a", { start: "2026-05-01" }), event("b", { start: "2026-05-01", end: "2026-05-01T20:00" })], ctx), []);
    assert.deepEqual(validateItems([{ kind: "events", slug: "a", data: { status: "live", name: "Fair", start: "2026-05-01" } }], ctx), []);
  });
  it("judges the date and time, the end and the limits", () => {
    has(validateItems([event("a", { start: "May 1" })], ctx), "YYYY-MM-DDTHH:MM");
    has(validateItems([event("a", { start: "2026-02-30" })], ctx), "not a real date");
    has(validateItems([event("a", { end: "2026-05-02" })], ctx), "YYYY-MM-DDTHH:MM");
    has(validateItems([event("a", { start: "2026-02-30T10:00" })], ctx), "not a real date and time");
    has(validateItems([event("a", { start: "2026-05-01T25:00" })], ctx), "not a real date and time");
    has(validateItems([event("a", { end: "2026-05-01T10:00" })], ctx), "before");
    has(validateItems([event("a", { name: "x".repeat(91) })], ctx), "at most 90");
    has(validateItems([event("a", { place: "" })], ctx), "place");
    has(validateItems([event("a", { start: "2026-05-02", end: "2026-05-01T20:00" })], ctx), "before");
    has(validateItems([event("a", { description: "x".repeat(301) })], ctx), "at most 300");
  });
  it("sorts soonest first", () => {
    const def = collectionFor("events");
    assert.ok(def);
    const loaded = ["c:2026-07-01T10:00", "a:2026-05-01T10:00", "b:2026-05-01T09:00"].map((s) => ({ kind: "events" as const, slug: s.slice(0, 1), status: "live" as const, data: { start: s.slice(2) } }));
    assert.deepEqual(sortItems(def, loaded).map((i) => i.slug), ["b", "a", "c"]);
  });
  it("shows upcoming events and drops past ones; an event is over when its end has passed", () => {
    const items = [
      { slug: "past", data: { start: "2026-01-01T10:00" } },
      { slug: "running", data: { start: "2026-05-01T09:00", end: "2026-05-01T12:00" } },
      { slug: "soon", data: { start: "2026-05-02T10:00" } },
      { slug: "later", data: { start: "2026-09-01T10:00" } },
    ];
    assert.deepEqual(upcomingEvents(items, "2026-05-01T10:00").map((i) => i.slug), ["running", "soon", "later"]);
    assert.deepEqual(upcomingEvents(items, "2027-01-01T00:00"), []);
  });
  it("an event with a day and no time counts as ahead until that day is over, and comes before that day's timed ones", () => {
    const items = [
      { slug: "a-timed", data: { start: "2026-05-01T09:00", end: "2026-05-01T23:00" } },
      { slug: "day", data: { start: "2026-05-01" } },
      { slug: "day-with-end", data: { start: "2026-05-01", end: "2026-05-01T12:00" } },
      { slug: "over", data: { start: "2026-04-30" } },
      { slug: "fair", data: { start: "2026-04-30", end: "2026-05-02T18:00" } },
    ];
    assert.deepEqual(upcomingEvents(items, "2026-05-01T00:00").map((i) => i.slug), ["fair", "day", "day-with-end", "a-timed"]);
    assert.deepEqual(upcomingEvents(items, "2026-05-01T23:59").map((i) => i.slug), ["fair", "day", "day-with-end"]);
    assert.deepEqual(upcomingEvents(items, "2026-05-02T00:00").map((i) => i.slug), ["fair"]);
    const def = collectionFor("events");
    assert.ok(def);
    const loaded = items.slice(0, 2).map((item) => ({ ...item, kind: "events" as const, status: "live" as const }));
    assert.deepEqual(sortItems(def, loaded).map((i) => i.slug), ["day", "a-timed"]);
  });
  it("reads the clock in the site's time zone", () => {
    const at = new Date("2026-05-01T03:30:00Z");
    assert.equal(nowIn("UTC", at), "2026-05-01T03:30");
    assert.equal(nowIn("America/Los_Angeles", at), "2026-04-30T20:30");
  });
  it("writes when an event happens", () => {
    assert.equal(formatEventWhen("2026-05-01T18:30"), "Friday, May 1, 2026, 6:30 PM");
    assert.equal(formatEventWhen("2026-05-01T09:00", "2026-05-01T12:00"), "Friday, May 1, 2026, 9:00 AM to 12:00 PM");
    assert.equal(formatEventWhen("2026-05-01T22:00", "2026-05-02T01:00"), "Friday, May 1, 2026, 10:00 PM to Saturday, May 2, 2026, 1:00 AM");
    assert.equal(formatEventWhen("2026-05-01"), "Friday, May 1, 2026");
    assert.equal(formatEventWhen("2026-05-01", "2026-05-01T20:00"), "Friday, May 1, 2026");
    assert.equal(formatEventWhen("2026-05-01", "2026-05-03T20:00"), "Friday, May 1, 2026 to Sunday, May 3, 2026");
  });
  it("names a day for the owner, with the year only when it is another one", () => {
    assert.equal(whenWords("2026-12-26", "2026-12-22"), "Saturday, December 26");
    assert.equal(whenWords("2027-01-02", "2026-12-22"), "Saturday, January 2, 2027");
    assert.equal(whenWords("2026-12-26T18:30", "2026-12-22"), "Saturday, December 26, 6:30 PM");
  });
  const make = (values: Record<string, unknown>) => newItemFor("events", values, "2026-01-01", 1, new Set());
  it("the New form asks for a name, a day, and when it starts and ends, where and a description, which may be left out", () => {
    assert.deepEqual(ITEM_ADD.events?.fields.map((f) => [f.name, f.label, f.kind, f.optional === true]), [
      ["name", "Name", "text", false],
      ["day", "Day", "date", false],
      ["time", "Starts (optional)", "time", true],
      ["end", "Ends (optional)", "time", true],
      ["place", "Where (optional)", "text", true],
      ["description", "Description (optional)", "text", true],
    ]);
    const made = make({ name: "Open studio", day: "2026-05-01", time: "18:30", description: "Come and see." });
    assert.deepEqual(made, { ok: true, slug: "open-studio", item: { status: "live", name: "Open studio", start: "2026-05-01T18:30", description: "Come and see." } });
    const short = make({ name: "Open studio", day: "2026-05-01", time: "", description: " " });
    assert.deepEqual(short, { ok: true, slug: "open-studio", item: { status: "live", name: "Open studio", start: "2026-05-01" } });
  });
  it("the New form says what is wrong in plain words", () => {
    assert.deepEqual(make({ name: "Open studio" }), { ok: false, problems: ['Fill in "Day".'] });
    assert.deepEqual(make({ name: "Open studio", day: "tomorrow" }), { ok: false, problems: ["Pick a day."] });
    assert.deepEqual(make({ name: "Open studio", day: "2026-02-30" }), { ok: false, problems: ["Pick a day."] });
    assert.deepEqual(make({ name: "Open studio", day: "2026-05-01", time: "25:00" }), { ok: false, problems: ['"Starts (optional)" needs a time, like 18:30, or nothing.'] });
  });
  it("a whole start and a place, as a plan and the demo's sample give them, are taken too", () => {
    const made = make({ name: "Open studio", start: "2026-05-01T18:30", place: "The shop", description: "Come and see." });
    assert.deepEqual(made, { ok: true, slug: "open-studio", item: { status: "live", name: "Open studio", start: "2026-05-01T18:30", place: "The shop", description: "Come and see." } });
    assert.deepEqual(make({ name: "Open studio", start: "tomorrow", place: "The shop" }), { ok: false, problems: ["Pick a day."] });
    assert.deepEqual(make({ name: "Open studio", start: "2026-05-01", place: "x".repeat(121) }), { ok: false, problems: ['"Where (optional)" can hold at most 120 characters.'] });
  });
});
