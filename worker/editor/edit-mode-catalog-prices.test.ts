// Catalog editing in Edit mode, PR 2, the Worker side (docs/superpowers/specs/2026-12-20-catalog-editing-design.md: D4, P1, P3, R2 to R4, Q3, Q5):
// a piece's base price and the pricing table are draft targets; every price change is checked first (the site's own checks, the pieces it moves,
// what a visitor sees) and saved as one step of history through the same build, review and publish.
import assert from "node:assert/strict";
import { test } from "node:test";
import { amountStep } from "./edit-mode/catalog-pieces.ts";
import type { CatalogCheckData, EditReviewData, EditStateData } from "./edit-mode/drafts.ts";
import { operationsFor } from "./edit-mode/drafts.ts";
import { applyOperations } from "./operations.ts";
import { accessToken, makeOwnerRig, RIG_SITE } from "./edit-mode-rig.ts";
import { handleOwner } from "./owner-routes.ts";
import { seedFiles, seedSite } from "./test-support.ts";
import { makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
const PRICING_KEY = "settings:pricing";

const settings = {
  itemWord: { singular: "piece", plural: "pieces" },
  filters: [{ id: "type", name: "Type", values: [{ id: "ring", label: "Ring" }, { id: "band", label: "Band" }] }],
};
const pricing = {
  currency: "USD",
  rounding: 5,
  spread: 0,
  note: "Prices are estimates. I confirm the final price after we talk.",
  groups: [{ id: "metal", name: "Metal", choices: [{ id: "14k-gold", label: "14k gold", add: 0 }, { id: "18k-gold", label: "18k gold", multiply: 1.25 }] }],
  perPerson: null,
  exact: {},
  amounts: { "oval-halo-ring": { metal: { "14k-gold": 100, "18k-gold": 250 } } },
};
const photo = (name: string) => ({ src: `/images/${name}.webp`, alt: `The ${name.replace(/-/g, " ")} on a white cloth` });
const piece = (name: string, order: number, extra: Record<string, unknown> = {}) => ({
  status: "live",
  name,
  photos: [photo(name.toLowerCase().replace(/ /g, "-"))],
  description: `A ${name.toLowerCase()}, made to order.`,
  filters: { type: ["ring"] },
  price: { low: 1200, high: 1800 },
  options: ["metal"],
  order,
  ...extra,
});
const pieces: Record<string, Record<string, unknown>> = {
  "oval-halo-ring": piece("Oval halo ring", 1),
  "plain-band": piece("Plain band", 2, { price: { low: 400, high: 600 } }),
  "stacking-ring": piece("Stacking ring", 3, { price: "ask", options: [] }),
  "retired-ring": piece("Retired ring", 4, { status: "archived" }),
};
/** Twelve more pieces that use the metal options, so one option change moves more than ten prices. */
const many: Record<string, Record<string, unknown>> = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`ring-number-${i + 1}`, piece(`Ring number ${i + 1}`, 10 + i)]));

function files(extra: Record<string, Record<string, unknown>> = {}, table: unknown = pricing): Record<string, string> {
  const out: Record<string, string> = { "src/content/catalog.json": json(settings), "src/content/pricing.json": json(table) };
  for (const [slug, item] of Object.entries({ ...pieces, ...extra })) {
    out[`src/content/collections/catalog/${slug}.json`] = json(item);
    for (const { src } of item.photos as { src: string }[]) {
      out[`public${src}`] = "image-bytes";
      out[`public${src.replace(/\.webp$/, "-card.webp")}`] = "card-bytes";
    }
  }
  out["src/content/pages/catalog.json"] = json({
    path: "/catalog",
    title: "Catalog",
    description: "Pieces made to order.",
    status: "live",
    menu: { label: "Catalog", order: 15, places: ["header"] },
    blocks: [{ type: "hero", content: { title: "The catalog" } }, { type: "catalog", content: { heading: "Pieces" } }],
  });
  return out;
}
const sitePages = (extra = {}): Record<string, string> => ({ ...Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => path.startsWith("src/content/pages/"))), ...files(extra) });
const make = (catalog = true, extra: Record<string, Record<string, unknown>> = {}, table: unknown = pricing): UploadsEditor => makeUploadsEditor({ github: seedSite(files(extra, table)), config: { catalog } });
const ok = (result: { isError?: boolean; text: string }): void => assert.equal(result.isError, undefined, result.text);
const edit = (page: string, pointer: string, value: unknown) => ({ page, pointer, value });
const priceOf = (slug: string, value: unknown) => edit(`item:catalog/${slug}`, "/price", value);
const check = async (t: UploadsEditor, edits: unknown[], slug?: string): Promise<CatalogCheckData> => {
  const result = await t.editor.catalogCheck(owner, { edits, ...(slug === undefined ? {} : { slug }) });
  ok(result);
  return result.data as CatalogCheckData;
};
const state = async (t: UploadsEditor): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, "/catalog", []);
  assert.ok(result.data, result.text);
  return result.data;
};
const metalGroups = (add: number) => [{ id: "metal", name: "Metal", choices: [{ id: "14k-gold", label: "14k gold", add }, { id: "18k-gold", label: "18k gold", multiply: 1.25 }] }];
async function publish(t: UploadsEditor): Promise<Record<string, string>> {
  const review = await t.editor.editReview(owner);
  ok(review);
  ok(await t.editor.publish((review.data as EditReviewData).proposal, "test", owner));
  t.github.merge(t.github.pulls.length);
  ok(await t.editor.editDiscard(owner));
  return t.github.filesOn("main");
}

