// Duplicate, and the closest thing where a part or an item can't go: the copy stands right after the original as it looks now, as one step; a
// move past an end goes as far as it can and says so; a limit names its row in src/edit-mode/limits.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { copyItem } from "../../src/edit-mode/item-forms.ts";
import type { EditStateData, LayoutSaveData } from "./edit-mode/drafts.ts";
import { idOf, outlineOf, OWNER, publishedPage, runCalls } from "./steps-test-support.ts";
import { makeTestEditor, registry as blocks, seedSite, type TestEditor } from "./test-support.ts";

type Answer = { isError?: boolean; text: string; data: unknown };
const ok = <T extends Answer>(result: T): T => (assert.ok(!result.isError, result.text), result);
const words = (n: number) => ({ type: "prose", content: { heading: `Part ${n}`, paragraphs: [{ text: `Words ${n}.` }] } });
const steps = { type: "steps", anchor: "how", content: { heading: "How it works", steps: [{ lead: "One", body: "First." }, { lead: "Two", body: "Second.", hidden: true }, { lead: "Three", body: "Third." }] }, };
const closing = { type: "closing-cta", content: { heading: "Ready?", action: { label: "Call us", href: "/contact" } } };
const homeOf = (...parts: unknown[]): string => JSON.stringify({ path: "/", title: "Home", description: "The shop.", status: "live", menu: { label: "Home", order: 0, places: ["header"] }, blocks: [{ type: "hero", content: { title: "Hello there" } }, ...parts] });
const site = (...parts: unknown[]): TestEditor => makeTestEditor({ github: seedSite({ "src/content/pages/home.json": homeOf(...parts) }) });
const layout = (t: TestEditor, body: Record<string, unknown>) => t.editor.layoutSave(OWNER, { page: "/", ...body } as never);
const stateOf = async (t: TestEditor): Promise<EditStateData> => (await t.editor.editState(OWNER, "/")).data as EditStateData;
const keys = async (t: TestEditor): Promise<string[]> => (await stateOf(t)).layout?.entries.filter((entry) => !entry.removed).map((entry) => entry.key) ?? [];
type Steps = { lead: string; body: string; hidden?: boolean }[];

test("a section's copy stands right after it, as it looks now, with no address of its own, and is one step", async () => {
  const t = site(steps, words(1), closing);
  ok(await t.editor.editSave(OWNER, { page: "/", pointer: "/blocks/1/content/heading", value: "How we work" }));
  ok(await t.editor.editSave(OWNER, { page: "/", pointer: "/blocks/1/content/steps/0/lead", value: "Start" }));
  ok(await layout(t, { action: "add-item", block: 1, list: "/steps", content: { lead: "Last", body: "Done." } }));
  ok(await layout(t, { action: "remove-item", block: 1, list: "/steps", index: 2 }));
  const made = ok(await layout(t, { action: "duplicate", block: "1" })).data as LayoutSaveData;
  assert.deepEqual(await keys(t), ["0", "1", made.id, "2", "3"]);
  assert.equal(made.position, 3);
  // Your changes tells the copy from a section that is new.
  assert.ok((await stateOf(t)).draft.changes?.some((row) => row.text === "Added a copy of this part of the page: “How we work”"));
  assert.match(String((await stateOf(t)).history?.undo), /^duplicated this part of the page: “How we work” on Home$/);
  ok(await t.editor.editSave(OWNER, { page: "/", pointer: `/blocks/${made.id}/content/heading`, value: "How they work" }));
  const page = await publishedPage(t, "home.json");
  const [, first, copy] = page.blocks as unknown as { anchor?: string; content: { heading: string; steps: Steps } }[];
  assert.deepEqual([first.content.heading, first.anchor, copy.content.heading, copy.anchor], ["How we work", "how", "How they work", undefined]);
  assert.deepEqual(copy.content.steps, first.content.steps);
  assert.deepEqual(copy.content.steps.map((step) => step.lead), ["Start", "Two", "Last"]);
});

