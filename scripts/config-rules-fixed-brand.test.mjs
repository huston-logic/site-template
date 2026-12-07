// Tests for the fixedBrand part of scripts/config-rules.mjs and sync-config: the setting is a boolean, a palette file written
// by hand must still define every --hl-* color the template's blocks use, and a fixed brand skips the generated files.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { brandFiles, brandGenerated, configProblems, fixedBrandFileProblems, paletteProblems } from "./config-rules.mjs";

function config() {
  return {
    domain: { workerName: "example-site" },
    business: { timeZone: "America/Chicago" },
    contact: { destination: "sheet", pipelineUrl: null, sheetWriter: "apps-script", rateLimitIds: { production: "2001", preview: "2002" }, rateLimit: { limit: 5, periodSeconds: 60 } },
  };
}

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("configProblems: fixedBrand", () => {
  test("missing, false and true pass", () => {
    assert.deepEqual(configProblems(config()), []);
    assert.deepEqual(configProblems({ ...config(), fixedBrand: false }), []);
    assert.deepEqual(configProblems({ ...config(), fixedBrand: true }), []);
  });
  test("a value that is not true or false is refused", () => {
    for (const bad of ["yes", "true", 1, 0, null, {}, []]) {
      const problems = configProblems({ ...config(), fixedBrand: bad });
      assert.equal(problems.length, 1, JSON.stringify(bad));
      assert.match(problems[0], /fixedBrand must be true or false/);
    }
  });
});

describe("paletteProblems", () => {
  test("the committed palette has every color", () => {
    assert.deepEqual(paletteProblems(read("src/app/palette.css")), []);
  });
  test("a missing color is named", () => {
    const without = read("src/app/palette.css").replace(/^ {2}--hl-rust:.*\n/m, "");
    assert.deepEqual(paletteProblems(without), ["--hl-rust"]);
  });
  test("a site's own extra variables are fine", () => {
    assert.deepEqual(paletteProblems(`${read("src/app/palette.css")}\n:root { --dusk-mist: #123456; }\n`), []);
  });
  test("a name that only appears in a comment or as a longer name does not count", () => {
    const css = read("src/app/palette.css").replace(/^ {2}--hl-rust:.*\n/m, "  /* --hl-rust: #000; */\n  --hl-rust-extra: #000;\n");
    assert.deepEqual(paletteProblems(css), ["--hl-rust"]);
  });
});

describe("fixedBrandFileProblems", () => {
  const files = { "src/app/palette.css": read("src/app/palette.css"), "src/lib/fonts.ts": read("src/lib/fonts.ts") };
  const from = (map) => (path) => map[path] ?? null;
  test("both files present and complete: no problems", () => {
    assert.deepEqual(fixedBrandFileProblems(from(files)), []);
  });
  test("a missing file is named", () => {
    assert.match(fixedBrandFileProblems(from({ ...files, "src/app/palette.css": undefined }))[0], /src\/app\/palette.css is missing/);
    assert.match(fixedBrandFileProblems(from({ ...files, "src/lib/fonts.ts": undefined }))[0], /src\/lib\/fonts.ts is missing/);
  });
  test("a missing color is named", () => {
    const css = files["src/app/palette.css"].replace(/^ {2}--hl-rust:.*\n/m, "");
    const problems = fixedBrandFileProblems(from({ ...files, "src/app/palette.css": css }));
    assert.equal(problems.length, 1);
    assert.match(problems[0], /--hl-rust/);
  });
});

describe("brandGenerated", () => {
  const brand = JSON.parse(read("src/content/brand.json"));
  test("a normal brand generates the palette and the fonts", () => {
    assert.deepEqual(Object.keys(brandGenerated({}, brand)).sort(), Object.keys(brandFiles(brand)).sort());
    assert.deepEqual(brandGenerated({ fixedBrand: false }, brand), brandFiles(brand));
  });
  test("a fixed brand generates neither, and does not read brand.json at all", () => {
    assert.deepEqual(brandGenerated({ fixedBrand: true }, null), {});
  });
});
