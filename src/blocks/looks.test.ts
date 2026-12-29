import assert from "node:assert/strict";
import { it } from "node:test";
import { libraryBlocks } from "./definitions.ts";
import { looksOf } from "./schema.ts";

it("every design an owner can pick is said as a person sees it, in words that fit after \"has\"", () => {
  const library = libraryBlocks.filter((definition) => definition.variants.length > 1);
  assert.ok(library.length > 0);
  for (const { type, variants } of library) {
    const said = variants.map((variant) => variant.looks);
    assert.equal(new Set(said).size, variants.length, `${type}: ${JSON.stringify(said)}`);
    for (const { name, looks } of variants) {
      assert.ok(looks !== undefined && looks.length <= 50 && /^[a-z].*[a-z]$/.test(looks), `${type}/${name}: ${looks}`);
      assert.ok(!/\b(?:start|end|variant|design|column-|stacked|inset)\b/.test(looks), `${type}/${name} is not said in a person's words: ${looks}`);
    }
  }
});

it("a design that does not say goes by its name in words", () => {
  assert.equal(looksOf({ name: "photo-end" }), "the “photo end” design");
  assert.equal(looksOf({ name: "photo-end", looks: "the photo on the right" }), "the photo on the right");
});
