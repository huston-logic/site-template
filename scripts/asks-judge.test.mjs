// `npm run asks:judge`: a model's saved answer is judged by what the site would then be; a missing or unreadable one is said, never passed.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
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

const sizeUp = (input) => JSON.stringify([{ name: "size_up", input: { size: "medium", understood: ["You want friendlier words on every page."], needs: "", pages: ["/", "/about"], photos: [], huston_part: "", reach: "site", ...input } }]);

test("an answer the real API could not return is to redo, with the reason; a valid wrong answer still fails", async () => {
  const folder = mkdtempSync(join(tmpdir(), "answers-"));
  const judged = async (text) => {
    writeFileSync(join(folder, "46.json"), text);
    const [row] = await judgeFolder(folder, ["46"]);
    return [row.state, ...row.problems];
  };
  assert.deepEqual(await judged(sizeUp({})), ["pass"]);
  assert.deepEqual(await judged(sizeUp({ size: "site" })), ["redo", "the real API cannot return this: size_up.size must be one of medium, big, huston"]);
  assert.deepEqual(await judged(sizeUp({ note: "x" })), ["redo", "the real API cannot return this: size_up.note is not one of its keys"]);
  assert.deepEqual(await judged(sizeUp({ needs: undefined })), ["redo", "the real API cannot return this: size_up.needs is required"]);
  assert.deepEqual(await judged(sizeUp({ pages: ["/", 2] })), ["redo", "the real API cannot return this: size_up.pages[1] must be a string"]);
  assert.equal((await judged(sizeUp({ size: "huston", needs: "A person." })))[0], "FAIL");
});

test("the command says how many are to redo and does not end clean while one is", () => {
  const folder = mkdtempSync(join(tmpdir(), "answers-"));
  writeFileSync(join(folder, "46.json"), sizeUp({ size: "site" }));
  const script = fileURLToPath(new URL("./asks-judge.mjs", import.meta.url));
  const run = spawnSync(process.execPath, [script, "--model", relative(fileURLToPath(new URL("../tests/asks/answers", import.meta.url)), folder), "--only", "46"], { encoding: "utf8" });
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stdout, /^redo +46 /m);
  assert.match(run.stdout, /0 passed, 0 failed, 1 to redo, 0 with no answer\./);
});
