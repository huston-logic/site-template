// The editor's markers, layers and shared rules (docs/EDITING.md, "Layers and shared rules").
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { chrome } from "../../src/content/chrome.ts";
import { ASK_MARKER } from "./edit-mode/ask/contract.ts";
import { FREE_SCRIPT } from "./edit-mode/free-commands.ts";
import { LAYERS } from "./edit-mode/layers/index.ts";
import { EDIT_SCRIPT, RAW_SCRIPT, editScript } from "./edit-mode/script.ts";
import { SHARED_SCRIPT } from "./edit-mode/shared.generated.ts";
import { tryItEditorJs } from "./edit-mode/try-it/editor-js.ts";
import { TRY_IT_LAYERS } from "./edit-mode/try-it/layers/index.ts";
import { TRY_IT_SCRIPT } from "./edit-mode/try-it/script.ts";

// The conversation stands before the ask box, which only fills in who answers; every other layer comes after it.
const MARKERS = ["/*HL_SHARED*/", "/*HL_FREE*/", "/*HL_CHAT*/", ASK_MARKER, ...LAYERS.map(([marker]) => marker).filter((marker) => marker !== "/*HL_CHAT*/")];
const colors = { background: "#fff", text: "#111", accent: "#234", accentText: "#fff" } as unknown as Parameters<typeof tryItEditorJs>[0]["colors"];

test("every marker is in the template once, on a line of its own, in order", () => {
  for (const marker of MARKERS) assert.equal(RAW_SCRIPT.split(marker).length, 2, marker);
  const lines = RAW_SCRIPT.split("\n").map((line) => line.trim());
  const at = MARKERS.map((marker) => lines.indexOf(marker));
  assert.ok(at.every((line, i) => line >= 0 && (i === 0 || line > at[i - 1])), at.join(" "));
  assert.deepEqual(LAYERS.map(([marker]) => marker), ["CHAT", "FORMAT", "QUICK", "HOURS", "LISTS", "PHOTOS", "POST", "BUTTONS", "NUDGES", "LOOKS", "VISITOR"].map((name) => `/*HL_${name}*/`));
});

test("no marker is left in what is served: the owner's script keeps only the ask marker, which its route takes out, and the demo's none", () => {
  assert.deepEqual(EDIT_SCRIPT.match(/\/\*HL_[A-Z]+\*\//g), [ASK_MARKER]);
  for (const ai of [false, true]) assert.equal(tryItEditorJs({ colors, photoBytes: 1, ai, turnstileSiteKey: null }).match(/\/\*HL_[A-Z]+\*\//g), null);
});

test("a layer that is empty leaves nothing behind, and one that is not stands where its marker was", () => {
  let expected = RAW_SCRIPT.replace("/*HL_SHARED*/\n", () => `${SHARED_SCRIPT}\n`).replace("/*HL_FREE*/\n", () => FREE_SCRIPT);
  for (const [marker, code] of LAYERS) expected = expected.replace(`${marker}\n`, () => (code === "" ? "" : `${code}\n`));
  assert.equal(EDIT_SCRIPT, expected);
});

test("the demo's twin comes after the owner's layer of the same name, and after the demo's own base layer", () => {
  assert.deepEqual(Object.keys(TRY_IT_LAYERS), LAYERS.map(([marker]) => marker));
  const script = editScript({ "/*HL_HOURS*/": "/* twin of hours */", "/*HL_LISTS*/": "/* twin of lists */" }).replace(`${ASK_MARKER}\n`, () => `${TRY_IT_SCRIPT}\n`);
  const [base, hours, lists] = [TRY_IT_SCRIPT, "/* twin of hours */\n", "/* twin of lists */\n"].map((text) => script.indexOf(text));
  assert.ok(base >= 0 && hours > base && lists > hours);
});

test("the shared rules are the editor's own variables, in both scripts, and the editor uses them", () => {
  assert.ok(SHARED_SCRIPT.startsWith("var HLWords = "));
  assert.ok(EDIT_SCRIPT.indexOf(SHARED_SCRIPT) > EDIT_SCRIPT.indexOf("(function"));
  assert.ok(tryItEditorJs({ colors, photoBytes: 1, ai: false, turnstileSiteKey: null }).includes(SHARED_SCRIPT));
  assert.match(RAW_SCRIPT, /HLWords\.whyShort\(/);
});

test("a new announcement and a new row of buttons are shown to visitors in the site's own markup", () => {
  const read = (path: string): string => readFileSync(new URL(`../../src/components/${path}`, import.meta.url), "utf8");
  const [, label, section, box] = /var VV_NOTICE = \{ label: "([^"]+)", section: "([^"]+)", box: "([^"]+)" \};/.exec(EDIT_SCRIPT) ?? [];
  assert.equal(label, chrome.noticeLabel);
  assert.ok(read("layout/Notice.tsx").includes(`className="${section}"`));
  assert.ok(read("hl/Container.tsx").includes(`className={\`${box} `));
  const row = /var VV_ROW = "([^"]+)";/.exec(EDIT_SCRIPT)?.[1];
  assert.ok(read("hl/ButtonRow.tsx").includes(`className={\`${row} `));
  assert.ok(read("hl/ButtonRow.tsx").includes('className="mt-10"'));
  const arrows = [...(/var VV_ARROWS = \{(.*)\};/.exec(EDIT_SCRIPT)?.[1] ?? "").matchAll(/\["([a-z-]+)", "([^"]+)"\]/g)];
  assert.equal(arrows.length, 3);
  for (const [, name, d] of arrows) assert.ok(read("hl/Arrow.tsx").includes(`${name.includes("-") ? `"${name}"` : name}: "${d}"`), name);
  assert.ok(read("hl/PageHero.tsx").includes(`eyebrow ? "${/var VV_UNDER_LINE = "([^"]+)";/.exec(EDIT_SCRIPT)?.[1]} "`));
  const details = readFileSync(new URL("../../src/blocks/library/business-details/BusinessDetailsBlock.tsx", import.meta.url), "utf8");
  assert.ok(details.includes(`className="${/var VV_DAYS = "([^"]+)";/.exec(EDIT_SCRIPT)?.[1]}" {...mark("/specialHours")}`));
  const panel = /var VV_PANEL_ROW = "([^"]+)";/.exec(EDIT_SCRIPT)?.[1];
  const offer = readFileSync(new URL("../../src/blocks/library/offer/OfferBlock.tsx", import.meta.url), "utf8");
  assert.ok(offer.includes(`panel ? "${panel}"`) && offer.includes('panel ? "shrink-0" : "mt-8"') && offer.includes("rounded-panel"));
});

test("a changed post is drawn in the looks the site's own component has", () => {
  const component = readFileSync(new URL("../../src/components/hl/PostBody.tsx", import.meta.url), "utf8");
  const looks = /var POST_LOOK = \{([\s\S]*?)\n {2}\};/.exec(EDIT_SCRIPT)?.[1] ?? "";
  const classes = [...looks.matchAll(/^ +(\w+): "([^"]+)"/gm)].map(([, tag, value]) => [tag, value]);
  assert.equal(classes.length, 7);
  // The list's marker is chosen in the component, so the two halves are looked for apart.
  for (const [tag, value] of classes) for (const part of value.split(/ (?=list-(?:disc|decimal)$)/)) assert.ok(component.includes(part), `${tag}: ${part}`);
});
