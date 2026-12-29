// A photo that comes with something new in an ask: on a post and on a person, never lost where there is no place for one
// (design 2026-12-29, section 4).
import assert from "node:assert/strict";
import { test } from "node:test";
import { registry as library } from "../../src/blocks/definitions.ts";
import type { AnyBlockDefinition } from "../../src/blocks/schema.ts";
import { firstGap, withAnswer } from "./edit-mode/ask/steps.ts";
import type { EditStateData } from "./edit-mode/drafts.ts";
import { blogFiles, seedSite } from "./test-support.ts";
import { OWNER, runCalls } from "./steps-test-support.ts";
import { JPEG, makeUploadsEditor, type UploadsEditor } from "./uploads-test-support.ts";

async function withFile(options: Parameters<typeof makeUploadsEditor>[0] = {}): Promise<{ t: UploadsEditor; file: string }> {
  const t = makeUploadsEditor(options);
  const added = await t.store.add(JPEG, "maria-oven.jpg");
  assert.ok(added.ok);
  return { t, file: added.upload.id };
}
const itemsOf = async (t: UploadsEditor) => ((await t.editor.editState(OWNER, "/")).data as EditStateData).items ?? [];
const SHOWS = "Maria taking loaves out of the oven";

test("a new person and a new post bring their photo, and it is what the publish carries", async () => {
  const { t, file } = await withFile({ github: seedSite(blogFiles()) });
  const { run, lines, left } = await runCalls(t, () => [
    ["add_doc", { kind: "team", name: "Maria Lopez", role: "Baker", photo: file, photo_shows: SHOWS }],
    ["add_doc", { kind: "posts", name: "Maria joins us", description: "A new face at the oven.", body: "Say hello to Maria.", photo: file, photo_shows: SHOWS }],
  ]);
  assert.deepEqual(left, []);
  assert.equal(run.count, 2);
  assert.match(lines[0], /^A new team member: “Maria Lopez”, Baker, with your photo “maria-oven/);
  const items = await itemsOf(t);
  const photo = { src: `upload:${file}`, alt: SHOWS };
  assert.deepEqual(items.find((item) => item.kind === "team")?.photo, photo);
  assert.deepEqual(items.find((item) => item.kind === "posts")?.post?.image, photo);
  const review = await t.editor.editReview(OWNER);
  assert.ok(!review.isError, review.text);
});

test("a photo with no description of its own is asked about, and the answer goes to it", () => {
  const steps = [{ do: "doc-add" as const, kind: "team", name: "Maria", values: { name: "Maria", role: "Baker" }, photo: { id: "file0001", name: "maria-oven.jpg", alt: "" } }];
  const gap = firstGap(steps);
  assert.ok(gap);
  assert.match(gap.question, /^What does your photo “maria-oven\.jpg” show\?/);
  const [said] = withAnswer(steps, gap, SHOWS);
  assert.ok(said.do === "doc-add" && said.photo?.alt === SHOWS);
  assert.equal(firstGap([said]), null);
});

test("where there is no place for it, the thing is made, the photo stays in the files and the way on is said", async () => {
  const { t, file } = await withFile();
  const event = await runCalls(t, () => [["add_doc", { kind: "events", name: "Tasting", start: "2099-05-01T18:00", photo: file, photo_shows: SHOWS }]]);
  assert.equal(event.run.count, 1);
  assert.deepEqual(event.left.map((part) => part.what), ["Your photo “maria-oven” is in your files, but an event on your site has no place for one. Ask for a part with that photo in it, and it goes on the page."]);
  const page = await runCalls(t, () => [["new_page", { name: "Wedding cakes", title: "Wedding cakes in town", description: "Cakes for your day, baked to order, with a tasting before you choose.", photo: file, photo_shows: SHOWS }]], { plan: true });
  assert.equal(page.run.count, 1);
  assert.match(page.left[0].what, /the top of a new page has no place for one\. Ask for a part/);
});

test("a new page's top shows the photo where the site's design has one there", async () => {
  const withPhoto = library.map((def) => (def.type !== "hero" ? def : ({ ...def, fields: { ...def.fields, photo: { kind: "image", label: "Photo", required: false, shape: "3:2" } } } as unknown as AnyBlockDefinition)));
  const { t, file } = await withFile({ registry: withPhoto });
  const { run, left } = await runCalls(t, () => [["new_page", { name: "Wedding cakes", title: "Wedding cakes in town", description: "Cakes for your day, baked to order, with a tasting before you choose.", photo: file, photo_shows: SHOWS }]], { plan: true });
  assert.deepEqual(left, []);
  assert.equal(run.count, 1);
  const { data } = await t.editor.planOutline(OWNER);
  const [top] = data?.pages.find((page) => page.path === "/wedding-cakes")?.blocks ?? [];
  assert.deepEqual(top.fields.find((field) => field.pointer === "/photo")?.value ?? top.fields.find((field) => field.pointer.endsWith("/photo"))?.value, { src: `upload:${file}`, alt: SHOWS });
});

test("a post on a site with no blog page says why, in plain words", async () => {
  const { t } = await withFile();
  const { run, left } = await runCalls(t, () => [["add_doc", { kind: "posts", name: "New bread", description: "It is here.", body: "Come and taste it." }]]);
  assert.equal(run.count, 0);
  assert.match(left[0].what, /Your site has no blog page showing, so a post would have nowhere to go\. Send to a person to have one added/);
});

test("a photo that is not one of the owner's files is said, and nothing half made", async () => {
  const { t } = await withFile();
  const { run, left } = await runCalls(t, () => [["add_doc", { kind: "team", name: "Maria", role: "Baker", photo: "nofile00", photo_shows: SHOWS }]]);
  assert.equal(run.count, 0);
  assert.match(left[0].what, /a photo that is not in your files/i);
});
