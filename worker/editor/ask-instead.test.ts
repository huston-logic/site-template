// A section made into another kind (docs/EDITING.md, "One conversation"): an ask can only add a section and take one out, so the two calls the
// AI answers "put this in it" with are one change to the owner. The answers are the AI's own, from a first-time owner's session, with made-up words.
import assert from "node:assert/strict";
import { test } from "node:test";
import { holdsOf, insteadOf } from "./edit-mode/ask/instead.ts";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import type { EditStateData } from "./edit-mode/drafts.ts";
import type { LayoutEntry } from "./edit-mode/layout.ts";
import { registry } from "../../src/blocks/definitions.ts";
import { accessToken, makeOwnerRig, RIG_SITE, toolsReply, withHeld, noteHeld, tagOf, type OwnerRig } from "./edit-mode-rig.ts";
import { publishedPage } from "./steps-test-support.ts";
import { seedFiles } from "./test-support.ts";
import type { TestEditor } from "./test-support.ts";
import { JPEG } from "./uploads-test-support.ts";

const CAKES = "Ask about a sample cake. Tell us the made-up date and how many made-up guests you expect.";
const prose = (heading: string, text = `All about ${heading.toLowerCase()}.`, more: Record<string, unknown> = {}) => ({ type: "prose", content: { heading, paragraphs: [{ text }], ...more } });
const file = (path: string, title: string, blocks: unknown[]) => JSON.stringify({ path, title, description: `${title}, a made-up shop for this test.`, status: "live", blocks });
const closing = { type: "closing-cta", content: { heading: "Say hello", action: { label: "Get in touch", href: "/contact" } } };
const hero = { type: "hero", content: { title: "Things done well" } };
async function rigOf(blocks: unknown[] = [hero, prose("Our breads"), prose("Our tea"), prose("Our cups"), { type: "steps", content: { heading: "Our jam", steps: [{ lead: "Made", body: "Up." }, { lead: "Of", body: "Nothing." }] } }, closing], more: Record<string, string> = {}): Promise<{ r: OwnerRig; photo: string }> {
  const r = await makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": file("/", "Example Co", blocks), ...more }, { ai: {}, strictKv: true });
  const added = await r.t.store.add(JPEG, "Sample cake.jpg");
  assert.ok(added.ok);
  return { r, photo: added.upload.id };
}
async function send<T = AskAnswer>(r: OwnerRig, path: string, body: Record<string, unknown>): Promise<T> {
  r.t.kv.resetRequest();
  r.clock.advance(20_000);
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" };
  return noteHeld(r, (await (await r.handle(new Request(`${RIG_SITE}/owner/edit/${path}`, { method: "POST", headers, body: JSON.stringify(withHeld(r, path, body)) }))).json()) as T);
}
const ask = (r: OwnerRig, words: string, more: Record<string, unknown> = {}) => send(r, "ask", { page: "/", block: null, ask: words, ...more });
interface State { draft: { count: number; changes: { text: string; back: { route: string; body: Record<string, unknown> } }[] }; history: { undo: string | null; redo: string | null }; layout: EditStateData["layout"] }
async function state(r: OwnerRig): Promise<State> {
  return (await (await r.handle(new Request(`${RIG_SITE}/owner/edit/state?path=%2F`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }))).json()) as State;
}
const order = async (r: OwnerRig): Promise<string[]> => ((await state(r)).layout?.entries ?? []).map((entry) => `${entry.removed ? "gone: " : ""}${entry.heading}`);

type Calls = [string, Record<string, unknown>][];
/** The AI's answers of that session (r2, a-1 and a-3). */
const textSection = (after = 4): Calls => [["add_section", { design: "prose/default", after, words: [{ name: "heading", text: "Our sample cakes", target: "" }, { name: "paragraphs/1/text", text: CAKES, target: "" }] }]];
const photoSection = (photo: string, { after = 4, section = 4, heading = "Our sample cakes", text = CAKES } = {}): Calls => [
  ["add_section", { design: "photo-text/photo-start", after, words: [{ name: "image", text: "A made-up cake, as made at the bakery", target: photo }, { name: "heading", text: heading, target: "" }, { name: "paragraphs/1/text", text, target: "" }] }],
  ["section", { section, do: "remove", to: 0, side: "none", design: "" }],
];