// ---- check (R2 to R4): nothing is saved ----

test("a check says which prices a change moves, in the change list's words, and saves nothing", async () => {
  const t = make();
  const checked = await check(t, [edit(PRICING_KEY, "/groups", metalGroups(100))], "oval-halo-ring");
  assert.deepEqual(checked.problems, []);
  assert.equal(checked.warn, false);
  assert.equal(checked.step, 1);
  assert.deepEqual(checked.itemWord, { singular: "piece", plural: "pieces" });
  // The three live pieces that use the metal options; the piece with no options and the hidden piece do not move.
  assert.equal(checked.impact.total, 1, "only the plain band has no amount of its own, so its range moves; the oval halo's amounts replace the add");
  assert.deepEqual(checked.impact.lines.map((line) => [line.name, line.choice, line.was, line.now]), [["Plain band", "14k gold", "$400 to $600", "$500 to $700"]]);
  assert.equal(checked.impact.more, 0);
  assert.equal(checked.shown, "$1,300 to $1,900");
  const draft = await state(t);
  assert.equal(draft.draft.count, 0, "a check never saves");
  assert.deepEqual(draft.history, { undo: null, redo: null, undoAt: null, redoAt: null });
});

test("the visitor price of the piece in view follows a change to its own amounts and base price", async () => {
  const t = make();
  const amounts = { "oval-halo-ring": { metal: { "14k-gold": 300, "18k-gold": 250 } } };
  const checked = await check(t, [edit(PRICING_KEY, "/amounts", amounts), priceOf("oval-halo-ring", { low: 1000, high: 1500 })], "oval-halo-ring");
  assert.equal(checked.shown, "$1,300 to $1,800");
  assert.deepEqual(checked.impact.lines.map((line) => [line.name, line.was, line.now]), [["Oval halo ring", "$1,300 to $1,900", "$1,300 to $1,800"]]);
  assert.equal(checked.impact.total, 1);
  // Without a slug, one piece among the edits is the piece in view.
  assert.equal((await check(t, [priceOf("plain-band", { low: 100, high: 200 })])).shown, "$100 to $200");
});

