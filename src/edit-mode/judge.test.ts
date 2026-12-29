import assert from "node:assert/strict";
import { test } from "node:test";
import brand from "../../worker/editor/fixtures/src/content/brand.json" with { type: "json" };
import type { Palette } from "../brand/contrast-pairs.ts";
import { DARK_FIXTURE_PALETTE } from "../brand/dark-fixture.ts";
import { ACCENT_SWATCHES, BRAND_SWATCHES } from "./brand-swatches.ts";
import { judgeSwatch } from "./judge.ts";

const LIGHT = brand.colors as Palette;

test("a color judged again gets the same answer, and one palette's answer is never another's", () => {
  for (const palette of [LIGHT, DARK_FIXTURE_PALETTE]) {
    for (const [role, values] of [["brand", BRAND_SWATCHES], ["accent", ACCENT_SWATCHES]] as const) {
      for (const value of values) assert.deepEqual(judgeSwatch(palette, role, value), judgeSwatch({ ...palette }, role, value), `${role} ${value}`);
    }
  }
  const green = "#1f6b3a";
  assert.equal(judgeSwatch(LIGHT, "brand", green).ok, true);
  assert.equal(judgeSwatch(DARK_FIXTURE_PALETTE, "brand", green).ok, false);
  assert.equal(judgeSwatch(LIGHT, "brand", green).ok, true);
});

test("a caller that changes its answer does not change the next one's", () => {
  const first = judgeSwatch(LIGHT, "brand", "#1f6b3a");
  assert.ok(first.palette);
  const ink = first.palette.ink;
  first.palette.ink = "#ffffff";
  first.ok = false;
  const next = judgeSwatch(LIGHT, "brand", "#1f6b3a");
  assert.deepEqual([next.ok, next.palette?.ink], [true, ink]);
});