test("put this in it: a photo put into a section that holds none is one change, at once, and nothing is left of the old section", async () => {
  const { r, photo } = await rigOf();
  r.queue.push(() => toolsReply(textSection()), () => toolsReply(photoSection(photo, { after: 5, section: 5 })));
  assert.equal((await ask(r, "I want a part about sample cakes")).outcome, "done");
  const before = await order(r);
  assert.equal(before.filter((heading) => heading === "Our sample cakes").length, 1);
  const done = await ask(r, "put this in it", { photos: [photo] });
  assert.equal(done.outcome, "done", JSON.stringify(done));
  assert.deepEqual(done.did, ["Your photo is in “Our sample cakes” now"]);
  assert.equal(done.tour?.length, 1);
  assert.deepEqual(await order(r), before, "the same place, once, with nothing taken out beside it");
  const now = await state(r);
  assert.equal(now.draft.count, 1, "one change: a new part");
  assert.deepEqual(now.draft.changes.map((row) => row.text), ["Added this part of the page: “Our sample cakes”"]);
  assert.equal(now.layout?.entries.find((entry) => entry.isNew)?.type, "photo-text");
  await send(r, "history", { action: "undo" });
  assert.deepEqual(await order(r), before);
  assert.equal((await state(r)).layout?.entries.find((entry) => entry.isNew)?.type, "prose", "one Undo brings the state before");
  const page = await publishedPage(r.t as unknown as TestEditor, "home.json");
  assert.equal(page.blocks.length, 7);
});

test("the same for a published section: one row, one count, its place, and Take back puts the old one in its stead", async () => {
  const { r, photo } = await rigOf([hero, prose("Our breads"), prose("Our tea"), prose("Our sample cakes", CAKES), prose("Our jam"), closing]);
  // Either order of the two calls, and the new one asked for above the old, are the same change.
  for (const calls of [photoSection(photo), photoSection(photo).reverse(), photoSection(photo, { after: 3 })]) {
    r.queue.push(() => toolsReply(calls));
    const done = await ask(r, "put this photo in our sample cakes", { photos: [photo] });
    assert.equal(done.outcome, "done", JSON.stringify(done));
    const now = await state(r);
    assert.equal(now.draft.count, 1);
    assert.deepEqual(now.draft.changes.map((row) => row.text), ["Changed this part of the page: “Our sample cakes” to another kind of part"]);
    const old = now.layout?.entries.find((entry) => entry.removed);
    assert.deepEqual([old?.key, old?.replaced], ["3", true], "the page is told that nothing of it shows");
    assert.match(now.history.undo ?? "", /^changed this part of the page: “Our sample cakes” to another kind of part on Home$/);
    await send(r, now.draft.changes[0].back.route, now.draft.changes[0].back.body);
    const back = await state(r);
    assert.deepEqual([back.draft.count, back.layout?.entries.length, back.layout?.entries.some((entry) => entry.isNew)], [0, 6, false]);
  }
});

test("published, the new kind stands where the old one was, with its address, so a link to it still goes there", async () => {
  const about = file("/about", "About Example Co", [hero, prose("How it started", "See [our cakes](/#sample-cakes).")]);
  const { r, photo } = await rigOf([hero, prose("Our breads"), prose("Our tea"), { ...prose("Our sample cakes", CAKES), anchor: "sample-cakes" }, prose("Our jam"), closing], { "src/content/pages/about.json": about });
  r.queue.push(() => toolsReply(photoSection(photo)));
  const done = await ask(r, "put this in it", { photos: [photo], block: 3 });
  assert.equal(done.outcome, "done", JSON.stringify(done));
  const { blocks } = await publishedPage(r.t as unknown as TestEditor, "home.json");
  assert.deepEqual(blocks.map((block) => block.type), ["hero", "prose", "prose", "photo-text", "prose", "closing-cta"]);
  assert.equal((blocks[3] as { anchor?: string }).anchor, "sample-cakes");
});

