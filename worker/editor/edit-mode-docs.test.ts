// Edit mode's documents (design E15): a post's title, a team photo, the business details, and an emptied optional line, through the draft path.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditSaveData, EditStateData } from "./edit-mode/drafts.ts";
import { blogFiles, seedSite } from "./test-support.ts";
import { makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const POST = "item:posts/example";
const TEAM = "item:team/example";
const BUSINESS = "settings:business";
const business = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({ name: "Acme Pottery", phone: "555 0142", email: "hello@example.com", address: ["1 Main Street", "Springfield"], hours: null, hoursNote: "Closed on holidays.", social: [], listings: [], staffedLocation: false, ...extra }, null, 2) + "\n";

const site = (files: Record<string, string> = {}): UploadsEditor => makeUploadsEditor({ github: seedSite({ ...blogFiles(), "src/content/business.json": business(), ...files }) });
const save = (t: UploadsEditor, target: string, pointer: string, value: unknown) => t.editor.editSave(owner, { page: target, pointer, value });
const state = async (t: UploadsEditor, path: string, docs: string[] = []): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, path, docs);
  assert.ok(result.data, result.text);
  return result.data;
};
const problems = (result: { data: unknown }): string[] => (result.data as { problems: string[] }).problems;
const filesOnMain = (t: UploadsEditor) => t.github.filesOn("main");

test("state lists a document's editable fields only when asked (the announcement always), only live ones, and leaves out the rest", async () => {
  const t = site();
  assert.deepEqual((await state(t, "/")).docs?.map((d) => d.key), ["settings:notice"]);
  const s = await state(t, "/blog/example", [POST, TEAM, BUSINESS, "item:posts/nope", "item:videos/missing", "settings:brand", "nonsense"]);
  assert.deepEqual(s.docs?.map((d) => d.key), [POST, TEAM, BUSINESS, "settings:notice"]);
  const post = s.docs?.find((d) => d.key === POST);
  assert.deepEqual(post?.fields.map((f) => f.pointer), ["/title", "/description"], "the example post holds no photo");
  assert.equal(post?.fields.find((f) => f.pointer === "/title")?.value, "[[Post title]]");
  assert.deepEqual(s.docs?.find((d) => d.key === TEAM)?.fields.map((f) => f.pointer), ["/name", "/role", "/bio", "/photo"]);
  assert.deepEqual(s.docs?.find((d) => d.key === BUSINESS)?.fields.map((f) => f.pointer), ["/name", "/phone", "/email", "/address/0", "/address/1", "/hoursNote"]);
  assert.equal(s.page, null, "a post has no page file");
  assert.equal((await t.editor.editState(owner, null, [POST])).data?.docs, undefined, "a status answer reads no documents");
});

test("a draft post is not offered and cannot be saved", async () => {
  const t = site();
  const draft = JSON.stringify({ status: "draft", title: "Not out yet", description: "Soon.", date: "2026-03-01", body: [{ type: "paragraph", text: ["Words."] }] }) + "\n";
  const u = site({ "src/content/collections/posts/later.json": draft });
  assert.deepEqual((await state(u, "/blog/later", ["item:posts/later"])).docs, []);
  const refused = await save(u, "item:posts/later", "/title", "Hello");
  assert.equal(refused.isError, true);
  assert.equal((await state(t, "/")).draft.count, 0);
});

test("a post's title is saved with the document's own pointer, reviewed and named in the summary", async () => {
  const t = site();
  const saved = await save(t, POST, "/title", "A better title");
  assert.equal(saved.isError, undefined, saved.text);
  assert.equal((saved.data as EditSaveData).count, 1);
  const s = await state(t, "/blog/example", [POST]);
  assert.deepEqual(s.draft.edits, [{ page: POST, pointer: "/title", value: "A better title", before: "[[Post title]]", label: "Title" }]);
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, undefined, review.text);
  const data = review.data as { changeList: string; summary: string };
  assert.equal(data.summary, "Edit mode: 1 change on 1 other detail");
  assert.match(data.changeList, /A better title/);
});

test("the summary counts pages and other details together", async () => {
  const t = site();
  await save(t, "/", "/blocks/0/content/title", "A new headline");
  await save(t, BUSINESS, "/phone", "555 0199");
  await save(t, POST, "/description", "A new summary.");
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, undefined, review.text);
  assert.equal((review.data as { summary: string }).summary, "Edit mode: 3 changes on the home page and 2 other details");
});

