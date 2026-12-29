// The rules the browser shares with the Worker (docs/EDITING.md, "Layers and shared rules"). Each entry is an import-free module under
// src/; `npm run sync:config` flattens it, with the import-free modules it imports, into plain JavaScript in
// worker/editor/edit-mode/shared.generated.ts, which script.ts puts first in the owner's editor and the demo. Nothing reaches a
// visitor's page. To share a new module, add a line to SHARED_RULES and run `npm run sync:config`.
import { readFileSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import vm from "node:vm";
import { flatten } from "./brand-judge.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
export const SHARED_FILE = "worker/editor/edit-mode/shared.generated.ts";

/** `global` is the variable inside the editor, `exports` what it offers: only what a script uses. */
export const SHARED_RULES = [
  { global: "HLWords", entry: "src/edit-mode/owner-words.ts", exports: ["AREAS", "EMPTY_BUTTON", "OWN_BUTTON_FULL", "PART", "PAST_DAY", "aThing", "buttonGoes", "byItsWords", "comesDownLine", "endsNote", "endsRow", "isEnding", "itemWords", "neededButton", "partHeading", "partOfPage", "placeName", "thisThing", "whyShort"] },
  { global: "HLLimits", entry: "src/edit-mode/limits.ts", exports: ["CANT", "MAX_SECTIONS", "NO_REVIEW_COPY", "ONE_CLOSING", "ONE_TOP", "PUT_ABOVE_CLOSING", "PUT_LAST", "PUT_UNDER_TOP", "bentLine", "clampLine", "designLine", "designThatHolds", "fewLine", "fullLine", "itemsFullLine", "mostHereLine", "mostLine", "nearestTo", "pageFullLine", "twoButtonsLine", "willBendLine"] },
  { global: "HLPristine", entry: "src/pristine/browser.ts", exports: ["checkable", "exampleWarnings", "fitWarning", "isEmail", "isPhone", "nameOnlyWarning", "tidyWords", "wordsWarnings"] },
  { global: "HLMarks", entry: "src/lib/marks.ts", exports: ["linksInWords", "markProblems", "plainText", "tokenize", "visibleLength"] },
  { global: "HLPrice", entry: "src/pristine/price.ts", exports: ["bigChange", "formatPrice", "newPrice", "parsePrice", "readTyped", "withCents"] },
  { global: "HLWhen", entry: "src/blocks/event-time.ts", exports: ["formatEventWhen", "movedEnd", "whenWords"] },
  { global: "HLEnds", entry: "src/blocks/ends.ts", exports: ["endLine"] },
  { global: "HLDayOff", entry: "src/edit-mode/day-off.ts", exports: ["closedDone", "closedOffer", "onItsOwn", "partLine", "partsOf", "takenBack"] },
  { global: "HLAddress", entry: "src/settings/tidy-address.ts", exports: ["tidyAddress", "tidySocial"] },
  { global: "HLJobWords", entry: "src/edit-mode/job-words.ts", exports: ["jobIn"] },
  { global: "HLNewPage", entry: "src/edit-mode/new-page-words.ts", exports: ["newPageWords"] },
  { global: "HLNudges", entry: "src/nudges/rules.ts", exports: ["NUDGE_SAID", "NUDGE_SMALL", "nudgesFor", "pickNudges"] },
  { global: "HLSpots", entry: "src/edit-mode/spots.ts", exports: ["NEW_SPOT", "newAnchor", "withSpot"] },
  { global: "HLSteps", entry: "src/edit-mode/step-words.ts", exports: ["askStepLabel", "changedLine", "changedTo", "chipTime", "leftView", "replacedLine", "sameAsOne", "stepSentence"] },
  { global: "HLNames", entry: "src/edit-mode/thing-names.ts", exports: ["byItsPlace", "called", "entryCalled", "itemNamed", "partNames", "whichOf"] },
  { global: "HLShows", entry: "src/edit-mode/shows-where.ts", exports: ["showsWhere"] },
  { global: "HLClosure", entry: "src/settings/closure-sentence.ts", exports: ["closureName", "closureNotice", "currentSpecialHours", "formatSpecialHours", "isDay", "parseClosure", "shortDate", "specialHoursChanges", "specialHoursProblems", "withSpecialHours"] },
  { global: "HLPhoto", entry: "src/pristine/photo.ts", exports: ["scaleFor", "shapeRatio", "tooSmall", "widestShown"] },
  { global: "HLFocus", entry: "src/pristine/focus.ts", exports: ["energyOf", "pickFocus"] },
  { global: "HLPost", entry: "src/edit-mode/post-body.ts", exports: ["bodyFromNodes", "bodyProblems", "nodesFromBody", "sameBody"] },
];

const read = (path) => readFileSync(join(ROOT, path), "utf8");

/** The modules `code` needs at run time, as paths under the repo. `import type` is erased, so it needs nothing. */
function importsOf(path, code) {
  const refuse = (why) => {
    throw new Error(`${path} cannot be shared with the browser: ${why}. A shared rule may import only modules under src/ that import nothing else.`);
  };
  // Not flattened by name, so they would go missing without a word.
  if (/^export\s+(?:\*|\{[^}]*\}\s*from\b)/m.test(code)) refuse("it re-exports another module");
  if (/\bimport\s*\(/.test(code)) refuse("it loads a module while it runs");
  return [...code.matchAll(/^import\b(?!\s+type\b)([^;]*);/gm)].map(([, text]) => {
    const [, names = "", from = text.trim()] = /^\s*([\s\S]*?)\s*from\s*["']([^"']+)["']/.exec(text) ?? [];
    if (!from.startsWith(".") || !from.endsWith(".ts")) refuse(`it imports ${from}`);
    if (!/^\{[^}]*\}$/.test(names) || /\bas\b/.test(names)) refuse(`it renames what it imports from ${from}`);
    const found = relative(ROOT, normalize(join(ROOT, dirname(path), from)));
    if (!found.startsWith("src/")) refuse(`it imports ${from}`);
    return found;
  });
}

/** `entry` and everything it imports, each once, the imported ones first. */
function modulesOf(entry, readText) {
  const order = [];
  const seen = new Set();
  const visit = (path) => {
    if (seen.has(path)) return;
    seen.add(path);
    const code = readText(path);
    importsOf(path, code).forEach(visit);
    order.push(flatten(code));
  };
  visit(entry);
  return order;
}

/** One rule as the script text that defines its variable. */
export function sharedRule({ global, entry, exports }, readText = read) {
  const text = `var ${global} = (function () {\n${modulesOf(entry, readText).join("\n").trimEnd()}\nreturn { ${exports.map((name) => `${name}: ${name}`).join(", ")} };\n})();`;
  if (/^\s*(?:import|export)\b/m.test(text)) throw new Error(`${entry} cannot be shared with the browser: an import or export is left in it.`);
  // Two modules that define one name, or an export that is not there, are found here and not in an owner's browser.
  try {
    vm.runInNewContext(text);
  } catch (error) {
    throw new Error(`${entry} cannot be shared with the browser: ${error.message}.`, { cause: error });
  }
  return text;
}

export const sharedScript = (rules = SHARED_RULES, readText = read) => rules.map((rule) => sharedRule(rule, readText)).join("\n");

/** The committed module the Worker bundles. */
export const sharedSource = (rules = SHARED_RULES, readText = read) =>
  `// Generated by \`npm run sync:config\` (scripts/shared-rules.mjs) from ${rules.map((rule) => rule.entry).join(", ")}. Do not edit.\nexport const SHARED_SCRIPT = ${JSON.stringify(sharedScript(rules, readText))};\n`;
