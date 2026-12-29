import assert from "node:assert/strict";
import { it } from "node:test";
import { registry } from "./definitions.ts";
import { looksOf } from "./schema.ts";

it("every design an owner can pick is said as a person sees it, in words that fit after \"has\" and on one line of a small phone", () => {
  // The site's own sections too: an owner reads their designs the same way.
  const several = registry.filter((definition) => definition.variants.length > 1);
  assert.ok(several.length > 0);
  for (const { type, variants } of several) {
    const said = variants.map((variant) => variant.looks);
    assert.equal(new Set(said).size, variants.length, `${type}: ${JSON.stringify(said)}`);
    for (const { name, looks, onPhone } of variants) {
      assert.ok(onPhone === undefined || /^(?:it|its|they) .*[a-z]$/.test(onPhone), `${type}/${name}, after "On a phone": ${onPhone}`);
      assert.ok(looks !== undefined && looks.length <= 28 && /^[a-z].*[a-z]$/.test(looks), `${type}/${name}: ${looks}`);
      assert.ok(!/\b(?:start|end|variant|design|column-|inset)\b/.test(looks), `${type}/${name} is not said in a person's words: ${looks}`);
    }
  }
});

it("a design that does not say goes by its name in words", () => {
  assert.equal(looksOf({ name: "photo-end" }), "the “photo end” design");
  assert.equal(looksOf({ name: "photo-end", looks: "the photo on the right" }), "the photo on the right");
});