test("the business phone: saved, painted from the draft, and the validator's own rule judges it", async () => {
  const t = site();
  assert.equal((await save(t, BUSINESS, "/phone", "555 0199")).isError, undefined);
  const edit = (await state(t, "/", [BUSINESS])).draft.edits[0];
  assert.deepEqual(edit, { page: BUSINESS, pointer: "/phone", value: "555 0199", before: "555 0142", label: "Phone number" });
  const bad = await save(t, BUSINESS, "/phone", "call me maybe");
  assert.equal(bad.isError, true);
  assert.equal(bad.text, "That doesn't look like a phone number. Use numbers, like 555 0142.");
  assert.equal((await state(t, "/")).draft.count, 1, "the refusal left the draft alone");
  const back = await save(t, BUSINESS, "/phone", "555 0142");
  assert.equal((back.data as EditSaveData).count, 0, "the original text drops the edit");
});

test("a team photo keeps its picture and takes a new description; only the document's own photo can change", async () => {
  const t = site();
  const docs = (await state(t, "/", [TEAM])).docs ?? [];
  const current = docs[0].fields.find((f) => f.pointer === "/photo")?.value as { src: string; alt: string };
  const saved = await save(t, TEAM, "/photo", { src: current.src, alt: "Sam at the wheel" });
  assert.equal(saved.isError, undefined, saved.text);
  const edit = (await state(t, "/", [TEAM])).draft.edits[0];
  assert.deepEqual(edit.value, { src: current.src, alt: "Sam at the wheel" });
  assert.deepEqual(edit.before, current);
  assert.equal((await save(t, TEAM, "/photo", { src: "/images/other.png", alt: "x" })).isError, true, "a photo that is not an upload is refused");
  assert.equal((await save(t, TEAM, "/order", 5)).isError, true, "the order is not editable here");
  assert.equal((await save(t, TEAM, "/status", "archived")).isError, true, "the status is not editable here");
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, undefined, review.text);
  assert.match((review.data as { changeList: string }).changeList, /Sam at the wheel/);
});

test("an emptied optional line is saved as empty, becomes a null set, and removes the key when published", async () => {
  const t = site();
  const saved = await save(t, BUSINESS, "/hoursNote", "   ");
  assert.equal(saved.isError, undefined, saved.text);
  const edit = (await state(t, "/", [BUSINESS])).draft.edits[0];
  assert.deepEqual(edit, { page: BUSINESS, pointer: "/hoursNote", value: "", before: "Closed on holidays.", label: "Hours note" });
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, undefined, review.text);
  const data = review.data as { proposal: string; changeList: string };
  assert.match(data.changeList, /Hours note/);
  const published = await t.editor.publish(data.proposal, "Yes.", owner);
  assert.equal(published.isError, undefined, published.text);
  const after = JSON.parse(filesOnMain(t)["src/content/business.json"] ?? "{}");
  assert.equal("hoursNote" in after, true, "main is unchanged until the change merges");
  t.github.merge(1);
  const merged = JSON.parse(filesOnMain(t)["src/content/business.json"] ?? "{}");
  assert.equal("hoursNote" in merged, false, "the key is gone");
  assert.equal(merged.phone, "555 0142");
});

test("an optional line on a page block can be emptied the same way", async () => {
  const t = site();
  const home = (await state(t, "/")).page;
  const intro = home?.blocks.flatMap((b) => b.fields.map((f) => ({ ...f, index: b.index }))).find((f) => f.pointer === "/intro" && !f.required);
  assert.ok(intro, "the home page's hero has an optional intro in the seed");
  const saved = await save(t, "/", `/blocks/${intro.index}/content/intro`, "");
  assert.equal(saved.isError, undefined, saved.text);
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, undefined, review.text);
  assert.match((review.data as { changeList: string }).changeList, /intro/i);
});

