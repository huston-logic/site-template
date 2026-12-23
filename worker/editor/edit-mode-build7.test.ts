// Edit mode, build 7 (empower and warn): the logo, the approved colors, the reasons behind search limits and the first-name and
// item words that became tappable. The Worker side only; the browser side is tests/a11y.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BRAND_FIXED_MESSAGE } from "../../src/settings/brand-fixed.ts";
import { LOGO_WORDS, fillLogoWords } from "../../src/edit-mode/logo-rules.ts";
import { BRAND_TARGET, operationsFor, type EditReviewData, type EditStateData } from "./edit-mode/drafts.ts";
import { seedFiles, seedSite } from "./test-support.ts";

const seedSiteFile = (path: string): string => seedFiles({})[path];
import { JPEG, OWNER, makeUploadsEditor, pdfBytes, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const about = JSON.stringify(
  {
    path: "/about",
    title: "About",
    description: "About the shop, who works in it and what we make there every week.",
    status: "live",
    menu: { label: "About", order: 5, places: ["header"] },
    blocks: [{ type: "hero", content: { title: "About us", eyebrow: "Our story" } }],
  },
  null,
  2,
) + "\n";

type Config = NonNullable<Parameters<typeof makeUploadsEditor>[0]>;
const make = (options: Config = {}): UploadsEditor => makeUploadsEditor({ github: seedSite({ "src/content/pages/about.json": about }), ...options });
const save = (t: UploadsEditor, target: string, pointer: string, value: unknown) => t.editor.editSave(owner, { page: target, pointer, value });
const state = async (t: UploadsEditor, path = "/"): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, path);
  assert.ok(result.data, result.text);
  return result.data;
};
const problems = (result: { data: unknown }): string[] => (result.data as { problems: string[] }).problems;
const ok = (result: { isError?: boolean; text: string }): void => assert.equal(result.isError, undefined, result.text);
const ALT = "Ridgeline Inspections";

/** An upload whose record reports this size, and its `upload:<id>` source. */
async function uploaded(width: number, height: number, bytes: Uint8Array = JPEG): Promise<{ t: UploadsEditor; src: string }> {
  const t = make({ images: { info: { format: "image/jpeg", width, height } } });
  const added = await t.editor.addUpload(bytes, "logo.jpg");
  ok(added);
  const id = (added.data as { id: string }).id;
  return { t, src: `upload:${id}` };
}

test("a good logo is accepted, shows in the state with its size, and becomes a set on the brand settings; the review needs a preview", async () => {
  const { t, src } = await uploaded(600, 200);
  ok(await save(t, BRAND_TARGET, "/logo", { src, alt: `  ${ALT}  ` }));
  const s = await state(t);
  assert.deepEqual(s.brand?.logo, { src, alt: ALT, width: 600, height: 200 });
  assert.equal(s.draft.edits[0].label, "Logo");
  assert.deepEqual(operationsFor({ edits: s.draft.edits, layouts: {}, pages: {} }), [{ op: "set", settings: "brand", pointer: "/logo", value: { src, alt: ALT } }]);
  const review = await t.editor.editReview(owner);
  ok(review);
  assert.equal((review.data as EditReviewData).brand, true);
  assert.equal(s.brand?.logoRules.minWidth, 160);
  assert.equal(s.brand?.logoRules.words.tooSmall, LOGO_WORDS.tooSmall);
});

test("the logo can be put back to the business name, and the draft drops out when nothing changes", async () => {
  const t = make();
  ok(await save(t, BRAND_TARGET, "/logo", null));
  assert.equal((await state(t)).draft.count, 0);
});

test("a logo that is too small, too tall or too wide is refused with the sentence for it", async () => {
  for (const [w, h, words] of [[100, 60, LOGO_WORDS.tooSmall], [300, 400, LOGO_WORDS.tooTall], [1500, 100, LOGO_WORDS.tooWide]] as const) {
    const { t, src } = await uploaded(w, h);
    const refused = await save(t, BRAND_TARGET, "/logo", { src, alt: ALT });
    assert.equal(refused.isError, true);
    assert.deepEqual(problems(refused), [fillLogoWords(words, w, h)]);
    assert.equal((await state(t)).draft.count, 0);
  }
});

