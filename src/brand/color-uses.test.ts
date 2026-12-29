import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { colorUses } from "./color-uses.ts";
import type { ColorToken } from "./contrast-pairs.ts";

test("what the filled button is drawn in is what the button's own component says", () => {
  const drawn = /\bbg-([a-z]+(?:-\d)?)\b/.exec(readFileSync("src/components/hl/Button.tsx", "utf8"))?.[1]?.replace("-", "") as ColorToken | undefined;
  assert.equal(colorUses().buttons.token, drawn);
});

test("a site whose buttons take its main color says so, and one whose buttons take neither says that", () => {
  const pair = (bg: ColorToken) => [{ fg: "white" as const, bg, min: 4.5 as const, where: "primary button label" }, { fg: "rust" as const, bg: "white" as const, min: 4.5 as const, where: "error messages" }];
  assert.deepEqual(colorUses(pair("green")), { brand: ["primary button label"], accent: ["error messages"], buttons: { token: "green", role: "brand" } });
  assert.deepEqual(colorUses(pair("ink")).buttons, { token: "ink", role: null });
});
