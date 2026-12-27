// Tests for the files generated from src/content/brand.json: `npm run check:config` fails when src/app/palette.css or
// src/lib/fonts.ts differ from it (scripts/config-rules.mjs: brandFiles, driftedFiles).
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { siteConfig } from "../site.config.ts";
import { GENERATED_BRAND_FILES } from "../src/brand/generated.ts";
import { brandFiles, driftedFiles, fixedBrandFileProblems } from "./config-rules.mjs";
import { rules } from "./change-scope-rules.mjs";

// The template's own brand, so the site's colors and fonts never decide what the generator tests below see.
const brand = JSON.parse(readFileSync(new URL("../worker/editor/fixtures/src/content/brand.json", import.meta.url), "utf8"));
const read = (files) => (path) => files[path] ?? null;

describe("generated brand files", () => {
  test("the generator, the scope rules and the Worker name the same two files", () => {
    assert.deepEqual(Object.keys(brandFiles(brand)).sort(), [...GENERATED_BRAND_FILES].sort());
    assert.deepEqual([...rules.generatedFiles].sort(), [...GENERATED_BRAND_FILES].sort());
  });

  // A fixed-brand site's palette.css and fonts.ts are its own hand-written code (docs/TEMPLATE.md, "A fixed brand"), so this
  // site's setting decides what they must be: the generated files, or code that check:config accepts (config-rules-fixed-brand.test.mjs).
  const fixed = siteConfig.fixedBrand === true;
  const committedText = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

  test(fixed ? "fonts.ts is the site's own code and exports fontVariables" : "fonts.ts says it is generated", () => {
    const text = committedText("src/lib/fonts.ts");
    if (fixed) assert.match(text, /export const fontVariables\b/);
    else assert.match(text, /^\/\/ Generated from src\/content\/brand\.json by `npm run sync:config`; do not edit by hand\.\n/);
  });

  test(fixed ? "the committed palette.css and fonts.ts are accepted as the site's own" : "the committed palette.css and fonts.ts match brand.json", () => {
    if (fixed) {
      assert.deepEqual(fixedBrandFileProblems((path) => (existsSync(new URL(`../${path}`, import.meta.url)) ? committedText(path) : null)), []);
      return;
    }
    // The site's own brand here, and only its agreement with the two files beside it: any color or font passes.
    const generated = brandFiles(JSON.parse(readFileSync(new URL("../src/content/brand.json", import.meta.url), "utf8")));
    const committed = Object.fromEntries(Object.keys(generated).map((path) => [path, committedText(path)]));
    assert.deepEqual(driftedFiles(generated, read(committed)), []);
  });

  test("a palette.css that differs from brand.json is reported with the differing line", () => {
    const generated = brandFiles(brand);
    const stale = { ...generated, "src/app/palette.css": generated["src/app/palette.css"].replace(brand.colors.green, "#000000") };
    const drift = driftedFiles(generated, read(stale));
    assert.equal(drift.length, 1);
    assert.match(drift[0], /src\/app\/palette\.css/);
    assert.match(drift[0], /--hl-green: #000000/);
  });

  test("a fonts.ts that differs from brand.json is reported", () => {
    const generated = brandFiles(brand);
    const other = brandFiles({ ...brand, fonts: { ...brand.fonts, display: "fraunces", body: "work-sans" } });
    const drift = driftedFiles(generated, read({ ...generated, "src/lib/fonts.ts": other["src/lib/fonts.ts"] }));
    assert.equal(drift.length, 1);
    assert.match(drift[0], /src\/lib\/fonts\.ts/);
  });

  test("a missing generated file counts as drift", () => {
    assert.equal(driftedFiles(brandFiles(brand), () => null).length, 2);
  });

  test("a font that is not curated and a color that is not #rrggbb are refused", () => {
    assert.throws(() => brandFiles({ ...brand, fonts: { ...brand.fonts, body: "comic-sans" } }), /not an allowed body font/);
    assert.throws(() => brandFiles({ ...brand, colors: { ...brand.colors, green: "blue" } }), /#rrggbb/);
  });
});
