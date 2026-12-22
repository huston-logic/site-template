// The editor's scripts never print a block definition's own label (Edit mode build 12, section 5.3): an owner reads the plain word the
// Worker gives (`word`, `row`, a list's `itemWord`). This reads the scripts' source: a `.label` of a field, a slot or a list, or an
// `.itemLabel`, may stand only on a line that carries the comment below (a use that goes to the AI or to a log, never on the screen).
import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { whyShort } from "../../src/edit-mode/owner-words.ts";
import { ASK_SCRIPT } from "./edit-mode/ask-script.ts";
import { RAW_SCRIPT } from "./edit-mode/script.ts";
import { TRY_IT_SCRIPT } from "./edit-mode/try-it/script.ts";

const ALLOW = "/* ai-label */";
/** What a field, a slot's field or a list is called in the scripts. `f` is a field too, except in the lines listed below. */
const LABEL = /\.itemLabel\b|\.field\.label\b|\b(?:field|slot|list|inItem|found|l|f)\.label\b/;
/** Forms whose names are written in the code (the search title, the catalog's prices, the voice, a new item), not by a block definition. */
const OWN_FORMS = [
  /addAct\(meta, f\.label/,
  /el\("label", "fld", f\.label\)/,
  /err\.textContent = r\.f\.label/,
  /t\.indexOf\('"' \+ f\.label \+ '"'\)/,
];

const offences = (script: string): string[] => script.split("\n").filter((line) => LABEL.test(line) && !line.includes(ALLOW) && !OWN_FORMS.some((form) => form.test(line)));

for (const [name, script] of [["the editor", RAW_SCRIPT], ["the ask box", ASK_SCRIPT], ["the demo", TRY_IT_SCRIPT]] as const) {
  test(`${name}'s script puts no definition label on the screen`, () => {
    assert.deepEqual(offences(script).map((line) => line.trim()), []);
  });
}

test("the check sees the ways a label could come back", () => {
  for (const line of ['el("p", "fld", slot.field.label)', 'node.setAttribute("aria-label", field.label);', '"New " + l.itemLabel.toLowerCase()', "label: list.label,"]) assert.equal(offences(line).length, 1, line);
  assert.deepEqual(offences(`send(field.label); ${ALLOW}`), []);
});

test("every form named in the code is still there", () => {
  for (const form of OWN_FORMS) assert.ok(form.test(RAW_SCRIPT), String(form));
});

test("the script says why a spot is short in the same words as the shared rule", () => {
  const found = /function whyShort\(word, max\) \{[\s\S]*?\n {2}\}/.exec(RAW_SCRIPT);
  assert.ok(found);
  const inScript = vm.runInNewContext(`(${found[0]})`) as (word: string, max: number) => string;
  for (const word of ["Headline", "Small heading", "Title", "Button", "Paragraph", "Words"]) assert.equal(inScript(word, 60), whyShort(word, 60), word);
});

test("the demo's edits for an ask: words as they are, a photo's description, and something taken out as null", () => {
  const found = /function tryEditsToSend\(\) \{[\s\S]*?\n {2}\}/.exec(TRY_IT_SCRIPT);
  assert.ok(found);
  const edit = (pointer: string, value: unknown) => ({ page: "/", pointer, value });
  const T = { edits: { a: edit("/blocks/0/content/title", "Hi"), b: edit("/blocks/1/content/image", { src: "upload:t1", alt: "A loaf" }), c: edit("/blocks/2/content/closed", null) } };
  const sent = vm.runInNewContext(`(${found[0]})()`, { T, pagePath: "/" }) as unknown;
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [
    { pointer: "/blocks/0/content/title", value: "Hi" },
    { pointer: "/blocks/1/content/image", value: { alt: "A loaf" } },
    { pointer: "/blocks/2/content/closed", value: null },
  ]);
});
