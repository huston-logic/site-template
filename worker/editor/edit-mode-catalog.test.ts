// Catalog editing in Edit mode, PR 1 (docs/superpowers/specs/2026-12-20-catalog-editing-design.md: D1 to D3, P1, P2, P4, K3, Q3 to Q7):
// a piece's words, photos, filter values, availability and state are draft targets; a new piece starts as a draft; every change is
// one step of history and goes through the same build, review and publish as any other Edit-mode change.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cardKey } from "../uploads/store.ts";
import { docEditableFields } from "../../src/edit-mode/doc-fields.ts";
import type { CatalogListData, EditReviewData, EditStateData } from "./edit-mode/drafts.ts";
import { operationsFor } from "./edit-mode/drafts.ts";
import { applyOperations } from "./operations.ts";
import { accessToken, makeOwnerRig, RIG_SITE } from "./edit-mode-rig.ts";
import { handleOwner } from "./owner-routes.ts";
import { seedFiles, seedSite } from "./test-support.ts";
import { JPEG, makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
const CARD = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 9, 9, 9]);

const settings = {
  itemWord: { singular: "piece", plural: "pieces" },
  filters: [
    { id: "type", name: "Type", values: [{ id: "ring", label: "Ring" }, { id: "band", label: "Band" }, { id: "pendant", label: "Pendant" }] },
    { id: "metal", name: "Metal", values: [{ id: "gold", label: "Gold" }, { id: "platinum", label: "Platinum" }] },
  ],
};
const pricing = {
  currency: "USD",
  rounding: 5,
  spread: 0,
  note: "Prices are estimates. I confirm the final price after we talk.",
  groups: [{ id: "metal", name: "Metal", choices: [{ id: "14k-gold", label: "14k gold", add: 0 }, { id: "18k-gold", label: "18k gold", multiply: 1.25 }] }],
  perPerson: null,
  exact: {},
};
const photo = (name: string) => ({ src: `/images/${name}.webp`, alt: `The ${name.replace(/-/g, " ")} on a white cloth` });
const piece = (name: string, order: number, extra: Record<string, unknown> = {}) => ({
  status: "live",
  name,
  photos: [photo(name.toLowerCase().replace(/ /g, "-"))],
  description: `A ${name.toLowerCase()}, made to order.`,
  filters: { type: ["ring"], metal: ["gold"] },
  price: { low: 1200, high: 1800 },
  options: ["metal"],
  order,
  ...extra,
});
const pieces: Record<string, Record<string, unknown>> = {
  "oval-halo-ring": piece("Oval halo ring", 1),
  "plain-band": piece("Plain band", 2, { price: { low: 400, high: 600 }, filters: { type: ["band"] } }),
  "stacking-ring": piece("Stacking ring", 3, { price: "ask", options: [] }),
  "retired-ring": piece("Retired ring", 4, { status: "archived" }),
  "sample-ring": piece("Sample ring", 5, { status: "draft" }),
};

function files(): Record<string, string> {
  const out: Record<string, string> = { "src/content/catalog.json": json(settings), "src/content/pricing.json": json(pricing) };
  for (const [slug, item] of Object.entries(pieces)) {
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

const sitePages = (): Record<string, string> => ({ ...Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => path.startsWith("src/content/pages/"))), ...files() });
const make = (catalog = true, extra: Record<string, string> = {}): UploadsEditor => makeUploadsEditor({ github: seedSite({ ...files(), ...extra }), config: { catalog } });
const ok = (result: { isError?: boolean; text: string }): void => assert.equal(result.isError, undefined, result.text);
const problems = (result: { data: unknown }): string[] => (result.data as { problems: string[] }).problems;
const save = (t: UploadsEditor, slug: string, pointer: string, value: unknown) => t.editor.editSave(owner, { page: `item:catalog/${slug}`, pointer, value });
const list = async (t: UploadsEditor): Promise<CatalogListData> => {
  const result = await t.editor.catalogState(owner);
  ok(result);
  return result.data as CatalogListData;
};
const state = async (t: UploadsEditor, docs: string[] = []): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, "/catalog", docs);
  assert.ok(result.data, result.text);
  return result.data;
};
const fileOf = (main: Record<string, string>, slug: string): Record<string, unknown> => JSON.parse(main[`src/content/collections/catalog/${slug}.json`]) as Record<string, unknown>;
async function publish(t: UploadsEditor): Promise<Record<string, string>> {
  const review = await t.editor.editReview(owner);
  ok(review);
  ok(await t.editor.publish((review.data as EditReviewData).proposal, "test", owner));
  t.github.merge(t.github.pulls.length);
  // The change is live: the draft starts again from the site as it now is.
  ok(await t.editor.editDiscard(owner));
  return t.github.filesOn("main");
}
async function upload(t: UploadsEditor, name: string): Promise<string> {
  const added = await t.store.add(JPEG, name);
  assert.ok(added.ok, added.ok ? "" : added.message);
  await t.r2.bucket.put(cardKey(added.upload.id), CARD);
  return added.upload.id;
}
const undo = async (t: UploadsEditor): Promise<void> => ok(await t.editor.editHistory(owner, "undo"));

