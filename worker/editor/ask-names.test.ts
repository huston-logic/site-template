// What an ask calls things (docs/EDITING.md, "One conversation"): what still fits is a number that can't be read as what a list holds, an entry goes by
// what a visitor reads on it, and one of two with the same name says which. The AI's answers are its own, from a first-time owner's session, with
// made-up words.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import { askSystem, planSystem } from "./edit-mode/ask/prompt.ts";
import { accessToken, makeOwnerRig, RIG_SITE, noteHeld, pageOf, tagOf, toolsReply, withHeld, type OwnerRig } from "./edit-mode-rig.ts";
import { idOf, OWNER, runCalls } from "./steps-test-support.ts";
import { makeTestEditor, seedFiles, seedSite, type TestEditor } from "./test-support.ts";
import { JPEG } from "./uploads-test-support.ts";

const photo = (alt: string, caption?: string) => ({ image: { src: "/images/team.png", alt }, ...(caption === undefined ? {} : { caption }) });
const PLATE = "Made-up still life: a candle in front of a plate, with a long soft shadow";
const JUG = "Made-up still life: a tall jug beside two small cups in morning light";
const PHOTOS = [photo("Made-up still life: a vase and two pears", "Morning buns."), photo("Made-up still life: three lemons", "Lemon tart."), photo(JUG), photo("Made-up still life: a stack of books", "Rye loaves."), photo(PLATE, "Almond slices."), photo("A round stool")];
const gallery = (photos: unknown[] = PHOTOS) => ({ type: "gallery", variant: "three-column", content: { heading: "From our counter", photos } });
const prose = (heading: string) => ({ type: "prose", content: { heading, paragraphs: [{ text: `All about ${heading.toLowerCase()}.` }] } });
const hero = { type: "hero", content: { title: "Things done well", intro: "A short line." } };
const closing = { type: "closing-cta", content: { heading: "Say hello", action: { label: "Get in touch", href: "/contact" } } };
const homeOf = (...blocks: unknown[]) => JSON.stringify({ path: "/", title: "Example Co", description: "A made-up shop for this test.", status: "live", blocks });
const siteOf = (...blocks: unknown[]): TestEditor => makeTestEditor({ github: seedSite({ "src/content/pages/home.json": homeOf(hero, ...blocks, closing) }) });
const rigOf = (...blocks: unknown[]): Promise<OwnerRig> => makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": homeOf(hero, ...blocks, closing) }, { ai: {}, strictKv: true });

async function ask(r: OwnerRig, words: string, more: Record<string, unknown> = {}, path = "ask"): Promise<AskAnswer> {
  r.t.kv.resetRequest();
  r.clock.advance(20_000);
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" };
  const body = path === "ask" ? { page: "/", block: null, ask: words, ...more } : more;
  return noteHeld(r, (await (await r.handle(new Request(`${RIG_SITE}/owner/edit/${path}`, { method: "POST", headers, body: JSON.stringify(withHeld(r, path, body)) }))).json()) as AskAnswer);
}
async function photoFile(r: OwnerRig): Promise<string> {
  const added = await r.t.store.add(JPEG, "wedding cake.jpg");
  assert.ok(added.ok);
  return added.upload.id;
}
interface Told { section: number; heading?: string; called?: string; copy_of?: number; lists?: { list: string; items: { item: number; called?: string; was?: string }[] }[] }
const sectionsIn = (body: unknown): Told[] => pageOf(body).sections as unknown as Told[];
const stateOf = async (t: TestEditor) => { t.kv.resetRequest(); const { data } = await t.editor.editState(OWNER, "/"); assert.ok(data); return data; };
type Calls = Parameters<typeof runCalls>[1];
const item = (word: string, n: number, does: Record<string, unknown>): Calls => (map) => [["item", { list: idOf(map.lists, (list) => list.word === word), item: n, to: 0, side: "none", ...does }]];

// ---- What still fits ----

test("how many more fit is said so that it can't be read as how many there may be, and only 0 is full", async () => {
  const r = await rigOf(gallery(), { type: "legal-sections", content: { sections: [{ heading: "What I keep", body: "Nothing at all." }] } });
  r.queue.push(() => toolsReply([["ask_owner", { question: "Which one?", choices: [] }]]));
  await ask(r, "put this one in the gallery too");
  const sent = JSON.stringify(pageOf(r.requests.at(-1)));
  assert.match(sent, /"each_item":"Photo","more_that_fit":6,/);
  assert.match(sent, /"more_buttons_that_fit":\d/);
  assert.doesNotMatch(sent, /room_for/);
  assert.equal((sectionsIn(r.requests.at(-1))[2] as { more_buttons_that_fit?: number }).more_buttons_that_fit, undefined, "a policy takes no buttons, which is not a full row");
  const given = { offer: { menu: true, style: true, files: true, catalog: false }, tags: ["page"], voice: null, context: undefined };
  for (const system of [askSystem(given), planSystem(given)]) assert.match(system, /"more_that_fit" and "more_buttons_that_fit" say how many can still be added to the ones that are there\. A list or a row of buttons is full only when its number is 0;/);
  assert.match(askSystem(given), /Taking something out is only ever one of the choices/);
});

