import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { siteConfig } from "../../site.config.ts";
import { FONT_FILES } from "./font-files.ts";
import { CURATED_FONTS, DESIGN_FACES, FONT_ROLES, fontsModule, localFontKey, needsLocalFiles, requestFor } from "./fonts.ts";

type FontData = Record<string, { weights: string[]; styles: string[]; subsets: string[]; axes?: { tag: string; min: number; max: number }[] }>;
const data = JSON.parse(
  readFileSync(new URL("../../node_modules/next/dist/compiled/@next/font/dist/google/font-data.json", import.meta.url), "utf8"),
) as FontData;

test("every curated font is a variable Google font with a latin subset (and italic for the accent)", () => {
  for (const role of FONT_ROLES) {
    for (const font of CURATED_FONTS[role]) {
      const entry = data[font.family];
      assert.ok(entry, `${font.family} is not in Next's font data`);
      assert.ok(entry.weights.includes("variable"), `${font.family} is not variable`);
      assert.ok(entry.subsets.includes("latin"), `${font.family} has no latin subset`);
      if (role === "accent") assert.ok(entry.styles.includes("italic"), `${font.family} has no italic`);
      for (const axis of font.axes ?? []) assert.ok(entry.axes?.some((a) => a.tag === axis), `${font.family} has no ${axis} axis`);
    }
  }
});

test("the curated lists are the ruled ones, defaults first", () => {
  const ids = (role: (typeof FONT_ROLES)[number]) => CURATED_FONTS[role].map((f) => f.id);
  assert.deepEqual(ids("display"), ["outfit", "manrope", "sora", "dm-sans", "plus-jakarta-sans", "fraunces"]);
  assert.deepEqual(ids("body"), ["inter", "source-sans-3", "work-sans", "nunito-sans", "figtree", "lora"]);
  assert.deepEqual(ids("accent"), ["newsreader", "fraunces", "lora", "playfair-display"]);
});

test("fontsModule starts with the generated-file header", () => {
  assert.match(fontsModule({ display: "outfit", body: "inter", accent: "newsreader" }), /^\/\/ Generated from src\/content\/brand\.json by `npm run sync:config`; do not edit by hand\.\n/);
});

// A fixed-brand site's src/lib/fonts.ts is its own hand-written code, so it is not the generated file: this site's setting
// decides which of the two it must be (docs/TEMPLATE.md, "A fixed brand").
test("the committed src/lib/fonts.ts is generated from brand.json, or the site's own code when fixedBrand is true", () => {
  const committed = readFileSync(new URL("../lib/fonts.ts", import.meta.url), "utf8");
  // The fonts the site has today, which its owner may change: never the template's three by name.
  const { fonts: chosen } = JSON.parse(readFileSync(new URL("../content/brand.json", import.meta.url), "utf8")) as { fonts: Parameters<typeof fontsModule>[0] };
  if (siteConfig.fixedBrand === true) {
    assert.match(committed, /export const fontVariables\b/, "a fixed brand's fonts.ts exports fontVariables");
    assert.notEqual(fontsModule(chosen), committed);
  } else {
    assert.equal(fontsModule(chosen), committed);
  }
});

