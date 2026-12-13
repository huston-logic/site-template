import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { findFixedImages, findFixedWords, renderReport, renderWordsReport } from "./fixed-images.mjs";

const SCRIPT = fileURLToPath(new URL("./fixed-images.mjs", import.meta.url));
const section = (inner, type = "split") => `<div data-block="${type}" data-hl-b="0">${inner}</div>`;

test("an image in a field is not reported", () => {
  assert.deepEqual(findFixedImages(section('<div data-hl-f="/image"><img src="/a.webp" alt="A"></div>')), []);
  assert.deepEqual(findFixedImages(section('<img data-hl-f="/image" src="/a.webp" alt="A">')), []);
});

test("an image in a section outside any field is reported with its block type", () => {
  assert.deepEqual(findFixedImages(section('<img src="/fixed.svg" alt="Badge">', "hero"), "/about"), [{ page: "/about", block: "hero", src: "/fixed.svg", alt: "Badge" }]);
});

test("an image outside any section is not reported", () => {
  assert.deepEqual(findFixedImages('<header><img src="/logo.svg" alt="Logo"></header>' + section("<p>x</p>") + "<footer><img src='/f.png'></footer>"), []);
});

test("nested wrappers: the nearest section names the block, and a field higher up still counts", () => {
  const html = section(`<div><span><img src="/deep.png" alt=""></span></div>${section("<ul><li><img src='/inner.png' alt='In'></li></ul>", "faq")}<div data-hl-f="/p"><div><img src="/in-field.png"></div></div>`);
  assert.deepEqual(findFixedImages(html).map((i) => [i.block, i.src]), [["split", "/deep.png"], ["faq", "/inner.png"]]);
});

test("void and self-closing tags do not break the nesting", () => {
  const html = section('<br><hr><input type="text"><meta charset="x"><svg><path d="M0"/></svg><div data-hl-f="/a"><img src="/ok.png"></div><img src="/after.png" />');
  assert.deepEqual(findFixedImages(html).map((i) => i.src), ["/after.png"]);
});

test("comments, scripts, styles and templates are ignored", () => {
  const html = section('<!-- <img src="/c.png"> --><script>var s = "<img src=\'/s.png\'>";</script><style>a::after{content:"<img src=/y.png>"}</style><template><img src="/t.png"><template><img src="/t2.png"></template></template><img src="/real.png">');
  assert.deepEqual(findFixedImages(html).map((i) => i.src), ["/real.png"]);
});

test("the report groups by block and says so when nothing is fixed", () => {
  assert.match(renderReport([]), /^Every image in a section is a field the owner can change\./);
  const text = renderReport([{ page: "/", block: "hero", src: "/a.png", alt: "" }, { page: "/x", block: "faq", src: "/b.png", alt: "B" }]);
  assert.match(text, /cannot change them in Edit mode/);
  assert.match(text, /faq\n {2}\/b\.png/);
  assert.match(text, /hero\n {2}\/a\.png/);
});

test("the command asks for a build when out/ is missing, and reports from a built folder", () => {
  const empty = mkdtempSync(join(tmpdir(), "fixed-images-"));
  const none = spawnSync(process.execPath, [SCRIPT], { cwd: empty, encoding: "utf8" });
  assert.equal(none.status, 1);
  assert.match(none.stdout, /Run npm run build first\./);
  const built = mkdtempSync(join(tmpdir(), "fixed-images-"));
  mkdirSync(join(built, "out", "about"), { recursive: true });
  mkdirSync(join(built, "out", "blocks"));
  writeFileSync(join(built, "out", "index.html"), section('<img src="/ok.png" data-hl-f="/i">'));
  writeFileSync(join(built, "out", "about", "index.html"), section('<img src="/fixed.png" alt="Fixed">', "hero"));
  writeFileSync(join(built, "out", "blocks", "index.html"), section('<img src="/showcase.png">'));
  const ran = spawnSync(process.execPath, [SCRIPT], { cwd: built, encoding: "utf8" });
  assert.equal(ran.status, 0);
  assert.match(ran.stdout, /hero\n {2}\/fixed\.png {2}\(alt: "Fixed"\) {2}on \/about/);
  assert.doesNotMatch(ran.stdout, /showcase|ok\.png/);
});

