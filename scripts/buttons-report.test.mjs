// `npm run report:buttons`: a site's own sections that say nothing about a row of buttons.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { reportLines, undeclared } from "./buttons-report.mjs";

const section = (type, source, buttons) => ({ type, title: type.toUpperCase(), source, ...(buttons === undefined ? {} : { buttons }) });

test("only a site's own sections that say neither are listed", () => {
  const registry = [section("faq", "library", "row"), section("mine", "site"), section("ours", "site", "row"), section("plain", "site", { none: "Its own button is the action here." })];
  assert.deepEqual(undeclared(registry).map((def) => def.type), ["mine"]);
});

test("the report says what to add, or that there is nothing to do", () => {
  assert.match(reportLines([section("mine", "site")]).join("\n"), /1 of this site's own sections[\s\S]*mine \(MINE\)[\s\S]*buttons: "row"/);
  assert.deepEqual(reportLines([section("faq", "library", "row")]), ["Every one of this site's own sections says whether it takes a row of buttons."]);
});

test("the script runs on this repo and exits 0", () => {
  const run = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "scripts/buttons-report.mjs"], { encoding: "utf8" });
  assert.equal(run.status, 0);
  assert.match(run.stdout, /Every one of this site's own sections/);
});