test("Undo takes a copy away, and a copy can be copied", async () => {
  const t = site(words(1));
  const one = (ok(await layout(t, { action: "duplicate", block: "1" })).data as LayoutSaveData).id ?? "";
  ok(await t.editor.editSave(OWNER, { page: "/", pointer: `/blocks/${one}/content/heading`, value: "Again" }));
  const two = (ok(await layout(t, { action: "duplicate", block: one })).data as LayoutSaveData).id ?? "";
  assert.deepEqual((await stateOf(t)).layout?.entries.map((entry) => entry.heading), ["Hello there", "Part 1", "Again", "Again"]);
  ok(await t.editor.editHistory(OWNER, "undo"));
  assert.ok(!(await keys(t)).includes(two));
});

test("what stands once says so, with another way, before and after it is pressed", async () => {
  const t = site({ type: "faq", content: { heading: "Asked", items: [{ question: "Q?", answer: "A." }] } }, closing);
  const entries = (await stateOf(t)).layout?.entries ?? [];
  assert.deepEqual(entries.map((entry) => entry.dup), [
    "A page has one top section, so this one can't be duplicated. Add another part under it instead.",
    "A page takes one part like this, and this page has it. Add a different part here, or put this one on a new page.",
    "A page has one closing section, so this one can't be duplicated. Add another part above it instead.",
  ]);
  const no = await layout(t, { action: "duplicate", block: "1" });
  assert.deepEqual(no.data, { problems: [entries[1].dup], limit: "most" });
});

test("a page with as many sections as it takes says so, and offers a new page", async () => {
  const kinds = ["prose", "highlights", "steps", "photo-text", "gallery"];
  const t = site(...Array.from({ length: 19 }, (_, n) => words(n)));
  const no = await layout(t, { action: "add", after: "3", type: kinds[2] });
  assert.deepEqual(no.data, { problems: ["This page has 20 sections, which is as many as a page takes. Take one out, or start a new page?"], limit: "page" });
});

test("a list item's copy stands right after it, in a live section and in a new one", async () => {
  const t = site(steps);
  ok(await t.editor.editSave(OWNER, { page: "/", pointer: "/blocks/1/content/steps/0/body", value: "Changed." }));
  const made = ok(await layout(t, { action: "duplicate-item", block: 1, list: "/steps", index: 0 })).data as LayoutSaveData;
  assert.equal(made.id, "@1");
  assert.deepEqual(made.list?.refs, [0, "@1", 1, 2]);
  assert.match(String((await stateOf(t)).history?.undo), /^duplicated the step “One” on Home$/);
  // One press is one change: where the copy stands is part of it.
  assert.equal((await stateOf(t)).draft.count, 2, "the words typed before it, and the copy");
  const key = (ok(await layout(t, { action: "duplicate", block: "1" })).data as LayoutSaveData).id ?? "";
  const again = ok(await layout(t, { action: "duplicate-item", block: key, list: "/steps", index: 3 })).data as LayoutSaveData;
  assert.equal(again.id, "4");
  const page = await publishedPage(t, "home.json");
  const said = page.blocks.map((block) => (block.content.steps as Steps | undefined)?.map((step) => `${step.lead} ${step.body}`));
  assert.deepEqual(said[1], ["One Changed.", "One Changed.", "Two Second.", "Three Third."]);
  assert.deepEqual(said[2], ["One Changed.", "One Changed.", "Two Second.", "Three Third.", "Three Third."]);
});

test("a full list says how many it holds and names its row, and too few says what else to do", async () => {
  const t = site({ type: "steps", content: { heading: "Six", steps: Array.from({ length: 6 }, (_, n) => ({ lead: `S${n}`, body: "B." })) } }, { type: "steps", content: { heading: "Two", steps: [{ lead: "A", body: "a." }, { lead: "B", body: "b." }] } });
  assert.deepEqual((await layout(t, { action: "duplicate-item", block: 1, list: "/steps", index: 0 })).data, { problems: ["This part holds 6 steps, and it is full."], limit: "full" });
  assert.deepEqual((await layout(t, { action: "remove-item", block: 2, list: "/steps", index: 0 })).data, { problems: ["This part needs at least 2 steps, so this one can't be taken out. Change it instead, add another first, or hide the whole part."], limit: "few" });
});

