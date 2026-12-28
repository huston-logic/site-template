import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { siteConfig } from "../../site.config.ts";
import { ALT_MAX } from "../../src/edit-mode/fields.ts";
import { ASK_LIMITS, ASK_MARKER } from "./edit-mode/ask/contract.ts";
import { ASK_SCRIPT } from "./edit-mode/ask-script.ts";
import { ASK_ANSWERS_SCRIPT } from "./edit-mode/layers/ask-answers.ts";
import { TRY_IT_ASK_SCRIPT } from "./edit-mode/try-it/layers/ask-samples.ts";
import { EDIT_SCRIPT, editScript } from "./edit-mode/script.ts";
import { TRY_IT_LAYERS } from "./edit-mode/try-it/layers/index.ts";
import { TRY_IT_ASK_PATH, TRY_IT_FLAG, TRY_IT_LIMITS, TRY_IT_PAGES_PATH, TRY_IT_PARAM, TRY_IT_SCRIPT_PATH, TRY_IT_TURNSTILE_ACTION } from "./edit-mode/try-it/contract.ts";
import { tryItEditorJs, tryItOptionsFor } from "./edit-mode/try-it/editor-js.ts";
import { TRY_IT_SCRIPT } from "./edit-mode/try-it/script.ts";
import { TRY_IT_LOADER } from "../../src/edit-mode/loader.ts";
import { RESERVED_FIRST_SEGMENTS } from "../../src/blocks/schema.ts";
import { TRY_IT_STEPS } from "../../src/edit-mode/try-it-steps.ts";

const colors = siteConfig.editor.pageColors;
const opts = (ai: boolean) => ({ colors, photoBytes: TRY_IT_LIMITS.maxPhotoBytes, ai, turnstileSiteKey: ai ? "0xKEY" : null });

describe("the try-it editor script", () => {
  it("knows every step a link can name, as ?try-it=<step>, and no other", () => {
    const listed = /var TRY_STEPS = (\[[^\]]*\]);/.exec(TRY_IT_SCRIPT);
    assert.ok(listed, "the layer lists its steps");
    assert.deepEqual(JSON.parse(listed[1] as string), [...TRY_IT_STEPS]);
    assert.match(TRY_IT_LOADER, /\(&\|=\|\$\)/, "the loader already takes ?try-it= with a value");
  });

  it("is a boot line, then build 1's script with the marker replaced by the layer", () => {
    const js = tryItEditorJs(opts(false));
    const [boot, ...rest] = js.split("\n");
    const parsed: unknown = JSON.parse((boot as string).replace(/^var HL_EDIT_BOOT = /, "").replace(/;$/, ""));
    assert.deepEqual(parsed, { colors, uploadsOn: true, photoBytes: TRY_IT_LIMITS.maxPhotoBytes, altMax: ALT_MAX, ownPages: true, timeZone: "UTC", tryIt: { ai: false, turnstileSiteKey: null } });
    assert.equal(rest.join("\n"), editScript(TRY_IT_LAYERS).replace(ASK_MARKER + "\n", () => ASK_ANSWERS_SCRIPT + TRY_IT_SCRIPT + TRY_IT_ASK_SCRIPT + "\n"));
  });

  it("with the demo ask, the ask box's code comes first and the boot line carries its limit and the site key", () => {
    const js = tryItEditorJs(opts(true));
    const [boot, ...rest] = js.split("\n");
    const parsed = JSON.parse((boot as string).replace(/^var HL_EDIT_BOOT = /, "").replace(/;$/, "")) as Record<string, unknown>;
    assert.deepEqual(parsed["ask"], { maxAskChars: ASK_LIMITS.maxAskChars });
    assert.deepEqual(parsed["tryIt"], { ai: true, turnstileSiteKey: "0xKEY" });
    assert.equal(rest.join("\n"), editScript(TRY_IT_LAYERS).replace(ASK_MARKER + "\n", ASK_SCRIPT + "\n" + TRY_IT_SCRIPT + "\n"));
    assert.ok(js.indexOf("askBuildUi") < js.indexOf("tryAskSend"));
  });

  it("parses as JavaScript, with and without the ask box", () => {
    for (const ai of [false, true]) assert.doesNotThrow(() => new vm.Script(tryItEditorJs(opts(ai))));
  });

  it("escapes a '<' and the line separators in the boot line", () => {
    const js = tryItEditorJs({ ...opts(false), turnstileSiteKey: "a<b c" });
    const boot = js.split("\n")[0] as string;
    assert.ok(!boot.includes("<") && !boot.includes(" "));
    assert.ok(boot.includes("\\u003c") && boot.includes("\\u2028"));
  });

  it("the demo ask is only for a production build with it on", () => {
    const config = { ...siteConfig, editor: { ...siteConfig.editor, editMode: { ...siteConfig.editor.editMode, tryIt: { ...siteConfig.editor.editMode.tryIt, enabled: true, ai: { ...siteConfig.editor.editMode.tryIt.ai, enabled: true } } } } };
    assert.equal(tryItOptionsFor(config, true).ai, true);
    assert.equal(tryItOptionsFor(config, false).ai, false);
    assert.equal(tryItOptionsFor(siteConfig, true).ai, false);
    assert.equal(tryItOptionsFor(config, true).photoBytes, TRY_IT_LIMITS.maxPhotoBytes);
  });
});

