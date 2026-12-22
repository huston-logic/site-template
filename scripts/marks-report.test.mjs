import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { findUnmarkedFields, findWrappingMarks, marksByBlock, renderUnmarkedReport, renderWrapReport } from "./marks-report.mjs";

const SCRIPT = fileURLToPath(new URL("./marks-report.mjs", import.meta.url));
const section = (inner, type = "highlights") => `<div data-block="${type}" data-hl-b="0">${inner}</div>`;

test("a mark on the element that holds exactly its own words is clean, whatever sits inside it inline", () => {
  const html = section('<h2 data-hl-f="/heading">Our <strong>work</strong></h2><p data-hl-f="/intro"><span>Some</span> words</p><a href="/x"><span data-hl-f="/action/label">Go</span><svg><path d="M0"/></svg></a>');
  assert.deepEqual(findWrappingMarks(html, "/"), []);
});

test("a link around a card with its label marked holds words that are not its own field", () => {
  const html = section('<a href="/start" data-hl-f="/cards/0/action/label"><h3>Accelerated Websites</h3><p>Fast sites.</p><span>Start a website</span></a>', "cards");
  const found = findWrappingMarks(html, "/services");
  assert.equal(found.length, 1);
  assert.equal(found[0].block, "cards");
  assert.equal(found[0].pointer, "/cards/0/action/label");
  assert.match(found[0].why, /not its own field.*<h3>/);
});

test("a mark that holds another mark is reported, with the inner pointer named", () => {
  const html = section('<div data-hl-f="/card"><h3 data-hl-f="/card/title">T</h3></div>');
  const found = findWrappingMarks(html);
  assert.deepEqual(found.map((f) => [f.pointer, f.why]), [["/card", "holds another mark (/card/title)"]]);
});

test("a card whose heading and text are each marked, in an unmarked link, is clean; the whole opening hours list is one field", () => {
  assert.deepEqual(findWrappingMarks(section('<a href="/x"><h3 data-hl-f="/a">A</h3><p data-hl-f="/b">B</p></a>')), []);
  assert.deepEqual(findWrappingMarks(section('<dl data-hl-f="/hours"><div><dt>Mon</dt><dd>9 to 5</dd></div></dl>')), []);
});

test("a post's body is one field of many paragraphs, but still may not hold another mark; a block's own body is one text", () => {
  const inPost = (inner) => `<article data-hl-doc="item:posts/hello">${inner}</article>`;
  assert.deepEqual(findWrappingMarks(inPost('<div data-hl-f="/body"><h2>One</h2><p>Two</p><ul><li>Three</li></ul></div>')), []);
  assert.equal(findWrappingMarks(inPost('<div data-hl-f="/body"><p data-hl-f="/title">One</p></div>')).length, 1);
  assert.equal(findWrappingMarks(section('<div data-hl-f="/body"><p>One</p></div>')).length, 1);
});

test("comments, scripts, styles and templates are ignored", () => {
  const html = section('<!-- <p data-hl-f="/x"> --><template><div data-hl-f="/t"><p>a</p></div></template><script>"<div data-hl-f=\'/s\'><p>a</p>"</script><div data-hl-f="/ok">Fine</div>');
  assert.deepEqual(findWrappingMarks(html), []);
});

test("the marks of each block type in a showcase page are listed, and a block with none is still known", () => {
  const html = `${section('<h2 data-hl-f="/heading">A</h2>', "faq")}<div data-block="steps" data-hl-b="1"><p>no marks</p></div>`;
  const marks = marksByBlock(html);
  assert.deepEqual([...marks.get("faq")], ["/heading"]);
  assert.deepEqual([...marks.get("steps")], []);
});

test("a text field no showcase element marks is reported with its block's source; a block the showcase lacks is reported whole", () => {
  const marks = new Map([["faq", new Set(["/heading"])]]);
  const entries = [
    { type: "faq", source: "template", fields: [{ pointer: "/heading", kind: "text", label: "Heading" }, { pointer: "/note", kind: "text", label: "Note" }, { pointer: "/image", kind: "image", label: "Photo" }] },
    { type: "banner", source: "site", fields: [{ pointer: "/title", kind: "text", label: "Title" }] },
    { type: "contact-form", source: "template", fields: [{ pointer: "/buttonLabel", kind: "text", label: "Booking button label" }] },
  ];
  const found = findUnmarkedFields(entries, new Map([...marks, ["contact-form", new Set()]]));
  assert.deepEqual(found.map((f) => [f.block, f.source, f.pointer]), [["faq", "template", "/note"], ["banner", "site", ""]]);
  const text = renderUnmarkedReport(found);
  assert.match(text, /Template blocks[\s\S]*faq\n {2}\/note/);
  assert.match(text, /This site's own blocks[\s\S]*banner\n {2}the showcase does not draw this block/);
  assert.match(renderUnmarkedReport([]), /^Every text field/);
  assert.match(renderWrapReport([]), /^No mark wraps/);
});

test("the command asks for a build when out/ is missing, and always exits 0 on a built folder", () => {
  const empty = mkdtempSync(join(tmpdir(), "marks-report-"));
  const none = spawnSync(process.execPath, [SCRIPT], { cwd: empty, encoding: "utf8" });
  assert.equal(none.status, 1);
  assert.match(none.stdout, /Run npm run build first\./);
  const built = mkdtempSync(join(tmpdir(), "marks-report-"));
  mkdirSync(join(built, "out", "about"), { recursive: true });
  writeFileSync(join(built, "out", "index.html"), section('<h2 data-hl-f="/heading">Fine</h2>'));
  writeFileSync(join(built, "out", "about", "index.html"), section('<a href="/s" data-hl-f="/c/label"><h3>Card</h3></a>', "cards"));
  const ran = spawnSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", SCRIPT], { cwd: built, encoding: "utf8" });
  assert.equal(ran.status, 0, ran.stderr);
  assert.match(ran.stdout, /cards\n {2}\/c\/label {2}holds words that are not its own field[^\n]* on \/about/);
  assert.match(ran.stdout, /showcase is not in this build/);
});