// ---- A list's entries ----

test("a photo that is taken out goes by its caption, never by the description a visitor can't see", async () => {
  const r = await rigOf(gallery());
  const file = await photoFile(r);
  r.queue.push((body) => {
    const list = sectionsIn(body)[1].lists?.[0].list;
    return toolsReply([["item", { list, item: 5, do: "remove", to: 0, side: "none" }], ["add_item", { list, words: [{ name: "image", text: "A made-up wedding cake", target: file }] }]]);
  });
  const said = await ask(r, "The almond slices photo");
  assert.equal(said.outcome, "say-back", JSON.stringify(said));
  assert.deepEqual(said.lines, ["Take out the photo “Almond slices”", "A new photo in “From our counter” on Home, showing “A made-up wedding cake”"]);
  const done = await ask(r, "", {}, "ask/do");
  assert.deepEqual(done.did, ["The photo “Almond slices” is taken out", "A new photo in “From our counter” on Home, showing “A made-up wedding cake”"]);
  assert.doesNotMatch(JSON.stringify([said, done]), /still life/);
});

test("a photo with no caption goes by its place and its part, and then, short, by what it shows", async () => {
  const taken = await runCalls(siteOf(gallery()), item("Photo", 3, { do: "remove" }));
  assert.deepEqual(taken.lines, ["Take out photo 3 in “From our counter” (“Made-up still life: a tall jug beside two small cups in…”)"]);
  assert.equal(taken.run.did[0], "Photo 3 in “From our counter” (“Made-up still life: a tall jug beside two small cups in…”) is taken out");
  assert.equal(taken.run.landed[0].back, "Photo 3 in “From our counter” (“Made-up still life: a tall jug beside two small cups in…”) is back");
  const moved = await runCalls(siteOf(gallery()), item("Photo", 1, { do: "move", to: 6, side: "after" }));
  assert.equal(moved.run.did[0], "The photo “Morning buns” is now just below photo 6 in “From our counter” (“A round stool”)");
  const added = await runCalls(siteOf(gallery()), item("Photo", 1, { do: "hide" }));
  assert.equal(added.run.landed[0].back, "The photo “Morning buns” shows again");
});

test("the AI is given the name of what has none of its own, so that it can offer it by that", async () => {
  const r = await rigOf(gallery());
  r.queue.push(() => toolsReply([["ask_owner", { question: "Which one?", choices: [] }]]));
  await ask(r, "take one of the photos out");
  const items = sectionsIn(r.requests.at(-1))[1].lists?.[0].items ?? [];
  assert.deepEqual(items.map((entry) => entry.called), [undefined, undefined, "photo 3 in “From our counter” (“Made-up still life: a tall jug beside two small cups in…”)", undefined, undefined, "photo 6 in “From our counter” (“A round stool”)"]);
});

test("Your changes, Undo and an ask name an entry by one rule", async () => {
  const t = siteOf(gallery());
  await runCalls(t, item("Photo", 5, { do: "remove" }));
  const first = await stateOf(t);
  assert.equal(first.draft.changes?.[0].text, "Took out photo 5: Almond slices.");
  assert.equal(first.history?.undo, "took out the photo “Almond slices” on Home");
  await runCalls(t, item("Photo", 3, { do: "remove" }));
  const second = await stateOf(t);
  await runCalls(t, item("Photo", 1, { do: "hide" }));
  assert.equal((await stateOf(t)).history?.undo, "hid the photo “Morning buns” on Home");
  assert.ok(second.draft.changes?.some((row) => row.text === "Took out photo 3 in “From our counter” (“Made-up still life: a tall jug beside two small cups in…”)"), JSON.stringify(second.draft.changes));
});

test("two entries with the same words say which: the copy, the second, and the part it is in", async () => {
  const t = siteOf(gallery());
  await runCalls(t, item("Photo", 5, { do: "duplicate" }));
  const copy = await runCalls(t, item("Photo", 6, { do: "remove" }));
  assert.deepEqual(copy.lines, ["Take out the second photo “Almond slices” (the copy)"]);
  assert.equal(copy.run.did[0], "The second photo “Almond slices” (the copy) is taken out");
  const twice = siteOf(gallery([photo("One", "Buns."), photo("Two", "Buns"), photo("Three", "Tarts")]));
  assert.deepEqual((await runCalls(twice, item("Photo", 1, { do: "hide" }))).lines, ["Hide the first photo “Buns”"]);
  const steps = (heading: string, second: string) => ({ type: "steps", content: { heading, steps: [{ lead: "Call me", body: "We talk." }, { lead: second, body: "We nap." }, { lead: `${second} more`, body: "We nap." }] } });
  assert.deepEqual((await runCalls(siteOf(steps("Orders", "Bake"), steps("Visits", "Rest")), item("Step", 1, { do: "hide" }))).lines, ["Hide the step “Call me” in “Orders”"]);
});

// ---- Parts of a page ----

