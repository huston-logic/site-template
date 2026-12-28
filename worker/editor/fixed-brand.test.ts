import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BRAND_FIXED_MESSAGE } from "../../src/settings/brand-fixed.ts";
import { buildEditorConfig, type WorkerSiteConfig } from "../config.ts";
import { applyOperations } from "./operations.ts";
import { serverInstructions } from "./instructions.ts";
import { isCommittablePath, settingsFilesFor } from "./site-reader.ts";
import { seedSite } from "./test-support.ts";
import { aiApp, makeUploadsEditor, JPEG } from "./uploads-test-support.ts";

/**
 * The editor on a site with `fixedBrand` true: every brand change is refused with one message, nothing is proposed, and the
 * brand is never written. The default site (fixedBrand false) works as before (collections-acceptance.test.ts holds those).
 */

const brandJson: unknown = JSON.parse(readFileSync(new URL("./fixtures/src/content/brand.json", import.meta.url), "utf8"));
const fixed = () => makeUploadsEditor({ github: seedSite(), config: { fixedBrand: true } });
const MESSAGE = BRAND_FIXED_MESSAGE;

test("the message is the agreed words", () => {
  assert.equal(MESSAGE, "On this site the colors, fonts and logo are set by Huston Logic, so they cannot be changed here. Huston Logic can change them for you.");
});

test("set_brand_color, set_font and set on the brand settings are each refused with the message, and nothing is proposed", async () => {
  const t = fixed();
  const ai = aiApp(t);
  const logo = await t.store.add(JPEG, "Logo.jpg");
  assert.ok(logo.ok);
  const attempts: unknown[][] = [
    [{ op: "set_brand_color", role: "brand", value: "#1f6b3a" }],
    [{ op: "set_brand_color", role: "accent", value: "#8a2c0d" }],
    [{ op: "set_font", role: "display", font: "manrope" }],
    [{ op: "set", settings: "brand", pointer: "/logo", value: { src: `upload:${logo.upload.id}`, alt: "The Example Co logo, a blue house outline" } }],
    [{ op: "set", settings: "brand", pointer: "/logo", value: null }],
    [{ op: "set", settings: "brand", pointer: "/colors/green", value: "#000000" }],
  ];
  for (const operations of attempts) {
    const refused = await ai("propose_change", { summary: "Brand", operations });
    assert.equal(refused.isError, true, JSON.stringify(operations));
    assert.ok(refused.text.includes(MESSAGE), refused.text);
  }
  assert.equal(t.github.pulls.length, 0);
});

test("a brand change inside a larger proposal refuses the whole proposal", async () => {
  const t = fixed();
  const ai = aiApp(t);
  const refused = await ai("propose_change", {
    summary: "Phone and color",
    operations: [{ op: "set", settings: "business", pointer: "/phone", value: "555 0199" }, { op: "set_brand_color", role: "brand", value: "#1f6b3a" }],
  });
  assert.equal(refused.isError, true);
  assert.ok(refused.text.includes(MESSAGE), refused.text);
});

test("other settings and pages still change on a fixed-brand site", async () => {
  const t = fixed();
  const ai = aiApp(t);
  const ok = await ai("propose_change", { summary: "Phone", operations: [{ op: "set", settings: "business", pointer: "/phone", value: "555 0199" }] });
  assert.equal(ok.isError, false, ok.text);
});

test("get_settings for brand says the message and not the role and font help", async () => {
  const text = (await aiApp(fixed())("get_settings", { name: "brand" })).text;
  assert.ok(text.includes(MESSAGE), text);
  assert.doesNotMatch(text, /set_brand_color|set_font|Options:/);
  const normal = (await aiApp(makeUploadsEditor({ github: seedSite() }))("get_settings", { name: "brand" })).text;
  assert.match(normal, /set_brand_color/);
  assert.ok(!normal.includes(MESSAGE));
});

test("the instructions tell the AI the brand is fixed, only on a fixed-brand site, and the default text is unchanged", () => {
  const fixedText = serverInstructions("Example Co", true);
  assert.ok(fixedText.includes(MESSAGE));
  assert.doesNotMatch(fixedText, /Change colors with set_brand_color/);
  const normal = serverInstructions("Example Co");
  assert.equal(serverInstructions("Example Co", false), normal);
  assert.match(normal, /^15\. Business details, the notice and the brand: change the business details and the notice with set on the settings \(get_settings shows them\)\. Change colors with set_brand_color \(role brand or accent\) and fonts with set_font; a color is refused with a nearest readable shade if any text would become hard to read, so offer that shade\. A logo comes from an upload: set the brand settings' \/logo to \{ src: upload:<id>, alt \}\. A brand change cannot be published until preview_change has run for it: give the owner the preview link, then ask for their yes\.$/m);
  assert.ok(!normal.includes(MESSAGE));
  // Everything but item 15 is the same.
  const strip = (text: string) => text.split("\n").filter((line) => !line.startsWith("15. ")).join("\n");
  assert.equal(strip(fixedText), strip(normal));
});

test("the MCP endpoint hands the fixed-brand instructions to the AI app", async () => {
  const t = fixed();
  const request = new Request("https://example.test/mcp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1" } } }),
  });
  const { handleMcp } = await import("./mcp.ts");
  const response = await handleMcp(request, { editor: t.editor, email: "owner@example.test", config: t.config });
  const { result } = (await response.json()) as { result: { instructions: string } };
  assert.ok(result.instructions.includes(MESSAGE));
});

