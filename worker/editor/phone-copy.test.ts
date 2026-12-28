// A photo an owner puts where a section asks for a phone copy (`phoneCopy`) is published with <id>-small.webp beside it; any other
// photo is published as before. The template has no such section, so the tests add two (uploads-test-support.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import { validateRegistry } from "../../src/blocks/validate.ts";
import { DEFAULT_UPLOADS } from "../config.ts";
import { smallKey } from "../uploads/store.ts";
import { FILES_FULL, newFiles, NEW_FILES_PER_PUBLISH } from "./edit-mode/files-cap.ts";
import type { LayoutInput, LayoutSaveData } from "./edit-mode/drafts.ts";
import { isCommittablePath } from "./site-reader.ts";
import { registry, seedSite } from "./test-support.ts";
import { phonePhotosOn } from "./uploads.ts";
import { aiApp, JPEG, makeUploadsEditor, OWNER, phoneSections, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const sections = [...registry, ...phoneSections];
const ALT = "The shop front in the morning";
const own = { src: "/images/team.png", alt: "The whole team outside the shop" };
const opening = (photo: unknown = own, inset?: unknown) => ({ type: "test-opening", content: { title: "Welcome", photo, ...(inset ? { inset } : {}) } });
const slides = { type: "test-slides", content: { slides: [{ image: own }] } };
const gallery = { type: "gallery", content: { heading: "Around the shop", photos: [{ image: own }, { image: { ...own, alt: "The team inside the shop" } }] } };
const help = (blocks: unknown[]) => JSON.stringify({ path: "/help", title: "Help", description: "Answers to the questions people ask the most, and what happens after you get in touch.", status: "live", blocks: [{ type: "hero", content: { title: "Help" } }, ...blocks] });
const make = (blocks: unknown[] = [opening(own, own), slides, gallery], options: Parameters<typeof makeUploadsEditor>[0] = {}): UploadsEditor =>
  makeUploadsEditor({ github: seedSite({ "src/content/pages/help.json": help(blocks) }), config: { workersSubdomain: "acct", uploads: { ...DEFAULT_UPLOADS, enabled: true } }, sections: phoneSections, ...options });

async function upload(t: UploadsEditor, count = 1): Promise<string[]> {
  const ids: string[] = [];
  for (let n = 0; n < count; n++) {
    const added = await t.store.add(JPEG, `photo-${n}.jpg`);
    assert.ok(added.ok);
    ids.push(added.upload.id);
  }
  return ids;
}
const picture = (id: string) => ({ src: `upload:${id}`, alt: ALT });
const saved = (result: { isError?: boolean; text: string; data: unknown }): void => assert.ok(!result.isError, `${result.text} ${JSON.stringify(result.data)}`);
const choose = async (t: UploadsEditor, pointer: string, id: string) => saved(await t.editor.editSave(owner, { page: "/help", pointer, value: picture(id) }));
const held = async (t: UploadsEditor) => (await t.editor.editState(owner, "/help", [])).data?.files.held;
/** The photos of a branch, as "<id>" and "<id>-small". */
const uploadsOn = (t: UploadsEditor, branch: string): string[] =>
  Object.keys(t.github.filesOn(branch)).flatMap((path) => /^public\/images\/uploads\/(.+)\.webp$/.exec(path)?.[1] ?? []).sort();
const branchOf = (proposal: string) => `change/owner-${proposal}`;
/** Reviews and publishes the draft; the photos its pull request holds, which are never more than the count said. */
async function publish(t: UploadsEditor): Promise<string[]> {
  const counted = await held(t);
  const review = await t.editor.editReview(owner);
  saved(review);
  const { proposal } = review.data as { proposal: string };
  saved(await t.editor.publish(proposal, "Yes", owner));
  const files = uploadsOn(t, branchOf(proposal));
  assert.ok(counted !== undefined && counted >= files.length, `counted ${counted}, committed ${files.length}`);
  return files;
}

test("the two sections pass the registry's own check", () => assert.deepEqual(validateRegistry(phoneSections), []));

test("the editor may commit a phone copy beside an upload, and nothing else like it", () => {
  assert.equal(isCommittablePath("public/images/uploads/ab12cd34-small.webp"), true);
  for (const path of ["public/images/uploads/ab12cd3-small.webp", "public/images/uploads/ab12cd34-small.jpg", "public/images/uploads/ab12cd34-card-small.webp", "public/images/team-small.webp"]) assert.equal(isCommittablePath(path), false, path);
});

test("of two photos in one section, only the one in the field that asks gets its copy", async () => {
  const t = make();
  const [big, inset] = await upload(t, 2);
  await choose(t, "/blocks/1/content/photo", big);
  await choose(t, "/blocks/1/content/inset", inset);
  assert.equal(await held(t), 3);
  assert.deepEqual(await publish(t), [big, `${big}-small`, inset]);
  assert.deepEqual(t.github.bytesOn(t.github.pulls[0].headRef, `public/images/uploads/${big}-small.webp`), await t.store.small(big), "the copy the inbox holds");
});

test("a photo in a section that does not ask is published as before", async () => {
  const t = make();
  const [id] = await upload(t);
  await choose(t, "/blocks/3/content/photos/0/image", id);
  assert.equal(await held(t), 1);
  assert.deepEqual(await publish(t), [id]);
});

test("a new item of a list whose photos ask", async () => {
  const t = make();
  const [id] = await upload(t);
  saved(await t.editor.layoutSave(owner, { page: "/help", action: "add-item", block: 2, list: "/slides", content: { image: picture(id) } }));
  assert.equal(await held(t), 2);
  assert.deepEqual(await publish(t), [id, `${id}-small`]);
});

test("a new section, a new page and a preview, from the owner's AI app", async () => {
  const t = make();
  const ai = aiApp(t);
  const [first, second] = await upload(t, 2);
  const newPage = { path: "/visit", title: "Visit us", description: "Where the shop is and when it is open, with a photo of the front.", status: "live", blocks: [{ type: "hero", content: { title: "Visit" } }, opening(picture(second))] };
  const proposed = await ai("propose_change", { summary: "Two opening photos", operations: [{ op: "insert_block", page: "/help", at: 2, block: opening(picture(first)) }, { op: "add_page", page: newPage }] });
  assert.equal(proposed.isError, false, proposed.text);
  const id = String(proposed.data.proposal_id);
  assert.equal((await ai("preview_change", { proposal_id: id })).isError, false);
  const all = [first, `${first}-small`, second, `${second}-small`];
  assert.deepEqual(uploadsOn(t, branchOf(id)), all, "the preview");
  assert.equal((await ai("publish_change", { proposal_id: id, owner_confirmation: "Yes" })).isError, false);
  assert.deepEqual(uploadsOn(t, t.github.pulls[0].headRef), all, "the publish");
});

test("a photo uploaded before there were phone copies is published without one, with no refusal", async () => {
  const t = make();
  const [id] = await upload(t);
  t.r2.objects.delete(smallKey(id));
  await choose(t, "/blocks/1/content/photo", id);
  assert.deepEqual(await publish(t), [id]);
});

test("a photo already on the page keeps no count of its own, until the draft places the same upload anew", async () => {
  const live = { src: "/images/uploads/up000001.webp", alt: ALT };
  const t = make([opening(live), slides, gallery], { github: seedSite({ "src/content/pages/help.json": help([opening(live), slides, gallery]), "public/images/uploads/up000001.webp": "old" }) });
  const [id, other] = await upload(t, 2);
  assert.equal(id, "up000001");
  await choose(t, "/blocks/3/content/photos/1/image", other);
  assert.equal(await held(t), 1);
  await choose(t, "/blocks/3/content/photos/0/image", id);
  assert.equal(await held(t), 3, "the opening photo is that upload too");
  assert.deepEqual(await publish(t), [id, `${id}-small`, other]);
});

test("a photo with its copy is two of the 12 files: six slides fill a publish, and a batch is cut to them", async () => {
  const t = make();
  const ids = await upload(t, 8);
  const slidesOf = async () => (await t.editor.editState(owner, "/help", [])).data?.lists?.find((list) => list.pointer === "/slides");
  assert.equal((await slidesOf())?.filesEach, 2);
  assert.equal("filesEach" in ((await t.editor.editState(owner, "/help", [])).data?.lists?.find((list) => list.pointer === "/photos") ?? {}), false);
  const add = (input: Partial<LayoutInput>) => t.editor.layoutSave(owner, { page: "/help", action: "add-item", block: 2, list: "/slides", ...input });
  const batch = await add({ items: ids.slice(0, 7).map((id) => ({ image: picture(id) })) });
  saved(batch);
  const { added, left, why, files } = batch.data as LayoutSaveData;
  assert.deepEqual({ added, left, why, files }, { added: 6, left: 1, why: "files", files: { held: 12, max: NEW_FILES_PER_PUBLISH } });
  const over = await add({ content: { image: picture(ids[7]) } });
  assert.deepEqual((over.data as unknown as { problems: string[] }).problems, [FILES_FULL]);
  assert.equal((await publish(t)).length, 12);
});

test("the count: exact where the site is known, two for every photo where it is not, and nothing more on a site that asks for none", () => {
  const pages = new Map<string, unknown>([["/help", JSON.parse(help([opening(), slides, gallery]))]]);
  const site = { pages, items: new Map(), settings: new Map() };
  const set = (pointer: string, id: string) => ({ op: "set", page: "/help", pointer, value: picture(id) });
  const inGallery = set("/blocks/3/content/photos/0/image", "aaaaaaaa");
  const inOpening = set("/blocks/1/content/photo", "bbbbbbbb");
  const count = (operations: unknown[], ...[at, known]: [typeof site | null, typeof sections]) => [...newFiles(operations, at, known)].sort();
  assert.deepEqual(count([inGallery, inOpening], site, sections), ["aaaaaaaa", "bbbbbbbb", "bbbbbbbb-small"]);
  assert.deepEqual(count([inGallery], null, sections), ["aaaaaaaa", "aaaaaaaa-small"]);
  assert.deepEqual(count([inGallery, { op: "set", page: "/gone", pointer: "/title", value: "x" }], site, sections), ["aaaaaaaa", "aaaaaaaa-small"], "operations that do not apply");
  assert.deepEqual(count([inGallery, inOpening], null, [...registry]), ["aaaaaaaa", "bbbbbbbb"]);
  // Only a section's own field counts, wherever it stands on the page: here the opening moved after the photo was set.
  assert.deepEqual(count([inOpening, { op: "move_block", page: "/help", from: 2, to: 4 }], site, sections), ["bbbbbbbb", "bbbbbbbb-small"]);
  assert.deepEqual([...phonePhotosOn(pages, ["/help", "/gone"], sections)], [own.src]);
});
