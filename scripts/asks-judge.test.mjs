// `npm run asks:judge`: a model's saved answer is judged by what the site would then be; a missing or unreadable one is said, never passed.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { judgeFolder, readAnswer } from "./asks-judge.mjs";

const good = readFileSync(fileURLToPath(new URL("../tests/asks/answers/hand/31.json", import.meta.url)), "utf8");

test("an answer is read as the list of calls in it, whatever stands around it", () => {
  assert.deepEqual(readAnswer('Here it is:\n```json\n[{ "name": "doc", "input": {} }]\n```\n'), [{ name: "doc", input: {} }]);
  assert.throws(() => readAnswer("I would call doc."), /no list/);
  assert.throws(() => readAnswer("[1]"), /not a list of/);
});

test("the table: a good answer passes, a wrong one and an unreadable one fail, one that is not there is missing", async () => {
  const folder = mkdtempSync(join(tmpdir(), "answers-"));
  writeFileSync(join(folder, "31.json"), good);
  writeFileSync(join(folder, "33.json"), "[]");
  writeFileSync(join(folder, "41.json"), "no");
  const rows = await judgeFolder(folder, ["31", "33", "41", "42"]);
  assert.deepEqual(rows.map((row) => [row.id, row.state]), [["31", "pass"], ["33", "FAIL"], ["41", "FAIL"], ["42", "missing"]]);
  assert.match(rows[2].problems[0], /holds no list of tool calls/);
});
