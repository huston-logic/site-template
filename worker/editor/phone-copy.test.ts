// A photo an owner puts where a section asks for a phone copy (`phoneCopy`) is published with <id>-small.webp beside it; any other
// photo is published as before. The template has no such section, so the tests add two (uploads-test-support.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import { validateRegistry } from "../../src/blocks/validate.ts";
import { DEFAULT_UPLOADS } from "../config.ts";
import { smallKey } from "../uploads/store.ts";
import { ADD_MORE, newFiles, NEW_FILES_PER_PUBLISH } from "./edit-mode/files-cap.ts";
import type { LayoutInput, LayoutSaveData } from "./edit-mode/drafts.ts";
import { isCommittablePath } from "./site-reader.ts";
import { registry, seedSite } from "./test-support.ts";
import { asksForPhoneCopies, phonePhotosOn } from "./uploads.ts";
import { aiApp, JPEG, makeUploadsEditor, OWNER, phoneSections, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const sections = [...registry, ...phoneSections];
const TWICE = "A photo at the top of a page takes two places, because a smaller copy is made for phones.";
const FULL = `One publish can carry 12 new photos and files. ${TWICE}`;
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
/** Reviews and publishes the draft; the photos its pull request holds. It adds no more than the count said (`sweeps`: but for the copies of photos that were there already), and never more than 12. */
async function publish(t: UploadsEditor, sweeps = false): Promise<string[]> {
  const counted = await held(t);
  const review = await t.editor.editReview(owner);
  saved(review);
  const { proposal } = review.data as { proposal: string };
  saved(await t.editor.publish(proposal, "Yes", owner));
  await t.editor.editPublished(owner, proposal, t.github.pulls.length);
  const files = uploadsOn(t, branchOf(proposal));
  const before = uploadsOn(t, "main");
  const added = files.filter((name) => !before.includes(name)).length;
  assert.ok(counted !== undefined && added <= NEW_FILES_PER_PUBLISH && (counted >= added || sweeps), `counted ${counted}, added ${added}`);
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

/** The last change merges and its build is up; the owner comes back to an empty draft. */
async function goesLive(t: UploadsEditor): Promise<void> {
  t.github.merge(t.github.pulls.length);
  t.assets.commit = t.github.pulls.at(-1)!.mergeCommitSha;
  saved(await t.editor.editState(owner, "/help", []));
}
/** A photo the owner published in the gallery, which asks for no copy: only <id>.webp is on the site. */
async function published(t: UploadsEditor, pointer = "/blocks/3/content/photos/0/image"): Promise<string> {
  const [id] = await upload(t);
  await choose(t, pointer, id);
  await publish(t);
  await goesLive(t);
  return id;
}
const live = (id: string) => ({ src: `/images/uploads/${id}.webp`, alt: ALT });

test("a photo already on the site that the AI app puts in an opening by its address gets its copy, once", async () => {
  const t = make();
  const ai = aiApp(t);
  const id = await published(t);
  assert.deepEqual(uploadsOn(t, "main"), [id]);
  const change = async (value: unknown, pointer = "/blocks/1/content/photo") => {
    const proposed = await ai("propose_change", { summary: "The gallery's photo at the top", operations: [{ op: "set", page: "/help", pointer, value }] });
    assert.equal(proposed.isError, false, proposed.text);
    const result = await ai("publish_change", { proposal_id: String(proposed.data.proposal_id), owner_confirmation: "Yes" });
    assert.equal(result.isError, false, result.text);
    const branch = t.github.pulls.at(-1)!.headRef;
    const commit = await t.github.branchHead(branch);
    t.github.merge(t.github.pulls.length);
    return { branch, commit };
  };
  await change(live(id));
  assert.deepEqual(uploadsOn(t, "main"), [id, `${id}-small`]);
  assert.deepEqual(t.github.bytesOn("main", `public/images/uploads/${id}-small.webp`), await t.store.small(id));
  // It is there now, so the next change to that page brings no file at all.
  const read = t.store.small;
  let reads = 0;
  t.store.small = async (which) => ((reads += 1), read(which));
  await change("Welcome back", "/blocks/1/content/title");
  assert.equal(reads, 0);
});

test("the copy of a photo that was there already never costs the owner a change: it goes only where there is room", async () => {
  const t = make([opening(own, own), slides, gallery, opening(own)]);
  const old = await published(t, "/blocks/1/content/inset");
  // The old photo is moved to the last section's opening on main, by hand and without its copy.
  const page = JSON.parse(t.github.filesOn("main")["src/content/pages/help.json"]) as { blocks: { content: Record<string, unknown> }[] };
  page.blocks[4].content.photo = live(old);
  t.github.commitToMain({ "src/content/pages/help.json": JSON.stringify(page) });
  const ids = await upload(t, 6);
  saved(await t.editor.layoutSave(owner, { page: "/help", action: "add-item", block: 2, list: "/slides", items: ids.map((id) => ({ image: picture(id) })) }));
  assert.equal(await held(t), 12);
  saved(await t.editor.editSave(owner, { page: "/help", pointer: "/blocks/4/content/title", value: "Good morning" }));
  const files = await publish(t);
  assert.equal(files.length, 13, "the old photo and the twelve");
  assert.equal(files.includes(`${old}-small`), false);
  await goesLive(t);
  // With room, the next change to that page brings it.
  saved(await t.editor.editSave(owner, { page: "/help", pointer: "/blocks/4/content/title", value: "Good evening" }));
  assert.equal((await publish(t, true)).includes(`${old}-small`), true);
});

test("a copy the storage cannot read just now stops nothing: the photo goes without it, in a preview and a publish", async () => {
  const t = make();
  const ai = aiApp(t);
  const onSite = await published(t);
  const [id] = await upload(t);
  const get = t.r2.bucket.get.bind(t.r2.bucket);
  (t.r2.bucket as unknown as { get: unknown }).get = async (key: string) => {
    if (key.endsWith("/small")) throw new Error("R2 is having a moment");
    return get(key);
  };
  const proposed = await ai("propose_change", { summary: "Two opening photos", operations: [{ op: "set", page: "/help", pointer: "/blocks/1/content/photo", value: picture(id) }, { op: "insert_block", page: "/help", at: 5, block: opening(live(onSite)) }] });
  const proposal = String(proposed.data.proposal_id);
  assert.equal((await ai("preview_change", { proposal_id: proposal })).isError, false);
  assert.equal((await ai("publish_change", { proposal_id: proposal, owner_confirmation: "Yes" })).isError, false);
  assert.deepEqual(uploadsOn(t, branchOf(proposal)), [onSite, id].sort());
});

test("a photo already on the page keeps no count of its own, until the draft places the same upload anew", async () => {
  const old = live("up000001");
  const t = make([], { github: seedSite({ "src/content/pages/help.json": help([opening(old), slides, gallery]), "public/images/uploads/up000001.webp": "old" }) });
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
  assert.deepEqual([(await slidesOf())?.filesEach, (await slidesOf())?.filesWhy], [2, TWICE]);
  assert.equal("filesEach" in ((await t.editor.editState(owner, "/help", [])).data?.lists?.find((list) => list.pointer === "/photos") ?? {}), false);
  const add = (input: Partial<LayoutInput>) => t.editor.layoutSave(owner, { page: "/help", action: "add-item", block: 2, list: "/slides", ...input });
  const batch = await add({ items: ids.slice(0, 7).map((id) => ({ image: picture(id) })) });
  saved(batch);
  const { added, left, why, files } = batch.data as LayoutSaveData;
  assert.deepEqual({ added, left, why, files }, { added: 6, left: 1, why: "files", files: { held: 12, max: NEW_FILES_PER_PUBLISH, why: TWICE } });
  const over = await add({ content: { image: picture(ids[7]) } });
  assert.deepEqual((over.data as unknown as { problems: string[] }).problems, [`${FULL} Publish what you have, then add this one.`]);
  // The same words for one more photo anywhere, and for several: the draft's photos are what fills it.
  const inGallery = await t.editor.editSave(owner, { page: "/help", pointer: "/blocks/3/content/photos/0/image", value: picture(ids[7]) });
  assert.deepEqual((inGallery.data as { problems: string[] }).problems, [`${FULL} Publish what you have, then add this one.`]);
  const many = await t.editor.layoutSave(owner, { page: "/help", action: "add-item", block: 3, list: "/photos", items: [{ image: picture(ids[7]) }] });
  assert.deepEqual((many.data as unknown as { problems: string[] }).problems, [`${FULL} ${ADD_MORE}`]);
  assert.equal((await publish(t)).length, 12);
});

/** The refusals of a result, or none. */
const problems = (result: { data: unknown }): string[] => (result.data as { problems?: string[] } | null)?.problems ?? [];

test("dropping an ask is never refused for room: photos that count once count once", async () => {
  const t = make([gallery, { ...gallery, content: { ...gallery.content, heading: "Around the town", photos: Array.from({ length: 8 }, (_, n) => ({ image: { ...own, alt: `The town square, view ${n + 1}` } })) } }]);
  const ids = await upload(t, 7);
  await choose(t, "/blocks/1/content/photos/0/image", ids[0]);
  saved(await t.editor.layoutSave(owner, { page: "/help", action: "remove", block: "1" }, { fromAsk: true }));
  for (let at = 0; at < 6; at++) await choose(t, `/blocks/2/content/photos/${at}/image`, ids[at + 1]);
  saved(await t.editor.editDropAsk(owner));
  assert.equal(await held(t), 7);
  assert.equal((await publish(t)).length, 7);
});

test("taking a change away is never refused for room, even when what it covered comes back over it: Publish says what to do, and it works", async () => {
  // The two ways to take the same removal away: dropping the ask, and taking the section back.
  for (const way of ["drop", "restore"] as const) {
    const t = make();
    const ids = await upload(t, 7);
    await choose(t, "/blocks/1/content/photo", ids[0]);
    saved(await t.editor.layoutSave(owner, { page: "/help", action: "remove", block: "1" }, { fromAsk: true }));
    saved(await t.editor.layoutSave(owner, { page: "/help", action: "add-item", block: 2, list: "/slides", items: ids.slice(1).map((id) => ({ image: picture(id) })) }));
    assert.equal(await held(t), 12);
    saved(way === "drop" ? await t.editor.editDropAsk(owner) : await t.editor.layoutSave(owner, { page: "/help", action: "restore", block: "1" }));
    assert.equal(await held(t), 14, way);
    const over = await t.editor.editReview(owner);
    assert.deepEqual(problems(over), [`${FULL} Open Your changes, tap Take back on a few, tap Publish, then make those again.`]);
    // Nothing more goes in, words still do, and taking one photo back is enough.
    assert.deepEqual(problems(await t.editor.editSave(owner, { page: "/help", pointer: "/blocks/3/content/photos/0/image", value: picture((await upload(t))[0]) })), [`${FULL} Your changes hold more than that now. Open Your changes and tap Take back on a few first.`]);
    saved(await t.editor.editSave(owner, { page: "/help", pointer: "/blocks/0/content/title", value: "Questions" }));
    saved(await t.editor.editRevert(owner, { page: "/help", pointer: "/blocks/1/content/photo" }));
    assert.equal((await publish(t)).length, 12);
  }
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
  // A client site may ask for phone copies in sections of its own, so the site that asks for none is the registry without those.
  assert.deepEqual(count([inGallery, inOpening], null, registry.filter((def) => !asksForPhoneCopies([def]))), ["aaaaaaaa", "bbbbbbbb"]);
  // Only a section's own field counts, wherever it stands on the page: here the opening moved after the photo was set.
  assert.deepEqual(count([inOpening, { op: "move_block", page: "/help", from: 2, to: 4 }], site, sections), ["bbbbbbbb", "bbbbbbbb-small"]);
  assert.deepEqual([...phonePhotosOn(pages, ["/help", "/gone"], sections)], [own.src]);
});
