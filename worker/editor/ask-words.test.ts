// The ask box's own refusals say why and what to do instead, as the editor's do (src/edit-mode/limits.test.ts holds the rest).
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const ASK = new URL("./edit-mode/ask/", import.meta.url);
const VAGUE = /["`](?:That (?:couldn't|could not) be |That (?:didn't|did not) work|That (?:page|list) can't be |Those words can't be [a-z]+ here|That wasn't understood|That is not something this page does|Couldn't save that|Something went wrong[^"`]{0,20}["`])/;

test("no words of the ask box, or of the demo's, only say that something failed", () => {
  const files = [...readdirSync(ASK).filter((name) => name.endsWith(".ts")).map((name) => new URL(name, ASK)), new URL("../try-it/ask.ts", import.meta.url)];
  assert.ok(files.length > 10);
  assert.deepEqual(files.flatMap((file) => readFileSync(file, "utf8").split("\n").filter((line) => VAGUE.test(line)).map((line) => line.trim().slice(0, 100))), []);
});
