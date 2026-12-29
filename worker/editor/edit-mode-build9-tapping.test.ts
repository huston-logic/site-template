// Edit mode build 9, PR 3: collection items added and taken out by tapping, a section's design, a video's address (T1, T2).
import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditReviewData, EditStateData, ItemSaveData } from "./edit-mode/drafts.ts";
import { operationsFor } from "./edit-mode/drafts.ts";
import { blogFiles, seedFiles, seedSite } from "./test-support.ts";
import { accessToken, makeOwnerRig, RIG_SITE } from "./edit-mode-rig.ts";
import { handleOwner } from "./owner-routes.ts";
import { makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const json = (value: object) => JSON.stringify(value, null, 2) + "\n";
const files = (): Record<string, string> => ({
  "src/content/pages/about.json": json({
    path: "/about",
    title: "About",
    description: "Who we are, what we have made and where to find our videos, with a way to get in touch.",
    status: "live",
    menu: { label: "About", order: 5, places: ["header"] },
    blocks: [
      { type: "hero", content: { title: "About" } },
      { type: "team", variant: "grid", content: { heading: "The team" } },
      { type: "testimonials", content: { heading: "Kind words" } },
      { type: "video-list", content: { heading: "Watch" } },
    ],
  }),
  "src/content/collections/team/ann.json": json({ status: "live", name: "Ann", role: "Potter", order: 1 }),
  "src/content/collections/videos/kiln.json": json({ status: "live", title: "The kiln", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", date: "2026-03-27" }),
  "src/content/collections/testimonials/kim.json": json({ status: "live", quote: "Lovely work.", name: "Kim", order: 1 }),
});
const make = (): UploadsEditor => makeUploadsEditor({ github: seedSite({ ...blogFiles(), ...files() }) });
const state = async (t: UploadsEditor, docs: string[] = []): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, "/about", docs);
  assert.ok(result.data, result.text);
  return result.data;
};
const ok = (result: { isError?: boolean; text: string }): void => assert.equal(result.isError, undefined, result.text);
const problems = (result: { data: unknown }): string[] => (result.data as { problems: string[] }).problems;
const add = (t: UploadsEditor, kind: string, values: unknown) => t.editor.itemSave(owner, { action: "add-doc", kind, values });
const out = (t: UploadsEditor, item: string) => t.editor.itemSave(owner, { action: "remove-doc", item });
async function publish(t: UploadsEditor): Promise<Record<string, string>> {
  const review = await t.editor.editReview(owner);
  ok(review);
  const published = await t.editor.publish((review.data as EditReviewData).proposal, "test", owner);
  ok(published);
  t.github.merge(t.github.pulls.length);
  return t.github.filesOn("main");
}

test("the state answer names each section that shows a collection and what the New screen offers there", async () => {
  const s = await state(make());
  const byKind = Object.fromEntries((s.collections ?? []).map((c) => [c.kind, c]));
  assert.equal(byKind.team.block, 1);
  assert.equal(byKind.team.word, "team member");
  assert.equal(byKind.team.canAdd, true);
  assert.deepEqual(byKind.team.fields.map((f) => f.name), ["name", "role"]);
  assert.deepEqual(byKind.videos.fields.map((f) => f.kind), ["text", "video"]);
  assert.equal(byKind.testimonials.canAdd, false);
  assert.match(byKind.testimonials.why ?? "", /written OK first\. Send to a person\./);
  assert.deepEqual(byKind.testimonials.fields, []);
});

test("add a team member: one change, one history step, live on publish with the next order and a slug from the name", async () => {
  const t = make();
  const added = await add(t, "team", { name: "Bea Cole", role: "Glazer" });
  ok(added);
  assert.deepEqual(added.data as ItemSaveData, { count: 1, item: "team/bea-cole", word: "team member" });
  const s = await state(t);
  assert.equal(s.draft.count, 1);
  assert.match(s.history.undo ?? "", /added team member Bea Cole/);
  assert.match(s.draft.changes?.[0].text ?? "", /Added team member: Bea Cole/);
  assert.deepEqual(s.draft.changes?.[0].back, { route: "layout", body: { page: "/", action: "remove-doc", item: "team/bea-cole" } });
  const main = await publish(t);
  assert.deepEqual(JSON.parse(main["src/content/collections/team/bea-cole.json"]), { status: "live", name: "Bea Cole", role: "Glazer", order: 2 });
});

test("a second Bea Cole gets another slug; a form that is not filled in is refused in plain words", async () => {
  const t = make();
  ok(await add(t, "team", { name: "Ann", role: "Weaver" }));
  assert.equal((await t.editor.itemSave(owner, { action: "remove-doc", item: "team/ann-2" })).isError, undefined);
  ok(await add(t, "team", { name: "Ann", role: "Weaver" }));
  const refused = await add(t, "team", { name: "  ", role: "x" });
  assert.equal(refused.isError, true);
  assert.deepEqual(problems(refused), ['Fill in "Name".']);
});

test("a video's address is judged by the embed allowlist, in plain words", async () => {
  const t = make();
  const bad = await add(t, "videos", { title: "Tour", url: "https://example.com/watch?v=1" });
  assert.match(problems(bad)[0], /isn't one this site can play/);
  assert.match(problems(bad)[0], /YouTube or Vimeo/);
  ok(await add(t, "videos", { title: "Tour", url: "https://vimeo.com/76979871" }));
  const main = await publish(t);
  const made = JSON.parse(main["src/content/collections/videos/tour.json"]) as Record<string, unknown>;
  assert.equal(made.url, "https://vimeo.com/76979871");
  assert.match(String(made.date), /^\d{4}-\d{2}-\d{2}$/);
});

test("a post and an episode are made from their short forms", async () => {
  const t = make();
  ok(await add(t, "posts", { title: "Open day", description: "Come and see the kiln.", body: "We open the doors on Saturday." }));
  ok(await add(t, "episodes", { title: "Clay talk", url: "https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk" }));
  const bad = await add(t, "episodes", { title: "Other", url: "https://vimeo.com/76979871" });
  assert.match(problems(bad)[0], /Spotify or Apple Podcasts/);
  const main = await publish(t);
  const post = JSON.parse(main["src/content/collections/posts/open-day.json"]) as Record<string, unknown>;
  assert.deepEqual(post.body, [{ type: "paragraph", text: "We open the doors on Saturday." }]);
  assert.equal(post.status, "live");
});

test("a new testimonial is never added here", async () => {
  const t = make();
  const refused = await add(t, "testimonials", { quote: "x", name: "y" });
  assert.equal(refused.isError, true);
  assert.match(problems(refused)[0], /written OK first/);
});

test("take out an item: archived on publish, nothing deleted, Take back and Undo", async () => {
  const t = make();
  const done = await out(t, "team/ann");
  ok(done);
  let s = await state(t);
  assert.equal(s.draft.count, 1);
  assert.match(s.draft.changes?.[0].text ?? "", /Took out team member: Ann/);
  assert.deepEqual(s.draft.changes?.[0].back, { route: "layout", body: { page: "/", action: "restore-doc", item: "team/ann" } });
  assert.equal((await out(t, "team/ann")).isError, true, "an item already taken out can't be taken out twice");
  // Undo is one step; Redo brings it back.
  ok(await t.editor.editHistory(owner, "undo"));
  assert.equal((await state(t)).draft.count, 0);
  ok(await t.editor.editHistory(owner, "redo"));
  ok(await t.editor.itemSave(owner, { action: "restore-doc", item: "team/ann" }));
  s = await state(t);
  assert.equal(s.draft.count, 0);
  ok(await out(t, "testimonials/kim"));
  const main = await publish(t);
  assert.equal((JSON.parse(main["src/content/collections/testimonials/kim.json"]) as { status: string }).status, "archived");
  assert.equal((JSON.parse(main["src/content/collections/team/ann.json"]) as { status: string }).status, "live");
});

test("taking out an item you just added drops it from the draft", async () => {
  const t = make();
  ok(await add(t, "team", { name: "Bea", role: "Glazer" }));
  ok(await out(t, "team/bea"));
  assert.equal((await state(t)).draft.count, 0);
});

test("a publish holds at most ten items", async () => {
  const t = make();
  for (let n = 0; n < 10; n += 1) ok(await add(t, "team", { name: `Person ${n}`, role: "Maker" }));
  const refused = await add(t, "team", { name: "One more", role: "Maker" });
  assert.match(problems(refused)[0], /^One publish carries changes to 10 items, .* then add the next team member\.$/);
});

test("the operations are add_item then set_item_status archived, nothing new", () => {
  const ops = operationsFor({ edits: [], layouts: {}, pages: {}, items: { "team/bea": { added: { status: "live", name: "Bea", role: "Glazer", order: 2 } }, "team/ann": { out: true } } });
  assert.deepEqual(ops, [
    { op: "add_item", collection: "team", slug: "bea", item: { status: "live", name: "Bea", role: "Glazer", order: 2 } },
    { op: "set_item_status", item: "team/ann", status: "archived" },
  ]);
});

test("a section's design is one of the variants its block lists, set on /blocks/<n>/variant, and published", async () => {
  const t = make();
  const same = await t.editor.editSave(owner, { page: "/about", pointer: "/blocks/1/variant", value: "grid" });
  ok(same);
  assert.equal((await state(t)).draft.count, 0, "the design it already has is no change");
  const bad = await t.editor.editSave(owner, { page: "/about", pointer: "/blocks/1/variant", value: "carousel" });
  assert.match(problems(bad)[0], /isn't one of this section's designs/);
  ok(await t.editor.editSave(owner, { page: "/about", pointer: "/blocks/1/variant", value: "list" }));
  assert.equal((await state(t)).draft.count, 1);
  const main = await publish(t);
  const about = JSON.parse(main["src/content/pages/about.json"]) as { blocks: { variant?: string }[] };
  assert.equal(about.blocks[1].variant, "list");
});

test("a video's address: the state carries it, a good one is saved, one off the allowlist is refused in plain words", async () => {
  const t = make();
  const s = await state(t, ["item:videos/kiln", "item:team/ann"]);
  assert.deepEqual(s.docs?.find((d) => d.key === "item:videos/kiln")?.link, { pointer: "/url", label: "Video address", kind: "video", max: 300, value: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" });
  assert.equal(s.docs?.find((d) => d.key === "item:team/ann")?.link, undefined);
  const bad = await t.editor.editSave(owner, { page: "item:videos/kiln", pointer: "/url", value: "https://example.com/v" });
  assert.match(problems(bad)[0], /isn't one this site can play/);
  ok(await t.editor.editSave(owner, { page: "item:videos/kiln", pointer: "/url", value: "https://vimeo.com/76979871" }));
  assert.equal((await state(t)).draft.count, 1);
  const main = await publish(t);
  assert.equal((JSON.parse(main["src/content/collections/videos/kiln.json"]) as { url: string }).url, "https://vimeo.com/76979871");
});

test("the layout route takes add-doc, remove-doc and restore-doc, answers with the new Undo words, and refuses a testimonial", async () => {
  const rig = await makeOwnerRig({ ...Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => path.startsWith("src/content/pages/"))), ...blogFiles(), ...files() });
  const send = async (path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> => {
    const response = await handleOwner(new Request(`${RIG_SITE}${path}`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" }, body: JSON.stringify(body) }), rig.ctx);
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };
  const made = await send("/owner/edit/layout", { page: "/about", action: "add-doc", kind: "team", values: { name: "Bea", role: "Glazer" } });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  assert.equal(made.body.item, "team/bea");
  assert.equal(made.body.count, 1);
  assert.match(String((made.body.history as { undo: string }).undo), /added team member Bea/);
  const refused = await send("/owner/edit/layout", { page: "/about", action: "add-doc", kind: "testimonials", values: {} });
  assert.equal(refused.status, 400);
  assert.match(String(refused.body.message), /written OK first/);
  assert.equal((await send("/owner/edit/layout", { page: "/about", action: "remove-doc", item: "team/ann" })).body.count, 2);
  assert.equal((await send("/owner/edit/layout", { page: "/about", action: "restore-doc", item: "team/ann" })).body.count, 1);
  const undone = await send("/owner/edit/history", { action: "undo" });
  assert.equal(undone.status, 200);
  assert.equal(undone.body.count, 2);
});

test("a taken-out item is named in the state, and taking it back works while it is the one problem", async () => {
  const t = make();
  ok(await out(t, "team/ann"));
  const byKind = Object.fromEntries(((await state(t)).collections ?? []).map((c) => [c.kind, c]));
  assert.deepEqual(byKind.team.out, ["team/ann"]);
  assert.deepEqual(byKind.videos.out, []);
  // The item is archived on the site meanwhile: Take back still goes through (the draft's own action fixes it).
  t.github.commitToMain({ "src/content/collections/team/ann.json": json({ status: "archived", name: "Ann", role: "Potter", order: 1 }) });
  ok(await t.editor.itemSave(owner, { action: "restore-doc", item: "team/ann" }));
  assert.equal((await state(t)).draft.count, 0);
});

test("taking out counts toward the ten-item cap like adding", async () => {
  const t = make();
  for (let n = 0; n < 10; n += 1) ok(await add(t, "team", { name: `Person ${n}`, role: "Maker" }));
  const refused = await out(t, "team/ann");
  assert.match(problems(refused)[0], /^One publish carries changes to 10 items, .* then take out this team member\.$/);
});

test("the summary counts items added or taken out", async () => {
  const t = make();
  ok(await add(t, "team", { name: "Bea", role: "Glazer" }));
  await publish(t);
  const title = t.github.pulls[t.github.pulls.length - 1].title;
  assert.match(title, /1 change on 1 other detail/);
});

test("the one-line answers take a line break as a space, and an episode address may be 400 characters", async () => {
  const t = make();
  ok(await add(t, "posts", { title: "Spring", description: "A short line for the list and search.", body: "One\ntwo" }));
  const long = `https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk?si=${"a".repeat(300)}`;
  ok(await add(t, "episodes", { title: "Hello", url: long }));
  const main = await publish(t);
  assert.equal(JSON.stringify(JSON.parse(main["src/content/collections/posts/spring.json"])).includes("One two"), true);
});

test("a new item's date is today in the business time zone", async () => {
  const t = makeUploadsEditor({ github: seedSite({ ...blogFiles(), ...files() }), config: { timeZone: "Pacific/Auckland" } });
  ok(await add(t, "videos", { title: "Kiln two", url: "https://vimeo.com/76979871" }));
  const main = await publish(t);
  const date = (JSON.parse(main["src/content/collections/videos/kiln-two.json"]) as { date: string }).date;
  assert.equal(date, new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland" }).format(t.now.value));
});

test("a saved address on an item that has since been archived is refused at review", async () => {
  const t = make();
  ok(await t.editor.editSave(owner, { page: "item:videos/kiln", pointer: "/url", value: "https://vimeo.com/76979871" }));
  t.github.commitToMain({ "src/content/collections/videos/kiln.json": json({ status: "archived", title: "The kiln", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", date: "2026-03-27" }) });
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, true);
  assert.match(review.text, /can't be changed here any more/);
});