test("what would be lost is said before anything changes, and said again once it is", async () => {
  const { r, photo } = await rigOf([hero, prose("Our breads"), prose("Our tea"), prose("Our sample cakes", `${CAKES} We close at made-up noon.`, { buttons: [{ action: { label: "Order one", href: "/contact" } }] }), closing]);
  r.queue.push(() => toolsReply(photoSection(photo)));
  const said = await ask(r, "put this in it", { photos: [photo], block: 3 });
  assert.equal(said.outcome, "say-back", JSON.stringify(said));
  assert.deepEqual(said.lines, ["Put your photo in “Our sample cakes”. This is taken out: “We close at made-up noon.” and the button “Order one”"]);
  assert.equal((await state(r)).draft.count, 0);
  const done = await send(r, "ask/do", {});
  assert.deepEqual(done.did, ["Your photo is in “Our sample cakes” now. This was taken out: “We close at made-up noon.” and the button “Order one”"], JSON.stringify(done));
});

test("another kind without a photo is said by the design's own title, with the words it brings", async () => {
  const { r } = await rigOf();
  const faq = (question: string): Calls => [
    ["add_section", { design: "faq/default", after: 2, words: [{ name: "heading", text: "Our breads", target: "" }, { name: "items/1/question", text: question, target: "" }, { name: "items/1/answer", text: "All about our breads.", target: "" }] }],
    ["section", { section: 2, do: "remove", to: 0, side: "none", design: "" }],
  ];
  r.queue.push(() => toolsReply(faq("What is made up here?")));
  const done = await ask(r, "make our breads a list of questions");
  assert.equal(done.outcome, "done", JSON.stringify(done));
  assert.deepEqual(done.did, ["“Our breads” is another kind of part now: questions and answers, with these new words: “What is made up here?”"]);
});

test("a new part beside one that is taken out stays two changes when it keeps none of its words", async () => {
  const { r, photo } = await rigOf();
  r.queue.push(() => toolsReply(photoSection(photo, { heading: "Our sample soups", text: "Soup of the made-up day." })));
  const said = await ask(r, "a part about soups in place of the cups", { photos: [photo] });
  assert.equal(said.outcome, "say-back");
  assert.deepEqual(said.lines, ["A new part on Home, under “Our cups”: “Our sample soups”", "Take out “Our cups”"]);
  // Not beside it: two changes as well.
  r.queue.push(() => toolsReply(photoSection(photo, { after: 1, heading: "Our cups", text: "All about our cups." })));
  assert.equal((await ask(r, "again", { photos: [photo] })).lines?.length, 2);
});

test("when the new part can't be made, the old one is not taken out", async () => {
  const { r } = await rigOf();
  r.queue.push(() => toolsReply(photoSection("zzzzzzzz", { heading: "Our cups", text: "All about our cups." })));
  const none = await ask(r, "put this in it", { block: 3 });
  assert.notEqual(none.outcome, "done", JSON.stringify(none));
  assert.doesNotMatch(JSON.stringify(none.lines ?? []), /Take out/);
  assert.equal((await state(r)).draft.count, 0);
});

test("after a photo was put in it, \"it\" is the new part", async () => {
  const { r, photo } = await rigOf();
  r.queue.push(() => toolsReply(textSection()), () => toolsReply(photoSection(photo, { after: 5, section: 5 })));
  await ask(r, "I want a part about sample cakes");
  await ask(r, "put this in it", { photos: [photo] });
  await ask(r, "move it up");
  const said = tagOf(r.requests.at(-1), "conversation") as { about?: string[] }[];
  assert.ok(said[1].about?.includes("section 5"), JSON.stringify(said));
});

