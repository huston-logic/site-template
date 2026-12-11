import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { findFixedImages, renderReport } from "./fixed-images.mjs";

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
