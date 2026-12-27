import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildData, ownerCopyOf, writeOutputs } from "./owner-note.mjs";
import { fullData } from "./owner-note/fixture.mjs";
import { buildNote, noteProblems, noteText, OWNER_WORD_LIMIT, renderNoteEmail, renderOwnerNote, renderReview, wordCount } from "./owner-note/render.mjs";
import { worthALook } from "./owner-note/worth-a-look.mjs";

const TEMPLATE_CONTENT = fileURLToPath(new URL("../worker/editor/fixtures/src/content/", import.meta.url));

const hero = (title, more = {}) => ({ type: "hero", content: { eyebrow: "Studio", title, intro: "We make things.", action: { label: "Write to us", href: "@contact" } }, ...more });
const home = (blocks, more = {}) => ({ path: "/", title: "Example Studio", description: "An example.", status: "live", blocks, ...more });

/** A content folder with these page files and an empty business. */
function content(pages, business = { name: "Example", hours: null }) {
  const dir = mkdtempSync(join(tmpdir(), "worth-"));
  mkdirSync(join(dir, "pages"));
  pages.forEach((page, index) => writeFileSync(join(dir, "pages", `p${index}.json`), JSON.stringify(page)));
  writeFileSync(join(dir, "business.json"), JSON.stringify(business));
  return dir;
}
const look = (pages, month = "2026-11", siteConfig = {}) => worthALook({ month, siteConfig, contentDir: content(pages) });
const PASSED = "The Home page says 'Open house March 3, 2026'. That date has passed.";

test("a passed date with its year, written on a live page, gives the rules' own sentence", () => {
  assert.equal(look([home([hero("Open house March 3, 2026")])]), PASSED);
});

test("today is the month's last day: a date after it has not passed", () => {
  assert.equal(look([home([hero("Open house November 30, 2026")])]), undefined);
  assert.equal(look([home([hero("Open house November 29, 2026")])]), "The Home page says 'Open house November 29, 2026'. That date has passed.");
});

test("a date with no year, or words a visitor cannot see, gives nothing", () => {
  assert.equal(look([home([hero("Open house March 3")])]), undefined);
  assert.equal(look([home([hero("Open house March 3, 2026", { hidden: true })])]), undefined);
  assert.equal(look([home([hero("Open house March 3, 2026")], { status: "archived" })]), undefined);
  const offer = { type: "offer", content: { heading: "Ran through March 3, 2026", body: "A sale.", endsOn: "2026-03-03" } };
  assert.equal(look([home([offer])]), undefined);
  const policy = { type: "legal-sections", content: { sections: [{ heading: "Changes on March 3, 2026", body: "Terms." }] } };
  assert.equal(look([home([policy])]), undefined);
});

test("a coming holiday is never in the note", () => {
  // December 31: New Year's Day is tomorrow.
  assert.equal(look([home([hero("Welcome")])], "2026-12"), undefined);
});

test("turned off in the config, the note says nothing", () => {
  const off = { editor: { editMode: { nudges: { enabled: false, country: "US" } } } };
  assert.equal(look([home([hero("Open house March 3, 2026")])], "2026-11", off), undefined);
});

test("the template's own example content gives no line", () => {
  assert.equal(worthALook({ month: "2026-11", siteConfig: {}, contentDir: TEMPLATE_CONTENT }), undefined);
});

test("with a line there is one heading and one sentence, before the next step; without one there is neither", () => {
  const note = buildNote(fullData({ worth: PASSED }));
  const at = note.sections.findIndex((section) => section.heading === "Worth a look");
  assert.deepEqual(note.sections[at], { heading: "Worth a look", paragraphs: [PASSED], items: [] });
  assert.equal(note.sections[at + 1].heading, "One thing worth doing next month");
  assert.doesNotMatch(noteText(buildNote(fullData())), /Worth a look/);
});

test("the owner copy keeps the line and stays under the word limit; a copy without one gains no key", () => {
  const longest = `The ${"Our services and prices for the whole county page"} says '\u2026${"and we will be at the big spring craft fair on March 3, 2026"}\u2026'. That date has passed.`;
  const saved = ownerCopyOf(fullData({ worth: longest }));
  assert.equal(saved.worth, longest);
  assert.ok(wordCount(noteText(buildNote(saved))) < OWNER_WORD_LIMIT);
  assert.deepEqual(noteProblems(buildNote(saved)), []);
  assert.equal("worth" in ownerCopyOf(fullData()), false);
});

test("the owner's own quoted words are not held to the note's banned words", () => {
  const worth = "The Home page says 'Unlock savings! March 3, 2026'. That date has passed.";
  assert.deepEqual(noteProblems(buildNote(fullData({ worth }))), []);
});

test("all three pages show the line as plain text", () => {
  const data = fullData({ worth: "The Home page says '<b>Fair</b> & more March 3, 2026'. That date has passed." });
  for (const html of [renderOwnerNote(data), renderNoteEmail(data), renderReview(data)]) {
    assert.ok(html.includes("Worth a look"));
    assert.ok(html.includes("&lt;b&gt;Fair&lt;/b&gt; &amp; more March 3, 2026"));
    assert.doesNotMatch(html, /<b>/);
  }
});

test("buildData reads the line from the site's files alone, and it reaches the written pages", async () => {
  const offline = async () => ({ code: 1, stdout: Buffer.alloc(0), stderr: "no" });
  const data = await buildData({
    args: { month: "2026-11", repo: "example/site", kv: false },
    siteConfig: { editor: { enabled: false }, reports: {} },
    handoff: { plan: "standard", from: { name: "Pat", business: "Example" } },
    deps: { run: offline, getToken: async () => null, fetch: () => assert.fail("no network"), contentDir: content([home([hero("Open house March 3, 2026")])]) },
  });
  assert.equal(data.worth, PASSED);
  const out = writeOutputs(mkdtempSync(join(tmpdir(), "worth-out-")), data);
  assert.match(readFileSync(join(out, "note.html"), "utf8"), /Worth a look/);
});

test("a note with no room for the line goes without it, and can still be saved", async () => {
  const offline = async () => ({ code: 1, stdout: Buffer.alloc(0), stderr: "no" });
  const make = (words) =>
    buildData({
      args: { month: "2026-11", repo: "example/site", kv: false },
      siteConfig: { editor: { enabled: false }, reports: {} },
      handoff: { plan: "plus", from: { name: "Pat", business: "Example" } },
      deps: { run: offline, getToken: async () => null, fetch: () => assert.fail("no network"), contentDir: content([home([hero("Open house March 3, 2026")])]), suggestions: [Array(words).fill("word").join(" ")] },
    });
  const base = wordCount(noteText(buildNote({ ...(await make(1)), worth: undefined })));
  // One word under the limit without the line.
  const full = await make(OWNER_WORD_LIMIT - base);
  assert.equal("worth" in full, false);
  assert.equal(wordCount(noteText(buildNote(full))), OWNER_WORD_LIMIT - 1);
  assert.deepEqual(noteProblems(buildNote(full)), []);
  assert.equal((await make(1)).worth, PASSED);
});
