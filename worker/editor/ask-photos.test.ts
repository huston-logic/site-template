// Photos in the conversation (design 2026-12-29, section 4): a photo sent with a message goes to the AI as a picture, is named in the thread, and
// is "this" in the ask. One sent with no words, one that is gone and one that is missing are all asked about, never refused.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ASK_LIMITS, type AskAnswer } from "./edit-mode/ask/contract.ts";
import type { TurnView } from "./edit-mode/ask/thread.ts";
import { accessToken, askTextOf, callOf, makeOwnerRig, pageOf, RIG_SITE, tagOf, toolsReply, userMessageOf, type OwnerRig } from "./edit-mode-rig.ts";
import { seedFiles } from "./test-support.ts";
import { JPEG, pdfBytes } from "./uploads-test-support.ts";

const photo = (alt: string) => ({ image: { src: "/images/team.png", alt } });
const home = JSON.stringify({ path: "/", title: "Example Co", description: "A small shop that does things well.", status: "live", blocks: [
  { type: "hero", content: { title: "Things done well", intro: "A short line about the shop." } },
  { type: "prose", content: { heading: "Our breads", paragraphs: [{ text: "Baked every morning." }] } },
  { type: "photo-text", content: { ...photo("The shop from the street"), heading: "Who we are", paragraphs: [{ text: "We have been here a while." }] } },
  { type: "gallery", content: { heading: "From the oven", photos: [photo("A loaf on a board"), photo("Rolls in a basket")] } },
  { type: "closing-cta", content: { heading: "Say hello", action: { label: "Get in touch", href: "/contact" } } },
] });
async function rigOf(names: readonly string[] = ["IMG_1", "IMG_2"]): Promise<{ r: OwnerRig; ids: string[] }> {
  const r = await makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": home }, { ai: {}, strictKv: true });
  const ids: string[] = [];
  for (const name of names) {
    const added = await r.t.store.add(JPEG, `${name}.jpg`);
    assert.ok(added.ok);
    ids.push(added.upload.id);
  }
  return { r, ids };
}
let made = 0;
async function send(r: OwnerRig, path: string, body: unknown): Promise<{ status: number; body: AskAnswer }> {
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" };
  const response = await r.handle(new Request(`${RIG_SITE}/owner/edit/${path}`, { method: "POST", headers, body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as AskAnswer };
}
const ask = (r: OwnerRig, words: string, more: Record<string, unknown> = {}) => (r.clock.advance(1000), send(r, "ask", { id: `photo-msg-${String((made += 1)).padStart(6, "0")}`, page: "/", block: null, ask: words, ...more }));
const threadOf = async (r: OwnerRig): Promise<TurnView[]> => ((await (await r.handle(new Request(`${RIG_SITE}/owner/edit/ask/thread`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }))).json()) as { thread: TurnView[] }).thread;
const picturesIn = (body: unknown): number => {
  const { content } = (body as { messages: { content: unknown }[] }).messages[0];
  return Array.isArray(content) ? content.filter((block: { type: string }) => block.type === "image").length : 0;
};
const gallery = (body: unknown): string => String((pageOf(body).sections.find((section) => section.type === "gallery" || JSON.stringify(section).includes("From the oven"))?.lists as { list?: string; id?: string }[])[0].list);
const add = (body: unknown, file: string) => ["add_item", { list: gallery(body), words: [{ name: "image", text: "A cake with sugar flowers", target: file }] }] as const;
const talked = (body: unknown) => tagOf(body, "conversation") as { owner: string; photos?: { id: string; name: string; gone?: true }[] }[];

test("a photo sent with an ask is seen, used and named in the thread, for the one credit", async () => {
  const { r, ids } = await rigOf();
  r.queue.push((body) => toolsReply([add(body, ids[0])]));
  const done = await ask(r, "put this in the gallery", { photos: [ids[0]] });
  assert.equal(done.body.outcome === "done" || done.body.outcome === "say-back", true, JSON.stringify(done.body));
  assert.equal(done.body.credits?.left, 99);
  assert.equal(picturesIn(r.requests[0]), 1);
  assert.deepEqual(tagOf(r.requests[0], "photos"), [{ picture: 1, file: ids[0], name: "IMG_1", sent: "with this ask" }]);
  assert.deepEqual((await threadOf(r))[0].photos, [{ id: ids[0], name: "IMG_1" }]);
});

test("an ask without photos carries no picture and no list of them", async () => {
  const { r } = await rigOf();
  r.queue.push(() => toolsReply([callOf.section({ section: 2, do: "move", to: 3, side: "after" })]));
  await ask(r, "move the breads down");
  assert.equal(picturesIn(r.requests[0]), 0);
  assert.ok(!userMessageOf(r.requests[0]).includes("<photos>"));
});

test("photos with no words are asked about for free, with the places on the page; the place is the next message", async () => {
  const { r, ids } = await rigOf();
  const where = await ask(r, "", { photos: ids });
  assert.deepEqual([where.status, where.body.outcome, r.requests.length, where.body.credits?.left], [200, "question", 0, 100], JSON.stringify(where.body));
  assert.equal(where.body.question, "They're in your files. Where should they go?");
  assert.deepEqual(where.body.chips, [
    { label: "Who we are", ask: "Put these photos in “Who we are”" },
    { label: "From the oven", ask: "Put these photos in “From the oven”" },
    { label: "A new part", ask: "Make a new part with these photos" },
  ]);
  r.queue.push((body) => toolsReply([add(body, ids[0]), add(body, ids[1])]));
  const put = await ask(r, where.body.chips?.[1].ask ?? "", { photos: ids, answering: true, held: where.body.held });
  assert.ok(put.body.ok, JSON.stringify(put.body));
  assert.equal(picturesIn(r.requests[0]), 2, "the same two, once each");
  assert.equal(put.body.credits?.left, 99);
  assert.equal((await threadOf(r))[0].waiting, false);
});

test("where it should go is said in words, and the photo of the question before goes along", async () => {
  const { r, ids } = await rigOf();
  const where = await ask(r, "", { photos: [ids[0]] });
  assert.equal(where.body.question, "It's in your files. Where should it go?");
  r.queue.push((body) => toolsReply([add(body, ids[0])]));
  await ask(r, "with the other bread pictures", { answering: true, held: where.body.held });
  assert.equal(picturesIn(r.requests[0]), 1);
  assert.deepEqual(tagOf(r.requests[0], "photos"), [{ picture: 1, file: ids[0], name: "IMG_1", sent: "with this ask" }]);
});

test("a part that needs a photo asks for one, and the photo alone is the answer", async () => {
  const { r, ids } = await rigOf();
  r.queue.push((body) => toolsReply([["add_item", { list: gallery(body), words: [{ name: "caption", text: "Our wedding cakes", target: "" }] }]]));
  const needs = await ask(r, "add our wedding cakes to the gallery");
  assert.equal(needs.body.outcome, "question", JSON.stringify(needs.body));
  assert.deepEqual(needs.body.button, { label: "Add photo", go: "add-photo" });
  assert.match(needs.body.question ?? "", /needs one of your photos\./);
  r.queue.push((body) => toolsReply([add(body, ids[1])]));
  const done = await ask(r, "", { photos: [ids[1]], answering: true, held: needs.body.held });
  assert.equal(r.requests.length, 2, "it goes to the AI, with what it was for");
  assert.ok(done.body.ok, JSON.stringify(done.body));
  assert.equal(talked(r.requests[1])[0].owner, "add our wedding cakes to the gallery");
  assert.equal(askTextOf(r.requests[1]), "");
  assert.match(userMessageOf(r.requests[1]), /The owner sent this photo and typed nothing/);
});

test("a photo that is gone is said by its name, with Add photo and no credit", async () => {
  const { r, ids } = await rigOf();
  r.queue.push((body) => toolsReply([add(body, ids[0])]), () => toolsReply([callOf.section({ section: 2, do: "move", to: 3, side: "after" })]));
  await ask(r, "put this in the gallery", { photos: [ids[0]] });
  await r.t.store.remove(ids[0]);
  const gone = await ask(r, "put it in who we are too", { photos: [ids[0]] });
  assert.deepEqual([gone.status, gone.body.outcome, gone.body.credits?.left, r.requests.length], [200, "question", 99, 1], JSON.stringify(gone.body));
  assert.equal(gone.body.question, "“IMG_1” isn't in your files any more. Add it again and I'll go on.");
  assert.deepEqual(gone.body.button, { label: "Add photo", go: "add-photo" });
  await ask(r, "move the breads down");
  assert.deepEqual(talked(r.requests[1])[0].photos, [{ id: ids[0], name: "IMG_1", gone: true }]);
});

test("use the second photo instead: the photos of the message before are named in order and seen again", async () => {
  const { r, ids } = await rigOf();
  r.queue.push((body) => toolsReply([add(body, ids[0])]), (body) => toolsReply([add(body, ids[1])]));
  await ask(r, "put the first of these in the gallery", { photos: ids });
  await ask(r, "use the second photo instead");
  assert.deepEqual(talked(r.requests[1])[0].photos?.map((entry) => entry.id), ids);
  assert.equal(picturesIn(r.requests[1]), 2);
  assert.deepEqual((tagOf(r.requests[1], "photos") as { sent: string }[]).map((entry) => entry.sent), ["with an earlier message", "with an earlier message"]);
});

test("photos of long ago are named and not sent again", async () => {
  const { r, ids } = await rigOf();
  const move = () => toolsReply([callOf.section({ section: 2, do: "move", to: 3, side: "after" })]);
  const back = () => toolsReply([callOf.section({ section: 3, do: "move", to: 2, side: "before" })]);
  r.queue.push(move, back, move, back, move);
  await ask(r, "move the breads down", { photos: [ids[0]] });
  for (const words of ["up again", "down", "up", "down"]) await ask(r, words);
  assert.deepEqual(r.requests.map(picturesIn), [1, 1, 1, 1, 0]);
  assert.equal(talked(r.requests[4])[0].photos?.[0].name, "IMG_1");
});

test("a bigger job keeps the message's own photos first for its plan, all twelve", async () => {
  const names = Array.from({ length: 12 }, (_, n) => `IMG_${n + 1}`);
  const { r, ids } = await rigOf(names);
  r.queue.push(() => toolsReply([callOf.size({ understood: ["A new page with your photos."], photos: [ids[11]] })]));
  const said = await ask(r, "make a page of these", { photos: ids });
  assert.equal(said.body.outcome, "say-back", JSON.stringify(said.body));
  await send(r, "ask/build", { held: said.body.held });
  assert.equal(picturesIn(r.requests[1]), ASK_LIMITS.maxPhotos);
  assert.ok(ids.every((id) => userMessageOf(r.requests[1]).includes(id)));
});

test("yes with a photo is a message, not the button", async () => {
  const { r, ids } = await rigOf();
  r.queue.push(() => toolsReply([callOf.section({ section: 2, do: "hide" }), callOf.section({ section: 4, do: "hide" })]), (body) => toolsReply([add(body, ids[0])]));
  await ask(r, "hide the breads and the gallery");
  await ask(r, "yes", { photos: [ids[0]] });
  assert.equal(r.requests.length, 2);
});

test("what is not a photo, and too many, are refused in plain words before anything is spent", async () => {
  const { r, ids } = await rigOf();
  const pdf = await r.t.store.add(pdfBytes(), "menu.pdf");
  assert.ok(pdf.ok);
  const many = await ask(r, "use these", { photos: Array.from({ length: 13 }, (_, n) => `aaaaaa${String(n).padStart(2, "0")}`) });
  assert.deepEqual([many.status, many.body.message], [400, "Up to 12 photos can go with one message. Send the rest with the next one."]);
  assert.equal((await ask(r, "use this", { photos: ["../etc"] })).status, 400);
  const file = await ask(r, "use this", { photos: [pdf.upload.id] });
  assert.equal(file.body.outcome, "question");
  assert.equal(r.requests.length, 0);
  assert.equal((await ask(r, "", { photos: [] })).status, 400);
  assert.equal(picturesIn(r.requests[0] ?? { messages: [{ content: "" }] }), 0);
  assert.ok(ids.length > 0);
});

test("a photo missing beside other changes: they are made, and a photo sent alone after it goes on from there", async () => {
  const { r, ids } = await rigOf();
  r.queue.push((body) => toolsReply([callOf.section({ section: 2, do: "move", to: 3, side: "after" }), ["add_item", { list: gallery(body), words: [{ name: "caption", text: "Our wedding cakes", target: "" }] }]]), (body) => toolsReply([add(body, ids[0])]));
  const said = await ask(r, "move the breads down and add our wedding cakes to the gallery");
  const done = said.body.outcome === "say-back" ? await send(r, "ask/do", { held: said.body.held }) : said;
  assert.equal(done.body.outcome, "partial", JSON.stringify(done.body));
  assert.deepEqual(done.body.left?.[0].button, { label: "Add photo", go: "add-photo" });
  assert.doesNotMatch(done.body.left?.[0].what ?? "", /ask again/);
  await ask(r, "", { photos: [ids[0]] });
  assert.equal(r.requests.length, 2);
});

test("as many photos as a message carries can each have a step of their own", async () => {
  const { r, ids } = await rigOf(Array.from({ length: 10 }, (_, n) => `IMG_${n + 1}`));
  r.queue.push((body) => toolsReply(ids.map((id) => add(body, id))));
  const said = await ask(r, "put these in the gallery", { photos: ids });
  assert.notEqual(said.body.outcome, "unusable", JSON.stringify(said.body));
});

test("a photo that is gone never stands in the way of what is said next", async () => {
  const { r, ids } = await rigOf();
  const where = await ask(r, "", { photos: [ids[0]] });
  await r.t.store.remove(ids[0]);
  r.queue.push(() => toolsReply([callOf.section({ section: 2, do: "move", to: 3, side: "after" })]));
  const said = await ask(r, "in the gallery", { answering: true, held: where.body.held });
  assert.equal(r.requests.length, 1, JSON.stringify(said.body));
  assert.equal(talked(r.requests[0])[0].photos?.[0].gone, true);
});

test("a swapped photo says that the words under it still tell of the old one, unless the ask changes them too", async () => {
  const captioned = home.replace('"alt":"Rolls in a basket"}', '"alt":"Rolls in a basket"},"caption":"Lemon tart."');
  const swap = async (words: boolean): Promise<AskAnswer> => {
    const r = await makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": captioned }, { ai: {}, strictKv: true });
    const added = await r.t.store.add(JPEG, "wedding cake.jpg");
    assert.ok(added.ok);
    r.queue.push((body) => {
      const told = JSON.stringify(pageOf(body));
      const [, target] = /"photo":"(p\d+)"[^{}]*\{[^{}]*"words":"Rolls in a basket"/.exec(told) ?? [];
      const [, field] = /"id":"(f\d+)"[^{}]*"words":"Lemon tart\."/.exec(told) ?? [];
      assert.ok(target && field, told);
      return toolsReply([["set_photo", { photo: target, file: added.upload.id, description: "A cake with sugar flowers", shows: "same" }], ...(words ? [["change_text", { changes: [{ field, text: "Wedding cake" }] }] as const] : [])]);
    });
    const answer = await ask(r, "use this photo instead", { photos: [added.upload.id] });
    if (!words) {
      const state = (await (await r.handle(new Request(`${RIG_SITE}/owner/edit/state?path=%2F`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }))).json()) as { draft: { changes: { text: string }[] } };
      assert.deepEqual(state.draft.changes.map((row) => row.text), ["Lemon tart, photo: new photo (A cake with sugar flowers)"], JSON.stringify(answer.body));
    }
    return answer.body;
  };
  const alone = await swap(false);
  assert.match(alone.message, /is now your photo “wedding cake”\. The words under it still say “Lemon tart”\. Not yet published\.$/, JSON.stringify(alone));
  assert.doesNotMatch(JSON.stringify(await swap(true)), /still say/);
});

test("a photo added to a gallery is told by the part it is in, and the page goes to the photo itself", async () => {
  const { r, ids } = await rigOf();
  r.queue.push((body) => toolsReply([add(body, ids[0])]));
  const { body } = await ask(r, "put this in the gallery", { photos: [ids[0]] });
  assert.equal(body.message, "Changed: A new photo in “From the oven” on Home, showing “A cake with sugar flowers”, not yet published.");
  assert.match(String(body.tour?.[0].pointer), /^\/blocks\/3\/content\/photos\/@[a-z0-9]+\/image$/);
  assert.equal(body.tour?.[0].section, "3");
});