test("a change the price check refuses is answered in plain words naming the piece, never as an error", async () => {
  const t = make();
  const without = { "oval-halo-ring": { metal: { "18k-gold": 250 } } };
  const checked = await check(t, [edit(PRICING_KEY, "/amounts", without)]);
  assert.deepEqual(checked.problems, ["Oval halo ring's card shows 14k gold first, so it needs an amount for it. Add one."]);
  assert.equal(checked.impact.total, 0);
  assert.doesNotMatch(checked.problems.join(" "), /src\/|\.json|"/);
  const range = await check(t, [priceOf("plain-band", { low: 900, high: 100 })]);
  assert.deepEqual(range.problems, ['A price takes a low and a high amount in whole numbers (the low not above the high), or "Price on request".']);
  const part = await check(t, [edit(PRICING_KEY, "/taxRate", 0.2)]);
  assert.deepEqual(part.problems, ["That part of the page can't be changed here. Ask your AI app instead."]);
  assert.deepEqual((await check(t, [edit(PRICING_KEY, "/spread", 70)])).problems, ["The spread must be a whole percent from 0 to 50."]);
  assert.equal((await state(t)).draft.count, 0);
});

test("a change that moves ten or more prices says so, and is never refused for its size", async () => {
  const t = make(true, many);
  const checked = await check(t, [edit(PRICING_KEY, "/groups", metalGroups(100))]);
  assert.deepEqual(checked.problems, []);
  assert.equal(checked.impact.total, 13, "the 12 new pieces and the plain band");
  assert.equal(checked.warn, true);
  assert.equal(checked.impact.lines.length, 12, "the list is cut to twelve lines");
  assert.equal(checked.impact.more, 1);
  const saved = await t.editor.catalogSave(owner, { edits: [edit(PRICING_KEY, "/groups", metalGroups(100))] });
  ok(saved);
  assert.equal((saved.data as { warn: boolean }).warn, true);
});

test("a check holds 1 to 20 edits, and only prices", async () => {
  const t = make();
  const one = edit(PRICING_KEY, "/spread", 5);
  assert.equal((await t.editor.catalogCheck(owner, { edits: [] })).isError, true);
  const tooMany = await t.editor.catalogCheck(owner, { edits: Array.from({ length: 21 }, () => one) });
  assert.equal(tooMany.isError, true);
  assert.deepEqual((tooMany.data as { problems: string[] }).problems, ["One change can hold at most 20 edits. Make this one first, then the next."]);
  assert.equal((await t.editor.catalogCheck(owner, { edits: Array.from({ length: 20 }, () => one) })).isError, undefined);
  assert.equal((await t.editor.catalogCheck(owner, { edits: [edit("/", "/title", "x")] })).isError, true);
  assert.equal((await t.editor.catalogCheck(owner, { edits: [one], slug: "Not A Slug" })).isError, true);
  const name = await check(t, [edit("item:catalog/plain-band", "/name", "Other")]);
  assert.deepEqual(name.problems, ["Only prices can be changed here."]);
});

// ---- save (R2, Q3): one step of history ----

test("a save is one step of history, Undo restores the table, and the answer carries the impact and the visitor price", async () => {
  const t = make();
  const done = await t.editor.catalogSave(owner, { edits: [edit(PRICING_KEY, "/groups", metalGroups(100)), edit(PRICING_KEY, "/spread", 10)], slug: "plain-band" });
  ok(done);
  const data = done.data as { count: number; label: string; shown: string; impact: { total: number } };
  assert.equal(data.count, 2);
  assert.equal(data.label, "prices");
  assert.equal(data.shown, "$450 to $770");
  assert.equal(data.impact.total, 2, "the spread moves the oval halo and the plain band, and the add moves the band");
  let s = await state(t);
  assert.deepEqual(s.draft.edits.map((e) => [e.page, e.pointer]), [[PRICING_KEY, "/groups"], [PRICING_KEY, "/spread"]]);
  assert.equal(s.history.undo, "prices");
  ok(await t.editor.editHistory(owner, "undo"));
  s = await state(t);
  assert.equal(s.draft.count, 0, "one Undo takes both edits back");
  assert.equal(s.history.redo, "prices");
  assert.equal(s.history.undo, null);
});

test("a piece's base price and its own amounts are saved together as one step (Q3)", async () => {
  const t = make();
  const amounts = { "oval-halo-ring": { metal: { "14k-gold": 200, "18k-gold": 250 } } };
  const done = await t.editor.catalogSave(owner, { edits: [priceOf("oval-halo-ring", { low: 1000, high: 1400 }), edit(PRICING_KEY, "/amounts", amounts)], slug: "oval-halo-ring" });
  ok(done);
  assert.equal((done.data as { label: string }).label, "Oval halo ring's price");
  assert.equal((done.data as { shown: string }).shown, "$1,200 to $1,600");
  const s = await state(t);
  assert.equal(s.draft.count, 2);
  assert.equal(s.history.undo, "Oval halo ring's price");
  ok(await t.editor.editHistory(owner, "undo"));
  assert.equal((await state(t)).draft.count, 0);
  assert.equal((await t.editor.editHistory(owner, "undo")).isError, true, "it was one step");
});

test("a save the check refuses is a 422 with the words and no step of history", async () => {
  const rig = await makeOwnerRig(sitePages(), { site: { catalog: true } });
  const call = async (path: string, body: unknown): Promise<Response> =>
    handleOwner(new Request(`${RIG_SITE}${path}`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" }, body: JSON.stringify(body) }), rig.ctx);
  const refused = await call("/owner/edit/catalog/save", { edits: [edit(PRICING_KEY, "/amounts", { "oval-halo-ring": { metal: { "18k-gold": 250 } } })] });
  const body = (await refused.json()) as { ok: boolean; problems: string[]; impact: { total: number } };
  assert.equal(refused.status, 422);
  assert.equal(body.ok, false);
  assert.deepEqual(body.problems, ["Oval halo ring's card shows 14k gold first, so it needs an amount for it. Add one."]);
  assert.equal(body.impact.total, 0);
  const status = (await (await handleOwner(new Request(`${RIG_SITE}/owner/edit/status`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }), rig.ctx)).json()) as { draft: { count: number }; history: { undo: string | null } };
  assert.equal(status.draft.count, 0);
  assert.equal(status.history.undo, null);
});

// ---- the routes ----

test("the check and save routes answer, take a large pricing table, and are a 404 with catalog editing off", async () => {
  const on = await makeOwnerRig(sitePages(), { site: { catalog: true } });
  const off = await makeOwnerRig(sitePages());
  const call = async (rig: typeof on, method: string, path: string, body?: unknown): Promise<Response> =>
    handleOwner(new Request(`${RIG_SITE}${path}`, { method, headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), rig.ctx);
  const payload = { edits: [edit(PRICING_KEY, "/groups", metalGroups(100))], slug: "plain-band" };
  assert.equal((await call(off, "POST", "/owner/edit/catalog/check", payload)).status, 404);
  assert.equal((await call(off, "POST", "/owner/edit/catalog/save", payload)).status, 404);
  assert.equal((await call(on, "GET", "/owner/edit/catalog/check")).status, 405);
  const checked = await call(on, "POST", "/owner/edit/catalog/check", payload);
  const checkedBody = (await checked.json()) as { ok: boolean; problems: string[]; impact: { total: number }; warn: boolean; shown: string };
  assert.equal(checked.status, 200);
  assert.deepEqual([checkedBody.ok, checkedBody.problems, checkedBody.impact.total, checkedBody.warn, checkedBody.shown], [true, [], 1, false, "$500 to $700"]);
  const refused = await call(on, "POST", "/owner/edit/catalog/check", { edits: [edit(PRICING_KEY, "/amounts", { "oval-halo-ring": { metal: { "18k-gold": 250 } } })] });
  assert.equal(refused.status, 200, "a refused change is an answer");
  assert.equal(((await refused.json()) as { problems: string[] }).problems.length, 1);
  assert.equal((await call(on, "POST", "/owner/edit/catalog/check", { edits: [] })).status, 400);
  assert.equal((await call(on, "POST", "/owner/edit/catalog/check", { edits: Array.from({ length: 21 }, () => edit(PRICING_KEY, "/spread", 5)) })).status, 400);
  // A table for hundreds of pieces is far over the 16 KB the other routes take.
  const big = Object.fromEntries(Array.from({ length: 700 }, (_, i) => [`some-piece-${i}`, { metal: { "14k-gold": 100 + i, "18k-gold": 200 + i } }]));
  const bigCheck = await call(on, "POST", "/owner/edit/catalog/check", { edits: [edit(PRICING_KEY, "/amounts", big)] });
  assert.equal(bigCheck.status, 200);
  assert.ok(JSON.stringify(big).length > 16 * 1024);
  const saved = await call(on, "POST", "/owner/edit/catalog/save", payload);
  const savedBody = (await saved.json()) as { ok: boolean; count: number; history: { undo: string | null }; label: string };
  assert.equal(saved.status, 200);
  assert.deepEqual([savedBody.ok, savedBody.count, savedBody.label, savedBody.history.undo], [true, 1, "prices", "prices"]);
});

// ---- publish and the files ----

test("publish writes pricing.json and the piece's file, and the site's own keys stay", async () => {
  const t = make();
  ok(await t.editor.catalogSave(owner, { edits: [priceOf("plain-band", { low: 450, high: 650 }), edit(PRICING_KEY, "/groups", metalGroups(100))] }));
  const main = await publish(t);
  const table = JSON.parse(main["src/content/pricing.json"]) as { groups: { choices: { add?: number }[] }[]; spread: number; note: string };
  assert.equal(table.groups[0].choices[0].add, 100);
  assert.equal(table.note, pricing.note);
  assert.deepEqual((JSON.parse(main["src/content/collections/catalog/plain-band.json"]) as { price: unknown }).price, { low: 450, high: 650 });
});

test("a piece the owner just added takes a price change in the piece the draft will add", async () => {
  const t = make();
  const made = await t.editor.catalogNew(owner, { name: "Garnet pendant", description: "A garnet on a chain.", photo: { src: "/images/plain-band.webp", alt: "A band on cloth" }, price: { low: 300, high: 400 } });
  ok(made);
  const slug = (made.data as { slug: string }).slug;
  const checked = await check(t, [priceOf(slug, { low: 350, high: 450 })], slug);
  assert.equal(checked.shown, "$350 to $450");
  const saved = await t.editor.catalogSave(owner, { edits: [priceOf(slug, { low: 350, high: 450 })], slug });
  ok(saved);
  const main = await publish(t);
  assert.deepEqual((JSON.parse(main[`src/content/collections/catalog/${slug}.json`]) as { price: unknown }).price, { low: 350, high: 450 });
});

test("a pricing file with keys the template does not know keeps them when one part is set (the site's own tax rate)", () => {
  // The template's content check refuses a key it does not know (here "taxRate"), so a client-shaped file cannot go through the full build in this
  // repo. What every save writes is the operations, so they are applied to the client-shaped file directly.
  const client = { ...pricing, taxRate: 0.0725, cartMax: 3 };
  const ops = operationsFor({ edits: [{ page: PRICING_KEY, pointer: "/groups", value: metalGroups(100), before: client.groups, label: "Options" }, { page: PRICING_KEY, pointer: "/amounts", value: { x: { metal: { "14k-gold": 1 } } }, before: client.amounts, label: "Amounts" }], layouts: {}, pages: {}, items: {} });
  assert.deepEqual(ops.map((op) => (op as { pointer: string }).pointer), ["/groups", "/amounts"], "each part writes only the pointer it names");
  const done = applyOperations(new Map(), ops, { items: new Map(), settings: new Map([["pricing", structuredClone(client)]]) });
  assert.ok(done.ok, done.ok ? "" : done.problems.join(" "));
  const after = done.settings.get("pricing") as Record<string, unknown>;
  assert.equal(after.taxRate, 0.0725);
  assert.equal(after.cartMax, 3);
  assert.deepEqual((after.groups as { choices: { add?: number }[] }[])[0].choices[0].add, 100);
});

// ---- the cents probe (Q5) ----

test("the cents probe asks the site's own check whether an amount of 0.5 passes", () => {
  assert.equal(amountStep(pricing), 1, "the template takes whole amounts");
  const lenient = (data: unknown): string[] => (typeof data === "object" && data !== null ? [] : ["nope"]);
  assert.equal(amountStep(pricing, lenient), 0.01, "a site whose check takes cents is probed as cents");
  assert.equal(amountStep("not a table"), 1);
});

test("with catalog editing off a price is not a target either", async () => {
  const t = make(false);
  const refused = await t.editor.editSave(owner, { page: PRICING_KEY, pointer: "/spread", value: 5 });
  assert.equal(refused.isError, true);
  assert.equal((await t.editor.catalogCheck(owner, { edits: [edit(PRICING_KEY, "/spread", 5)] })).isError, true);
  const on = make();
  assert.equal((await on.editor.editSave(owner, { page: PRICING_KEY, pointer: "/spread", value: 5 })).isError, undefined, "it is one of the parts the Prices screen changes");
});

// ---- a piece's own amounts are their own edit (history stays small on a big table) ----

const AMOUNTS = (n: number) => ({ metal: { "14k-gold": n, "18k-gold": n + 100 } });
const big: Record<string, Record<string, unknown>> = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`design-${i + 1}`, piece(`Design ${i + 1}`, 20 + i)]));
const bigTable = { ...pricing, amounts: Object.fromEntries(Object.keys(big).map((slug, i) => [slug, AMOUNTS(100 + i)])) };
const own = (slug: string, value: unknown) => edit(PRICING_KEY, `/amounts/${slug}`, value);
const draftBytes = (t: UploadsEditor): number => [...t.kv.store.entries()].filter(([key]) => key.startsWith("editdraft:")).reduce((sum, [, held]) => sum + (held.value?.length ?? 0), 0);

