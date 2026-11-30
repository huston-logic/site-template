import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

// A production build with certificate redemption off ships no gift certificate code (design G1). That holds only while the
// flow reaches that code through one slot import that next.config.ts can swap, and the off slot imports nothing from it.
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const importsOf = (source: string) => [...source.matchAll(/^import [^;]*? from "([^"]+)";/gm)].map((match) => match[1] as string);

test("the off slot imports nothing but its own types", () => {
  const off = importsOf(read("src/components/hl/booking/gift-code-slot.tsx"));
  assert.deepEqual(off, ["./gift-code-types"]);
  assert.equal(importsOf(read("src/components/hl/booking/gift-code-types.ts")).length, 0);
});

test("the flow reaches certificate code only through the slot, and only for types besides", () => {
  const flow = read("src/components/hl/BookingFlow.tsx");
  assert.ok(flow.includes('from "@/components/hl/booking/gift-code-slot";'));
  for (const path of importsOf(flow)) assert.ok(!/gift-cards|GiftCode|redeem/.test(path) || path === "./booking/gift-code-slot", path);
  for (const line of flow.split("\n")) if (/gift-code-types/.test(line)) assert.match(line, /^import type /);
  for (const file of ["src/lib/booking-flow.ts", "src/components/hl/booking/BookingSummary.tsx", "src/components/hl/BookingThanks.tsx"]) {
    assert.ok(!importsOf(read(file)).some((path) => /gift-code-slot|GiftCode|gift-cards\/redeem|gift-cards\/code/.test(path)), file);
  }
});

test("next.config.ts swaps exactly the module the flow imports, for a file that exists", () => {
  const config = read("next.config.ts");
  const alias = config.match(/\{ "(@\/components\/hl\/booking\/gift-code-slot)": "\.\/([^"]+)" \}/);
  assert.ok(alias, "next.config.ts has the gift code alias");
  assert.ok(existsSync(new URL(`../../${alias[2]}`, import.meta.url)), alias[2]);
  assert.ok(config.includes("redemptionForBuild(siteConfig, process.env) || !isProductionBuild("), "swapped only when redemption is on or the build is not production");
  assert.ok(read("src/components/hl/BookingFlow.tsx").includes('"@/components/hl/booking/gift-code-slot"'));
  assert.ok(importsOf(read("src/components/hl/booking/gift-code-slot-on.tsx")).includes("./GiftCode"));
});
