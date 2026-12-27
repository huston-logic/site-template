// One name for each thing (Edit mode build 13, part E): no script the owner's editor or the demo is made of, and no module of
// words the owner reads, may still hold a retired name. "Ask AI" sends an ask; "Send to a person" reaches Huston Logic; and what
// an ask costs is counted in asks.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const tsIn = (dir: string): string[] => readdirSync(dir).filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts") && !name.endsWith(".generated.ts")).map((name) => `${dir}/${name}`);

const FILES = [
  ...["worker/editor/edit-mode", "worker/editor/edit-mode/layers", "worker/editor/edit-mode/try-it", "worker/editor/edit-mode/try-it/layers"].flatMap(tsIn),
  "src/edit-mode/owner-words.ts",
  "src/edit-mode/item-forms.ts",
  "src/handoff/guide.ts",
  "src/handoff/facts.ts",
  "src/content/handoff.json",
  "worker/editor/owner-page.ts",
];

const RETIRED = ["Send this to Huston Logic", "Send to Huston Logic", "Ask for a new look", "Ask Huston Logic to do the rest", "Ask Huston Logic to connect my calendar", "Anything else you want Grant to know", "AI asks"];

/** A comment's own words are not read by anyone using the editor. */
const code = (path: string): string => readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");

test("no retired name is left in anything an owner can read", () => {
  for (const path of FILES) {
    const text = code(path);
    for (const name of RETIRED) assert.equal(text.includes(name), false, `${path} still says "${name}"`);
  }
});

test("what an ask costs is said in asks, never in credits", () => {
  for (const path of FILES) {
    for (const [sentence] of code(path).matchAll(/(["`])(?:(?!\1)[^\\\n]|\\.)*?\bcredits?\b(?:(?!\1)[^\\\n]|\\.)*?\1/gi)) {
      // A sentence has a space in it; an outcome's id, a key or a class name has none.
      assert.equal(/ /.test(sentence.slice(1, -1)) && /(?:your|a|AI|the) credits?\b|credits?[.?!]/i.test(sentence), false, `${path} says ${sentence}`);
    }
  }
});
