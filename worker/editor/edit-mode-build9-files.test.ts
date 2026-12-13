// Edit mode, build 9 (F5): where each upload is used, for the Files screen. Pure matching first, then the state answer.
import assert from "node:assert/strict";
import { test } from "node:test";
import { uploadUsage } from "./edit-mode/upload-usage.ts";
import type { EditStateData } from "./edit-mode/drafts.ts";
import { seedSite } from "./test-support.ts";
import { JPEG, OWNER, makeUploadsEditor } from "./uploads-test-support.ts";

const photo = { id: "up000001", kind: "photo" as const };
const pdf = { id: "up000002", kind: "pdf" as const };
const live = [
  { path: "/", name: "Home", json: { blocks: [{ content: { image: { src: "/images/uploads/up000001.webp", alt: "Our shop front" } } }] } },
  { path: "/about", name: "About", json: { blocks: [{ content: { cta: { href: "/files/price-sheet-up000002.pdf" } } }, { content: { image: { src: "/images/uploads/up000001.webp", alt: "Shop again" } } }] } },
  { path: "/contact", name: "Contact", json: { blocks: [{ content: { title: "Hello" } }] } },
];

test("a photo is used on every page that shows it, with the description written beside it", () => {
  const use = uploadUsage([photo], live, [], []).get(photo.id);
  assert.deepEqual(use?.usedOn, ["Home", "About"]);
  assert.equal(use?.description, "Our shop front");
});

test("a PDF is matched on its served path; a file nothing shows is not used yet", () => {
  assert.deepEqual(uploadUsage([pdf], live, [], []).get(pdf.id)?.usedOn, ["About"]);
  assert.deepEqual(uploadUsage([{ id: "up000009", kind: "photo" }], live, [], []).get("up000009"), { usedOn: [], description: null });
});

test("an unpublished edit adds a page, and replacing the photo takes the live page off the list", () => {
  const edits = [
    { page: "/contact", value: { src: "upload:up000001", alt: "A new look" }, before: null },
    { page: "/", value: { src: "upload:up000003", alt: "Other" }, before: { src: "/images/uploads/up000001.webp", alt: "Our shop front" } },
  ];
  const use = uploadUsage([photo], live, edits, [{ path: "/new-page", name: "New page" }]).get(photo.id);
  assert.deepEqual(use?.usedOn, ["About", "Contact"]);
  assert.equal(use?.description, "A new look");
});

test("a new page's own edits count", () => {
  const edits = [{ page: "/holiday", value: { src: "upload:up000001", alt: "Lights" }, before: null }];
  assert.deepEqual(uploadUsage([photo], live, edits, [{ path: "/holiday", name: "Holiday" }]).get(photo.id)?.usedOn, ["Home", "About", "Holiday"]);
});

test("the state answer lists each upload with the pages that show it (an unused upload says so)", async () => {
  const t = makeUploadsEditor({ github: seedSite({}) });
  const added = await t.editor.addUpload(JPEG, "shop.jpg");
  assert.equal(added.isError, undefined, added.text);
  const result = await t.editor.editState({ email: OWNER }, "/");
  const data = result.data as EditStateData;
  assert.deepEqual(data.uploads?.map((u) => u.usedOn), [[]]);
});

test("a section the draft removes no longer counts; a section or list item it adds does", () => {
  const pages = [{ path: "/about", name: "About", json: live[1].json, skip: [1] }];
  assert.deepEqual(uploadUsage([photo], pages, [], []).get(photo.id)?.usedOn, []);
  const added = [{ path: "/about", name: "About", json: { blocks: [] }, extra: [{ image: { src: "upload:up000001", alt: "Shelf" } }] }];
  const use = uploadUsage([photo], added, [], []).get(photo.id);
  assert.deepEqual(use?.usedOn, ["About"]);
  assert.equal(use?.description, "Shelf");
});

test("a live collection item's photo counts, and so does a new page's own section", () => {
  const docs = [{ path: "item:team/sam", name: "Sam", json: { image: { src: "/images/uploads/up000001.webp", alt: "Sam at work" } } }];
  assert.deepEqual(uploadUsage([photo], [], [], [], docs).get(photo.id)?.usedOn, ["Sam"]);
  const swapped = [{ page: "item:team/sam", value: { src: "upload:up000003", alt: "New" }, before: { src: "/images/uploads/up000001.webp", alt: "Sam at work" } }];
  assert.deepEqual(uploadUsage([photo], [], swapped, [], docs).get(photo.id)?.usedOn, []);
  const fresh = [{ path: "/new", name: "New page", extra: [{ image: { src: "upload:up000001", alt: "x" } }] }];
  assert.deepEqual(uploadUsage([photo], [], [], fresh).get(photo.id)?.usedOn, ["New page"]);
});
