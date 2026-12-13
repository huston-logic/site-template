// Edit mode, build 10 (E1): "Just this one or everywhere". The Worker side: where else the same words stand (live pages with the draft
// on top, and the business details), and the group save that changes them all as one step of history, all or none. The browser side is
// tests/a11y.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BUSINESS_KEY } from "../../src/edit-mode/doc-keys.ts";
import type { EditStateData, SamePlace } from "./edit-mode/drafts.ts";
import { accessToken, makeOwnerRig, RIG_SITE, type OwnerRig } from "./edit-mode-rig.ts";
import { seedFiles, seedSite } from "./test-support.ts";
import { OWNER, makeUploadsEditor, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const page = (path: string, title: string, blocks: object[]): string =>
  JSON.stringify({ path, title, description: `${title}: what happens, who it is for and how to get in touch, in a few plain words.`, status: "live", blocks }, null, 2) + "\n";
const open = { opens: "09:00", closes: "17:00" };
const business = {
  name: "Ridgeline",
  phone: "555 0142",
  email: "hello@ridgeline.example",
  address: ["12 Main Street", "Springfield"],
  serviceArea: "Greater Springfield",
  hours: { monday: open, tuesday: open, wednesday: open, thursday: open, friday: open, saturday: "closed", sunday: "closed" },
  hoursNote: "Closed on public holidays.",
  social: [],
  listings: [],
  staffedLocation: false,
};
const files: Record<string, string> = {
  "src/content/pages/alpha.json": page("/alpha", "Alpha", [
    { type: "hero", content: { title: "Alpha" } },
    { type: "prose", content: { heading: "Book now", paragraphs: [{ text: "Come in." }] } },
    { type: "prose", content: { heading: "Book now ", paragraphs: [{ text: "Or call." }] } },
  ]),
  "src/content/pages/beta.json": page("/beta", "Beta", [
    { type: "hero", content: { title: "Beta" } },
    { type: "prose", content: { heading: "Book now", paragraphs: [{ text: "Come in." }] } },
    { type: "faq", content: { heading: "Questions", items: [{ question: "Book now", answer: "Yes." }, { question: "Is it quiet?", answer: "Mostly." }] } },
  ]),
  "src/content/pages/gamma.json": page("/gamma", "Gamma", [
    { type: "hero", content: { title: "Gamma" } },
    { type: "prose", content: { heading: "555 0142", paragraphs: [{ text: "Call." }] } },
    { type: "prose", content: { heading: "Book now, please", paragraphs: [{ text: "Longer words are not the same." }] } },
  ]),
  "src/content/business.json": JSON.stringify(business, null, 2) + "\n",
};
const make = (): UploadsEditor => makeUploadsEditor({ github: seedSite(files), config: { editMode: true } });
const same = (t: UploadsEditor, value: unknown, at: { page: string; pointer: string }) => t.editor.editSame(owner, { value, ...at });
const placesOf = (result: { data: unknown }): SamePlace[] => (result.data as { places: SamePlace[] }).places;
const HEADING = "/blocks/1/content/heading";
const spots = (places: SamePlace[]): string[] => places.map((place) => `${place.page}${place.pointer}`).sort();

test("same lists the other places that hold exactly the words, trimmed, never the place itself or longer words", async () => {
  const t = make();
  const found = await same(t, "  Book now ", { page: "/alpha", pointer: HEADING });
  assert.equal(found.isError, undefined, found.text);
  assert.deepEqual(spots(placesOf(found)), ["/alpha/blocks/2/content/heading", "/beta/blocks/1/content/heading", "/beta/blocks/2/content/items/0/question"]);
  assert.equal((found.data as { total: number }).total, 3);
  const place = placesOf(found).find((entry) => entry.page === "/beta" && entry.pointer === HEADING);
  assert.deepEqual(place, { page: "/beta", pointer: HEADING, label: place?.label, where: "Beta" });
  assert.ok(place?.label);

  // Nothing else holds these words, and an empty or odd value finds nothing and is refused.
  assert.deepEqual(placesOf(await same(t, "Is it quiet?", { page: "/beta", pointer: "/blocks/2/content/items/1/question" })), []);
  for (const value of ["", "   ", 5, null, "x".repeat(201)]) assert.equal((await same(t, value, { page: "/alpha", pointer: HEADING })).isError, true, String(value));
  assert.equal((await same(t, "Book now", { page: "https://evil.test/", pointer: HEADING })).isError, true);
});

test("same reads the draft on top of the published pages, and the business details", async () => {
  const t = make();
  assert.equal((await t.editor.editSave(owner, { page: "/beta", pointer: HEADING, value: "Reserve" })).isError, undefined);
  let places = placesOf(await same(t, "Book now", { page: "/alpha", pointer: HEADING }));
  assert.equal(places.some((entry) => entry.page === "/beta" && entry.pointer === HEADING), false, "changed in the draft: no longer the same words");
  // Words the draft puts in another place join; the published words in a place the draft changed away do not.
  assert.equal((await t.editor.editSave(owner, { page: "/gamma", pointer: "/blocks/2/content/heading", value: "Book now" })).isError, undefined);
  places = placesOf(await same(t, "Book now", { page: "/alpha", pointer: HEADING }));
  assert.ok(places.some((entry) => entry.page === "/gamma" && entry.pointer === "/blocks/2/content/heading"));

  // The business phone is a place too, with its own label and where.
  const phone = placesOf(await same(t, "555 0142", { page: "/gamma", pointer: "/blocks/1/content/heading" }));
  assert.equal(phone.length, 1);
  assert.equal(phone[0].page, BUSINESS_KEY);
  assert.equal(phone[0].pointer, "/phone");
  assert.equal(phone[0].where, "Your business details");
  // A draft edit of the phone takes it out of the matches.
  assert.equal((await t.editor.editSave(owner, { page: BUSINESS_KEY, pointer: "/phone", value: "555 0199" })).isError, undefined);
  assert.deepEqual(placesOf(await same(t, "555 0142", { page: "/gamma", pointer: "/blocks/1/content/heading" })), []);
});

test("a section the owner took out, and a place the target names itself, are not offered", async () => {
  const t = make();
  assert.equal((await t.editor.layoutSave(owner, { page: "/beta", action: "remove", block: "1" })).isError, undefined);
  const places = placesOf(await same(t, "Book now", { page: "/alpha", pointer: HEADING }));
  assert.equal(places.some((entry) => entry.page === "/beta" && entry.pointer === HEADING), false);
});

test("a hidden section, and a hidden list entry, are not offered; one shown again in the draft is, and the paragraph pointers carry /text", async () => {
  const t = make();
  // beta's questions are block 2: hide the whole section, then check its entry hides alone too.
  assert.equal((await t.editor.editSave(owner, { page: "/beta", pointer: "/blocks/2/hidden", value: true })).isError, undefined);
  let places = placesOf(await same(t, "Book now", { page: "/alpha", pointer: HEADING }));
  assert.equal(places.some((entry) => entry.page === "/beta" && entry.pointer.startsWith("/blocks/2/")), false, "a draft-hidden section");
  assert.equal((await t.editor.editSave(owner, { page: "/beta", pointer: "/blocks/2/hidden", value: null })).isError, undefined);
  assert.equal((await t.editor.editSave(owner, { page: "/beta", pointer: "/blocks/2/content/items/0/hidden", value: true })).isError, undefined);
  places = placesOf(await same(t, "Book now", { page: "/alpha", pointer: HEADING }));
  assert.equal(places.some((entry) => entry.pointer === "/blocks/2/content/items/0/question"), false, "a draft-hidden entry");
  assert.ok(places.some((entry) => entry.page === "/beta" && entry.pointer === HEADING));
  // Words in a paragraph are found at /paragraphs/N/text.
  const para = placesOf(await same(t, "Come in.", { page: "/alpha", pointer: "/blocks/1/content/paragraphs/0/text" }));
  assert.deepEqual(spots(para), ["/beta/blocks/1/content/paragraphs/0/text"]);
});

// A page file that hides things already.
test("a section and an entry the page file hides are not offered", async () => {
  const hidden = { ...files, "src/content/pages/beta.json": page("/beta", "Beta", [
    { type: "hero", content: { title: "Beta" } },
    { type: "prose", hidden: true, content: { heading: "Book now", paragraphs: [{ text: "Come in." }] } },
    { type: "faq", content: { heading: "Questions", items: [{ question: "Book now", answer: "Yes.", hidden: true }, { question: "Is it quiet?", answer: "Mostly." }] } },
  ]) };
  const t = makeUploadsEditor({ github: seedSite(hidden), config: { editMode: true } });
  assert.deepEqual(spots(placesOf(await same(t, "Book now", { page: "/alpha", pointer: HEADING }))), ["/alpha/blocks/2/content/heading"]);
});

const group = (t: UploadsEditor, targets: unknown, value: unknown, was = "Book now") => t.editor.editSaveGroup(owner, { targets, value, was });
const everyPlace = [
  { page: "/alpha", pointer: HEADING },
  { page: "/alpha", pointer: "/blocks/2/content/heading" },
  { page: "/beta", pointer: HEADING },
  { page: "/beta", pointer: "/blocks/2/content/items/0/question" },
];

test("a group save changes every place as one step of history, one row each, and one Undo takes them all back", async () => {
  const t = make();
  const done = await group(t, everyPlace, "Reserve a time");
  assert.equal(done.isError, undefined, done.text);
  const state = (await t.editor.editState(owner, "/alpha"))?.data as EditStateData;
  assert.equal(state.draft.count, 4);
  assert.equal(state.history.undo, "everywhere: Book now \u2192 Reserve a time");
  assert.equal(state.history.redo, null);
  assert.equal(state.draft.changes?.filter((row) => /Reserve a time/.test(row.text)).length, 4, "every place is its own row in the change list");
  const stored = await t.editor.editHistory(owner, "undo");
  assert.equal(stored.isError, undefined, stored.text);
  const after = (await t.editor.editState(owner, "/alpha"))?.data as EditStateData;
  assert.equal(after.draft.count, 0, "one Undo takes back all four");
  assert.equal((await t.editor.editHistory(owner, "redo")).isError, undefined);
  assert.equal(((await t.editor.editState(owner, "/alpha"))?.data as EditStateData).draft.count, 4);
});

test("a long step name is cut, and a group save leaves no 'last ask' behind", async () => {
  const t = make();
  assert.equal((await group(t, everyPlace, "A".repeat(60))).isError, undefined);
  const state = (await t.editor.editState(owner, "/alpha"))?.data as EditStateData;
  assert.match(state.history.undo ?? "", /^everywhere: Book now → A{23}…$/);
  assert.equal(state.draft.lastAsk, null);
});

test("a group save is all or none: a place that is not holding the words, a place that refuses, a duplicate or one place is refused and nothing is stored", async () => {
  const t = make();
  const none = async (result: { isError?: boolean; text: string }, why: string) => {
    assert.equal(result.isError, true, why);
    const state = (await t.editor.editState(owner, "/alpha"))?.data as EditStateData;
    assert.equal(state.draft.count, 0, why);
    assert.equal(state.history.undo, null, why);
  };
  await none(await group(t, [...everyPlace, { page: "/gamma", pointer: "/blocks/2/content/heading" }], "Reserve"), "a place that holds other words");
  await none(await group(t, [...everyPlace, { page: "/alpha", pointer: "/blocks/0/content/title" }], "Reserve"), "a place that holds other words (a headline)");
  await none(await group(t, everyPlace, "x".repeat(300)), "words too long for the places");
  await none(await group(t, [everyPlace[0], everyPlace[0]], "Reserve"), "the same place twice");
  await none(await group(t, [everyPlace[0]], "Reserve"), "one place is not a group");
  await none(await group(t, everyPlace, 5), "not text");
  await none(await group(t, "alpha", "Reserve"), "targets that are not a list");
  await none(await group(t, everyPlace, "Reserve", "  "), "no old words");
  await none(await group(t, [...everyPlace, { page: "settings:brand", pointer: "/colors/brand" }], "Reserve"), "the brand is not a place of words");
  await none(await group(t, Array.from({ length: 41 }, (_, i) => ({ page: "/alpha", pointer: `/blocks/${i}/content/heading` })), "Reserve"), "more than 40 places");
});

test("the business phone changes with the pages in one group", async () => {
  const t = make();
  const done = await group(t, [{ page: "/gamma", pointer: "/blocks/1/content/heading" }, { page: BUSINESS_KEY, pointer: "/phone" }], "555 0100", "555 0142");
  assert.equal(done.isError, undefined, done.text);
  const state = (await t.editor.editState(owner, "/gamma"))?.data as EditStateData;
  assert.equal(state.draft.count, 2);
  assert.equal(state.history.undo, "everywhere: 555 0142 → 555 0100");
});

async function post(r: OwnerRig, path: string, body: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await r.handle(new Request(`${RIG_SITE}${path}`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json", ...headers }, body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

test("the routes: same and a draft with targets are owner-only JSON posts from this site, and the answers carry the Undo words", async () => {
  const r = await makeOwnerRig({ ...Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => path.startsWith("src/content/pages/"))), ...files });
  const found = await post(r, "/owner/edit/same", { value: "Book now", page: "/alpha", pointer: HEADING });
  assert.equal(found.status, 200);
  assert.equal((found.body.places as unknown[]).length, 3);
  assert.equal(found.body.total, 3);
  assert.equal((await post(r, "/owner/edit/same", { value: "Book now", page: "/alpha", pointer: HEADING }, { origin: "https://evil.test" })).status, 403);
  assert.equal((await post(r, "/owner/edit/same", { value: "Book now", page: "/alpha", pointer: HEADING }, { "content-type": "text/plain" })).status, 415);
  assert.equal((await post(r, "/owner/edit/same", { value: "", page: "/alpha", pointer: HEADING })).status, 400);
  const unsigned = await r.handle(new Request(`${RIG_SITE}/owner/edit/same`, { method: "POST", headers: { origin: RIG_SITE, "content-type": "application/json" }, body: "{}" }));
  assert.ok(unsigned.status === 401 || unsigned.status === 403 || unsigned.status === 302, `unsigned: ${unsigned.status}`);

  const saved = await post(r, "/owner/edit/draft", { targets: everyPlace, value: "Reserve a time", was: "Book now" });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(saved.body.count, 4);
  assert.equal((saved.body.history as { undo: string }).undo, "everywhere: Book now \u2192 Reserve a time");
  const refused = await post(r, "/owner/edit/draft", { targets: [everyPlace[0], { page: "/gamma", pointer: "/blocks/2/content/heading" }], value: "Reserve", was: "Book now" });
  assert.equal(refused.status, 400);
  assert.equal((await post(r, "/owner/edit/draft", { page: "/gamma", pointer: HEADING, value: "One only" })).status, 200, "the single save is as before");
});
