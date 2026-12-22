import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { brandJudgeScript, catalogScript, factsScript, itemsScript, pristineScript } from "./brand-judge.mjs";
import { judgeSwatch } from "../src/edit-mode/judge.ts";
import { exampleCatalog } from "../src/catalog/example.ts";
import { shownPrice } from "../src/catalog/shown-price.ts";
import { scaleBase, scaleChoice } from "../src/catalog/scale.ts";
import { aiFacts, aiVoice } from "../src/edit-mode/ai-context.ts";
import { checkAddress, checkHours, checkSocial, formatHours } from "../src/settings/business-facts.ts";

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

function loadFacts() {
  const window = {};
  vm.runInNewContext(factsScript(), { window, URL });
  return window.HLFacts;
}

test("the facts script holds no import, export or eval and defines only window.HLFacts", () => {
  const script = factsScript();
  assert.doesNotMatch(script, /^\s*(import|export)\b/m);
  assert.doesNotMatch(script, /\beval\s*\(|new Function|Function\s*\(/);
  const window = {};
  const context = vm.createContext({ window });
  vm.runInContext(script, context);
  assert.deepEqual(Object.keys(window), ["HLFacts"]);
  assert.deepEqual(Object.keys(context).sort(), ["window"]);
  assert.deepEqual(Object.keys(window.HLFacts).sort(), ["aiFacts", "aiVoice", "checkAddress", "checkHours", "checkSocial", "formatHours"]);
});

test("the bundled facts functions answer exactly as the TypeScript does", () => {
  const facts = loadFacts();
  const open = { opens: "09:00", closes: "17:00" };
  const week = { monday: open, tuesday: open, wednesday: open, thursday: { opens: "10:30", closes: "20:00" }, friday: open, saturday: "closed", sunday: "closed" };
  const same = (a, b, label) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), label);
  for (const hours of [null, week, { ...week, monday: "closed" }, { ...week, sunday: { opens: "08:00", closes: "08:00" } }, { ...week, tuesday: { opens: "9", closes: "x" } }, "none", {}]) {
    same(facts.checkHours(hours), checkHours(hours), "checkHours");
    if (hours !== "none" && checkHours(hours) === null) same(facts.formatHours(hours), formatHours(hours), "formatHours");
  }
  const socials = [[], [{ network: "instagram", url: "https://instagram.com/a" }], [{ network: "instagram", url: "http://instagram.com/a" }], [{ network: "x", url: "https://x.com/a" }, { network: "x", url: "https://twitter.com/b" }], [{ network: "tiktok", url: "https://youtube.com/a" }], "x"];
  for (const social of socials) same(facts.checkSocial(social), checkSocial(social), "checkSocial");
  for (const address of [[], ["a", "b"], ["a", "b", "c", "d", "e"], ["x".repeat(81)], ["a\nb"], "x"]) same(facts.checkAddress(address), checkAddress(address), "checkAddress");
  const voices = [null, {}, { tone: "  calm  ", avoid: "x".repeat(400), use: "words" }, { example: "[[x]]" }];
  for (const voice of voices) same(facts.aiVoice(voice), aiVoice(voice), "aiVoice");
  const businesses = [null, { name: "Acme", phone: "555 0142", email: "a@b.co", address: ["1 Main", "", "Town"], serviceArea: "The valley", hours: week, hoursNote: "Holidays closed", social: [{ network: "x", url: "https://x.com/a" }] }, { name: "[[n]]", hours: null }, { name: "n".repeat(200), address: ["a".repeat(300), "b".repeat(300), "c".repeat(300), "d".repeat(300)], hours: week }];
  for (const business of businesses) same(facts.aiFacts(business), aiFacts(business), "aiFacts");
});

test("the items script defines only window.HLItems and judges addresses and forms as the TypeScript does", async () => {
  const { newItemFor, linkProblem } = await import("../src/edit-mode/item-forms.ts");
  const script = itemsScript();
  assert.doesNotMatch(script, /^\s*(import|export)\b/m);
  const window = {};
  const context = vm.createContext({ window, URL });
  vm.runInContext(script, context);
  assert.deepEqual(Object.keys(window), ["HLItems"]);
  assert.deepEqual(Object.keys(context).sort(), ["URL", "window"]);
  for (const url of ["https://vimeo.com/76979871", "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://example.com/x", "not a link", ""]) {
    assert.equal(window.HLItems.linkProblem("videos", url), linkProblem("videos", url), url);
  }
  const values = { title: "Tour", url: "https://vimeo.com/76979871" };
  assert.equal(JSON.stringify(window.HLItems.newItemFor("videos", values, "2026-01-02", 3, new Set())), JSON.stringify(newItemFor("videos", values, "2026-01-02", 3, new Set())));
  assert.equal(JSON.stringify(window.HLItems.newItemFor("testimonials", {}, "2026-01-02", 3, new Set())), JSON.stringify(newItemFor("testimonials", {}, "2026-01-02", 3, new Set())));
  // The review's form is there for a demo that allows it, and is no part of the forms every section offers.
  assert.equal(window.HLItems.forms.testimonials, undefined);
  assert.equal(JSON.stringify(window.HLItems.reviewForm.fields.map((field) => field.name)), JSON.stringify(["quote", "name", "role"]));
  const day = { name: "Fair", day: "2026-06-05", time: "09:30" };
  assert.equal(JSON.stringify(window.HLItems.newItemFor("events", day, "2026-01-02", 3, new Set())), JSON.stringify(newItemFor("events", day, "2026-01-02", 3, new Set())));
});