test("a logo that is not in the inbox, a PDF, a missing description and a long description are each refused in the editor's words", async () => {
  const t = make();
  assert.deepEqual(problems(await save(t, BRAND_TARGET, "/logo", { src: "upload:zzzzzzzz", alt: ALT })), [LOGO_WORDS.missing]);
  assert.deepEqual(problems(await save(t, BRAND_TARGET, "/logo", { src: "/images/uploads/k3x9q2mz.webp", alt: ALT })), [LOGO_WORDS.missing]);
  const pdf = await t.editor.addUpload(pdfBytes(), "menu.pdf");
  ok(pdf);
  assert.deepEqual(problems(await save(t, BRAND_TARGET, "/logo", { src: `upload:${(pdf.data as { id: string }).id}`, alt: ALT })), [LOGO_WORDS.notPhoto]);
  const { t: u, src } = await uploaded(600, 200);
  assert.deepEqual(problems(await save(u, BRAND_TARGET, "/logo", { src, alt: "   " })), [LOGO_WORDS.noAlt]);
  assert.deepEqual(problems(await save(u, BRAND_TARGET, "/logo", { src, alt: "x".repeat(201) })), [LOGO_WORDS.altTooLong]);
  assert.equal((await save(u, BRAND_TARGET, "/logo", { src, alt: ALT, extra: 1 })).isError, true);
});

test("a fixed-brand site refuses a logo with the one message", async () => {
  const t = make({ config: { fixedBrand: true } });
  const refused = await save(t, BRAND_TARGET, "/logo", { src: "upload:abcdefgh", alt: ALT });
  assert.equal(refused.isError, true);
  assert.deepEqual(problems(refused), [BRAND_FIXED_MESSAGE]);
});

test("a fixed-brand site answers any brand edit with the one message, even a malformed one", async () => {
  const t = make({ config: { fixedBrand: true } });
  assert.deepEqual(problems(await save(t, BRAND_TARGET, "/colors/brand", "blue")), [BRAND_FIXED_MESSAGE]);
});

test("the live logo keeps its file and size when only its description changes", async () => {
  const brand = JSON.parse(seedSiteFile("src/content/brand.json")) as Record<string, unknown>;
  const logo = { src: "/images/uploads/abcd1234.webp", alt: "Old name", width: 600, height: 200 };
  const t = makeUploadsEditor({ github: seedSite({ "src/content/pages/about.json": about, "src/content/brand.json": JSON.stringify({ ...brand, logo }, null, 2) + "\n", "public/images/uploads/abcd1234.webp": "webp" }) });
  ok(await save(t, BRAND_TARGET, "/logo", { src: logo.src, alt: "New name" }));
  const s = await state(t);
  assert.deepEqual(operationsFor({ edits: s.draft.edits, layouts: {}, pages: {} }), [{ op: "set", settings: "brand", pointer: "/logo", value: { ...logo, alt: "New name" } }]);
  ok(await t.editor.editReview(owner));
  // Any other file that is not an upload is still refused.
  assert.deepEqual(problems(await save(t, BRAND_TARGET, "/logo", { src: "/images/uploads/zzzz9999.webp", alt: "New name" })), [LOGO_WORDS.missing]);
});