test("a required line refuses empty text, on a document and on a page", async () => {
  const t = site();
  for (const [target, pointer] of [[BUSINESS, "/phone"], [BUSINESS, "/address/0"], [POST, "/title"], [POST, "/description"], ["/", "/blocks/0/content/title"]] as const) {
    const result = await save(t, target, pointer, "  ");
    assert.equal(result.isError, true, `${target} ${pointer}`);
    assert.deepEqual(problems(result), ["This line can't be empty."]);
  }
  assert.equal((await state(t, "/")).draft.count, 0);
});

test("a document edit that moved since it was made names the field and says to discard", async () => {
  const t = site();
  await save(t, BUSINESS, "/phone", "555 0199");
  const chat = await t.editor.propose({ summary: "Change the phone", operations: [{ op: "set", settings: "business", pointer: "/phone", value: "555 0100" }] }, owner);
  assert.equal(chat.isError, undefined, chat.text);
  await t.editor.publish(String((chat.data as { proposal_id: string }).proposal_id), "Yes.", owner);
  t.github.merge(1);
  const next = await save(t, POST, "/title", "Another change");
  assert.equal(next.isError, true);
  assert.match(next.text, /"Phone number" on your business details has changed/);
  assert.match(next.text, /Discard/);
  assert.equal((await t.editor.editReview(owner)).isError, true);
});

test("the 5 page cap counts pages only; the editor's own cap of 10 items still holds", async () => {
  const t = site();
  const pages = ["/", "/contact", "/services", "/careers", "/hours"];
  for (const path of pages) assert.equal((await save(t, path, "/blocks/0/content/title", `Title for ${path}`)).isError, undefined, path);
  assert.equal((await save(t, BUSINESS, "/phone", "555 0199")).isError, undefined, "a document is not a page");
  assert.equal((await save(t, POST, "/title", "A post title")).isError, undefined);
  assert.equal((await save(t, "/about", "/blocks/0/content/title", "A sixth page")).isError, true);
});

test("revert and discard work on document edits", async () => {
  const t = site();
  await save(t, BUSINESS, "/phone", "555 0199");
  await save(t, POST, "/title", "A better title");
  const reverted = await t.editor.editRevert(owner, { page: BUSINESS, pointer: "/phone" });
  assert.equal((reverted.data as EditSaveData).count, 1);
  assert.deepEqual((await state(t, "/")).draft.edits.map((e) => e.page), [POST]);
  await t.editor.editDiscard(owner);
  assert.equal((await state(t, "/")).draft.count, 0);
  assert.equal(t.kv.keysExceptBlobs().length, 0);
});

test("a target that is neither a page nor a document is refused", async () => {
  const t = site();
  for (const target of ["item:posts/Not A Slug", "settings:brand", "item:nope/example", "blog", "", 5]) {
    const result = await save(t, target as string, "/title", "x");
    assert.equal(result.isError, true, String(target));
  }
});

test("a post's photo (when it has one) can take a new description", async () => {
  const image = { src: "/images/examples/vase-and-pears.jpg", alt: "A pale blue vase beside a blue pear" };
  const files = blogFiles();
  const post = JSON.parse(files["src/content/collections/posts/example.json"]);
  const t = site({ "src/content/collections/posts/example.json": JSON.stringify({ ...post, image }, null, 2) + "\n", "public/images/examples/vase-and-pears.jpg": "image-bytes" });
  const docs = (await state(t, "/blog/example", [POST])).docs ?? [];
  assert.deepEqual(docs[0].fields.map((f) => f.pointer), ["/title", "/description", "/image"]);
  const saved = await save(t, POST, "/image", { src: image.src, alt: "A vase and two pears on a table" });
  assert.equal(saved.isError, undefined, saved.text);
  assert.deepEqual((await state(t, "/blog/example", [POST])).draft.edits[0].value, { src: image.src, alt: "A vase and two pears on a table" });
});

test("an edit to a post archived after it was saved is refused at review and never published", async () => {
  const t = site();
  assert.equal((await save(t, POST, "/title", "A better title")).isError, undefined);
  const chat = await t.editor.propose({ summary: "Archive the post", operations: [{ op: "set_item_status", item: "posts/example", status: "archived" }] }, owner);
  assert.equal(chat.isError, undefined, chat.text);
  await t.editor.publish(String((chat.data as { proposal_id: string }).proposal_id), "Yes.", owner);
  t.github.merge(1);
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, true);
  assert.match(review.text, /"Title" of your post “\[\[Post title\]\]” can't be changed here any more/);
});