test("the pristine script defines only window.HLPristine and answers as the TypeScript does", async () => {
  const photo = await import("../src/pristine/photo.ts");
  const focus = await import("../src/pristine/focus.ts");
  const post = await import("../src/edit-mode/post-body.ts");
  const script = pristineScript();
  assert.doesNotMatch(script, /^\s*(import|export)\b/m);
  assert.doesNotMatch(script, /\beval\s*\(|new Function|Function\s*\(/);
  const window = {};
  const context = vm.createContext({ window });
  vm.runInContext(script, context);
  assert.deepEqual(Object.keys(window), ["HLPristine"]);
  assert.deepEqual(Object.keys(context), ["window"]);
  const page = window.HLPristine;
  assert.deepEqual(Object.keys(page).sort(), ["bodyFromNodes", "bodyProblems", "energyOf", "nodesFromBody", "pickFocus", "scaleFor", "shapeRatio", "tooSmall"]);
  // Answers cross the vm boundary as data: compare by JSON.
  const same = (a, b, label) => assert.equal(JSON.stringify(a), JSON.stringify(b), label);
  for (const [w, h] of [[6000, 4000], [300, 200], [1000, 5000]]) {
    same(page.scaleFor(w, h), photo.scaleFor(w, h), "scaleFor");
    same(page.tooSmall({ width: w, height: h }, { width: 700, height: 467 }), photo.tooSmall({ width: w, height: h }, { width: 700, height: 467 }), "tooSmall");
  }
  same(page.shapeRatio("4:5"), photo.shapeRatio("4:5"), "shapeRatio");
  const next = rng(20261222);
  const pixels = Uint8ClampedArray.from({ length: 24 * 48 * 4 }, () => Math.floor(next() * 256));
  const energy = focus.energyOf(pixels, 24, 48);
  same(page.energyOf(pixels, 24, 48), energy, "energyOf");
  for (const slot of [0.5, 0.8, 1.5]) same(page.pickFocus(energy, 0.5, slot), focus.pickFocus(energy, 0.5, slot), "pickFocus");
  const body = JSON.parse(readFileSync(new URL("../src/content/collections/posts/example.json", import.meta.url), "utf8")).body;
  const nodes = post.nodesFromBody(body);
  same(page.nodesFromBody(body), nodes, "nodesFromBody");
  same(page.bodyFromNodes(nodes), body, "bodyFromNodes");
  for (const value of [body, [], null, [{ type: "heading", level: 2, text: "" }]]) same(page.bodyProblems(value), post.bodyProblems(value), "bodyProblems");
});

test("the catalog script defines only window.HLCatalog and shows every example piece the price its card shows", () => {
  const script = catalogScript();
  assert.doesNotMatch(script, /^\s*(import|export)\b/m);
  const window = {};
  const context = vm.createContext({ window });
  vm.runInContext(script, context);
  assert.deepEqual(Object.keys(window), ["HLCatalog"]);
  assert.deepEqual(Object.keys(context), ["window"]);
  assert.ok(exampleCatalog.items.length >= 60);
  for (const { slug, data } of exampleCatalog.items) {
    const item = { price: data.price, options: data.options, perPerson: data.perPerson === true };
    assert.equal(window.HLCatalog.shownPrice(item, exampleCatalog.pricing, slug), shownPrice(item, exampleCatalog.pricing, slug), slug);
  }
});

test("the catalog script scales a choice and the base prices exactly as src/catalog/scale.ts does, limits included", () => {
  const window = {};
  vm.runInContext(catalogScript(), vm.createContext({ window, structuredClone }));
  const table = { ...exampleCatalog.pricing, amounts: { "small-jug-cobalt-glaze": { "glaze-colour": { ash: 0, cobalt: 35 } } } };
  for (const [group, choice, percent] of [["size", "small", 5], ["glaze-colour", "cobalt", 5], ["size", "large", -50], ["size", "huge", 5], ["glaze-colour", "ash", 5], ["size", "small", 100000]]) {
    // A table crosses the vm boundary as data: compare by JSON, as the page's own fetch result would.
    assert.equal(JSON.stringify(window.HLCatalog.scaleChoice(JSON.parse(JSON.stringify(table)), group, choice, percent, 1)), JSON.stringify(scaleChoice(table, group, choice, percent, 1)), `${group} ${choice} ${percent}`);
  }
  const items = exampleCatalog.items.slice(0, 5).map(({ slug, data }) => ({ slug, price: data.price }));
  for (const percent of [5, -50, 100]) {
    assert.equal(JSON.stringify(window.HLCatalog.scaleBase(JSON.parse(JSON.stringify(items)), percent, 1)), JSON.stringify(scaleBase(items, percent, 1)), String(percent));
  }
  assert.equal(window.HLCatalog.scaleChoice(table, "size", "small", 5, 1).table.groups[1].choices[0].multiply, 1.05);
});