test("display and body keep their variable file; the accent is pinned at the design's one weight", () => {
  const out = fontsModule({ display: "outfit", body: "inter", accent: "newsreader" });
  assert.match(out, /export const outfit = Outfit\(\{\n  subsets: \["latin"\],\n  variable: "--hl-outfit",/);
  assert.match(out, /export const inter = Inter\(\{\n  subsets: \["latin"\],\n  variable: "--font-inter",/);
  assert.doesNotMatch(out, /from "next\/font\/google";[\s\S]*Newsreader\(/);
  assert.match(out, /export const newsreader = localFont\(\{\n  src: "..\/brand\/font-files\/accent-newsreader-latin.woff2",\n  weight: "400",\n  style: "italic",/);
  assert.match(out, /preload: false,\n  adjustFontFallback: "Times New Roman",/);
});

test("a pinned accent without an extra axis comes from next/font/google at weight 400", () => {
  for (const accent of ["lora", "playfair-display"]) {
    const out = fontsModule({ display: "outfit", body: "inter", accent });
    assert.match(out, /export const newsreader = (Lora|Playfair_Display)\(\{\n  subsets: \["latin"\],\n  weight: "400",\n  style: \["italic"\],\n  variable: "--font-newsreader",/);
    assert.doesNotMatch(out, /localFont/);
  }
});

test("every local subset declares the one family and Google's unicode-range, latin last", () => {
  const out = fontsModule({ display: "outfit", body: "inter", accent: "newsreader" });
  const families = [...out.matchAll(/\{ prop: "font-family", value: "([^"]+)" \}/g)].map((m) => m[1]);
  assert.deepEqual(families, ["Newsreader", "Newsreader", "Newsreader"]);
  const files = [...out.matchAll(/src: "..\/brand\/font-files\/([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(files, FONT_FILES["accent-newsreader"].faces.map((face) => face.file));
  assert.equal(files.at(-1), "accent-newsreader-latin.woff2");
  assert.match(out, /export const fontVariables = \[outfit\.variable, inter\.variable, newsreader\.variable, newsreaderVietnamese\.variable, newsreaderLatinExt\.variable\]\.join\(" "\);/);
});

test("every font that needs local files has them, and they are the bytes the table records", () => {
  for (const role of FONT_ROLES) {
    for (const font of CURATED_FONTS[role]) {
      if (!needsLocalFiles(role, font)) continue;
      const entry = FONT_FILES[localFontKey(role, font)];
      assert.ok(entry, `no files for ${localFontKey(role, font)}`);
      assert.equal(entry.request, requestFor(role, font, data[font.family]));
      assert.ok(entry.faces.some((face) => face.subset === "latin"));
      for (const face of entry.faces) {
        const bytes = readFileSync(new URL(`./font-files/${face.file}`, import.meta.url));
        assert.equal(bytes.length, face.bytes, face.file);
        assert.equal(createHash("sha256").update(bytes).digest("hex"), face.sha256, face.file);
        assert.equal(bytes.subarray(0, 4).toString("latin1"), "wOF2", `${face.file} is not a woff2 file`);
        assert.match(face.file, /^[a-z0-9-]+\.woff2$/);
        assert.match(face.unicodeRange, /^U\+[0-9A-F?]{1,6}(?:-[0-9A-F]{1,6})?(?:, U\+[0-9A-F?]{1,6}(?:-[0-9A-F]{1,6})?)*$/);
      }
    }
  }
  const expected = FONT_ROLES.flatMap((role) => CURATED_FONTS[role].filter((font) => needsLocalFiles(role, font)).map((font) => localFontKey(role, font)));
  assert.deepEqual(Object.keys(FONT_FILES).sort(), expected.sort());
  const listed = Object.values(FONT_FILES).flatMap((entry) => entry.faces.map((face) => face.file)).sort();
  assert.deepEqual(readdirSync(new URL("./font-files/", import.meta.url)).sort(), listed, "a file in src/brand/font-files/ is not in the table");
});

test("only the accent pins a weight, and every curated font carries the design's weights", () => {
  for (const role of FONT_ROLES) {
    for (const font of CURATED_FONTS[role]) {
      const entry = data[font.family];
      for (const weight of DESIGN_FACES[role].weights) assert.ok(entry.weights.includes(String(weight)), `${font.family} has no ${weight}`);
      if (needsLocalFiles(role, font)) assert.equal(role, "accent");
    }
  }
  assert.equal(
    requestFor("accent", CURATED_FONTS.accent[0], data.Newsreader),
    "https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@1,6..72,400&display=swap",
  );
});

test("fontsModule keeps the export names and CSS variables whatever the choice", () => {
  const out = fontsModule({ display: "dm-sans", body: "source-sans-3", accent: "playfair-display" });
  assert.match(out, /import \{ DM_Sans, Playfair_Display, Source_Sans_3 \} from "next\/font\/google";/);
  assert.match(out, /export const outfit = DM_Sans\(\{/);
  assert.match(out, /export const inter = Source_Sans_3\(\{/);
  assert.match(out, /export const newsreader = Playfair_Display\(\{/);
  assert.match(out, /export const fontVariables = \[outfit\.variable, inter\.variable, newsreader\.variable\]/);
  assert.match(out, /--hl-outfit/);
  assert.match(out, /--font-inter/);
  assert.match(out, /--font-newsreader/);
  assert.doesNotMatch(out, /axes/);
});

test("the same family in two roles is imported once and called twice", () => {
  const out = fontsModule({ display: "fraunces", body: "inter", accent: "fraunces" });
  assert.match(out, /import \{ Fraunces, Inter \} from/);
  assert.match(out, /export const outfit = Fraunces\(/);
  assert.match(out, /export const newsreader = Fraunces\(\{\n  subsets: \["latin"\],\n  style: \["italic"\],\n  axes: \["opsz"\],/);
  assert.doesNotMatch(out, /localFont/);
});

test("fontsModule throws on an id that is not in the role's list", () => {
  assert.throws(() => fontsModule({ display: "comic-sans", body: "inter", accent: "newsreader" }), /not an allowed display font/);
  assert.throws(() => fontsModule({ display: "outfit", body: "newsreader", accent: "newsreader" }), /not an allowed body font/);
  assert.throws(() => fontsModule({ display: "outfit", body: "inter", accent: 'x"; evil(); //' }), /not an allowed accent font/);
});