test("the copy of a part is told from the part it was made from, to the owner and to the AI", async () => {
  const r = await rigOf(gallery(), prose("Wedding cakes"), prose("Our tea"));
  r.queue.push(
    () => toolsReply([["section", { section: 3, do: "duplicate", to: 0, side: "none", design: "" }]]),
    () => toolsReply([["section", { section: 4, do: "remove", to: 0, side: "none", design: "" }]]),
    () => toolsReply([["section", { section: 3, do: "hide" }]]),
  );
  assert.equal((await ask(r, "duplicate the wedding cakes")).message, "Changed: “Wedding cakes” has a copy right below it, not yet published.");
  const said = await ask(r, "take out the copy you made");
  const [, , original, copy] = sectionsIn(r.requests.at(-1));
  assert.deepEqual([original.called, original.copy_of], ["the first “Wedding cakes”", undefined]);
  assert.deepEqual([copy.called, copy.copy_of], ["the second “Wedding cakes” (the copy)", 3]);
  assert.deepEqual(said.lines, ["Take out the second “Wedding cakes” (the copy)"]);
  const done = await ask(r, "", {}, "ask/do");
  assert.equal(done.message, "Changed: The second “Wedding cakes” (the copy) is taken out, not yet published.");
  const alone = await ask(r, "hide the cakes");
  assert.deepEqual(alone.lines, ["Hide “Wedding cakes”"], "one is left, so its words are enough");
  assert.deepEqual((tagOf(r.requests.at(-1), "conversation") as { did?: string[] }[])[1].did, ["The second “Wedding cakes” (the copy) is taken out"]);
});

test("two published parts with one name say which, wherever a part is named", async () => {
  const site = () => siteOf(prose("Our cakes"), prose("Our tea"), prose("Our cakes"));
  const made = async (calls: Calls) => { const ran = await runCalls(site(), calls); return [ran.lines[0], ran.run.did[0], ran.run.landed[0].back]; };
  assert.deepEqual(await made(() => [["section", { section: 4, do: "hide" }]]), ["Hide the second “Our cakes”", "The second “Our cakes” is hidden now", "The second “Our cakes” shows again"]);
  assert.deepEqual(await made(() => [["section", { section: 3, do: "move", to: 4, side: "after" }]]), ["Move “Our tea” to just below the second “Our cakes”", "“Our tea” is now just below the second “Our cakes”", "“Our tea” is back where it was"]);
  assert.equal((await made(() => [["button", { do: "add", section: 2, words: "Order one", goes_to: "/contact" }]]))[1], "A new button under the first “Our cakes”: “Order one”, going to Contact");
  assert.equal((await made(() => [["add_section", { design: "prose/default", after: 4, words: [{ name: "heading", text: "Our jam", target: "" }, { name: "paragraphs/1/text", text: "All about jam.", target: "" }] }]]))[1], "A new part on Home, under the second “Our cakes”: “Our jam”");
  const t = site();
  await runCalls(t, () => [["section", { section: 4, do: "remove" }]]);
  const data = await stateOf(t);
  assert.equal(data.draft.changes?.[0].text, "Removed this part of the page: the second “Our cakes”");
  assert.equal(data.history?.undo, "removed this part of the page: the second “Our cakes” from Home");
});

test("a button of a duplicated part says which part it is in", async () => {
  const offer = { type: "photo-text", variant: "photo-start", content: { heading: "Bread", image: { src: "/images/team.png", alt: "A made-up loaf" }, paragraphs: [{ text: "Slow bread." }], action: { label: "Order a loaf", href: "/contact" } } };
  const t = siteOf(offer);
  await runCalls(t, () => [["section", { section: 2, do: "duplicate" }]]);
  const ran = await runCalls(t, (map) => [["button", { do: "change", button: [...map.buttons.keys()][1], words: "Order two" }]]);
  assert.equal(ran.run.did[0], "The button “Order a loaf” in the second “Bread” (the copy) now says “Order two”");
});

test("after a change is taken back in the same ask, a part is named as it then stands", async () => {
  const r = await rigOf(prose("Our cakes"), prose("Our tea"));
  r.queue.push(() => toolsReply([["section", { section: 2, do: "duplicate" }]]), () => toolsReply([["take_back", {}], ["section", { section: 2, do: "move", to: 4, side: "after" }]]));
  await ask(r, "duplicate the cakes");
  const done = await ask(r, "no, move it down instead");
  assert.deepEqual(done.did, ["Taken back. The copy of “Our cakes” is gone", "“Our cakes” is now just below “Our tea”"]);
});

test("a photo with no words can go to either of two parts with one name", async () => {
  const r = await rigOf(gallery(), gallery([photo("One", "Buns"), photo("Two", "Tarts")]));
  const file = await photoFile(r);
  const said = await ask(r, "", { photos: [file] });
  assert.deepEqual(said.chips?.slice(0, 2), [{ label: "The first “From our counter”", ask: "Put this photo in the first “From our counter”" }, { label: "The second “From our counter”", ask: "Put this photo in the second “From our counter”" }]);
});