test("a piece's amounts are saved as a small edit of their own, however big the table is", async () => {
  const t = make(true, big, bigTable);
  assert.ok(JSON.stringify(bigTable).length > 15_000);
  const done = await t.editor.catalogSave(owner, { edits: [own("design-7", AMOUNTS(555))], slug: "design-7" });
  ok(done);
  assert.equal((done.data as { label: string }).label, "prices");
  assert.equal((await state(t)).draft.edits.length, 1);
  assert.ok(draftBytes(t) < 5_000, `the stored draft is ${draftBytes(t)} bytes`);
  assert.equal((done.data as { shown: string }).shown, "$1,755 to $2,355");
  ok(await t.editor.editHistory(owner, "undo"));
  assert.equal((await state(t)).draft.count, 0);
  ok(await t.editor.editHistory(owner, "redo"));
  const main = await publish(t);
  const table = JSON.parse(main["src/content/pricing.json"]) as { amounts: Record<string, unknown> };
  assert.deepEqual(table.amounts["design-7"], AMOUNTS(555));
  assert.deepEqual(table.amounts["design-8"], AMOUNTS(107), "the other pieces are as they were");
});

test("a piece with no entry yet gets one, even when the table has no amounts key at all, and null takes an entry away", async () => {
  const { amounts: _none, ...bare } = pricing;
  void _none;
  const t = make(true, {}, bare);
  ok(await t.editor.catalogSave(owner, { edits: [own("plain-band", AMOUNTS(10))] }));
  let main = await publish(t);
  assert.deepEqual((JSON.parse(main["src/content/pricing.json"]) as { amounts: unknown }).amounts, { "plain-band": AMOUNTS(10) });
  const u = makeUploadsEditor({ github: seedSite(files({}, JSON.parse(main["src/content/pricing.json"]))), config: { catalog: true } });
  ok(await u.editor.catalogSave(owner, { edits: [own("plain-band", null)] }));
  main = await publish(u);
  assert.deepEqual((JSON.parse(main["src/content/pricing.json"]) as { amounts: unknown }).amounts, {});
});