describe("the try-it layer", () => {
  const owner = "/owner" + "/";
  it("names no owner address and no write route", () => {
    assert.ok(!TRY_IT_SCRIPT.includes(owner));
    assert.ok(!TRY_IT_SCRIPT.includes("/oauth"));
    assert.ok(!TRY_IT_SCRIPT.includes("/mcp"));
    const apis = TRY_IT_SCRIPT.match(/\/api\/[a-z0-9/-]*/g) ?? [];
    assert.ok(apis.length > 0);
    for (const found of apis) assert.equal(found, TRY_IT_ASK_PATH);
  });

  it("builds every node with createElement and textContent, never as HTML", () => {
    for (const bad of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval(", "new Function", "`", "${"]) assert.ok(!TRY_IT_SCRIPT.includes(bad), bad);
  });

  it("uses the contract's names, as do the tag guard and the loader", () => {
    for (const name of [TRY_IT_FLAG, TRY_IT_PARAM, TRY_IT_TURNSTILE_ACTION, TRY_IT_ASK_PATH, TRY_IT_PAGES_PATH]) assert.ok(TRY_IT_SCRIPT.includes(`"${name}`), name);
    // TrackingTags is browser code and keeps the two names as literals: they must stay the contract's.
    const tags = readFileSync(new URL("../../src/components/tracking/TrackingTags.tsx", import.meta.url), "utf8");
    assert.ok(tags.includes(`sessionStorage.getItem("${TRY_IT_FLAG}")`));
    assert.ok(tags.includes(`/[?&]${TRY_IT_PARAM}(&|=|$)/`));
    assert.ok(TRY_IT_LOADER.includes(`'${TRY_IT_FLAG}'`) && TRY_IT_LOADER.includes(TRY_IT_PARAM) && TRY_IT_LOADER.includes(TRY_IT_SCRIPT_PATH));
  });

  it("only ever fetches the page files, the documents file and the demo ask route", () => {
    const calls = TRY_IT_SCRIPT.match(/fetch\([^,)]*/g) ?? [];
    // Build 4 adds two reads, both GETs of static files: the section pieces, and a page file to learn whether a new page's address is taken. Build 6 adds the site's page list and the brand. Catalog editing adds the example catalog's file.
    assert.deepEqual(
      [...new Set(calls)].sort(),
      ['fetch("/_try-it/brand.json"', 'fetch("/_try-it/catalog.json"', 'fetch("/_try-it/docs.json"', 'fetch("/_try-it/pages/" + tryFileName(pagePath', 'fetch("/_try-it/pages/" + tryFileName(path', 'fetch("/_try-it/sections.json"', 'fetch("/_try-it/site.json"', "fetch(TRY_ASK_URL"].sort(),
    );
    assert.ok(!TRY_IT_SCRIPT.includes("XMLHttpRequest"));
    assert.ok(!TRY_IT_SCRIPT.includes("sendBeacon"));
  });
});

describe("the try-it layer's section rules", () => {
  it("keeps the reserved first words of an address equal to the site's own list", () => {
    const found = /var RESERVED = (\[[^\]]*\]);/.exec(TRY_IT_SCRIPT);
    assert.ok(found);
    assert.deepEqual(JSON.parse(found[1] as string), [...RESERVED_FIRST_SEGMENTS]);
  });

  it("only ever posts through the page's own api function, which never leaves the tab", () => {
    for (const bad of ["XMLHttpRequest", "sendBeacon", "WebSocket"]) assert.ok(!TRY_IT_SCRIPT.includes(bad), bad);
    assert.ok(TRY_IT_SCRIPT.includes('name === "layout"') && TRY_IT_SCRIPT.includes('name === "page/drop"'));
  });
});

describe("the owner's editor", () => {
  it("is build 1's script with the marker untouched and no try-it code in it", () => {
    assert.equal(EDIT_SCRIPT.split(ASK_MARKER + "\n").length, 2);
    assert.ok(!EDIT_SCRIPT.includes("try-it") && !EDIT_SCRIPT.includes("tryIt"));
    assert.ok(!ASK_SCRIPT.includes("try-it") && !ASK_SCRIPT.includes("tryIt"));
  });
});
