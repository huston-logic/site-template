import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatEventWhen, nowIn, upcomingEvents } from "../blocks/event-time.ts";
import type { Context } from "../blocks/validate.ts";
import { collectionFor } from "./definitions.ts";
import { sortItems, validateItems } from "./validate.ts";
import { newItemFor } from "../edit-mode/item-forms.ts";
import type { ItemFile } from "./schema.ts";

const ctx: Context = { repo: { imageExists: () => true, fileExists: () => true }, pages: null };
const event = (slug: string, data: Record<string, unknown> = {}): ItemFile => ({
  kind: "events",
  slug,
  data: { status: "live", name: "Open studio", start: "2026-05-01T18:30", place: "The shop", description: "Come and see.", ...data },
});
const has = (problems: string[], text: string) => assert.ok(problems.some((p) => p.includes(text)), `${text} in ${JSON.stringify(problems)}`);

describe("events collection", () => {
  it("passes a good event, with and without an end and a link", () => {
    assert.deepEqual(validateItems([event("a"), event("b", { end: "2026-05-01T20:00", link: "/contact" })], ctx), []);
  });
  it("judges the date and time, the end and the limits", () => {
    has(validateItems([event("a", { start: "2026-05-01" })], ctx), "YYYY-MM-DDTHH:MM");
    has(validateItems([event("a", { start: "2026-02-30T10:00" })], ctx), "not a real date and time");
    has(validateItems([event("a", { start: "2026-05-01T25:00" })], ctx), "not a real date and time");
    has(validateItems([event("a", { end: "2026-05-01T10:00" })], ctx), "before");
    has(validateItems([event("a", { name: "x".repeat(91) })], ctx), "at most 90");
    has(validateItems([event("a", { place: "" })], ctx), "place");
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
  it("reads the clock in the site's time zone", () => {
    const at = new Date("2026-05-01T03:30:00Z");
    assert.equal(nowIn("UTC", at), "2026-05-01T03:30");
    assert.equal(nowIn("America/Los_Angeles", at), "2026-04-30T20:30");
  });
  it("writes when an event happens", () => {
    assert.equal(formatEventWhen("2026-05-01T18:30"), "Friday, May 1, 2026, 6:30 PM");
    assert.equal(formatEventWhen("2026-05-01T09:00", "2026-05-01T12:00"), "Friday, May 1, 2026, 9:00 AM to 12:00 PM");
    assert.equal(formatEventWhen("2026-05-01T22:00", "2026-05-02T01:00"), "Friday, May 1, 2026, 10:00 PM to Saturday, May 2, 2026, 1:00 AM");
  });
  it("the New form makes a live event and asks for every field", () => {
    const made = newItemFor("events", { name: "Open studio", start: "2026-05-01T18:30", place: "The shop", description: "Come and see." }, "2026-01-01", 1, new Set());
    assert.ok(made.ok);
    if (made.ok) assert.deepEqual(made.item, { status: "live", name: "Open studio", start: "2026-05-01T18:30", place: "The shop", description: "Come and see." });
    const bad = newItemFor("events", { name: "Open studio", start: "tomorrow", place: "The shop", description: "x" }, "2026-01-01", 1, new Set());
    assert.equal(bad.ok, false);
  });
});