test("a collection item's copy: a team member stands beside the first, a post has its own address and today's date, a review is never copied", async () => {
  const person = { status: "live", name: "Sam Reed", role: "Baker", bio: "Sam bakes the bread.", order: 1 };
  const post = { status: "live", title: "Our new oven", description: "Why we changed it.", date: "2026-03-27", body: [{ type: "paragraph", text: "It is hotter." }] };
  const t = makeTestEditor({ github: seedSite({ "src/content/collections/team/a-sam.json": JSON.stringify(person), "src/content/pages/blog.json": JSON.stringify({ path: "/blog", title: "Our blog", description: "What we write.", status: "live", blocks: [{ type: "hero", content: { title: "Our blog" } }, { type: "post-index", content: { emptyText: "Nothing yet." } }] }), "src/content/collections/posts/a-oven.json": JSON.stringify(post) }) });
  const item = (body: Record<string, unknown>) => t.editor.itemSave(OWNER, body as never);
  const files = t.github.filesOn("main");
  const slugOf = (kind: string) => Object.keys(files).filter((path) => path.startsWith(`src/content/collections/${kind}/`) && JSON.parse(files[path]).status === "live").map((path) => path.split("/").pop()?.replace(".json", ""))[0];
  for (const kind of ["team", "posts"]) {
    const slug = kind === "team" ? "a-sam" : "a-oven";
    assert.ok(slug, `a live one of ${kind}`);
    const was = JSON.parse(files[`src/content/collections/${kind}/${slug}.json`]) as Record<string, unknown>;
    const made = ok(await item({ action: "duplicate-doc", item: `${kind}/${slug}` })).data as { item: string };
    assert.notEqual(made.item, `${kind}/${slug}`);
    const sent = await t.editor.editReview(OWNER);
    assert.ok(!sent.isError, sent.text);
    const copy = (await stateOf(t)).items?.find((entry) => entry.key === made.item);
    assert.ok(copy);
    if (kind === "posts") assert.equal((copy.values as Record<string, unknown>).title, `${was.title} (copy)`);
    else assert.equal((copy.values as Record<string, unknown>).name, was.name);
  }
  const review = slugOf("testimonials");
  assert.ok(review);
  const no = await item({ action: "duplicate-doc", item: `testimonials/${review}` });
  assert.equal(no.isError, true);
  assert.match(no.text, /somebody's own words/);
});

test("nobody's photo or story is left on somebody else, and what goes by the day starts today", () => {
  const photo = { src: "/images/sam.jpg", alt: "Sam at the oven" };
  assert.deepEqual(copyItem("team", { status: "live", name: "Sam Reed", role: "Baker", bio: "Sam bakes.", photo, order: 3 }, "2026-04-01", new Set(["sam-reed"])), { slug: "sam-reed-2", item: { status: "live", name: "Sam Reed", role: "Baker", order: 3 } });
  assert.deepEqual(copyItem("events", { status: "live", name: "Tasting", start: "2026-05-01T18:00", end: "2026-05-01T20:00", place: "The shop", description: "" }, "2026-04-01", new Set(["tasting"])).item, { status: "live", name: "Tasting", start: "2026-05-01T18:00", end: "2026-05-01T20:00", place: "The shop" });
  assert.equal(copyItem("videos", { status: "live", title: "Oven tour", url: "https://youtu.be/abc", date: "2020-01-01" }, "2026-04-01", new Set()).item.date, "2026-04-01");
});

test("an event whose day was changed: its copy ends when it does, earlier or later", async () => {
  const tasting = { status: "live", name: "Tasting", start: "2030-05-01T18:00", end: "2030-05-01T20:00", place: "The shop" };
  for (const day of ["2030-04-01", "2030-06-01"]) {
    const t = makeTestEditor({ github: seedSite({ "src/content/collections/events/tasting.json": JSON.stringify(tasting) }) });
    ok(await t.editor.editSave(OWNER, { page: "item:events/tasting", pointer: "/start", value: `${day}T18:00` }));
    const told = (await outlineOf(t)).docs.find((doc) => doc.key === "events/tasting")?.fields.find((field) => field.pointer === "/end");
    assert.equal(told?.value, `${day}T20:00`, "an ask is told the same end");
    const made = ok(await t.editor.itemSave(OWNER, { action: "duplicate-doc", item: "events/tasting" } as never)).data as { item: string };
    await publishedPage(t, "home.json");
    const files = t.github.filesOn("main");
    for (const key of ["events/tasting", made.item]) {
      const { start, end } = JSON.parse(files[`src/content/collections/${key}.json`]) as { start: string; end: string };
      assert.deepEqual([start, end], [`${day}T18:00`, `${day}T20:00`], key);
    }
  }
});

test("a post is duplicated as often as the owner likes: each copy has a title and a summary of its own", async () => {
  const long = "Why we changed it, ".repeat(9).trim().slice(0, 168);
  const post = { status: "live", title: "Our new oven", description: long, date: "2026-03-27", body: [{ type: "paragraph", text: "It is hotter." }] };
  const t = makeTestEditor({ github: seedSite({ "src/content/pages/blog.json": JSON.stringify({ path: "/blog", title: "Our blog", description: "What we write.", status: "live", blocks: [{ type: "hero", content: { title: "Our blog" } }, { type: "post-index", content: { emptyText: "Nothing yet." } }] }), "src/content/collections/posts/a-oven.json": JSON.stringify(post) }) });
  const copy = async (): Promise<string> => (ok(await t.editor.itemSave(OWNER, { action: "duplicate-doc", item: "posts/a-oven" } as never)).data as { item: string }).item;
  const made = [await copy(), await copy()];
  await publishedPage(t, "home.json");
  await t.editor.editDiscard(OWNER);
  made.push(await copy());
  await publishedPage(t, "home.json");
  const files = t.github.filesOn("main");
  const said = made.map((key) => JSON.parse(files[`src/content/collections/${key}.json`]) as { title: string; description: string });
  assert.deepEqual(said.map((entry) => entry.title), ["Our new oven (copy)", "Our new oven (copy 2)", "Our new oven (copy 3)"]);
  assert.deepEqual(said.map((entry) => /\(copy.*\)$/.exec(entry.description)?.[0]), ["(copy)", "(copy 2)", "(copy 3)"]);
  assert.ok(said.every((entry) => entry.description.length <= 170));
  assert.equal(copyItem("posts", post, "2026-04-01", new Set()).item.title, "Our new oven (copy)", "with no list of what is used, the first");
});

test("the copy of a hidden list item shows, because nothing could show it before it is published", async () => {
  const t = site(steps);
  ok(await layout(t, { action: "duplicate-item", block: 1, list: "/steps", index: 1 }));
  const page = await publishedPage(t, "home.json");
  assert.deepEqual((page.blocks[1].content.steps as Steps).map((step) => [step.lead, step.hidden === true]), [["One", false], ["Two", true], ["Two", false], ["Three", false]]);
});

test("a move past an end goes as far as it can and says so", async () => {
  const t = site(words(1), words(2), closing);
  const up = ok(await layout(t, { action: "move", block: "2", to: 1 })).data as LayoutSaveData;
  assert.deepEqual([up.said, up.position], ["Nothing can go above the top section, so I moved it to second.", 2]);
  const again = ok(await layout(t, { action: "move", block: "2", to: 1 })).data as LayoutSaveData;
  assert.equal(again.said, "Nothing can go above the top section, and this one is right under it already.");
  const down = ok(await layout(t, { action: "move", block: "2", to: 4 })).data as LayoutSaveData;
  assert.deepEqual([down.said, down.position], ["Nothing can go below the closing section, so I moved it to just above that.", 3]);
  const under = ok(await layout(t, { action: "add", after: "3", type: "steps" })).data as LayoutSaveData;
  assert.deepEqual([under.said, under.position], ["Nothing can go below the closing section, so I put it just above that.", 4]);
});

test("by ask: a part and an item are duplicated, a move to the top is second, and each says what it did", async () => {
  const t = site(steps, words(1), closing);
  const ran = await runCalls(t, (map) => [
    ["section", { section: 3, do: "move", to: 1, side: "before" }],
    ["section", { section: 2, do: "duplicate" }],
    ["item", { list: idOf(map.lists, (list) => list.word === "Step"), item: 1, do: "duplicate" }],
  ]);
  assert.deepEqual(ran.left, []);
  assert.deepEqual(ran.run.did, ["“Part 1” moved. Nothing can go above the top section, so I moved it to second.", "“How it works” has a copy right below it", "The step “One” has a copy right below it"]);
  const page = await publishedPage(t, "home.json");
  assert.deepEqual(page.blocks.map((block) => block.content.heading ?? block.content.title), ["Hello there", "Part 1", "How it works", "How it works", "Ready?"]);
  const twice = await runCalls(site(words(1)), () => [["section", { section: 2, do: "move", to: 1, side: "before" }]]);
  assert.deepEqual(twice.left, [{ what: "Nothing can go above the top section, and this one is right under it already.", limit: "top" }]);
});

test("by ask: a limit is said with its reason, its row and the one thing to press", async () => {
  const six = Array.from({ length: 6 }, (_, n) => ({ lead: `S${n}`, body: "B." }));
  const t = site({ type: "steps", content: { heading: "Six", steps: six } });
  const full = await runCalls(t, (map) => [["item", { list: idOf(map.lists, (list) => list.word === "Step"), item: 1, do: "duplicate" }]]);
  assert.deepEqual(full.left, [{ what: "Duplicate the step “S0”. This part holds 6 steps, and it is full.", limit: "full", button: { label: "Duplicate this part", go: "duplicate", page: "/", section: "1" } }]);
  const third = await runCalls(site({ ...words(1), content: { ...words(1).content, buttons: [{ action: { label: "Call us", href: "/contact" } }, { action: { label: "Our work", href: "/services" } }] } }), () => [["button", { do: "add", section: 2, words: "See more", goes_to: "/services" }]]);
  assert.deepEqual([third.question, third.run.count], ["This part has two buttons already, “Call us” and “Our work”. Which one should it replace?", 0]);
});

test("by ask: a button is added while its part has room, whatever buttons the entries of its list have", async () => {
  // A site's own steps, each with a link of its own.
  const linked = blocks.map((entry) => {
    const list = entry.type === "steps" ? entry.fields.steps : undefined;
    if (list?.kind !== "list" || list.of.kind !== "object") return entry;
    return { ...entry, fields: { ...entry.fields, steps: { ...list, of: { ...list.of, fields: { ...list.of.fields, link: { kind: "action", label: "Link", labelMax: 40, required: false } as const } } } } };
  });
  const part = { type: "steps", content: { heading: "How it works", steps: ["One", "Two", "Three"].map((lead) => ({ lead, body: "Words.", link: { label: `More on ${lead}`, href: "/services" } })) } };
  const t = makeTestEditor({ github: seedSite({ "src/content/pages/home.json": homeOf(part, closing) }), deps: { registry: linked } });
  const add = (words: string) => runCalls(t, () => [["button", { do: "add", section: 2, words, goes_to: "/contact" }]]);
  for (const words of ["Call us", "Write to us"]) {
    const { question, left, run } = await add(words);
    assert.deepEqual([question, left, run.count], [undefined, [], 1], words);
  }
  const third = await add("See us");
  assert.deepEqual([third.question, third.run.count], ["This part has two buttons already, “Call us” and “Write to us”. Which one should it replace?", 0]);
});
