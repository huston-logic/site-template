import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { failingPairs, type Palette } from "../brand/contrast-pairs.ts";
import { CURATED_FONTS, FONT_ROLES, type FontRole } from "../brand/fonts.ts";
import { LOOK_PAIRINGS, lookColorWord, looksFor, lookNow } from "./looks.ts";

const brand = JSON.parse(readFileSync(new URL("../../worker/editor/fixtures/src/content/brand.json", import.meta.url), "utf8")) as { colors: Palette; fonts: Record<FontRole, string>; approved: { brand: string[]; accent: string[] } };
const now = lookNow(brand.colors, brand.fonts);
const sameLook = (a: { colors: { brand: string; accent: string }; fonts: Record<FontRole, string> }, b: typeof a) => a.colors.brand === b.colors.brand && a.colors.accent === b.colors.accent && FONT_ROLES.every((role) => a.fonts[role] === b.fonts[role]);

test("the template's four offers are stable, and now is the template's own look", () => {
  assert.equal(now.id, "now");
  assert.equal(now.name, "Your look now");
  assert.equal(now.fontNames.display, "Outfit");
  assert.deepEqual(looksFor(brand.colors, brand, now).map((l) => [l.id, l.name]), [
    ["classic:#1f6b3a:#9a3412", "Classic in forest green"],
    ["friendly:#1f6b3a:#b91c1c", "Friendly in forest green"],
    ["modern:#0f766e:#9a3412", "Modern in teal"],
    ["bookish:#0f766e:#b91c1c", "Bookish in teal"],
  ]);
});

test("every offer passes every contrast pair, differs from now and from the others, and is the same on every call", () => {
  const offers = looksFor(brand.colors, brand, now);
  assert.ok(offers.length > 0 && offers.length <= 4);
  for (const offer of offers) {
    assert.deepEqual(failingPairs(offer.palette), []);
    assert.equal(sameLook(offer, now), false);
    assert.equal(offer.palette.green, offer.colors.brand);
    assert.equal(offer.palette.rust, offer.colors.accent);
  }
  for (const [i, a] of offers.entries()) for (const b of offers.slice(i + 1)) assert.equal(sameLook(a, b) || a.id === b.id, false);
  assert.deepEqual(looksFor(brand.colors, brand, now), offers);
  assert.equal(looksFor(brand.colors, brand, now, 2).length, 2);
});

test("an unreadable approved color never appears in any offer", () => {
  const withPale = { ...brand, approved: { brand: ["#f5e663", ...brand.approved.brand], accent: ["#fb923c", ...brand.approved.accent] } };
  const offers = looksFor(brand.colors, withPale, now, 40);
  assert.ok(offers.length > 0);
  for (const offer of offers) {
    assert.notEqual(offer.colors.brand, "#f5e663");
    assert.notEqual(offer.colors.accent, "#fb923c");
    assert.deepEqual(failingPairs(offer.palette), []);
  }
});

test("a look equal to now is not offered, and a pairing with an unknown font is skipped", () => {
  const pairing = LOOK_PAIRINGS[1];
  const inPairing = lookNow(brand.colors, { display: pairing.display, body: pairing.body, accent: pairing.accent });
  assert.ok(!looksFor(brand.colors, brand, inPairing).some((l) => l.fonts.display === pairing.display && l.fonts.body === pairing.body));
  for (const pair of LOOK_PAIRINGS) for (const role of FONT_ROLES) assert.ok(CURATED_FONTS[role].some((f) => f.id === pair[role]), `${pair.id} ${role}`);
  LOOK_PAIRINGS.push({ id: "odd", name: "Odd", display: "nope", body: "inter", accent: "newsreader" });
  try {
    assert.ok(!looksFor(brand.colors, brand, now, 40).some((l) => l.id.startsWith("odd:")));
  } finally {
    LOOK_PAIRINGS.pop();
  }
});

test("color words: the screen's names, else the hue; never a hex", () => {
  assert.equal(lookColorWord("#1F6B3A"), "forest green");
  assert.equal(lookColorWord("#10204a"), "dark blue");
  assert.equal(lookColorWord("nonsense"), "nonsense");
});
