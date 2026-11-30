import assert from "node:assert/strict";
import { test } from "node:test";
import { capitalised, countText, pluralOf, unitFromText, unitProblem, unitWords } from "./unit.ts";

test("no unit means people, and nothing custom", () => {
  assert.deepEqual(unitWords({}), { one: "person", many: "people", custom: false });
  assert.deepEqual(unitWords({ unit: "person" }), { one: "person", many: "people", custom: false });
});

test("a unit gets a regular plural, or the owner's own", () => {
  assert.deepEqual(unitWords({ unit: "ring" }), { one: "ring", many: "rings", custom: true });
  assert.equal(unitWords({ unit: "box" }).many, "boxes");
  assert.equal(unitWords({ unit: "baby" }).many, "babies");
  assert.equal(unitWords({ unit: "day" }).many, "days");
  assert.equal(unitWords({ unit: "match" }).many, "matches");
  assert.equal(unitWords({ unit: "dish" }).many, "dishes");
  assert.deepEqual(unitWords({ unit: "child", unitPlural: "children" }), { one: "child", many: "children", custom: true });
  assert.equal(pluralOf("gift box"), "gift boxes");
});

test("counts and the capitalised word", () => {
  const rings = unitWords({ unit: "ring" });
  assert.equal(countText(1, rings), "1 ring");
  assert.equal(countText(2, rings), "2 rings");
  assert.equal(capitalised("rings"), "Rings");
});

test("bad units are explained", () => {
  assert.equal(unitProblem("ring", "unit"), null);
  assert.equal(unitProblem("gift-box", "unit"), null);
  assert.equal(unitProblem("ab", "unit"), null);
  for (const bad of ["r", "Ring", "ring ", "-ring", "ring2", "a".repeat(21), "", 5]) assert.match(unitProblem(bad, "unit") ?? "", /"unit"/);
  assert.match(unitProblem("Rings", "unitPlural") ?? "", /"unitPlural" must be 2 to 20 lower-case letters/);
});

test("the metadata form round-trips and ignores nonsense", () => {
  const longest = unitWords({ unit: "a".repeat(18) + "ch" });
  assert.deepEqual(unitFromText(`${longest.one}|${longest.many}`), { one: longest.one, many: longest.many }, "the longest unit survives");
  assert.deepEqual(unitFromText("ring|rings"), { one: "ring", many: "rings" });
  for (const bad of [undefined, "", "ring", "ring|rings|x", "Ring|rings", "ring|"]) assert.equal(unitFromText(bad), null);
});
