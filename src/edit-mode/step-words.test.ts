import assert from "node:assert/strict";
import { test } from "node:test";
import { askStepLabel, stepSentence, chipTime, leftName, leftView, replacedLine, sameAsOne } from "./step-words.ts";

test("F6: a step an ask made is named for what changed, never for what was typed", () => {
  assert.equal(askStepLabel(1, "headline on Home"), "headline on Home");
  assert.equal(askStepLabel(3, "headline on Home"), "3 changes you asked for");
  assert.equal(stepSentence("Undid", askStepLabel(3, "")), "Undid: 3 changes you asked for.");
  assert.equal(stepSentence("Redid", "headline on Home"), "Redid: headline on Home.");
  // Undoing a Take back puts the change back, and says so.
  assert.equal(stepSentence("Undid", "took back title of your post “Fresh bread”"), "Your change is back: title of your post “Fresh bread”.");
  assert.equal(stepSentence("Redid", "took back title of your post “Fresh bread”"), "Taken back again: title of your post “Fresh bread”.");
});

test("the line has exactly one full stop, and none after a cut word", () => {
  assert.equal(stepSentence("Undid", "everywhere: Open all day → Open late in Dece…"), "Undid: everywhere: Open all day → Open late in Dece…");
  assert.equal(stepSentence("Undid", "look Calm."), "Undid: look Calm.");
  assert.equal(stepSentence("Undid", "added a question on Home"), "Undid: added a question on Home.");
  assert.equal(stepSentence("Undid", "hid headline on Home"), "Undid: hid headline on Home.");
});

test("what could not be done: the count, each part as a sentence, and one way to a person", () => {
  assert.deepEqual(leftView([{ what: "A countdown clock needs to be built", kind: "build" }], false), {
    head: "I couldn't do 1 part:",
    parts: ["A countdown clock needs to be built."],
    notes: [],
    person: true,
    build: false,
    words: "A countdown clock",
  });
  const two = leftView([{ what: "A clock needs to be built.", kind: "build" }, { what: " Square needs a person! ", kind: "person" }], true);
  assert.equal(two.head, "I couldn't do 2 parts:");
  assert.equal(two.words, "A clock. Square");
  assert.equal(two.build, true);
});

test("a part the owner does here is a plain line, with no heading and nobody to send it to", () => {
  const line = "23 more changes did not fit: one publish holds 40. Publish these, then ask again.";
  assert.deepEqual(leftView([{ what: line }], true), { head: "", parts: [], notes: [line], person: false, build: false, words: "" });
  const mixed = leftView([{ what: line }, { what: "Square needs a person.", kind: "person" }], true);
  assert.equal(mixed.head, "I couldn't do 1 part:");
  assert.deepEqual(mixed.notes, [line]);
  assert.equal(mixed.words, "Square");
});

test("a part goes to a person by its name alone, never with why it was not made", () => {
  const cases: [string, string | undefined, string][] = [
    ["Online ordering needs to be set up by a person.", undefined, "Online ordering"],
    ["Taking cards on your site needs a payment service, which a person sets up.", "taking cards", "taking cards"],
    ["Ordering on your site takes an ordering service.", "", "Ordering on your site"],
    ["A new part on Home: \u201cWhat bread needs\u201d (that part is full. Take one out first).", undefined, "A new part on Home: \u201cWhat bread needs\u201d"],
    ["A change I did not understand.", undefined, "A change I did not understand"],
  ];
  for (const [what, name, said] of cases) assert.equal(leftName({ what, kind: "person", ...(name === undefined ? {} : { name }) }), said);
});

test("Build it for me is offered only for a part that needs building, and only with builds on", () => {
  assert.equal(leftView([{ what: "x", kind: "person" }], true).build, false);
  assert.equal(leftView([{ what: "x", kind: "build" }], false).build, false);
});

test("the same line several times is said once, with its count, where it first stood", () => {
  assert.deepEqual(sameAsOne(["A new photo on Home", "Hide “Our tea”", "A new photo on Home"]), ["A new photo on Home (2 times)", "Hide “Our tea”"]);
  assert.deepEqual(sameAsOne([]), []);
});

test("a time on a chip is said the way a person says it, minutes and all", () => {
  assert.equal(chipTime("17:00"), "5:00 pm");
  assert.equal(chipTime("09:30"), "9:30 am");
  assert.equal(chipTime("00:00"), "12:00 am");
  assert.equal(chipTime("12:00"), "12:00 pm");
  assert.equal(chipTime("Friday"), "Friday");
});

test("a new announcement says which one it replaces, and only when one was showing and the words differ", () => {
  const today = "2026-12-28";
  const old = "Now taking holiday orders";
  assert.equal(replacedLine({ text: old, endsOn: null }, "Closed Friday, January 1.", today), "It replaces “Now taking holiday orders”.");
  assert.equal(replacedLine({ text: "Closed today.", endsOn: today }, "Back tomorrow", today), "It replaces “Closed today”.");
  for (const [was, now] of [
    [{ text: old, endsOn: "2026-12-27" }, "Closed Friday."],
    [{ text: "", endsOn: null }, "Closed Friday."],
    [{ text: old, endsOn: null }, old],
    [{ text: old, endsOn: null }, ""],
    [{ text: old, endsOn: null }, null],
  ] as const) assert.equal(replacedLine(was, now, today), "");
});
