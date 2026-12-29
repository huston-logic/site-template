// A part of an ask that is on another page is one button that goes there with the same words, and a full list can be built bigger by a tap
// (design 2026-12-29, sections 2, 5 and 10).
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import { mockRunner } from "./edit-mode/ask/big-build.ts";
import { accessToken, callOf, makeOwnerRig, RIG_SITE, toolsReply, userMessageOf, type OwnerRig } from "./edit-mode-rig.ts";
import { seedFiles } from "./test-support.ts";

const photo = (alt: string) => ({ image: { src: "/images/team.png", alt } });
const prose = (heading: string) => ({ type: "prose", content: { heading, paragraphs: [{ text: `All about ${heading.toLowerCase()}.` }] } });
const file = (path: string, title: string, blocks: unknown[]) => JSON.stringify({ path, title, description: `${title}, a small shop that does things well.`, status: "live", menu: { label: title.split(" ")[0], order: 10, places: ["header"] }, blocks });
const pages = {
  "src/content/pages/home.json": file("/", "Home of Example Co", [{ type: "hero", content: { title: "Things done well" } }, prose("Our breads"), { type: "gallery", content: { heading: "From the oven", photos: [photo("A loaf"), photo("Rolls")] } }]),
  "src/content/pages/about.json": file("/about", "About Example Co", [{ type: "hero", content: { title: "Who I am" } }, prose("How it started")]),
};
const rigOf = (big = false) => makeOwnerRig({ ...seedFiles(), ...pages }, { ai: big ? { bigAsks: { perMonth: 2, selfServe: false } } : {}, strictKv: true, ...(big ? { bigRunner: mockRunner() } : {}) });
let made = 0;
async function send(r: OwnerRig, path: string, body: unknown): Promise<{ status: number; body: AskAnswer }> {
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" };
  const response = await r.handle(new Request(`${RIG_SITE}/owner/edit/${path}`, { method: "POST", headers, body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as AskAnswer };
}
const ask = (r: OwnerRig, words: string, more: Record<string, unknown> = {}) => (r.clock.advance(1000), send(r, "ask", { id: `elsewhere-${String((made += 1)).padStart(6, "0")}`, page: "/", block: null, ask: words, ...more }));
const away = (what: string, page: string) => ["leave_out", { what, kind: "person", page }] as const;

test("a thing on another page: the reply names the page and gives one button with the same words", async () => {
  const r = await rigOf();
  r.queue.push(() => toolsReply([away("Change the heading “How it started”.", "/about")]));
  const said = await ask(r, "call how it started our story");
  assert.deepEqual([said.body.outcome, said.body.message], ["nothing", "That is on another page of your site:"]);
  assert.deepEqual(said.body.left, [{ what: "Change the heading “How it started”. That is on your About page.", button: { label: "Open About and do it there", go: "open-page", page: "/about", ask: "call how it started our story" } }]);
  assert.equal([...r.t.kv.store.keys()].some((key) => key.startsWith("askout:")), false, "nothing for a person to do");
  r.queue.push(() => toolsReply([callOf.section({ section: 2, do: "move", to: 1, side: "after" })]));
  await ask(r, "call how it started our story", { page: "/about" });
  assert.match(userMessageOf(r.requests[1]), /"on_page":"\/"/);
});

test("part here and part there: what is here is done, and the button carries only the other part", async () => {
  const r = await rigOf();
  r.queue.push(() => toolsReply([callOf.section({ section: 2, do: "move", to: 3, side: "after" }), away("Change the heading “How it started” to “Our story”.", "/about")]));
  const said = await ask(r, "move the breads down and call how it started our story");
  const all = said.body.outcome === "say-back" ? await send(r, "ask/do", { held: said.body.held }) : said;
  assert.equal(all.body.outcome, "partial", JSON.stringify(all.body));
  assert.equal(all.body.left?.[0].button?.ask, "Change the heading “How it started” to “Our story”.");
});

test("the button never sends an address, a number or a page's name the owner did not give: the owner's own words go in their place", async () => {
  const guesses = ["Add the Facebook page https://facebook.com/some-guess.", "Add the Facebook page some-guess.", "Link it to some-guess.com/menu.", "Link it to [the menu](some-guess.example).", "Write to hello at some guess dot com.", "Put the number (555) 010-4477 there.", "Put five five five oh one oh four four double seven there.", "Raise the prices by 12."];
  const words = "move the breads down and on about add our facebook page";
  for (const guess of guesses) {
    const r = await rigOf();
    r.queue.push(() => toolsReply([callOf.section({ section: 2, do: "move", to: 3, side: "after" }), away(guess, "/about")]));
    const said = await ask(r, words);
    const all = said.body.outcome === "say-back" ? await send(r, "ask/do", { held: said.body.held }) : said;
    assert.equal(all.body.left?.[0].button?.ask, words, guess);
  }
});

test("what the owner gave, in this message or an earlier one, goes along", async () => {
  const r = await rigOf();
  r.queue.push(() => toolsReply([callOf.left("That needs a person.")]), () => toolsReply([callOf.section({ section: 2, do: "move", to: 3, side: "after" }), away("Link the menu to https://www.example.com/menu, and say “20 years”. Call 555 010 4477.", "/about")]));
  await ask(r, "our menu is at example.com/menu");
  const said = await ask(r, "move the breads down, and on about link the menu, say 20 years, and put (555) 010-4477");
  const all = said.body.outcome === "say-back" ? await send(r, "ask/do", { held: said.body.held }) : said;
  assert.equal(all.body.left?.[0].button?.ask, "Link the menu to https://www.example.com/menu, and say “20 years”. Call 555 010 4477.");
});

test("a step that names another page is not made on this one", async () => {
  const r = await rigOf();
  const [name, input] = callOf.section({ section: 2, do: "move", to: 1, side: "after" });
  r.queue.push(() => toolsReply([[name, { ...input, page: "About" }]]));
  const said = await ask(r, "move how it started up");
  assert.equal(said.body.left?.[0].button?.page, "/about", JSON.stringify(said.body));
});

test("this page, or no page there is, is no other page", async () => {
  for (const page of ["", "/", "/nowhere"]) {
    const r = await rigOf();
    r.queue.push(() => toolsReply([away("Take card payments.", page)]));
    const said = await ask(r, "let people pay by card");
    assert.deepEqual(said.body.left, [{ what: "Take card payments.", kind: "person" }], page);
  }
});

test("a full list: Build it for me by a tap, in our own words, for nothing", async () => {
  const r = await rigOf(true);
  const offered = await send(r, "ask/offer", { page: "/", block: 2, list: "/photos", limit: 12 });
  assert.deepEqual([offered.status, offered.body.outcome, offered.body.words, offered.body.credits?.left], [200, "big", "A version of “From the oven” that holds more than 12 photos", 100], JSON.stringify(offered.body));
  assert.equal(offered.body.bigBuild?.perMonth ?? 2, 2);
  assert.equal(r.requests.length, 0);
  r.t.kv.resetRequest();
  const started = await send(r, "ask/big/start", {});
  assert.equal(started.status, 200, JSON.stringify(started.body));
});

test("where nothing can be built the offer says what is left, and a list that is not there is refused", async () => {
  const r = await rigOf();
  const none = await send(r, "ask/offer", { page: "/", block: 2, list: "/photos", limit: 12 });
  assert.deepEqual([none.status, none.body.ok], [200, false]);
  assert.match(none.body.message, /Duplicate this part/);
  const big = await rigOf(true);
  for (const body of [{ page: "/", block: 9, list: "/photos", limit: 2 }, { page: "/", block: 2, list: "/nothing", limit: 2 }, { page: "/", block: 2, list: "/photos", limit: 0 }, {}]) assert.equal((await send(big, "ask/offer", body)).status, 400, JSON.stringify(body));
});

test("asked for one more than a full list holds: a bigger one is offered only while a build could start", async () => {
  const items = Array.from({ length: 6 }, (_, n) => ({ lead: `Step ${n + 1}.`, body: "Do this." }));
  const full = { ...pages, "src/content/pages/home.json": file("/", "Home of Example Co", [{ type: "hero", content: { title: "Things done well" } }, { type: "steps", content: { heading: "How it works", steps: items } }]) };
  const said = async (big: boolean): Promise<AskAnswer> => {
    const r = await makeOwnerRig({ ...seedFiles(), ...full }, { ai: big ? { bigAsks: { perMonth: 2, selfServe: false } } : {}, strictKv: true, ...(big ? { bigRunner: mockRunner() } : {}) });
    r.queue.push((body) => toolsReply([["add_item", { list: /"list":"(l\d+)"/.exec(userMessageOf(body))?.[1] ?? "", words: [{ name: "lead", text: "Last step.", target: "" }, { name: "body", text: "Eat it.", target: "" }] }]]));
    return (await ask(r, "add a last step: eat it", { block: 1 })).body;
  };
  const [could, not] = [await said(true), await said(false)];
  assert.equal(could.left?.[0].button?.go, "build", JSON.stringify(could));
  assert.equal(could.left?.[0].button?.list, "/steps");
  assert.notEqual(not.left?.[0].button?.go, "build", JSON.stringify(not));
});
