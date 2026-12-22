// The demo's color judge (Edit mode build 7, E3): the same functions the owner's Worker judges a color with
// (src/edit-mode/judge.ts and the three src/brand files it needs), type-stripped and wrapped in one IIFE that defines
// `window.HLJudge`. scripts/finish-build.mjs puts the result first in out/_try-it/editor.js, so the demo judges any color
// the visitor picks in the browser with no server. The source files are plain TypeScript with erasable types only.
import module from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ADD_MAX, ADD_MIN, MULTIPLY_DECIMALS, MULTIPLY_MAX, MULTIPLY_MIN, PRICE_MAX } from "../src/catalog/schema.ts";

const SOURCES = ["../src/brand/color.ts", "../src/brand/contrast-pairs.ts", "../src/brand/derive.ts", "../src/edit-mode/judge.ts"];

function stripTypes(code) {
  // stripTypeScriptTypes is flagged experimental; its one warning is not news for a build log.
  const emit = process.emitWarning;
  process.emitWarning = (warning, ...rest) => {
    if (String(rest[0]?.type ?? rest[0]) === "ExperimentalWarning") return;
    return emit.call(process, warning, ...rest);
  };
  try {
    return module.stripTypeScriptTypes(code, { mode: "strip" });
  } finally {
    process.emitWarning = emit;
  }
}

/** Source text with its imports removed and `export ` dropped, so the files can share one function scope. */
export function flatten(code) {
  const imports = /^import\b[^;]*;[ \t]*\n?/gm;
  // Strip mode pads every removed type with spaces to keep columns; the padding is trimmed and empty lines dropped.
  return stripTypes(code).replace(imports, "").replace(/[ \t]+$/gm, "").replace(/\n{2,}/g, "\n").replace(/^export\s+(?=(?:const|function|let|class)\b)/gm, "").replace(/^export\s*\{[^}]*\};?[ \t]*\n?/gm, "");
}

/** The script text: defines `window.HLJudge = { judge(palette, role, hex) }` and nothing else global. */
export function brandJudgeScript() {
  const parts = SOURCES.map((path) => flatten(readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8")));
  return `(function () {\n${parts.join("\n")}\nwindow.HLJudge = { judge: function (palette, role, hex) { return judgeSwatch(palette, role, hex); } };\n})();\n`;
}

const FACT_SOURCES = ["../src/settings/business-facts.ts", "../src/settings/voice-keys.ts", "../src/edit-mode/ai-context.ts"];

/** The script text: defines `window.HLFacts` (the business facts' checks, the hours' wording and the AI's context builders) from the same files the Worker runs. */
export function factsScript() {
  const parts = FACT_SOURCES.map((path) => flatten(readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8")));
  return `(function () {\n${parts.join("\n")}\nwindow.HLFacts = { formatHours: formatHours, checkHours: checkHours, checkSocial: checkSocial, checkAddress: checkAddress, aiVoice: aiVoice, aiFacts: aiFacts };\n})();\n`;
}

const ITEM_SOURCES = ["../src/blocks/embeds.ts", "../src/edit-mode/item-forms.ts"];

/** The script text: defines `window.HLItems` (the short forms for adding a collection item, with the review form apart because a review is added only where the site allows it, and the address rules of videos and episodes), from the files the Worker runs. */
export function itemsScript() {
  const parts = ITEM_SOURCES.map((path) => flatten(readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8")));
  return `(function () {\n${parts.join("\n")}\nconst { testimonials: HL_REVIEW_FORM, ...HL_FORMS } = ITEM_ADD;\nwindow.HLItems = { forms: HL_FORMS, reviewForm: HL_REVIEW_FORM, words: ITEM_WORD, links: ITEM_LINK, linkProblem: linkProblem, newItemFor: newItemFor, changedItem: changedItem, formValuesOf: formValuesOf, isDay: isDay, isDayAndTime: isDayAndTime, pickDay: PICK_DAY, consentWhy: CONSENT_WHY, endTooSoon: END_TOO_SOON };\n})();\n`;
}

const CATALOG_SOURCES = ["../src/content/catalog.ts", "../src/catalog/price.ts", "../src/catalog/shown-price.ts"];

/** The limits scale.ts reads from schema.ts (which imports more than the demo needs): the same numbers, as constants of the script. */
const SCALE_LIMITS = { ADD_MAX, ADD_MIN, MULTIPLY_DECIMALS, MULTIPLY_MAX, MULTIPLY_MIN, PRICE_MAX };

/** The script text: defines `window.HLCatalog` (the catalog's one price function, the words a visitor sees as a piece's price and the percent change the chat tool and the bulk ask share), from the files the Worker and the site's cards run. */
export function catalogScript() {
  const parts = CATALOG_SOURCES.map((path) => flatten(readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8")));
  const limits = Object.entries(SCALE_LIMITS).map(([name, value]) => `const ${name} = ${JSON.stringify(value)};`);
  // scale.ts keeps its own helpers (price.ts has an `isRecord` of its own), so it runs in a scope of its own.
  const scale = flatten(readFileSync(fileURLToPath(new URL("../src/catalog/scale.ts", import.meta.url)), "utf8"));
  const scaled = `const HLScale = (function () {\n${limits.join("\n")}\n${scale}\nreturn { scaleChoice: scaleChoice, scaleBase: scaleBase };\n})();`;
  return `(function () {\n${parts.join("\n")}\n${scaled}\nwindow.HLCatalog = { priceRange: priceRange, defaultRange: defaultRange, formatRange: formatRange, shownPrice: shownPrice, shownPriceOf: shownPriceOf, words: catalogWords, scaleChoice: HLScale.scaleChoice, scaleBase: HLScale.scaleBase };\n})();\n`;
}

const NUDGE_SOURCES = ["../src/settings/business-facts.ts", "../src/settings/special-hours.ts", "../src/nudges/dates-in-words.ts", "../src/nudges/holidays.ts", "../src/nudges/rules.ts"];

/**
 * The script text: defines `window.HLNudges` (the site's questions, from the files the Worker runs): `country`, `nudges(input)` (every
 * question, rules.ts nudgesFor), `pick(all, snoozed, today)`, `holidays(from, to)` for the configured country and
 * `datesInWords(text, today)`. `settings` is `editor.editMode.nudges`; with the questions off there is no script.
 */
export function nudgesScript(settings) {
  if (settings?.enabled === false) return "";
  const parts = NUDGE_SOURCES.map((path) => flatten(readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8")));
  const country = `var nudgeCountry = ${JSON.stringify(settings?.country ?? "US")};`;
  return `(function () {\n${parts.join("\n")}\n${country}\nwindow.HLNudges = { country: nudgeCountry, nudges: nudgesFor, pick: pickNudges, holidays: function (from, to) { return holidaysBetween(nudgeCountry, from, to); }, datesInWords: datesInWords };\n})();\n`;
}
