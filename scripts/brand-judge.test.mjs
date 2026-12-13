import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { brandJudgeScript } from "./brand-judge.mjs";
import { judgeSwatch } from "../src/edit-mode/judge.ts";

const palette = JSON.parse(readFileSync(new URL("../src/content/brand.json", import.meta.url), "utf8")).colors;

// A small seeded generator (mulberry32), so a failure can be reproduced.
function rng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const byte = (n) => Math.floor(n * 256).toString(16).padStart(2, "0");

function loadJudge() {
  const window = {};
  vm.runInNewContext(brandJudgeScript(), { window });
  return window.HLJudge;
}

test("the script holds no import, export, eval or Function constructor and defines only window.HLJudge", () => {
  const script = brandJudgeScript();
  assert.doesNotMatch(script, /^\s*(import|export)\b/m);
  assert.doesNotMatch(script, /\beval\s*\(|new Function|Function\s*\(/);
  const window = {};
  const context = vm.createContext({ window });
  vm.runInContext(script, context);
  assert.deepEqual(Object.keys(window), ["HLJudge"]);
  assert.deepEqual(Object.keys(context).sort(), ["window"]);
});

test("the bundled judge answers exactly as judgeSwatch for 300 seeded colors in both roles", () => {
  const judge = loadJudge();
  const next = rng(20261213);
  let ok = 0;
  let refused = 0;
  for (let i = 0; i < 300; i++) {
    const value = `#${byte(next())}${byte(next())}${byte(next())}`;
    for (const role of ["brand", "accent"]) {
      const bundled = JSON.parse(JSON.stringify(judge.judge(palette, role, value)));
      const expected = JSON.parse(JSON.stringify(judgeSwatch(palette, role, value)));
      assert.deepEqual(bundled, expected, `${role} ${value}`);
      if (expected.ok) ok++;
      else refused++;
    }
  }
  assert.ok(ok > 0 && refused > 0, `both kinds should occur (ok ${ok}, refused ${refused})`);
});
