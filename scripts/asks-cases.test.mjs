// `npm run asks:cases`: one file for each ask, whole enough for a model that opens nothing else, with no key and nothing of this computer in it.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { arg, writeCases } from "./asks-cases.mjs";

test("a file for each ask that is wanted, holding the model, the system text, the tools and the message", async () => {
  const out = join(mkdtempSync(join(tmpdir(), "asks-")), "cases");
  const written = await writeCases(out, ["31", "P1"]);
  assert.deepEqual(written.map((entry) => [entry.id, entry.kind]), [["31", "first"], ["P1", "plan"]]);
  const first = readFileSync(join(out, "31.txt"), "utf8");
  for (const part of ["===== MODEL =====", "===== SYSTEM =====", "===== TOOLS =====", "===== MESSAGE =====", "Write your answer as JSON", '"name": "set_closure"', "<calendar>", "closing early this Saturday"]) assert.ok(first.includes(part), part);
  assert.ok(readFileSync(join(out, "P1.txt"), "utf8").includes('"name": "new_page"'));
  assert.doesNotMatch(first, /sk-|x-api-key|\/home\/|\/Users\//);
  assert.ok(existsSync(join(out, "index.json")));
});

test("the arguments: a name's value, or nothing", () => {
  assert.equal(arg(["--only", "1,2"], "only"), "1,2");
  assert.equal(arg([], "only"), undefined);
});
