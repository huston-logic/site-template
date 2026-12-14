import assert from "node:assert/strict";
import { test } from "node:test";
import { fullData } from "./owner-note/fixture.mjs";
import { nextThing } from "./owner-note/rules.mjs";
import { buildNote, monthName, noteProblems, noteText, OWNER_WORD_LIMIT, renderNoteEmail, renderNotesList, renderOwnerNote, renderReview, wordCount } from "./owner-note/render.mjs";

test("a full month is under 250 words, with no forbidden word", () => {
  const note = buildNote(fullData());
  const words = wordCount(noteText(note));
  assert.ok(words < OWNER_WORD_LIMIT, `${words} words`);
  assert.deepEqual(noteProblems(note), []);
  assert.match(noteText(note), /^Your site in November 2026/);
  assert.match(note.intro, /^I'm Pat Example at Example Studio/);
});

test("the owner copy shows counts and a capped list, never more than the limit of items", () => {
  const text = noteText(buildNote(fullData()));
  assert.match(text, /And 2 more\./);
  assert.doesNotMatch(text, /x \/ y/);
  assert.match(text, /9 changes passed their checks/);
});

test("a minimal month still reads fully and keeps the next-step section", () => {
  const data = { month: "2026-11", plan: "standard", from: { name: "Grant Huston", business: "Huston Logic" }, facts: {}, lists: {}, next: "Nothing needs your attention this month.", suggestions: [], missing: [], skipped: [] };
  const note = buildNote(data);
  assert.deepEqual(note.sections.map((s) => s.heading), ["One thing worth doing next month"]);
  assert.deepEqual(noteProblems(note), []);
});

test("standard plan leaves out suggestions; plus shows them", () => {
  assert.ok(!noteText(buildNote(fullData({ plan: "standard" }))).includes("My suggestions"));
  assert.ok(noteText(buildNote(fullData())).includes("My suggestions"));
});

test("a hype word or an exclamation mark is a problem", () => {
  const note = buildNote(fullData({ next: "Unlock your potential!" }));
  assert.equal(noteProblems(note).length, 2);
});

test("the owner page escapes everything and has no script or outside resource", () => {
  const html = renderOwnerNote(fullData({ lists: { work: [{ text: "<script>alert(1)</script> & more", source: "x" }] } }));
  assert.doesNotMatch(html, /<script/i);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /https?:\/\//);
  assert.match(html, /<h1>Your site in November 2026<\/h1>/);
  assert.match(html, /<main id="main">/);
});

test("the email is tables and inline styles only", () => {
  const html = renderNoteEmail(fullData());
  assert.doesNotMatch(html, /<script|<style|<link|<img|https?:\/\//i);
  assert.match(html, /<table/);
  assert.match(html, /style="/);
});

test("the review copy names every number's source and lists what is not connected", () => {
  const html = renderReview(fullData({ missing: [{ section: "Visits", step: "set reports.ga4PropertyId in site.config.ts" }], skipped: ["Skipped for a reason."] }));
  assert.match(html, /GA4/);
  assert.match(html, /Visits:<\/strong> not connected: set reports\.ga4PropertyId/);
  assert.match(html, /Skipped for a reason/);
  assert.match(html, /Owner copy: \d+ words/);
});

test("the notes list is newest first and links inside the owner area", () => {
  const html = renderNotesList(["2026-10", "2026-12", "2026-11"]);
  assert.ok(html.indexOf("December 2026") < html.indexOf("November 2026"));
  assert.match(html, /href="\/owner\/notes\/2026-12"/);
  assert.equal(monthName("2026-01"), "January 2026");
});

test("the next-step rules, first match wins", () => {
  const f = (id, value) => ({ [id]: { value, source: "x" } });
  assert.equal(nextThing({ facts: { ...f("speed.accessibility", 96), ...f("changes.owner", 0) } }), "Let me fix the accessibility items the checks found.");
  assert.equal(nextThing({ editMode: true, facts: { ...f("speed.accessibility", 100), ...f("changes.owner", 0) } }), "Try changing one photo or headline by tapping; it takes a minute.");
  assert.equal(nextThing({ facts: { ...f("speed.accessibility", 100), ...f("changes.owner", 0) } }), "Nothing needs your attention this month.", "no tapping tip while Edit mode is off");
  assert.equal(nextThing({ facts: { ...f("changes.owner", 1), ...f("count.contact", 0), ...f("visits.total", 50) } }), "Check that the contact page is easy to find from Home.");
  assert.equal(nextThing({ facts: { ...f("changes.owner", 1), ...f("count.contact", 0) } }), "Nothing needs your attention this month.");
  assert.equal(nextThing({ facts: {} }), "Nothing needs your attention this month.");
});

test("upkeep is counted but not listed in the owner's note, and the review copy says so", async () => {
  const { isUpkeep } = await import("./owner-note/sources.mjs");
  assert.equal(isUpkeep({ title: "docs: tidy the guide" }), true);
  assert.equal(isUpkeep({ title: "Close the run in STATUS.md" }), true);
  assert.equal(isUpkeep({ title: "chore(deps): bump a tool" }), true);
  assert.equal(isUpkeep({ title: "docs: the new menu", body: "Owner note: Your menu now has a Services link." }), false);
  assert.equal(isUpkeep({ title: "feat: a new services page" }), false);
  const data = { month: "2026-11", plan: "standard", from: { name: "Grant Huston", business: "Huston Logic" }, facts: { "changes.passed": { value: 2, source: "GitHub" } }, lists: { work: [{ text: "A new services page", source: "#2" }, { text: "Tidy the guide", source: "#1", upkeep: true }] }, missing: [], next: "Nothing needs your attention this month." };
  const { renderOwnerNote: renderNote, renderReview } = await import("./owner-note/render.mjs");
  const note = renderNote(data);
  assert.match(note, /A new services page/);
  assert.doesNotMatch(note, /Tidy the guide/);
  assert.match(renderReview(data), /Tidy the guide \(upkeep: counted, not listed for the owner\)/);
});