test("words in a marked field are not listed, even inside a picture", () => {
  assert.deepEqual(findFixedWords(section('<figure><div data-hl-f="/caption">A caption</div></figure><div role="img"><span data-hl-f="/n">Ada</span></div>')), []);
  assert.deepEqual(findFixedWords(section('<div aria-hidden="true"><div data-hl-doc="item:team/ada">Ada Lovelace</div></div>')), []);
});

test("text in an svg inside a section is listed, other svg parts are not", () => {
  const html = section('<svg viewBox="0 0 10 10"><title>Picture</title><rect width="3"/><text x="1"><tspan>Jane Doe</tspan></text><text>Booked</text></svg>', "hero");
  assert.deepEqual(findFixedWords(html, "/").map((w) => [w.block, w.text, w.page]), [["hero", "Jane Doe", "/"], ["hero", "Booked", "/"]]);
});

test("decoration that is aria-hidden or role=img or a figure lists its words", () => {
  const html = section('<div aria-hidden="true"><span>01</span></div><div role="img" aria-label="Card"><p>Mock card <b>12:30</b></p></div><figure><figcaption>Seen here</figcaption></figure>', "steps");
  assert.deepEqual(findFixedWords(html).map((w) => w.text), ["Mock card", "Seen here"]);
});

test("plain body copy outside a picture, and anything outside a section, is not listed", () => {
  assert.deepEqual(findFixedWords(section("<h2>Heading</h2><p>Body copy <a href='/x'>link</a></p><svg><path d='M0'/></svg>")), []);
  assert.deepEqual(findFixedWords('<footer><div aria-hidden="true">Footer</div><svg><text>Logo</text></svg></footer>'), []);
});

test("scripts, styles and comments inside a picture are not words", () => {
  assert.deepEqual(findFixedWords(section('<div aria-hidden="true"><!-- note --><script>var a = 1;</script><style>a{}</style>Real</div>')).map((w) => w.text), ["Real"]);
});

test("the words report groups by block and says so when nothing is drawn", () => {
  assert.match(renderWordsReport([]), /^No words are drawn inside a section's picture without a field\./);
  const text = renderWordsReport([{ page: "/", block: "hero", text: "Jane", where: "text in a drawing" }, { page: "/", block: "hero", text: "Jane", where: "text in a drawing" }]);
  assert.match(text, /hero\n {2}"Jane" {2}\(text in a drawing\) {2}on \//);
  assert.equal(text.match(/"Jane"/g)?.length, 1);
});

test("the command also reports words in pictures", () => {
  const built = mkdtempSync(join(tmpdir(), "fixed-images-"));
  mkdirSync(join(built, "out"), { recursive: true });
  writeFileSync(join(built, "out", "index.html"), section('<svg><text>Jane Doe</text></svg><svg><text data-hl-f="/n">Ada</text></svg><p>Body</p>', "hero"));
  const ran = spawnSync(process.execPath, [SCRIPT], { cwd: built, encoding: "utf8" });
  assert.equal(ran.status, 0);
  assert.match(ran.stdout, /hero\n {2}"Jane Doe" {2}\(text in a drawing\) {2}on \//);
  assert.doesNotMatch(ran.stdout, /Ada|Body/);
});

test("a mark with no word in it (a step number, a plus sign, an arrow) is not listed", () => {
  const html = '<div data-hl-b="0" data-block="steps"><span aria-hidden="true">1</span><span aria-hidden="true">+</span><span aria-hidden="true">→</span><figure>Ada Lovelace</figure></div>';
  assert.deepEqual(findFixedWords(html, "/").map((w) => w.text), ["Ada Lovelace"]);
});
