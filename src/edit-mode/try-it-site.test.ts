import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { roleFailures } from "../brand/derive.ts";
import type { Palette } from "../brand/contrast-pairs.ts";
import { ACCENT_SWATCHES, BRAND_SWATCHES } from "./brand-swatches.ts";
import { approvedSwatches, fontOptions, judgeSwatch, listPages, logoOf, logoRulesState, otherSwatches, withColor } from "./site-view.ts";
import { tryItBrand, tryItSite } from "./try-it-site.ts";

const brand: unknown = JSON.parse(readFileSync(new URL("../../worker/editor/fixtures/src/content/brand.json", import.meta.url), "utf8"));
const palette = (brand as { colors: Palette }).colors;
const page = (path: string, extra: object = {}) => ({ path, title: `T ${path}`, description: "D", status: "live", blocks: [], ...extra });

test("the home page is Home to its owner, whatever the menu calls it, and the menu's own label is kept", () => {
  const [home] = listPages([page("/", { menu: { label: "Say hello \u2198", order: 8, places: ["header"] } })]);
  assert.equal(home.name, "Home");
  assert.equal(home.menuLabel, "Say hello \u2198");
});

test("the page list holds live pages only, home first (named Home whatever the menu calls it), then the menu by its order, then by path; the name is the menu label else the title", () => {
  const pages = listPages([page("/zeta"), page("/b", { menu: { label: "Bee", order: 20, places: ["header"] } }), page("/a", { menu: { label: "Ay", order: 10, places: ["header"] } }), page("/", {}), page("/gone", { status: "archived" }), null, "x", { path: "/odd" }]);
  assert.deepEqual(pages.map((p) => [p.path, p.name]), [["/", "Home"], ["/a", "Ay"], ["/b", "Bee"], ["/zeta", "T /zeta"]]);
  assert.equal(pages[1].menuLabel, "Ay");
  assert.equal(pages[0].menuLabel, null);
  assert.deepEqual(tryItSite([page("/")]).pages.map((p) => p.path), ["/"]);
});

test("the swatches: at least five of each list pass, at least one is refused with the nearest readable shade, and passing ones carry the operation's palette", () => {
  const file = tryItBrand(brand, false);
  assert.ok(file);
  for (const [role, list, judged, approved] of [["brand", BRAND_SWATCHES, file.swatches.brand, file.approved.brand], ["accent", ACCENT_SWATCHES, file.swatches.accent, file.approved.accent]] as const) {
    assert.equal(list.length, 8);
    const approvedValues = approved.map((s) => s.value);
    assert.deepEqual(judged.map((s) => s.value), list.filter((v) => !approvedValues.includes(v)));
    assert.ok([...approved, ...judged].filter((s) => s.ok).length >= 5, role);
    assert.ok(judged.some((s) => !s.ok), role);
    for (const swatch of judged) {
      assert.equal(swatch.ok, roleFailures(palette, role, swatch.value).length === 0);
      if (swatch.ok) assert.deepEqual(swatch.palette, withColor(palette, role, swatch.value));
      else assert.match(swatch.reason ?? "", /^That color is too hard to read on this site\./);
    }
  }
  assert.equal(file.approved.brand[0].ok, true, "the template's own color passes");
});

test("a refused swatch names the nearest shade that does pass", () => {
  const refused = judgeSwatch(palette, "brand", "#f5e663");
  assert.equal(refused.ok, false);
  assert.ok(refused.nearest);
  assert.equal(refused.reason, `That color is too hard to read on this site. Try ${refused.nearest}.`);
  assert.equal(roleFailures(palette, "brand", refused.nearest).length, 0);
});

test("the brand file carries the palette, fonts, options, logo and the fixed flag", () => {
  const file = tryItBrand(brand, true);
  assert.ok(file);
  assert.equal(file.fixed, true);
  assert.deepEqual(file.colors, { brand: palette.green, accent: palette.rust });
  assert.deepEqual(file.fonts, { display: "outfit", body: "inter", accent: "newsreader" });
  assert.equal(file.logo, null);
  assert.ok(file.fontOptions.accent.some((f) => f.id === "newsreader"));
  assert.equal(tryItBrand(null, false), null);
  assert.equal(tryItBrand({ colors: palette }, false), null);
  assert.deepEqual(logoOf({ logo: { src: "/images/uploads/x.webp", alt: "Logo" } }), { src: "/images/uploads/x.webp", alt: "Logo" });
  assert.equal(logoOf({ logo: null }), null);
});

test("approved swatches: the published color first, then the brand file's list, no repeats; the others are the fixed swatches left over", () => {
  assert.deepEqual(approvedSwatches(brand, palette, "brand").map((s) => s.value), ["#1e4fa3", "#1f6b3a", "#0f766e"]);
  assert.deepEqual(approvedSwatches(brand, palette, "accent").map((s) => s.value), ["#9a3412", "#b91c1c"]);
  assert.deepEqual(approvedSwatches({}, palette, "brand").map((s) => s.value), ["#1e4fa3"]);
  assert.deepEqual(otherSwatches(brand, palette, "brand").map((s) => s.value), ["#6d28d9", "#be123c", "#334155", "#9a3412", "#f5e663"]);
});

test("font options carry their editor file, and the logo rules carry the words", () => {
  assert.equal(fontOptions().display[0].file, "/_edit-fonts/display-outfit.woff2");
  const file = tryItBrand(brand, false, 1234);
  assert.ok(file);
  assert.deepEqual(file.fontVars, { display: "--hl-outfit", body: "--font-inter", accent: "--font-newsreader" });
  assert.equal(file.logoRules.photoBytes, 1234);
  assert.deepEqual(file.logoRules, logoRulesState(1234));
  assert.equal(file.logoRules.minWidth, 160);
});

test("the brand file carries the looks offered against the published palette, none on a fixed brand", () => {
  const file = tryItBrand(brand, false);
  assert.ok(file);
  assert.deepEqual(file.looks.map((l) => l.id), ["classic:#1f6b3a:#9a3412", "friendly:#1f6b3a:#b91c1c", "modern:#0f766e:#9a3412", "bookish:#0f766e:#b91c1c", "simple:#1e4fa3:#b91c1c"]);
  assert.deepEqual(tryItBrand(brand, true)?.looks, []);
});
