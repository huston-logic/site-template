import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { roleFailures } from "../brand/derive.ts";
import type { Palette } from "../brand/contrast-pairs.ts";
import { ACCENT_SWATCHES, BRAND_SWATCHES } from "./brand-swatches.ts";
import { judgeSwatch, listPages, logoOf, withColor } from "./site-view.ts";
import { tryItBrand, tryItSite } from "./try-it-site.ts";

const brand: unknown = JSON.parse(readFileSync(new URL("../content/brand.json", import.meta.url), "utf8"));
const palette = (brand as { colors: Palette }).colors;
const page = (path: string, extra: object = {}) => ({ path, title: `T ${path}`, description: "D", status: "live", blocks: [], ...extra });

test("the page list holds live pages only, home first (named Home unless the menu names it), then the menu by its order, then by path; the name is the menu label else the title", () => {
  const pages = listPages([page("/zeta"), page("/b", { menu: { label: "Bee", order: 20, places: ["header"] } }), page("/a", { menu: { label: "Ay", order: 10, places: ["header"] } }), page("/", {}), page("/gone", { status: "archived" }), null, "x", { path: "/odd" }]);
  assert.deepEqual(pages.map((p) => [p.path, p.name]), [["/", "Home"], ["/a", "Ay"], ["/b", "Bee"], ["/zeta", "T /zeta"]]);
  assert.equal(pages[1].menuLabel, "Ay");
  assert.equal(pages[0].menuLabel, null);
  assert.deepEqual(tryItSite([page("/")]).pages.map((p) => p.path), ["/"]);
});

test("the swatches: at least five of each list pass, at least one is refused with the nearest readable shade, and passing ones carry the operation's palette", () => {
  const file = tryItBrand(brand, false);
  assert.ok(file);
  for (const [role, list, judged] of [["brand", BRAND_SWATCHES, file.swatches.brand], ["accent", ACCENT_SWATCHES, file.swatches.accent]] as const) {
    assert.equal(list.length, 8);
    assert.deepEqual(judged.map((s) => s.value), [...list]);
    assert.ok(judged.filter((s) => s.ok).length >= 5, role);
    assert.ok(judged.some((s) => !s.ok), role);
    for (const swatch of judged) {
      assert.equal(swatch.ok, roleFailures(palette, role, swatch.value).length === 0);
      if (swatch.ok) assert.deepEqual(swatch.palette, withColor(palette, role, swatch.value));
      else assert.match(swatch.reason ?? "", /^That color is too hard to read on this site\./);
    }
  }
  assert.equal(file.swatches.brand[0].ok, true, "the template's own color passes");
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