// ---- off by default (K3) ----

test("with catalog editing off, every catalog route is a 404 and a piece is not a target", async () => {
  const rig = await makeOwnerRig(sitePages());
  const call = async (method: string, path: string, body?: unknown): Promise<Response> =>
    handleOwner(new Request(`${RIG_SITE}${path}`, { method, headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), rig.ctx);
  assert.equal((await call("GET", "/owner/edit/catalog")).status, 404);
  assert.equal((await call("POST", "/owner/edit/catalog/new", { name: "x" })).status, 404);
  assert.equal((await call("POST", "/owner/edit/catalog/status", { slug: "plain-band", status: "archived" })).status, 404);
  const script = await (await call("GET", "/owner/edit/editor.js")).text();
  assert.doesNotMatch(script.split("\n")[0], /"catalog"/);
  const t = make(false);
  const refused = await save(t, "plain-band", "/name", "A new name");
  assert.equal(refused.isError, true);
  assert.deepEqual(problems(refused), ["Say which page and which text to change."]);
  assert.deepEqual((await state(t, ["item:catalog/plain-band"])).docs?.map((d) => d.key), ["settings:notice"]);
  assert.equal((await t.editor.catalogState(owner)).isError, true);
});

test("with it on, the routes answer and the boot line says so", async () => {
  const rig = await makeOwnerRig(sitePages(), { site: { catalog: true } });
  const call = async (method: string, path: string, body?: unknown): Promise<Response> =>
    handleOwner(new Request(`${RIG_SITE}${path}`, { method, headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), rig.ctx);
  const script = await (await call("GET", "/owner/edit/editor.js")).text();
  assert.equal((JSON.parse(script.split("\n")[0].slice("var HL_EDIT_BOOT = ".length, -1)) as { catalog?: boolean }).catalog, true);
  const got = (await (await call("GET", "/owner/edit/catalog")).json()) as { ok: boolean } & CatalogListData;
  assert.equal(got.ok, true);
  assert.equal((await call("POST", "/owner/edit/catalog")).status, 405, "the list takes no POST");
  assert.equal((await call("GET", "/owner/edit/catalog/new")).status, 405);
  const made = await call("POST", "/owner/edit/catalog/new", { name: "Garnet pendant", description: "A garnet on a chain.", photo: { src: "/images/plain-band.webp", alt: "A band on cloth" }, price: { low: 300, high: 400 } });
  const madeBody = await made.clone().json();
  assert.equal(made.status, 200, JSON.stringify(madeBody));
  const body = (await made.json()) as { ok: boolean; slug: string; history: { undo: string | null } };
  assert.equal(body.slug, "garnet-pendant");
  assert.match(body.history.undo ?? "", /added piece Garnet pendant/);
  const hid = await call("POST", "/owner/edit/catalog/status", { slug: "plain-band", status: "archived" });
  assert.equal(hid.status, 200);
  const bad = await call("POST", "/owner/edit/catalog/status", { slug: "nope", status: "archived" });
  assert.equal(bad.status, 400);
  assert.deepEqual(((await bad.json()) as { problems: string[] }).problems, ['There is no piece like that.']);
});

// ---- the list ----

test("the list: live pieces by order, then drafts and hidden ones; each with its cover, state and the price a visitor sees", async () => {
  const t = make();
  const data = await list(t);
  assert.deepEqual(data.itemWord, { singular: "piece", plural: "pieces" });
  assert.deepEqual(data.filters.map((f) => f.id), ["type", "metal"]);
  assert.deepEqual(data.pieces.map((p) => [p.slug, p.status]), [
    ["oval-halo-ring", "live"],
    ["plain-band", "live"],
    ["stacking-ring", "live"],
    ["sample-ring", "draft"],
    ["retired-ring", "archived"],
  ]);
  const oval = data.pieces[0];
  assert.deepEqual(oval.cover, { src: "/images/oval-halo-ring.webp", alt: "The oval halo ring on a white cloth" });
  assert.equal(oval.price, "$1,200 to $1,800");
  assert.equal(oval.available, true);
  assert.equal(data.pieces[2].price, "Price on request");
});

// ---- words ----

test("a piece's name and description: one step each, live or hidden, Undo, and published into its file", async () => {
  const t = make();
  ok(await save(t, "plain-band", "/name", "  Narrow band  "));
  ok(await save(t, "retired-ring", "/description", "Back in the workshop."));
  const s = await state(t, ["item:catalog/plain-band", "item:catalog/retired-ring"]);
  assert.deepEqual(s.docs?.map((d) => [d.key, d.fields.map((f) => f.pointer)]), [
    ["item:catalog/plain-band", ["/name", "/description"]],
    ["item:catalog/retired-ring", ["/name", "/description"]],
    ["settings:notice", ["/text", "/endsOn"]],
  ]);
  assert.match(s.history.undo ?? "", /description of the piece “Retired ring”/);
  assert.equal((await list(t)).pieces.find((p) => p.slug === "plain-band")?.name, "Narrow band");
  await undo(t);
  assert.equal((await state(t)).draft.count, 1);
  ok(await t.editor.editHistory(owner, "redo"));
  const main = await publish(t);
  assert.equal(fileOf(main, "plain-band").name, "Narrow band");
  assert.equal(fileOf(main, "retired-ring").description, "Back in the workshop.");
  assert.equal(fileOf(main, "retired-ring").status, "archived", "words do not change the state");
});

test("words are refused in plain words: empty, too long", async () => {
  const t = make();
  assert.deepEqual(problems(await save(t, "plain-band", "/name", "   ")), ["This line can't be empty."]);
  assert.deepEqual(problems(await save(t, "plain-band", "/name", "x".repeat(81))), ["This name is 81 letters. It fits 80."]);
  assert.deepEqual(problems(await save(t, "plain-band", "/description", "y".repeat(601))), ["This description is 601 letters. It fits 600."]);
  assert.equal((await state(t)).draft.count, 0);
});

test("another kind's archived item is still not offered (only catalog pieces are)", () => {
  assert.deepEqual(docEditableFields("item:team/ann", { status: "archived", name: "Ann", role: "Potter", order: 1 }), []);
  assert.equal(docEditableFields("item:catalog/x", { status: "archived", name: "X", description: "Y" }).length, 2);
});

// ---- photos ----

test("photos: add from an upload, make cover, move, remove, each one step; publish writes the files and the card", async () => {
  const t = make();
  const id = await upload(t, "Side view.jpg");
  const [first] = pieces["oval-halo-ring"].photos as { src: string; alt: string }[];
  const added = { src: `upload:${id}`, alt: "The ring seen from the side" };
  ok(await save(t, "oval-halo-ring", "/photos", [first, added]));
  assert.match((await state(t)).history.undo ?? "", /photos of the piece “Oval halo ring”/);
  ok(await save(t, "oval-halo-ring", "/photos", [added, first]));
  assert.equal((await list(t)).pieces[0].cover?.src, `upload:${id}`, "the cover is the first photo");
  assert.equal((await state(t)).draft.count, 1, "one pointer, one change");
  await undo(t);
  assert.equal((await list(t)).pieces[0].cover?.src, first.src, "Undo put the cover back");
  ok(await t.editor.editHistory(owner, "redo"));
  const main = await publish(t);
  const photos = fileOf(main, "oval-halo-ring").photos as { src: string; alt: string }[];
  assert.deepEqual(photos, [{ src: `/images/uploads/${id}.webp`, alt: "The ring seen from the side" }, first]);
  assert.ok(main[`public/images/uploads/${id}.webp`] !== undefined, "the photo is committed");
  assert.ok(main[`public/images/uploads/${id}-card.webp`] !== undefined, "and its card");
  // Remove one: back to a single photo.
  ok(await save(t, "oval-halo-ring", "/photos", [{ src: `/images/uploads/${id}.webp`, alt: "The ring seen from the side" }]));
  const after = await publish(t);
  assert.equal((fileOf(after, "oval-halo-ring").photos as unknown[]).length, 1);
});

test("photos are refused in plain words", async () => {
  const t = make();
  const [first] = pieces["oval-halo-ring"].photos as { src: string; alt: string }[];
  const bad = async (value: unknown): Promise<string> => {
    const result = await save(t, "oval-halo-ring", "/photos", value);
    assert.equal(result.isError, true);
    return problems(result)[0];
  };
  assert.equal(await bad([]), "A piece needs 1 to 6 photos.");
  assert.equal(await bad(Array.from({ length: 7 }, (_, i) => ({ src: `upload:abcdef0${i}`, alt: "x" }))), "A piece needs 1 to 6 photos.");
  assert.equal(await bad("a photo"), "A piece needs 1 to 6 photos.");
  assert.equal(await bad([{ src: "/images/elsewhere.webp", alt: "x" }]), "A photo has to be one already on your site or one you uploaded.");
  assert.equal(await bad([{ ...first, alt: "  " }]), "Each photo needs a few words saying what it shows.");
  assert.equal(await bad([{ ...first, alt: "y".repeat(201) }]), "A photo's description can be at most 200 characters.");
  assert.equal(await bad([first, first]), "The same photo is in the list twice.");
  assert.match(await bad([{ ...first, focus: "middle" }]), /Choose which part of the photo to keep from/);
  assert.equal(await bad([{ ...first, extra: 1 }]), "Each photo needs the photo and a few words saying what it shows.");
  assert.equal((await state(t)).draft.count, 0);
});

test("a photo list equal to where it started is no change", async () => {
  const t = make();
  ok(await save(t, "oval-halo-ring", "/photos", pieces["oval-halo-ring"].photos));
  assert.equal((await state(t)).draft.count, 0);
});

// ---- filters, availability ----

test("filter values: set, change, clear; unknown filters and values are refused in plain words", async () => {
  const t = make();
  ok(await save(t, "plain-band", "/filters", { type: ["band", "ring"], metal: ["platinum"] }));
  assert.deepEqual((await state(t, ["item:catalog/plain-band"])).docs?.[0].piece?.filters, { type: ["band", "ring"], metal: ["platinum"] });
  assert.equal(problems(await save(t, "plain-band", "/filters", { size: ["small"] }))[0], 'This site has no filter called "size".');
  assert.equal(problems(await save(t, "plain-band", "/filters", { type: ["bracelet"] }))[0], '"bracelet" isn\'t one of the Type values.');
  assert.equal(problems(await save(t, "plain-band", "/filters", [])) [0], "Filters take a list of values for each filter.");
  const main1 = await publish(t);
  assert.deepEqual(fileOf(main1, "plain-band").filters, { type: ["band", "ring"], metal: ["platinum"] });
  ok(await save(t, "plain-band", "/filters", {}));
  const main2 = await publish(t);
  assert.deepEqual(fileOf(main2, "plain-band").filters ?? {}, {});
});

test("available: false marks a piece unavailable, null makes it available again, and only those", async () => {
  const t = make();
  ok(await save(t, "plain-band", "/available", false));
  assert.equal((await list(t)).pieces.find((p) => p.slug === "plain-band")?.available, false);
  assert.match((await state(t)).history.undo ?? "", /availability of the piece “Plain band”/);
  assert.equal(problems(await save(t, "plain-band", "/available", true))[0], "A piece is either available or marked not available right now.");
  assert.equal((await state(t, ["item:catalog/plain-band"])).docs?.[0].piece?.available, false);
  const main = await publish(t);
  assert.equal(fileOf(main, "plain-band").available, false);
  ok(await save(t, "plain-band", "/available", null));
  const again = await publish(t);
  assert.equal("available" in fileOf(again, "plain-band"), false, "the key is removed, not written true");
  ok(await save(t, "plain-band", "/available", null));
  assert.equal((await state(t)).draft.count, 0, "available already: no change");
});

// ---- hide and show ----

test("hide, show again, and show a hidden piece: status only, nothing deleted, Undo each", async () => {
  const t = make();
  ok(await t.editor.catalogStatus(owner, { slug: "plain-band", status: "archived" }));
  ok(await t.editor.catalogStatus(owner, { slug: "retired-ring", status: "live" }));
  ok(await t.editor.catalogStatus(owner, { slug: "sample-ring", status: "live" }));
  let s = await state(t);
  assert.equal(s.draft.count, 3);
  assert.deepEqual((s.draft.changes ?? []).map((row) => row.text).sort(), ["Hid piece: Plain band", "Showed piece again: Retired ring", "Showed piece again: Sample ring"]);
  assert.deepEqual(s.draft.changes?.find((row) => /Plain band/.test(row.text))?.back, { route: "layout", body: { page: "/", action: "restore-doc", item: "catalog/plain-band" } });
  const data = await list(t);
  assert.deepEqual(data.pieces.map((p) => [p.slug, p.status]), [
    ["oval-halo-ring", "live"],
    ["stacking-ring", "live"],
    ["retired-ring", "live"],
    ["sample-ring", "live"],
    ["plain-band", "archived"],
  ], "live first by order, then the hidden");
  assert.match(s.history.undo ?? "", /showed piece Sample ring/);
  await undo(t);
  assert.equal((await state(t)).draft.count, 2);
  ok(await t.editor.editHistory(owner, "redo"));
  const main = await publish(t);
  assert.equal(fileOf(main, "plain-band").status, "archived");
  assert.equal(fileOf(main, "retired-ring").status, "live");
  assert.equal(fileOf(main, "sample-ring").status, "live");
  assert.equal(fileOf(main, "plain-band").name, "Plain band", "nothing but the status moved");
  s = await state(t);
  assert.equal(s.draft.count, 0);
});

test("hiding then showing again is no change; a no-op is refused in plain words", async () => {
  const t = make();
  ok(await t.editor.catalogStatus(owner, { slug: "plain-band", status: "archived" }));
  ok(await t.editor.catalogStatus(owner, { slug: "plain-band", status: "live" }));
  assert.equal((await state(t)).draft.count, 0);
  assert.deepEqual(problems(await t.editor.catalogStatus(owner, { slug: "plain-band", status: "live" })), ["That piece is already shown."]);
  assert.deepEqual(problems(await t.editor.catalogStatus(owner, { slug: "retired-ring", status: "archived" })), ["That piece is already hidden."]);
  assert.deepEqual(problems(await t.editor.catalogStatus(owner, { slug: "plain-band", status: "draft" })), ["Say which piece, and whether to show it or hide it."]);
  assert.deepEqual(problems(await t.editor.catalogStatus(owner, { slug: "Bad Slug", status: "live" })), ["Say which piece, and whether to show it or hide it."]);
});

test("the change list's Take back for a hidden piece is the existing restore-doc request", async () => {
  const t = make();
  ok(await t.editor.catalogStatus(owner, { slug: "plain-band", status: "archived" }));
  ok(await t.editor.itemSave(owner, { action: "restore-doc", item: "catalog/plain-band" }));
  assert.equal((await state(t)).draft.count, 0);
  ok(await t.editor.itemSave(owner, { action: "remove-doc", item: "catalog/plain-band" }));
  assert.equal((await list(t)).pieces.find((p) => p.slug === "plain-band")?.status, "archived");
  assert.equal((await t.editor.itemSave(owner, { action: "remove-doc", item: "catalog/retired-ring" })).isError, true, "an already hidden piece cannot be taken out");
});

// ---- a new piece ----

test("a new piece starts as an unpublished draft: slug from the name, the next order, one step, Undo, written as a draft", async () => {
  const t = make();
  const made = await t.editor.catalogNew(owner, { name: "  Garnet pendant ", description: "A garnet on a gold chain.", photo: { src: "/images/plain-band.webp", alt: "A band on cloth" }, price: { low: 300, high: 400 }, filters: { type: ["pendant"] } });
  ok(made);
  assert.equal((made.data as { slug: string }).slug, "garnet-pendant");
  const second = await t.editor.catalogNew(owner, { name: "Garnet pendant", description: "Another.", photo: { src: "/images/plain-band.webp", alt: "A band on cloth" }, price: "ask" });
  assert.equal((second.data as { slug: string }).slug, "garnet-pendant-2");
  const s = await state(t);
  assert.equal(s.draft.count, 2);
  assert.match(s.history.undo ?? "", /added piece Garnet pendant/);
  assert.deepEqual((s.draft.changes ?? []).map((row) => row.text), ["Added piece: Garnet pendant (not shown yet)", "Added piece: Garnet pendant (not shown yet)"]);
  assert.deepEqual(s.draft.changes?.[0].back, { route: "layout", body: { page: "/", action: "remove-doc", item: "catalog/garnet-pendant-2" } });
  const data = await list(t);
  assert.deepEqual(data.pieces.slice(3, 5).map((p) => [p.slug, p.status, p.price]), [["garnet-pendant-2", "draft", "Price on request"], ["garnet-pendant", "draft", "$300 to $400"]], "new drafts first among the ones not shown");
  await undo(t);
  assert.equal((await list(t)).pieces.some((p) => p.slug === "garnet-pendant-2"), false);
  ok(await t.editor.editHistory(owner, "redo"));
  const main = await publish(t);
  assert.deepEqual(fileOf(main, "garnet-pendant"), {
    status: "draft",
    name: "Garnet pendant",
    photos: [{ src: "/images/plain-band.webp", alt: "A band on cloth" }],
    description: "A garnet on a gold chain.",
    filters: { type: ["pendant"] },
    price: { low: 300, high: 400 },
    options: ["metal"],
    order: 6,
  });
  assert.equal(fileOf(main, "garnet-pendant-2").order, 7);
  assert.equal(fileOf(main, "garnet-pendant-2").price, "ask");
});

test("a new piece with an uploaded photo commits the photo and its card; 'Show on the site' makes it live", async () => {
  const t = make();
  const id = await upload(t, "Pendant.jpg");
  ok(await t.editor.catalogNew(owner, { name: "Emerald pendant", description: "An emerald.", photo: { src: `upload:${id}`, alt: "A pendant with a green stone" }, price: { low: 800, high: 1000 } }));
  ok(await t.editor.catalogStatus(owner, { slug: "emerald-pendant", status: "live" }));
  assert.equal((await state(t)).draft.count, 1, "still one change: the new piece, shown");
  assert.equal((await list(t)).pieces.find((p) => p.slug === "emerald-pendant")?.status, "live");
  ok(await t.editor.catalogStatus(owner, { slug: "emerald-pendant", status: "archived" }));
  assert.equal((await list(t)).pieces.find((p) => p.slug === "emerald-pendant")?.status, "draft", "hiding a piece that is not published yet leaves it a draft");
  ok(await t.editor.catalogStatus(owner, { slug: "emerald-pendant", status: "live" }));
  const main = await publish(t);
  assert.equal(fileOf(main, "emerald-pendant").status, "live");
  assert.deepEqual((fileOf(main, "emerald-pendant").photos as { src: string }[]).map((p) => p.src), [`/images/uploads/${id}.webp`]);
  assert.ok(main[`public/images/uploads/${id}-card.webp`] !== undefined);
});

test("the new piece form is checked in plain words, and a draft always passes the build", async () => {
  const t = make();
  const form = { name: "Pearl studs", description: "Two pearls.", photo: { src: "/images/plain-band.webp", alt: "Studs on cloth" }, price: { low: 100, high: 100 } };
  const bad = async (over: Record<string, unknown>): Promise<string[]> => {
    const result = await t.editor.catalogNew(owner, { ...form, ...over });
    assert.equal(result.isError, true);
    return problems(result);
  };
  assert.deepEqual(await bad({ name: " " }), ["Give the piece a name of 1 to 80 characters."]);
  assert.deepEqual(await bad({ description: "" }), ["Describe the piece in 1 to 600 characters."]);
  assert.deepEqual(await bad({ price: { low: 500, high: 100 } }), ['A price takes a low and a high amount in whole numbers (the low not above the high), or "Price on request".']);
  assert.deepEqual(await bad({ price: { low: 1.5, high: 2 } }), ['A price takes a low and a high amount in whole numbers (the low not above the high), or "Price on request".']);
  assert.deepEqual(await bad({ photo: { src: "/images/missing.webp", alt: "x" } }), ["A photo has to be one already on your site or one you uploaded."]);
  assert.deepEqual(await bad({ photo: { src: "/images/plain-band.webp", alt: "" } }), ["Each photo needs a few words saying what it shows."]);
  assert.deepEqual(await bad({ filters: { type: ["nope"] } }), ['"nope" isn\'t one of the Type values.']);
  assert.equal((await bad({ name: "", description: "", price: 5 })).length, 3, "every problem is listed at once");
  assert.equal((await state(t)).draft.count, 0);
  ok(await t.editor.catalogNew(owner, form));
});

test("a new piece is editable at once: words, photos, filters, availability; one step each, Undo, one file at publish", async () => {
  const t = make();
  const id = await upload(t, "Back.jpg");
  const front = { src: "/images/plain-band.webp", alt: "Studs on cloth" };
  ok(await t.editor.catalogNew(owner, { name: "Pearl studs", description: "Two pearls.", photo: front, price: "ask" }));
  const page = "item:catalog/pearl-studs";
  const edit = (pointer: string, value: unknown) => t.editor.editSave(owner, { page, pointer, value });
  ok(await edit("/name", "  Pearl drops "));
  ok(await edit("/description", "Two pearls on hooks."));
  ok(await edit("/photos", [front, { src: `upload:${id}`, alt: "The studs from behind" }]));
  ok(await edit("/filters", { type: ["pendant"], metal: ["gold"] }));
  ok(await edit("/available", false));
  let s = await state(t, [page]);
  assert.equal(s.draft.count, 1, "still one change: the new piece");
  assert.match(s.history.undo ?? "", /availability of Pearl drops/);
  const piece = s.docs?.[0].piece;
  assert.deepEqual([piece?.status, piece?.available, piece?.photos.length, piece?.filters], ["draft", false, 2, { type: ["pendant"], metal: ["gold"] }]);
  assert.deepEqual(s.docs?.[0].fields.map((f) => f.value), ["Pearl drops", "Two pearls on hooks."]);
  const listed = (await list(t)).pieces.find((p) => p.slug === "pearl-studs");
  assert.deepEqual([listed?.name, listed?.available, listed?.status], ["Pearl drops", false, "draft"]);
  await undo(t);
  assert.equal((await state(t, [page])).docs?.[0].piece?.available, true);
  await undo(t);
  assert.equal((await state(t, [page])).docs?.[0].piece?.filters.type, undefined);
  ok(await t.editor.editHistory(owner, "redo"));
  ok(await t.editor.editHistory(owner, "redo"));
  ok(await edit("/available", null));
  assert.equal(problems(await edit("/name", " "))[0], "This line can't be empty.");
  assert.equal(problems(await edit("/photos", []))[0], "A piece needs 1 to 6 photos.");
  s = await state(t);
  assert.equal(s.draft.count, 1);
  const main = await publish(t);
  const made = fileOf(main, "pearl-studs");
  assert.deepEqual([made.status, made.name, made.description, made.filters, "available" in made], ["draft", "Pearl drops", "Two pearls on hooks.", { type: ["pendant"], metal: ["gold"] }, false]);
  assert.deepEqual((made.photos as { src: string }[]).map((p) => p.src), ["/images/plain-band.webp", `/images/uploads/${id}.webp`]);
  assert.ok(main[`public/images/uploads/${id}-card.webp`] !== undefined);
});

test("a target that is neither a file nor a new piece is refused in plain words", async () => {
  const t = make();
  assert.deepEqual(problems(await save(t, "nothing-here", "/photos", [])), ["There is no piece at that address."]);
});

test("one publish holds at most ten pieces: the existing words say publish first", async () => {
  const t = make();
  const form = (n: number) => ({ name: `Piece number ${n}`, description: "A piece.", photo: { src: "/images/plain-band.webp", alt: "A band" }, price: "ask" });
  for (let n = 1; n <= 10; n += 1) ok(await t.editor.catalogNew(owner, form(n)));
  const eleventh = await t.editor.catalogNew(owner, form(11));
  assert.deepEqual(problems(eleventh), ["One publish carries changes to 10 items, and you have that many. Publish what you have, then add the next piece."]);
  assert.deepEqual(problems(await t.editor.catalogStatus(owner, { slug: "plain-band", status: "archived" })), ["One publish carries changes to 10 items, and you have that many. Publish what you have, then hide the next piece."]);
});

// ---- the stale and the whole ----

test("a piece hidden elsewhere since is refused at the next change, in plain words", async () => {
  const t = make();
  ok(await t.editor.catalogStatus(owner, { slug: "plain-band", status: "archived" }));
  t.github.commitToMain({ "src/content/collections/catalog/plain-band.json": json({ ...pieces["plain-band"], status: "archived" }) });
  const stale = await save(t, "oval-halo-ring", "/name", "Another name");
  assert.equal(stale.isError, true);
  assert.match(problems(stale)[0], /The piece “Plain band” has changed since you hid it\./);
});

test("keys a client's pieces carry that the editor does not know are kept by every save", () => {
  // The template's content check refuses a key it does not know (here "carats"), so a client-shaped piece cannot go through the
  // full build in this repo. What every save writes is the operations, so they are applied to the client-shaped file directly.
  const original = { ...piece("Band with carats", 6), carats: 2.5, perPerson: false };
  const ops = operationsFor({
    edits: [
      { page: "item:catalog/band", pointer: "/name", value: "Band with stones", before: "Band with carats", label: "Name" },
      { page: "item:catalog/band", pointer: "/photos", value: [photo("other")], before: original.photos, label: "Photos" },
      { page: "item:catalog/band", pointer: "/filters", value: { type: ["band"] }, before: original.filters, label: "Filters" },
      { page: "item:catalog/band", pointer: "/available", value: false, before: null, label: "Availability" },
    ],
    layouts: {},
    pages: {},
    items: { "catalog/band": { status: "archived" } },
  });
  assert.deepEqual(ops.map((op) => (op as { pointer?: string }).pointer ?? (op as { op: string }).op), ["/name", "/photos", "/filters", "/available", "set_item_status"], "each save writes only the pointer it names");
  const done = applyOperations(new Map(), ops, { items: new Map([["catalog/band", structuredClone(original)]]), settings: new Map() });
  assert.ok(done.ok, done.ok ? "" : done.problems.join(" "));
  const after = done.items.get("catalog/band") as Record<string, unknown>;
  assert.equal(after.carats, 2.5);
  assert.equal(after.order, 6);
  assert.equal(after.perPerson, false);
  assert.deepEqual(after.options, ["metal"]);
  assert.deepEqual(after.price, { low: 1200, high: 1800 });
  assert.deepEqual([after.name, after.available, after.status], ["Band with stones", false, "archived"]);
  // Making it available again removes the key; it is never written as true.
  const back = applyOperations(new Map(), operationsFor({ edits: [{ page: "item:catalog/band", pointer: "/available", value: null, before: false, label: "Availability" }], layouts: {}, pages: {}, items: {} }), { items: new Map([["catalog/band", { ...after }]]), settings: new Map() });
  assert.ok(back.ok);
  assert.equal("available" in (back.items.get("catalog/band") as object), false);
});

test("a piece the template's own check refuses is refused in the build's words, never by dropping its keys", async () => {
  const t = make(true, { "src/content/collections/catalog/band-with-carats.json": json({ ...piece("Band with carats", 6), carats: 2.5 }) });
  const refused = await save(t, "band-with-carats", "/name", "Band with stones");
  assert.equal(refused.isError, true);
  assert.match(problems(refused)[0], /"carats" is not a field this item accepts/);
  assert.equal((await state(t)).draft.count, 0);
});

test("an old stored draft with the earlier item shapes is still read, and a malformed entry is dropped", async () => {
  const t = make();
  ok(await save(t, "plain-band", "/name", "Narrow band"));
  const key = [...t.kv.store.keys()].find((k) => k.startsWith("editdraft:")) as string;
  const stored = JSON.parse(t.kv.store.get(key)?.value ?? "{}") as Record<string, unknown>;
  stored.items = { "team/ann": { out: true }, "catalog/bad": { status: "weird" }, "catalog/shown": { status: "live" }, "catalog/older": { added: { status: "live", name: "Z" } } };
  t.kv.store.set(key, { value: JSON.stringify(stored), ttl: undefined });
  const read = await t.editor.editState(owner, "/catalog", []);
  assert.ok(read.data, read.text);
  assert.equal(read.data.draft.count, 4, "the name, ann, shown and older; the malformed entry is not counted");
});

test("a change to a new piece is refused while a publish is in flight", async () => {
  const t = make();
  ok(await t.editor.catalogNew(owner, { name: "Pearl studs", description: "Two pearls.", photo: { src: "/images/plain-band.webp", alt: "Studs" }, price: "ask" }));
  const key = [...t.kv.store.keys()].find((k) => k.startsWith("editdraft:")) as string;
  const stored = JSON.parse(t.kv.store.get(key)?.value ?? "{}") as Record<string, unknown>;
  stored.published = { change: 7, edits: [] };
  t.kv.store.set(key, { value: JSON.stringify(stored), ttl: undefined });
  const refused = await t.editor.editSave(owner, { page: "item:catalog/pearl-studs", pointer: "/name", value: "Pearl drops" });
  assert.equal(refused.isError, true);
  assert.match(problems(refused)[0], /Wait until your last publish is live/);
});

test("Take back of a catalog change already in the draft works after the flag is turned off", async () => {
  const t = make();
  ok(await t.editor.catalogStatus(owner, { slug: "plain-band", status: "archived" }));
  ok(await t.editor.catalogNew(owner, { name: "Pearl studs", description: "Two pearls.", photo: { src: "/images/plain-band.webp", alt: "Studs" }, price: "ask" }));
  // The same draft, read by an editor whose flag is now off.
  const off = make(false);
  for (const [key, held] of t.kv.store) off.kv.store.set(key, held);
  assert.equal((await off.editor.catalogStatus(owner, { slug: "stacking-ring", status: "archived" })).isError, true, "a new change needs the flag");
  ok(await off.editor.itemSave(owner, { action: "restore-doc", item: "catalog/plain-band" }));
  ok(await off.editor.itemSave(owner, { action: "remove-doc", item: "catalog/pearl-studs" }));
  assert.equal((await state(off)).draft.count, 0);
});

test("hiding a piece whose file is a draft is already hidden; no step", async () => {
  const t = make();
  assert.deepEqual(problems(await t.editor.catalogStatus(owner, { slug: "sample-ring", status: "archived" })), ["That piece is already hidden."]);
  assert.equal((await state(t)).draft.count, 0);
});

test("a field edit on a new piece changes its change-row signature, and null removes available at publish", async () => {
  const t = make();
  ok(await t.editor.catalogNew(owner, { name: "Pearl studs", description: "Two pearls.", photo: { src: "/images/plain-band.webp", alt: "Studs" }, price: "ask" }));
  ok(await t.editor.editSave(owner, { page: "item:catalog/pearl-studs", pointer: "/name", value: "Pearl drops" }));
  assert.match((await state(t)).draft.changes?.[0].text ?? "", /Added piece: Pearl drops/);
  ok(await save(t, "plain-band", "/available", false));
  const main = await publish(t);
  assert.equal(fileOf(main, "plain-band").available, false);
  ok(await save(t, "plain-band", "/available", null));
  assert.equal("available" in fileOf(await publish(t), "plain-band"), false);
});
