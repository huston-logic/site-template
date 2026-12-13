import assert from "node:assert/strict";
import { test } from "node:test";
import { PALETTE_VARIABLES } from "./palette.ts";
import { failingPairs } from "./contrast-pairs.ts";
import { contrastRatio } from "./color.ts";
import { DARK_FIXTURE_PALETTE, darkFixtureVariables } from "./dark-fixture.ts";

test("the dark fixture passes every contrast pair", () => {
  assert.deepEqual(failingPairs(DARK_FIXTURE_PALETTE), []);
});

test("the dark fixture is dark: light ink on a dark page", () => {
  assert.ok(contrastRatio(DARK_FIXTURE_PALETTE.ink, DARK_FIXTURE_PALETTE.silver) > 12);
  assert.ok(contrastRatio("#ffffff", DARK_FIXTURE_PALETTE.silver) > 12);
});

test("it sets exactly the palette's variables", () => {
  assert.deepEqual(Object.keys(darkFixtureVariables()).sort(), [...PALETTE_VARIABLES].sort());
});