const definition = (type: string) => registry.find((entry) => entry.type === type);
const made = (words: string[], photos: string[] = []) => ({ type: "photo-text", title: "Photo with text", variant: "photo-start", words: [...words.map((text, at) => ({ name: `w${at}`, text, target: "" })), ...photos.map((src) => ({ name: "image", text: "A made-up photo", target: "", src }))] });

test("what is kept is told by the words a visitor reads, each place once", () => {
  const holds = holdsOf(definition("prose"), prose("Cakes", "Our **sample** cakes. See [the made-up list](/services).").content);
  const old = { key: "3", says: "Cakes", type: "prose", holds };
  assert.deepEqual(insteadOf(old, made(["Our sample cakes", "See [the made-up list](/services)"]))?.lost, ["“Cakes”"], "a small word is not found inside a longer line");
  assert.deepEqual(insteadOf(old, made(["Cakes", "our sample cakes.  See the made-up list."]))?.lost, ["the link on “the made-up list”"]);
  assert.equal(insteadOf(old, made(["Something else"])), null);
  const photo = { key: "3", says: "Cakes", type: "photo-text", holds: { ...holds, texts: [], photos: [{ src: "/images/uploads/abcd1234.webp", alt: "A cake" }], more: ["its form"] } };
  assert.deepEqual([insteadOf(photo, made(["Cakes"], ["upload:abcd1234"]))?.photos, insteadOf(photo, made(["Cakes"], ["upload:abcd1234"]))?.lost], [0, ["its form"]], "the owner's own photo is the same one on the site and in their files");
});

test("a stored draft keeps what a section stands for", async () => {
  const { parseLayouts } = await import("./edit-mode/layout.ts");
  const entries: LayoutEntry[] = [{ from: 0 }, { from: 1, removed: true }, { id: "abc123", type: "prose", content: {}, insteadOf: "1", anchor: "cakes" }];
  assert.deepEqual(parseLayouts(JSON.parse(JSON.stringify({ "/": entries })))["/"], entries);
});

test("what is asked for under a section that is replaced in the same ask stands under its replacement, new or published", async () => {
  const more = (after: number, section: number): Calls => [
    ["add_section", { design: "prose/default", after, words: [{ name: "heading", text: "Cake questions", target: "" }, { name: "paragraphs/1/text", text: "Made-up answers.", target: "" }] }],
    ["section", { section: 2, do: "move", to: section, side: "after", design: "" }],
  ];
  // A section that is new itself: its place in the draft goes with it.
  const fresh = await rigOf();
  fresh.r.queue.push(() => toolsReply(textSection()), () => toolsReply([...photoSection(fresh.photo, { after: 5, section: 5 }), ...more(5, 5)]));
  assert.equal((await ask(fresh.r, "I want a part about sample cakes")).outcome, "done");
  // One the site has published.
  const live = await rigOf([hero, prose("Our breads"), prose("Our tea"), prose("Our sample cakes", CAKES), prose("Our jam"), closing]);
  live.r.queue.push(() => toolsReply([...photoSection(live.photo), ...more(4, 4)]));
  for (const { r, photo } of [fresh, live]) {
    let done = await ask(r, "put this in it, questions under it, and the breads after it", { photos: [photo] });
    if (done.outcome === "say-back") done = await send(r, "ask/do", { held: done.held });
    assert.equal(done.outcome, "done", JSON.stringify(done));
    const shown = (await order(r)).filter((heading) => !heading.startsWith("gone: "));
    const at = shown.indexOf("Our sample cakes");
    assert.deepEqual(shown.slice(at, at + 3), ["Our sample cakes", "Our breads", "Cake questions"], JSON.stringify(shown));
  }
});
