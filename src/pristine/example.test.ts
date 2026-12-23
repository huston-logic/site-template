import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleWarnings, nameOnlyWarning, type AddedLine } from "./example.ts";

const example = [
  { pointer: "/heading", value: "A short heading" },
  { pointer: "/intro", value: "A sentence or two." },
  { pointer: "/items/0/title", value: "The first thing" },
  { pointer: "/items/1/title", value: "The second thing" },
  { pointer: "/items/0/price", value: "$00" },
  { pointer: "/image", value: { src: "/a.webp", alt: "A vase" } },
];
const line = (pointer: string, text: string, word = "Words"): AddedLine => ({ pointer, word, text });
const all = [line("/heading", "A short heading", "Headline"), line("/intro", "A sentence or two."), line("/items/0/title", "The first thing"), line("/items/1/title", "The second thing")];
const ONE = "These are still the example's words. Type your own, or take the line out.";
const many = (n: number): string => `This new part still has ${n} lines of example words.`;

const table: [string, AddedLine[], [string, string][]][] = [
  ["a new part untouched: one row for all of it, at the first line", all, [["/heading", many(4)]]],
  ["one line changed", [line("/heading", "What we bake"), ...all.slice(1)], [["/intro", many(3)]]],
  ["an optional line removed", all.filter((entry) => entry.pointer !== "/intro"), [["/heading", many(3)]]],
  ["one line left", [line("/heading", "What we bake"), line("/items/0/title", "The first thing")], [["/items/0/title", ONE]]],
  ["every line the owner's", [line("/heading", "What we bake"), line("/items/0/title", "Rye bread")], []],
  ["an item that moved, or was added, keeps the example's words", [line("/items/@2/title", "The second thing"), line("/items/0/title", "The second thing")], [["/items/@2/title", many(2)]]],
  ["spaces around do not hide them", [line("/heading", " A short heading ")], [["/heading", ONE]]],
  ["the same words in another field are the owner's", [line("/intro", "A short heading")], []],
  ["a part of the words is not the words", [line("/heading", "A short heading for bread")], []],
  ["the example's price and a placeholder have a line of their own", [line("/items/0/price", "$00"), line("/heading", "[[Hero headline]]")], []],
  ["nothing added", [], []],
];

test("what is still the example's in something added", () => {
  for (const [name, lines, wanted] of table) {
    assert.deepEqual(exampleWarnings(lines, example).map((found) => [found.pointer, found.line]), wanted, name);
  }
});

test("the warning carries the first line's own word and words", () => {
  assert.deepEqual(exampleWarnings(all, example), [{ pointer: "/heading", word: "Headline", text: "A short heading", id: "example", line: many(4) }]);
});

test("a new page with only its name so far: one line, and none once it holds anything more", () => {
  const line = "This new page has only its name so far. Add a part to it, or it will look empty.";
  const table: [string, number[], boolean][] = [
    ["its name and nothing else", [1], true],
    ["its name taken out too", [0], true],
    ["no part at all", [], true],
    ["a line under the name", [2], false],
    ["a part under the top one", [1, 5], false],
    ["a part whose words are still to come", [1, 0], false],
  ];
  for (const [name, parts, warned] of table) assert.equal(nameOnlyWarning(parts)?.line, warned ? line : undefined, name);
});