test("an unreadable color is refused with the reason and the nearest readable shade; a readable one is stored", async () => {
  const t = make();
  const refused = await save(t, BRAND_TARGET, "/colors/brand", "#f5e663");
  assert.equal(refused.isError, true);
  const data = refused.data as { problems: string[]; nearest: string | null };
  assert.match(data.problems[0], /^That color is too hard to read on this site\./);
  assert.match(data.nearest ?? "", /^#[0-9a-f]{6}$/);
  assert.equal((await state(t)).draft.count, 0);
  ok(await save(t, BRAND_TARGET, "/colors/brand", data.nearest));
  ok(await save(t, BRAND_TARGET, "/colors/accent", "#a21caf"));
});

test("the state gives the approved colors first (the published one, then the brand file's list) and the other swatches, all judged against the draft palette", async () => {
  const t = make();
  const first = await state(t);
  assert.deepEqual(first.brand?.approved.brand.map((s) => s.value), ["#1e4fa3", "#1f6b3a", "#0f766e"]);
  assert.deepEqual(first.brand?.approved.accent.map((s) => s.value), ["#9a3412", "#b91c1c"]);
  assert.deepEqual(first.brand?.swatches.brand.map((s) => s.value), ["#6d28d9", "#be123c", "#334155", "#9a3412", "#f5e663"]);
  assert.ok(first.brand?.swatches.brand.some((s) => !s.ok && s.nearest !== undefined));
  assert.deepEqual(first.brand?.fontVars, { display: "--hl-outfit", body: "--font-inter", accent: "--font-newsreader" });
  ok(await save(t, BRAND_TARGET, "/colors/brand", "#1f6b3a"));
  const next = await state(t);
  // The approved list is the published brand's, not the draft's: a color picked in the draft is approved only if the style guide approves it.
  assert.deepEqual(next.brand?.approved.brand.map((s) => s.value), ["#1e4fa3", "#1f6b3a", "#0f766e"]);
  assert.equal(next.brand?.colors.brand, "#1f6b3a");
  ok(await save(t, BRAND_TARGET, "/colors/brand", "#6d28d9"));
  const outside = await state(t);
  assert.equal(outside.brand?.colors.brand, "#6d28d9");
  assert.equal(outside.brand?.approved.brand.some((s) => s.value === "#6d28d9"), false, "a color outside the approved set stays outside it");
  assert.deepEqual(outside.brand?.swatches.brand.map((s) => s.value), ["#6d28d9", "#be123c", "#334155", "#9a3412", "#f5e663"]);
});

test("no editor operation writes the approved colors", async () => {
  const t = make();
  const refused = await t.editor.propose({ summary: "Change approved colors", operations: [{ op: "set", settings: "brand", pointer: "/approved/brand/0", value: "#000000" }] }, { email: OWNER });
  assert.equal(refused.isError, true);
  assert.match(refused.text, /only \/logo is set this way/);
  assert.equal((await save(t, BRAND_TARGET, "/approved/brand/0", "#000000")).isError, true);
});

test("search title and description carry the reason in the state and in the refusal", async () => {
  const t = make();
  const meta = ((await state(t, "/about")).meta?.fields ?? []).map((f) => f as typeof f & { why?: string });
  assert.equal(meta.find((f) => f.pointer === "/title")?.why, "Search results show about 60 characters of a title, so a longer one gets cut off.");
  assert.match(meta.find((f) => f.pointer === "/description")?.why ?? "", /Under 50 doesn't tell searchers enough about the page\.$/);
  assert.equal(meta.find((f) => f.pointer === "/menu/label")?.why, undefined);
  const long = await save(t, "/about", "/title", "x".repeat(61));
  assert.match(problems(long)[0], /takes up to 60 characters; this has 61\. Search results show about 60 characters of a title, so a longer one gets cut off\.$/);
  const short = await save(t, "/about", "/description", "Too short.");
  assert.match(problems(short)[0], /Under 50 doesn't tell searchers enough about the page\.$/);
});

test("the business name and a testimonial's words save and become set operations", async () => {
  const t = make({
    github: seedSite({
      "src/content/pages/about.json": about,
      "src/content/collections/testimonials/jo-b.json": JSON.stringify({ status: "live", quote: "They fixed it the same day.", name: "Jo B", role: "Owner", organization: "Cafe Jo", order: 1 }, null, 2) + "\n",
    }),
  });
  ok(await save(t, "settings:business", "/name", "Ridgeline Inspections Ltd"));
  ok(await t.editor.editSave(owner, { page: "item:testimonials/jo-b", pointer: "/quote", value: "They fixed it in a day.", consent: true }));
  const s = await state(t);
  assert.deepEqual(operationsFor({ edits: s.draft.edits, layouts: {}, pages: {} }), [
    { op: "set", settings: "business", pointer: "/name", value: "Ridgeline Inspections Ltd" },
    { op: "set", item: "testimonials/jo-b", pointer: "/quote", value: "They fixed it in a day." },
  ]);
  const docs = await t.editor.editState(owner, "/", ["item:testimonials/jo-b", "settings:business"]);
  const fields = Object.fromEntries((docs.data?.docs ?? []).map((d) => [d.key, d.fields.map((f) => f.pointer)]));
  assert.deepEqual(fields["item:testimonials/jo-b"], ["/quote", "/name", "/role", "/organization"]);
  assert.ok(fields["settings:business"].includes("/name"));
});
