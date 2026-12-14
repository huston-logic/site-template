import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { siteConfig } from "../site.config.ts";
import { checkOut, footerTemplate, parseArgs, portableGuide } from "./handoff-guide.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

test("the options", () => {
  assert.deepEqual(parseArgs([]), { shots: false, keepShots: false, out: "out-handoff" });
  assert.equal(parseArgs(["--shots"]).shots, true);
  const keep = parseArgs(["--keep-shots"]);
  assert.equal(keep.keepShots && keep.shots, true);
  assert.equal(parseArgs(["--out", "out-my-guide"]).out, "out-my-guide");
  assert.throws(() => parseArgs(["--nope"]), /Unknown option --nope/);
  assert.throws(() => parseArgs(["--out"]), /needs a folder name/);
});

test("--out stays a plain folder inside the project", () => {
  for (const bad of ["/tmp/x", "../x", "out", "out/guide", "src/content", "docs", ".github", "node_modules", ".", "C:\\x"]) assert.throws(() => checkOut(bad), Error, bad);
  assert.equal(checkOut("out-handoff"), "out-handoff");
});

test("the portable guide has no script, no print button and its pictures inline", () => {
  const dir = mkdtempSync(join(tmpdir(), "guide-shots-"));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "text.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  writeFileSync(join(dir, "not-a-shot.png"), "x");
  const { html, names } = portableGuide({ root, siteConfig, shotsDir: dir });
  assert.deepEqual(names, ["text"]);
  assert.match(html, /<img src="data:image\/jpeg;base64,/);
  assert.ok(!html.includes("<script"));
  assert.ok(!html.includes('id="print"'));
  assert.ok(!/src="text\.jpg"/.test(html));
});

test("the footer shows the business name escaped and the page numbers", () => {
  const footer = footerTemplate("A & <B>");
  assert.match(footer, /A &amp; &lt;B&gt;/);
  assert.match(footer, /class="pageNumber"/);
  assert.match(footer, /class="totalPages"/);
});