test("the operations refuse brand work directly, and leave the default alone", () => {
  const pages = new Map<string, unknown>();
  const brand = { colors: { green: "#1e4fa3" }, fonts: { display: "outfit", body: "inter", accent: "newsreader" }, logo: null };
  const docs = { items: new Map<string, unknown>(), settings: new Map<string, unknown>([["brand", brand]]) };
  for (const op of [{ op: "set_font", role: "display", font: "manrope" }, { op: "set", settings: "brand", pointer: "/logo", value: null }, { op: "insert_item", settings: "brand", pointer: "/logo", at: 1, value: 1 }, { op: "remove_item", settings: "brand", pointer: "/logo", at: 1 }]) {
    const result = applyOperations(pages, [op], docs, true);
    assert.equal(result.ok, false, JSON.stringify(op));
    if (!result.ok) assert.ok(result.problems[0]?.includes(MESSAGE), result.problems[0]);
  }
  assert.equal(applyOperations(pages, [{ op: "set_font", role: "display", font: "manrope" }], docs).ok, true);
});

test("the site reader never writes the brand on a fixed-brand site", () => {
  const after = new Map<string, unknown>([["brand", brandJson], ["notice", { text: "Hello" }]]);
  const touched = ["brand", "notice"];
  assert.ok(settingsFilesFor(after, touched).some((file) => file.path === "src/content/brand.json"));
  const files = settingsFilesFor(after, touched, true).map((file) => file.path);
  assert.deepEqual(files, ["src/content/notice.json"]);
  for (const path of ["src/content/brand.json", "src/app/palette.css", "src/lib/fonts.ts"]) {
    assert.equal(isCommittablePath(path), true, path);
    assert.equal(isCommittablePath(path, true), false, path);
  }
  assert.equal(isCommittablePath("src/content/notice.json", true), true);
});

test("undoing an older brand change on a fixed-brand site is refused whole, and an ordinary undo still works", async () => {
  const github = seedSite();
  const before = makeUploadsEditor({ github });
  const ai = aiApp(before);
  const merge = async (summary: string, operations: unknown[], preview: boolean) => {
    const proposed = await ai("propose_change", { summary, operations });
    assert.equal(proposed.isError, false, proposed.text);
    const proposal_id = String(proposed.data.proposal_id);
    if (preview) assert.equal((await ai("preview_change", { proposal_id })).isError, false);
    const published = await ai("publish_change", { proposal_id, owner_confirmation: "Yes, publish it." });
    assert.equal(published.isError, false, published.text);
    github.merge(github.pulls[github.pulls.length - 1].number);
  };
  await merge("Darker green", [{ op: "set_brand_color", role: "brand", value: "#1f6b3a" }], true);
  await merge("Phone", [{ op: "set", settings: "business", pointer: "/phone", value: "555 0199" }], false);

  const fixedAi = aiApp(makeUploadsEditor({ github, config: { fixedBrand: true } }));
  const refused = await fixedAi("undo_change", { change: 1 });
  assert.equal(refused.isError, true);
  assert.ok(refused.text.includes(MESSAGE), refused.text);
  const pullsBefore = github.pulls.length;
  const ok = await fixedAi("undo_change", { change: 2 });
  assert.equal(ok.isError, false, ok.text);
  assert.equal(github.pulls.length, pullsBefore, "an undo is only a proposal until it is published");
});

test("buildEditorConfig reads fixedBrand from the site config, and a missing value is false", () => {
  const site = { domain: { url: "https://example.test", workerName: "x", previewHostSuffix: "x.workers.dev" }, business: { name: "X", tagline: "t" } } as unknown as WorkerSiteConfig;
  assert.equal(buildEditorConfig(site).fixedBrand, false);
  assert.equal(buildEditorConfig({ ...site, fixedBrand: false }).fixedBrand, false);
  assert.equal(buildEditorConfig({ ...site, fixedBrand: true }).fixedBrand, true);
});
