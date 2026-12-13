import assert from "node:assert/strict";
import test from "node:test";
import { findNumberedFields, findUnindexedRepeats, findValueLists, renderReport } from "./lists-report.mjs";
import { registry } from "../src/blocks/definitions.ts";

const text = { kind: "text", label: "Text", max: 40 };
const fakeBlock = (type, fields, extra = {}) => ({ type, fields, ...extra });

test("numbered fields are found at any depth, and a lone number is not a family", () => {
  const found = findNumberedFields([
    fakeBlock("steps-by-hand", { step1: text, step2: text, step3: text, intro: text }),
    fakeBlock("deep", { items: { kind: "list", label: "Items", min: 1, max: 3, of: { kind: "object", label: "Item", fields: { bullet1: text, bullet2: text } } } }),
    fakeBlock("fine", { h1: text, title: text }),
  ]);
  assert.deepEqual(found, [
    { block: "steps-by-hand", where: "content", fields: ["step1", "step2", "step3"] },
    { block: "deep", where: "items", fields: ["bullet1", "bullet2"] },
  ]);
});

test("a list of words is found, a list of objects and a collection's list are not", () => {
  const found = findValueLists([
    fakeBlock("bullets", { points: { kind: "list", label: "Points", min: 1, max: 5, of: text } }),
    fakeBlock("cards", { cards: { kind: "list", label: "Cards", min: 1, max: 5, of: { kind: "object", label: "Card", fields: { text } } } }),
    fakeBlock("posts-list", { ids: { kind: "list", label: "Ids", min: 1, max: 5, of: text } }, { collection: "posts" }),
  ]);
  assert.deepEqual(found, [{ block: "bullets", where: "points", items: "text", label: "Points" }]);
});

test("repeats whose marks carry no list index are found; indexed, unmarked and document repeats are not", () => {
  const html = `
    <div data-hl-b="1" data-block="by-hand"><ul>
      <li class="c"><b data-hl-f="/card1/title">One</b></li><li class="c"><b data-hl-f="/card2/title">Two</b></li>
    </ul></div>
    <div data-hl-b="2" data-block="listed"><ul>
      <li class="c"><b data-hl-f="/items/0/title">One</b></li><li class="c"><b data-hl-f="/items/1/title">Two</b></li>
    </ul></div>
    <div data-hl-b="3" data-block="plain"><ul><li class="c">One</li><li class="c">Two</li></ul></div>
    <div data-hl-b="4" data-block="docs"><ul>
      <li class="c" data-hl-doc="item:team/a"><b data-hl-f="/name">A</b></li><li class="c" data-hl-doc="item:team/b"><b data-hl-f="/name">B</b></li>
    </ul></div>
    <script>var x = "<li class='c'><b data-hl-f='/a'></b></li><li class='c'><b data-hl-f='/b'></b></li>";</script>`;
  assert.deepEqual(findUnindexedRepeats(html, "/blocks"), [{ page: "/blocks", block: "by-hand", repeated: "2 <li>", marks: ["/card1/title", "/card2/title"] }]);
});

test("the report says what to do, or that every block is fine", () => {
  const empty = renderReport({ numbered: [], values: [], repeats: [] });
  assert.match(empty, /Every block's repeated items are a list the owner can change/);
  const full = renderReport({ numbered: [{ block: "a", where: "content", fields: ["s1", "s2"] }], values: [{ block: "b", where: "points", items: "text", label: "Points" }], repeats: [{ block: "c", repeated: "3 <li>", marks: ["/x1", "/x2"] }] });
  assert.match(full, /Numbered fields\n {2}a: s1, s2/);
  assert.match(full, /make it a list of \{ text \} objects/);
  assert.match(full, /c: 3 <li> in a row/);
});

test("the template's own blocks come out clean", () => {
  assert.deepEqual(findNumberedFields(registry), []);
  assert.deepEqual(findValueLists(registry), []);
});
