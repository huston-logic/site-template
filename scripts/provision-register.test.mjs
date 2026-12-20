import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseRegister, reserveIds } from "./provision/register.mjs";

const md = readFileSync(new URL("../docs/HOSTING.md", import.meta.url), "utf8");

test("the next new site row is read from the real register", () => {
  const { rows, next } = parseRegister(md);
  assert.deepEqual(next, { production: 2004, preview: 2005, editor: 2006 });
  assert.ok(rows.some((r) => r.site.includes("This template") && r.production === "1001"));
  assert.ok(rows.some((r) => r.site.includes("Jewelry")));
});

test("reserving gives the next ids, adds a row and moves the next row on by three", () => {
  const r = reserveIds(md, { site: "Acme Co", workerName: "acme-site", today: "2026-12-20" });
  assert.deepEqual(r.ids, { production: 2004, preview: 2005, editor: 2006 });
  assert.equal(r.reused, false);
  assert.match(r.md, /\| Acme Co \(`acme-site`\) \| 2004 \| 2005 \| 2006 \| Reserved by npm run provision on 2026-12-20\. \|/);
  assert.deepEqual(parseRegister(r.md).next, { production: 2007, preview: 2008, editor: 2009 });
  const rowIndex = r.md.indexOf("Acme Co");
  assert.ok(rowIndex < r.md.lastIndexOf("(next new site)"));
  assert.equal(r.md.split("\n").length, md.split("\n").length + 1);
});

test("reserving again for the same Worker reuses its row and changes nothing", () => {
  const first = reserveIds(md, { site: "Acme Co", workerName: "acme-site", today: "2026-12-20" });
  const again = reserveIds(first.md, { site: "Acme Co", workerName: "acme-site", today: "2026-12-21" });
  assert.equal(again.reused, true);
  assert.equal(again.md, first.md);
  assert.deepEqual(again.ids, { production: 2004, preview: 2005, editor: 2006 });
});

test("an id already in another row throws", () => {
  const clash = md.replace("| Dylan's site | 2201 | 2202 | 2203 (editor off)", "| Dylan's site | 2004 | 2202 | 2203 (editor off)");
  assert.notEqual(clash, md);
  assert.throws(() => reserveIds(clash, { site: "Acme Co", workerName: "acme-site", today: "2026-12-20" }), /2004/);
});

test("a register with no next row throws", () => {
  assert.throws(() => reserveIds("| Site | Production |\n|---|---|\n", { site: "x", workerName: "x", today: "2026-12-20" }), /next new site/);
});

const NEXT_LINE = md.split("\n").find((l) => l.startsWith("|") && l.includes("(next new site)"));
const withRow = (site, editor = "2902") => md.replace(NEXT_LINE, `| ${site} | 2900 | 2901 | ${editor} | n |\n${NEXT_LINE}`);

test("a row is reused only by the exact backticked Worker name in parentheses, as it is written", () => {
  assert.equal(reserveIds(withRow("Foo (`acme-site`)"), { site: "Acme", workerName: "acme-site", today: "2026-12-20" }).reused, true);
  for (const site of ["Not `acme-site` at all", "Foo (`acme-site-old`)", "Foo (`acme-site` and more)", "Foo `acme-site`"]) {
    assert.equal(reserveIds(withRow(site), { site: "Acme", workerName: "acme-site", today: "2026-12-20" }).reused, false, site);
  }
});

test("an existing row with an empty editor cell gives an editor id of null", () => {
  const r = reserveIds(withRow("Foo (`acme-site`)", ""), { site: "Acme", workerName: "acme-site", today: "2026-12-20" });
  assert.equal(r.reused, true);
  assert.deepEqual(r.ids, { production: 2900, preview: 2901, editor: null });
});