test("only a piece can have its own amounts, an added piece counts, and the words are the owner's", async () => {
  const t = make();
  assert.deepEqual((await check(t, [own("no-such-piece", AMOUNTS(1))])).problems, ["There is no piece at that address."]);
  assert.deepEqual((await check(t, [own("plain-band", "lots")])).problems, ["A piece's prices are listed by option group and choice."]);
  const made = await t.editor.catalogNew(owner, { name: "Garnet pendant", description: "A garnet on a chain.", photo: { src: "/images/plain-band.webp", alt: "A band on cloth" }, price: { low: 300, high: 400 } });
  ok(made);
  assert.deepEqual((await check(t, [own((made.data as { slug: string }).slug, null)])).problems, []);
});

test("a whole amounts edit takes in a piece's own edits already made", async () => {
  const t = make(true, big, bigTable);
  ok(await t.editor.catalogSave(owner, { edits: [own("design-1", AMOUNTS(901))] }));
  ok(await t.editor.catalogSave(owner, { edits: [own("design-2", AMOUNTS(902))] }));
  assert.equal((await state(t)).draft.edits.length, 2);
  const whole = { ...bigTable.amounts, "design-1": AMOUNTS(901), "design-2": AMOUNTS(902), "design-3": AMOUNTS(903) };
  ok(await t.editor.catalogSave(owner, { edits: [edit(PRICING_KEY, "/amounts", whole)] }));
  const s = await state(t);
  assert.deepEqual(s.draft.edits.map((e) => e.pointer), ["/amounts"], "the two small edits are folded into the whole one");
  assert.deepEqual((s.draft.edits[0].value as Record<string, unknown>)["design-2"], AMOUNTS(902));
});

test("a piece's edit made after a whole amounts edit goes into the whole edit", async () => {
  const t = make(true, big, bigTable);
  ok(await t.editor.catalogSave(owner, { edits: [edit(PRICING_KEY, "/amounts", { ...bigTable.amounts, "design-1": AMOUNTS(1) })] }));
  ok(await t.editor.catalogSave(owner, { edits: [own("design-2", AMOUNTS(2)), own("design-3", null)] }));
  let s = await state(t);
  assert.deepEqual(s.draft.edits.map((e) => e.pointer), ["/amounts"]);
  const value = s.draft.edits[0].value as Record<string, unknown>;
  assert.deepEqual([value["design-1"], value["design-2"], "design-3" in value], [AMOUNTS(1), AMOUNTS(2), false]);
  const main = await publish(t);
  const table = JSON.parse(main["src/content/pricing.json"]) as { amounts: Record<string, unknown> };
  assert.deepEqual([table.amounts["design-2"], "design-3" in table.amounts], [AMOUNTS(2), false]);
  s = await state(t);
  assert.equal(s.draft.count, 0);
});
