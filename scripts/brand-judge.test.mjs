import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { brandJudgeScript, catalogScript, factsScript, itemsScript, nudgesScript } from "./brand-judge.mjs";
import { datesInWords } from "../src/nudges/dates-in-words.ts";
import { holidaysBetween } from "../src/nudges/holidays.ts";
import { nudgesFor, pickNudges } from "../src/nudges/rules.ts";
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

function loadNudges(settings) {
  const window = {};
  const context = vm.createContext({ window });
  vm.runInContext(nudgesScript(settings), context);
  return { context, window, nudges: window.HLNudges };
}
/** Values made inside the vm context have its own prototypes; compare them as data. */
const plain = (value) => JSON.parse(JSON.stringify(value));

test("the nudges script holds no import, export or eval, runs with nothing but window, and defines only window.HLNudges", () => {
  const script = nudgesScript({ enabled: true, country: "US" });
  assert.doesNotMatch(script, /^\s*(import|export)\b/m);
  assert.doesNotMatch(script, /\beval\s*\(|new Function|Function\s*\(/);
  const { window, context } = loadNudges({ enabled: true, country: "US" });
  assert.deepEqual(Object.keys(window), ["HLNudges"]);
  assert.deepEqual(Object.keys(context), ["window"]);
  assert.deepEqual(Object.keys(window.HLNudges), ["country", "nudges", "pick", "holidays", "datesInWords"]);
});

test("the bundled nudge rules answer as the modules do", () => {
  const { nudges } = loadNudges({ enabled: true, country: "US" });
  assert.equal(nudges.country, "US");
  assert.deepEqual(plain(nudges.holidays("2026-11-01", "2027-01-31")), holidaysBetween("US", "2026-11-01", "2027-01-31"));
  for (const [text, today] of [["Open house March 3, 2026", "2026-12-01"], ["Closed December 24 to 26, and 1/2/2027.", "2026-12-22"], ["Call 555-0100 at 3 pm", "2026-12-22"]]) {
    assert.deepEqual(plain(nudges.datesInWords(text, today)), datesInWords(text, today), text);
  }
  const week = Object.fromEntries(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((day) => [day, { opens: "09:00", closes: "17:00" }]));
  const input = {
    today: "2026-11-20",
    now: "2026-11-20T12:00:00.000Z",
    country: "US",
    business: { hours: week, specialHours: [] },
    notice: { text: "Fall sale", endsOn: "2026-11-17" },
    events: [{ name: "Open house", end: "2026-11-10", item: "events/open-house", page: "/events" }],
    texts: [{ page: "/", pageName: "Home", pointer: "/blocks/0/content/title", text: "Join us for our very long and very friendly **autumn open house** on November 3, 2026 at the shop" }],
    gallery: { page: "/work" },
    draft: { count: 3, lastChange: "2026-11-18T12:00:00.000Z" },
    facts: { firstSeen: "2026-01-01" },
  };
  const all = nudgesFor(input);
  assert.ok(all.length >= 6);
  assert.deepEqual(plain(nudges.nudges(input)), all);
  const snoozed = { [all[0].id]: "2026-12-20" };
  assert.deepEqual(plain(nudges.pick(all, snoozed, input.today)), pickNudges(all, snoozed, input.today));
});

test("the country is the configured one, US when the config says nothing, and no script at all when the questions are off", () => {
  assert.equal(loadNudges(undefined).nudges.country, "US");
  assert.equal(loadNudges({ enabled: true, country: "ZZ" }).nudges.country, "ZZ");
  assert.deepEqual(plain(loadNudges({ enabled: true, country: "ZZ" }).nudges.holidays("2026-01-01", "2026-12-31")), []);
  assert.equal(nudgesScript({ enabled: false, country: "US" }), "");
});
