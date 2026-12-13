import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { migrateFolder, migratePage } from "./migrate-paragraphs.mjs";

const page = () => ({
  path: "/about",
  blocks: [
    { type: "hero", content: { title: "x" } },
    { type: "prose", content: { heading: "h", paragraphs: ["one", "two"] } },
    { type: "photo-text", content: { heading: "h", paragraphs: ["a"] } },
    { type: "faq", content: { paragraphs: ["left alone"] } },
  ],
});

test("plain paragraphs of prose and photo-text become { text } objects, other blocks are left alone", () => {
  const { page: out, changed } = migratePage(page());
  assert.equal(changed, 2);
  assert.deepEqual(out.blocks[1].content.paragraphs, [{ text: "one" }, { text: "two" }]);
  assert.deepEqual(out.blocks[2].content.paragraphs, [{ text: "a" }]);
  assert.deepEqual(out.blocks[3].content.paragraphs, ["left alone"]);
});

test("it is idempotent, and a folder run rewrites only the files that need it", () => {
  assert.equal(migratePage(migratePage(page()).page).changed, 0);
  const dir = mkdtempSync(join(tmpdir(), "para-"));
  writeFileSync(join(dir, "about.json"), JSON.stringify(page()));
  writeFileSync(join(dir, "home.json"), JSON.stringify({ path: "/", blocks: [{ type: "hero", content: { title: "x" } }] }));
  assert.deepEqual(migrateFolder(dir), [{ file: "about.json", blocks: 2 }]);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "about.json"), "utf8")).blocks[1].content.paragraphs, [{ text: "one" }, { text: "two" }]);
  assert.deepEqual(migrateFolder(dir), []);
});
