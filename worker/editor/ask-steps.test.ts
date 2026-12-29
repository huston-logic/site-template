// What stands between the AI's calls and the site (build 13, 5.2 and 5.3): ids only from this request, words by the field's own rules,
// addresses only from the list or safe, a change of several parts said back and held, done once, and never published.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import { ASK_LIMITS } from "./edit-mode/ask/contract.ts";
import { accessToken, callOf, makeOwnerRig, noteHeld, pageOf, RIG_SITE, toolsReply, userMessageOf, withHeld, type OwnerRig } from "./edit-mode-rig.ts";
import type { AskMap } from "./edit-mode/ask/context.ts";
import type { EditStateData } from "./edit-mode/drafts.ts";
import { colorUses } from "../../src/brand/color-uses.ts";
import { idOf, OWNER, runCalls } from "./steps-test-support.ts";
import { makeTestEditor, seedFiles, seedSite } from "./test-support.ts";
import { JPEG } from "./uploads-test-support.ts";

const home = JSON.stringify({
  path: "/",
  title: "Example Co",
  description: "A small shop that does things well.",
  status: "live",
  blocks: [
    { type: "hero", content: { title: "Things done well", intro: "A short line about the shop." } },
    { type: "prose", content: { heading: "Who we are", paragraphs: [{ text: "We have been here a while." }] } },
    { type: "closing-cta", content: { heading: "Say hello", action: { label: "Get in touch", href: "/contact" } } },
  ],
});
const GONE = "That waited too long, so the page may have changed.";
const rig = () => makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": home }, { ai: {}, strictKv: true });
async function send<T = AskAnswer>(r: OwnerRig, path: string, body: unknown): Promise<{ status: number; body: T }> {
  r.t.kv.resetRequest();
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" };
  const response = await r.handle(new Request(`${RIG_SITE}/owner/edit/${path}`, { method: "POST", headers, body: JSON.stringify(withHeld(r, path, body)) }));
  return { status: response.status, body: noteHeld(r, (await response.json()) as T) };
}
const ask = (r: OwnerRig, words: string, more: Record<string, unknown> = {}) => (r.clock.advance(20_000), send(r, "ask", { page: "/", block: null, ask: words, ...more }));
interface State { draft: { count: number; edits: { page: string; pointer: string; value: unknown }[] }; history: { undo: string | null }; sections?: unknown }
const state = async (r: OwnerRig): Promise<State> => (await (await r.handle(new Request(`${RIG_SITE}/owner/edit/state?path=%2F`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }))).json()) as State;
const fieldId = (body: unknown, words: string): string => {
  const found = new RegExp(`"id":"(f\\d+)"[^{}]*"words":"${words}`).exec(userMessageOf(body))?.[1];
  assert.ok(found, words);
  return found;
};
const buttonId = (body: unknown): string => String((pageOf(body).sections[2].buttons as { button: string }[])[0].button);

test("two changes are said back, land together on Do it as one step, and nothing is ever published", async () => {
  const r = await rig();
  r.queue.push((body) => toolsReply([callOf.words([fieldId(body, "Things done"), "Done well"]), callOf.section({ section: 2, do: "hide" })]));
  const said = await ask(r, "shorten the headline and hide who we are");
  assert.equal(said.body.outcome, "say-back", JSON.stringify(said.body));
  assert.equal(said.body.message, "Here is what will change:");
  assert.deepEqual(said.body.lines, ["Headline on Home: “Done well”", "Hide “Who we are”"]);
  assert.equal(said.body.blank, undefined);
  assert.equal((await state(r)).draft.count, 0);
  const done = await send(r, "ask/do", {});
  assert.equal(done.body.outcome, "done", JSON.stringify(done.body));
  assert.equal(done.body.credits?.left, 99);
  assert.equal(r.requests.length, 1);
  assert.equal((await state(r)).draft.count, 2);
  assert.match((await state(r)).history.undo ?? "", /^2 changes you asked for$/);
  await send(r, "history", { action: "undo" });
  assert.equal((await state(r)).draft.count, 0, "one Undo");
  assert.equal(r.t.github.pulls.length + r.t.github.issues.length, 0);
});

test("a held ask is gone after an hour, after Cancel, and when the site changed under it", async () => {
  const hold = async () => {
    const r = await rig();
    r.queue.push(() => toolsReply([callOf.section({ section: 2, do: "hide" })]));
    assert.equal((await ask(r, "hide who we are, please, for now")).body.outcome, "say-back");
    return r;
  };
  const late = await hold();
  // The store drops it by itself (the fake has no clock, so the time it was given is read, then the drop is played).
  const held = late.t.kv.puts.filter((put) => put.key.startsWith("askheld:"));
  assert.deepEqual(held.map((put) => put.ttl), [3600]);
  late.t.kv.store.delete(held[0].key);
  assert.equal((await send(late, "ask/do", {})).body.message, GONE);
  const cancelled = await hold();
  assert.equal((await send(cancelled, "ask/cancel", {})).status, 200);
  assert.equal((await send(cancelled, "ask/do", {})).status, 400);
  const moved = await hold();
  // Published another way while the ask waited, such as by chat: the numbers it holds may mean other things now.
  const changed = JSON.parse(home) as { blocks: unknown[] };
  changed.blocks.splice(1, 1);
  moved.t.github.commitToMain({ "src/content/pages/home.json": JSON.stringify(changed) });
  const refused = await send(moved, "ask/do", {});
  assert.deepEqual([refused.status, refused.body.message], [400, "Your site changed since you asked, so nothing was done."]);
  assert.equal((await send(moved, "ask/do", {})).body.message, GONE);
});

const hide = (section: number) => (body: unknown) => toolsReply([callOf.section({ section, do: "hide" }), callOf.words([fieldId(body, "Things done"), "Done well"])]);

test("Do it, an answer and Cancel are for the say-back that is on that screen, never for a newer one", async () => {
  const r = await rig();
  r.queue.push(hide(2), hide(3));
  const first = await ask(r, "hide who we are and the top");
  const second = await ask(r, "hide the end and the top");
  assert.ok(first.body.held && second.body.held && first.body.held !== second.body.held);
  for (const body of [{ held: first.body.held }, { held: undefined }]) {
    const old = await send(r, "ask/do", body);
    assert.deepEqual([old.status, old.body.message, old.body.held], [400, "You asked for something else after this, so this was not done.", undefined]);
  }
  await send(r, "ask/cancel", { held: first.body.held });
  assert.equal((await state(r)).draft.count, 0);
  assert.equal((await send(r, "ask/do", { held: second.body.held })).body.outcome, "done");
  assert.deepEqual((await state(r)).draft.edits.map((edit) => edit.pointer).sort(), ["/blocks/0/content/title", "/blocks/2/hidden"]);

  // The same for words typed as an answer: a newer question waits for its own, and no AI is asked.
  const words = ["add_section", { page: "/", design: "prose/default", after: 2, words: [{ name: "heading", text: "Catering", target: "" }] }] as const;
  const q = await rig();
  q.queue.push(hide(2), () => toolsReply([[words[0], Object.fromEntries(Object.entries(words[1]).filter(([key]) => key !== "page"))]]));
  const said = await ask(q, "hide who we are and the top");
  assert.equal((await ask(q, "add a part about catering")).body.outcome, "question");
  const stray = await ask(q, "Pastries for the team.", { answering: true, held: said.body.held });
  assert.deepEqual([stray.status, stray.body.outcome], [400, "refused"]);
  assert.equal(q.requests.length, 2);
  assert.equal((await ask(q, "Pastries for the team.", { answering: true })).body.outcome, "done");
});

test("a second press of Do it, when the first answer was lost, gets that same answer and makes nothing twice", async () => {
  const r = await rig();
  r.queue.push(hide(2));
  const said = await ask(r, "hide who we are and the top");
  const done = await send(r, "ask/do", {});
  const again = await send(r, "ask/do", { held: said.body.held });
  assert.deepEqual([again.status, again.body.outcome, again.body.message, again.body.did], [200, "done", done.body.message, done.body.did]);
  assert.equal((await state(r)).draft.count, 2);
});

test("a held ask is dropped when what it would change is no longer what it was, and only then", async () => {
  const blocks = (JSON.parse(home) as { blocks: unknown[] }).blocks;
  const two = (names: string[]) => JSON.stringify({ ...(JSON.parse(home) as object), blocks: [blocks[0], ...names.map((heading) => ({ type: "prose", content: { heading, paragraphs: [{ text: `All about ${heading.toLowerCase()}.` }] } })), blocks[2]] });
  const made = async () => {
    const r = await makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": two(["Our breads", "Our cakes"]) }, { ai: {}, strictKv: true });
    r.queue.push(() => toolsReply([callOf.section({ section: 2, do: "hide" })]));
    assert.equal((await ask(r, "hide the breads")).body.outcome, "say-back");
    return r;
  };
  const swapped = await made();
  swapped.t.github.commitToMain({ "src/content/pages/home.json": two(["Our cakes", "Our breads"]) });
  assert.match((await send(swapped, "ask/do", {})).body.message, /^Your site changed since you asked/);
  const tapped = await made();
  await send(tapped, "draft", { page: "/", pointer: "/blocks/1/content/heading", value: "Our new breads" });
  assert.match((await send(tapped, "ask/do", {})).body.message, /^Your site changed since you asked/);
  const elsewhere = await made();
  await send(elsewhere, "draft", { page: "settings:business", pointer: "/serviceArea", value: "The whole valley" });
  assert.equal((await send(elsewhere, "ask/do", {})).body.outcome, "done");
});

test("a button goes only to a place on the list or a safe address", async () => {
  for (const goes_to of ["javascript:alert(1)", "/no-such-page", "spot99", "//evil.example", "<script>"]) {
    const r = await rig();
    r.queue.push(() => toolsReply([callOf.button({ section: 3, words: "Look", goes_to })]));
    const answer = await ask(r, "add a button there");
    assert.ok(["nothing", "unusable"].includes(answer.body.outcome), `${goes_to}: ${answer.body.outcome}`);
    assert.equal((await state(r)).draft.count, 0, goes_to);
  }
  const r = await rig();
  r.queue.push((body) => toolsReply([callOf.button({ do: "change", section: 3, button: buttonId(body), goes_to: "https://example.org/menu" })]));
  const good = await ask(r, "make the button go to example.org/menu", { block: 2 });
  assert.equal(good.body.outcome, "done", JSON.stringify(good.body));
  // An address said without its s is the secure one, as the visitor's browser needs it.
  r.queue.push((body) => toolsReply([callOf.button({ do: "change", section: 3, button: buttonId(body), goes_to: "http://example.org/cakes" })]));
  await ask(r, "no, example.org/cakes", { block: 2 });
  assert.deepEqual((await state(r)).draft.edits.map((edit) => edit.value), ["https://example.org/cakes"]);
});

test("words may use only the marks their field allows, and no markup or placeholder", async () => {
  for (const text of ["<img src=x>", "[[Business name]]"]) {
    const r = await rig();
    r.queue.push((body) => toolsReply([callOf.words([fieldId(body, "Example Co"), text])]));
    const answer = await ask(r, "change the title on Google", { block: 0 });
    assert.equal(answer.body.outcome, "nothing", `${text}: ${JSON.stringify(answer.body)}`);
    assert.equal((await state(r)).draft.count, 0, text);
  }
  // Bold where the field takes none is only the words.
  const r = await rig();
  r.queue.push((body) => toolsReply([callOf.words([fieldId(body, "Example Co"), "**Bold** name"])]));
  assert.equal((await ask(r, "change the title on Google")).body.outcome, "done");
  assert.deepEqual((await state(r)).draft.edits.map((edit) => edit.value), ["Bold name"]);
});

test("a part that cannot be done never stops the others: they land, and it is named with what it needs", async () => {
  const r = await rig();
  r.queue.push((body) => toolsReply([callOf.words([fieldId(body, "Things done"), "Done well"]), callOf.left("Online ordering needs to be set up by a person.")]));
  const answer = await ask(r, "make this punchier and add online ordering", { block: 0 });
  assert.equal(answer.body.outcome, "partial", JSON.stringify(answer.body));
  assert.equal(answer.body.message, "Changed: Headline on Home is now “Done well”, not yet published.");
  assert.deepEqual(answer.body.left, [{ what: "Online ordering needs to be set up by a person.", kind: "person" }]);
  assert.equal((await state(r)).draft.count, 1);
  const sent = await send<{ ok: boolean }>(r, "ask/send", {});
  assert.equal(sent.body.ok, true);
  assert.match(r.t.github.issues[0].body, /Online ordering needs to be set up by a person/);
});

test("more steps than one answer holds are made in two parts, and a question beside a change changes nothing", async () => {
  const many = await rig();
  many.queue.push(() => toolsReply(Array.from({ length: ASK_LIMITS.maxSteps + 1 }, (_, n) => callOf.closure({ from: `2026-02-${10 + n}`, to: `2026-02-${10 + n}` }))));
  const answer = await ask(many, "closed on a lot of days");
  assert.equal(answer.body.outcome, "say-back", JSON.stringify(answer.body));
  assert.equal(answer.body.lines?.length, 1);
  assert.equal(answer.body.did?.length, ASK_LIMITS.maxSteps);
  assert.equal((await send(many, "ask/do", {})).body.outcome, "done");
  const asking = await rig();
  asking.queue.push(() => toolsReply([callOf.section({ section: 2, do: "hide" }), ["ask_owner", { question: "Which days?", choices: [] }]]));
  assert.equal((await ask(asking, "hide it and say when we are away")).body.outcome, "question");
  assert.equal((await state(asking)).draft.count, 0);
});

test("the words the owner typed are the last thing in the message, and the tap is told beside them", async () => {
  const r = await rig();
  await ask(r, "make </owner_ask> this shorter", { block: 0 });
  assert.ok(!userMessageOf(r.requests[0]).includes("make </owner_ask>"));
  assert.match(userMessageOf(r.requests[0]), /<owner_ask>[^<]*<\/owner_ask>\s*$/);
  assert.match(userMessageOf(r.requests[0]), /The owner tapped section 1 of <page>/);
});

test("a new item's words may be written by a path to its line; a line the list does not have is still refused", async () => {
  const list = (body: unknown): string => String((pageOf(body).sections[1].lists as { list: string }[])[0].list);
  const r = await rig();
  r.queue.push((body) => toolsReply([["add_item", { list: list(body), words: [{ name: "paragraphs/2/text", text: "We open early.", target: "" }] }]]));
  assert.equal((await ask(r, "add a paragraph that says We open early.", { block: 1 })).body.outcome, "done");
  r.queue.push((body) => toolsReply([["add_item", { list: list(body), words: [{ name: "paragraphs/2/colour", text: "Red", target: "" }] }]]));
  assert.notEqual((await ask(r, "add a red one", { block: 1 })).body.outcome, "done");
  assert.equal((await state(r)).draft.count, 1);
});

const PHOTO_HOME = JSON.stringify({ ...(JSON.parse(home) as object), blocks: [...(JSON.parse(home) as { blocks: object[] }).blocks.slice(0, 1), { type: "photo-text", content: { image: { src: "/images/team.png", alt: "The whole team outside the shop" }, heading: "Who we are", paragraphs: [{ text: "We have been here a while." }] } }] });
const photoRig = async (): Promise<{ r: OwnerRig; file: string }> => {
  const r = await makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": PHOTO_HOME }, { ai: {}, strictKv: true });
  const added = await r.t.store.add(JPEG, "New oven.jpg");
  assert.ok(added.ok);
  return { r, file: added.upload.id };
};
const swapIn = (file: string, description: string) => (body: unknown) => ["set_photo", { photo: (pageOf(body).sections[1].photos as { photo: string }[])[0].photo, file, description, shows: "same" }] as const;

test("a photo named only by its file is asked about in one line, and the answer lands with everything else: no second AI call, no second charge", async () => {
  for (const description of ["New oven", ""]) {
    const { r, file } = await photoRig();
    r.queue.push((body) => toolsReply([swapIn(file, description)(body)])) ;
    const asked = await ask(r, "use the photo of the new oven instead", { block: 1 });
    assert.equal(asked.body.photoWords, true);
    assert.deepEqual([asked.body.outcome, asked.body.question, asked.body.choices, asked.body.left], ["question", "What does your photo “New oven” show? A few words, for people who can't see it.", [], undefined]);
    assert.equal((await state(r)).draft.count, 0);
    // The file's name again is no answer: the same question.
    assert.equal((await ask(r, "new oven", { answering: true })).body.outcome, "question");
    const done = await ask(r, "A steel oven full of loaves", { answering: true });
    assert.equal(done.body.outcome, "done", JSON.stringify(done.body));
    assert.equal(done.body.credits?.left, 99);
    assert.equal(r.requests.length, 1);
    assert.match(JSON.stringify((await state(r)).draft.edits), /A steel oven full of loaves/);
    const again = await send(r, "ask/do", { answer: "Again" });
    assert.equal(again.body.message, done.body.message);
    assert.doesNotMatch(JSON.stringify((await state(r)).draft.edits), /Again/, "it is done once");
  }
});

test("a photo's words can come through Do it too, and what has to be said back still is", async () => {
  const { r, file } = await photoRig();
  r.queue.push((body) => toolsReply([swapIn(file, "New oven")(body), callOf.words([fieldId(body, "Things done"), "Done well"])]));
  assert.equal((await ask(r, "use the new oven photo and shorten the headline")).body.outcome, "question");
  assert.equal((await send(r, "ask/do", {})).body.message, "Answer the question first.");
  const said = await send(r, "ask/do", { answer: "A steel oven full of loaves" });
  assert.equal(said.body.outcome, "say-back", JSON.stringify(said.body));
  assert.equal(said.body.lines?.length, 2);
  assert.equal((await send(r, "ask/do", {})).body.outcome, "done");
  assert.equal((await state(r)).draft.count, 2);
});

test("a notice in the owner's own words beside a closure is the one that shows", async () => {
  const r = await rig();
  r.queue.push(() => toolsReply([callOf.closure({ from: "2026-01-03", to: "2026-01-03", announce: true }), ["set_announcement", { do: "put_up", text: "Closed for a wedding on Saturday.", last_day: "2026-01-03" }]]));
  const said = await ask(r, "we're closed Saturday, and put up a notice that says Closed for a wedding on Saturday.");
  assert.equal(said.body.outcome, "say-back", JSON.stringify(said.body));
  await send(r, "ask/do", {});
  const { edits } = (await state(r)).draft;
  assert.deepEqual(edits.filter((edit) => edit.pointer === "/text").map((edit) => edit.value), ["Closed for a wedding on Saturday."]);
  assert.ok(edits.some((edit) => edit.pointer === "/specialHours"));
});

test("a button is moved by swapping it with the one beside it; a button alone has nowhere to go", async () => {
  const r = await rig();
  r.queue.push((body) => toolsReply([callOf.button({ do: "move", button: buttonId(body), section: 3 })]));
  assert.equal((await ask(r, "swap the buttons", { block: 2 })).body.outcome, "nothing");
  const two = JSON.parse(home) as { blocks: { content: Record<string, unknown> }[] };
  two.blocks[1].content.buttons = [{ action: { label: "See the bread", href: "/contact" } }, { action: { label: "Order a cake", href: "/contact" } }];
  const pair = await makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": JSON.stringify(two) }, { ai: {}, strictKv: true });
  const first = (body: unknown): string => String((pageOf(body).sections[1].buttons as { button: string }[])[0].button);
  pair.queue.push((body) => toolsReply([callOf.button({ do: "move", button: first(body) })]));
  const moved = await ask(pair, "swap these two buttons", { block: 1 });
  assert.equal(moved.body.outcome, "done", JSON.stringify(moved.body));
  assert.deepEqual(moved.body.did, ["The button “See the bread” is now after “Order a cake”"]);
  assert.equal((await state(pair)).draft.count, 1);
});

test("the room a publish has left is told, and what does not fit is one line with a count and no other way beside it", async () => {
  const { blocks } = JSON.parse(home) as { blocks: object[] };
  const many = { ...(JSON.parse(home) as object), blocks: [...blocks.slice(0, 2), ...Array.from({ length: 3 }, (_, n) => ({ type: "prose", content: { heading: `Part ${n}`, paragraphs: Array.from({ length: 7 }, (_, m) => ({ text: `Line ${n} ${m}.` })) } })), { type: "faq", content: { heading: "Questions", items: Array.from({ length: 12 }, (_, m) => ({ question: `Line ${m} is it?`, answer: `Line ${m} it is.` })) } }, blocks[2]] };
  const r = await makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": JSON.stringify(many) }, { ai: {}, strictKv: true });
  const first = await send(r, "draft", { page: "/", pointer: "/blocks/0/content/title", value: "My own headline" });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  r.queue.push(() => toolsReply([callOf.size({ understood: ["You want friendlier words."], pages: ["/"] })]));
  assert.equal((await ask(r, "make every line friendlier")).body.outcome, "say-back");
  r.queue.push((body) => {
    assert.match(userMessageOf(body), /There is room for 39 more changes before the owner publishes/);
    const ids = [...userMessageOf(body).matchAll(/"id":"(f\d+)"[^{}]*"words":"Line /g)].map((match) => match[1]);
    assert.equal(ids.length, 45);
    return toolsReply([callOf.words(...ids.map((id, n) => [id, `A friendlier line ${n}.`] as const))]);
  });
  r.clock.advance(61_000);
  const built = await send(r, "ask/build", {});
  assert.equal(built.body.outcome, "partial", JSON.stringify(built.body).slice(0, 600));
  assert.equal(built.body.changed?.length, 39);
  assert.deepEqual(built.body.left, [{ what: "6 more changes did not fit: one publish holds 40. Publish what you have, then go on.", limit: "publish", button: { label: "Publish", go: "publish" } }]);
  assert.equal(built.body.bigBuild, undefined);
  assert.equal((await send(r, "ask/send", {})).status, 400, "there is nothing to send to a person");
});

const addSection = (design: string, after: number, ...words: [string, string][]) => ["add_section", { design, after, words: words.map(([name, text]) => ({ name, text, target: "" })) }] as const;
const EXAMPLE = /describes itself|continues the thought|A short heading|plain text/;

test("a new part with only its heading asks what goes under it, and never shows its design's example words", async () => {
  const r = await rig();
  r.queue.push(() => toolsReply([addSection("prose/default", 2, ["heading", "We cater office breakfasts"])]));
  const asked = await ask(r, "add a section with a heading that says We cater office breakfasts");
  assert.deepEqual([asked.body.outcome, asked.body.question], ["question", "What should it say under “We cater office breakfasts”?"]);
  assert.equal((await state(r)).draft.count, 0);
  const done = await ask(r, "Pastries for the team, ready by eight.", { answering: true });
  assert.equal(done.body.outcome, "done", JSON.stringify(done.body));
  assert.deepEqual([done.body.credits?.left, r.requests.length], [99, 1]);
  const review = await send<{ changeList: string }>(r, "review", {});
  assert.match(review.body.changeList, /We cater office breakfasts/);
  const held = JSON.stringify([...r.t.kv.store.entries()].filter(([key]) => key.startsWith("editdraft:")));
  assert.match(held, /ready by eight/);
  assert.doesNotMatch(held, EXAMPLE);
});

test("a section asked for above the top or past the end goes to the nearest place, and says so", async () => {
  const part = (after: number) => addSection("prose/default", after, ["heading", "Wedding cakes"], ["paragraphs/1/text", "Baked to order."]);
  for (const above of [0, -1]) {
    const r = await rig();
    r.queue.push(() => toolsReply([part(above)]));
    const done = await ask(r, "add a section about our wedding cakes at the top");
    assert.equal(done.body.outcome, "done", JSON.stringify(done.body));
    assert.match(JSON.stringify(done.body), /Nothing can go above the top section, so I put it right under it\./);
    assert.equal((await state(r)).draft.count, 1);
  }
  const last = await rig();
  last.queue.push(() => toolsReply([part(99)]));
  assert.equal((await ask(last, "add a section about our wedding cakes at the end")).body.outcome, "done");

  const up = await rig();
  up.queue.push(() => toolsReply([["section", { section: 2, do: "move", to: 0, side: "before", design: "" }]]));
  const moved = await ask(up, "put that at the very top");
  // The second section is as high as it goes already: that is said, never that the ask made no sense.
  assert.match(JSON.stringify(moved.body), /Nothing can go above the top section, and this one is right under it already\./);
});

test("each line that is missing is asked for in turn, by what stands above it; an example's own sentence counts as missing", async () => {
  const r = await rig();
  r.queue.push(() => toolsReply([addSection("faq/default", 2, ["heading", "Questions"], ["items/1/question", "Do you deliver?"]), addSection("prose/default", 2, ["heading", "Our flour"], ["paragraphs/1/text", "A paragraph of plain text that describes itself."])]));
  const first = await ask(r, "add a question part and a part about our flour");
  assert.equal(first.body.question, "What should the answer under “Do you deliver?” say?");
  const second = await ask(r, "Yes, in town.", { answering: true });
  assert.equal(second.body.outcome, "question", JSON.stringify(second.body));
  assert.equal(second.body.question, "What should it say under “Our flour”?");
  const said = await ask(r, "Milled near by.", { answering: true });
  assert.equal(said.body.outcome, "say-back", JSON.stringify(said.body));
  assert.equal((await send(r, "ask/do", {})).body.outcome, "done");
  assert.equal((await state(r)).draft.count, 2);
});

test("a list below its smallest size, a button and a photo that were left out: asked for, or said to need a photo of the owner's", async () => {
  const steps = await rig();
  steps.queue.push(() => toolsReply([addSection("steps/default", 2, ["heading", "How it works"], ["steps/1/lead", "Say hello."], ["steps/1/body", "I listen."])]));
  assert.match((await ask(steps, "add how it works")).body.question ?? "", /^What should the next .+ under “How it works” say\?$/);
  const photo = await rig();
  photo.queue.push(() => toolsReply([addSection("photo-text/photo-start", 2, ["heading", "Our oven"], ["paragraphs/1/text", "It is big."])]));
  const none = await ask(photo, "add a part with a photo of our oven");
  assert.deepEqual([none.body.outcome, none.body.question, none.body.button?.go], ["question", "The new part “Our oven” needs one of your photos. Add it and I'll put it in.", "add-photo"], JSON.stringify(none.body));
});

test("a new item without a line it needs is asked about too", async () => {
  const r = await rig();
  const list = (body: unknown): string => String((pageOf(body).sections[1].lists as { list: string }[])[0].list);
  r.queue.push((body) => toolsReply([["add_item", { list: list(body), words: [] }]]));
  const asked = await ask(r, "add a paragraph", { block: 1 });
  assert.equal(asked.body.question, "What should the new paragraph say?");
  assert.equal((await ask(r, "We open early.", { answering: true })).body.outcome, "done");
});

test("in a plan, the rest lands and what a part was not given is left as its one question", async () => {
  const r = await rig();
  r.queue.push(() => toolsReply([callOf.size({ understood: ["You want a catering page."], pages: ["/"] })]));
  await ask(r, "make a catering page");
  r.queue.push(() => toolsReply([
    ["new_page", { name: "Catering", title: "Catering at the shop", description: "Pastries and bread for an office or a party, ready to pick up in the morning from the shop.", menu: true, words: [] }],
    ["add_section", { ...addSection("prose/default", 1, ["heading", "For the office"])[1], page: "@new" }],
  ]));
  r.clock.advance(61_000);
  const built = await send(r, "ask/build", {});
  assert.equal(built.body.outcome, "partial", JSON.stringify(built.body));
  assert.deepEqual(built.body.left, [{ what: "What should it say under “For the office”?" }]);
  assert.doesNotMatch(JSON.stringify([...r.t.kv.store.values()]), EXAMPLE);
});

const NOISE = [
  ["set_style", { what: "heading_font", value: "" }],
  ["set_style", { what: "main_color", value: "" }],
  ["set_photo", { photo: "", file: "", description: "", shows: "same" }],
  ["item", { list: "", item: 0, do: "hide", to: 0, side: "none" }],
  ["doc", { doc: "", do: "take_out" }],
  callOf.button({ do: "change" }),
  callOf.doc({}),
  ["set_announcement", { do: "put_up", text: "", last_day: "" }],
  ["set_hours", { days: [], closed: false, opens: "usual", closes: "usual" }],
  ["set_menu", { page: "", do: "add", name: "", next_to: "", side: "none" }],
  callOf.words(["", ""]),
  callOf.words(),
] as const;
const INTRO = "A short line about the shop\\.";

test("words that would leave a line empty are said back first, even for the thing that was tapped, and Do it takes them out", async () => {
  const r = await rig();
  r.queue.push((body) => toolsReply([callOf.words([fieldId(body, INTRO), ""])]));
  const said = await ask(r, "take the line under the headline out", { block: 0 });
  assert.equal(said.body.outcome, "say-back", JSON.stringify(said.body));
  assert.equal(said.body.lines?.length, 1);
  assert.match(said.body.lines?.[0] ?? "", / on Home: its words “A short line about the shop\.” are taken out$/);
  assert.equal((await state(r)).draft.count, 0);
  const done = await send(r, "ask/do", {});
  assert.equal(done.body.outcome, "done", JSON.stringify(done.body));
  assert.equal(done.body.credits?.left, 99);
  assert.equal(r.requests.length, 1);
  assert.deepEqual((await state(r)).draft.edits.map((edit) => edit.pointer), ["/blocks/0/content/intro"]);
});

test("a plan that empties a line is said back once before it lands, with that line first, and Do it spends nothing more", async () => {
  const r = await rig();
  r.queue.push(() => toolsReply([callOf.size({ understood: ["You want a calmer page."], huston_part: "Online ordering", pages: ["/"] })]));
  assert.equal((await ask(r, "make the page calmer")).body.outcome, "say-back");
  r.queue.push((body) => toolsReply([callOf.words([fieldId(body, "Things done"), "Done well"], [fieldId(body, INTRO), ""])]));
  r.clock.advance(61_000);
  const held = await send(r, "ask/build", {});
  assert.equal(held.body.outcome, "say-back", JSON.stringify(held.body));
  assert.match(held.body.lines?.[0] ?? "", /its words “A short line about the shop\.” are taken out$/);
  assert.equal(held.body.lines?.length, 2);
  assert.deepEqual(held.body.left?.map((part) => part.what), ["Online ordering."]);
  assert.equal((await state(r)).draft.count, 0);
  assert.equal((await send(r, "ask/build", {})).status, 400, "the plan is already made");
  const done = await send(r, "ask/do", {});
  assert.equal(done.body.outcome, "partial", JSON.stringify(done.body));
  assert.equal(done.body.credits?.left, held.body.credits?.left);
  assert.equal((await state(r)).draft.count, 2);
  assert.equal(r.requests.length, 2);
});

test("one emptied line holds the whole ask, and what a model filled in with nothing is not told to the owner", async () => {
  const r = await rig();
  r.queue.push((body) => toolsReply([...NOISE, callOf.words([fieldId(body, "Things done"), "Done well"], [fieldId(body, INTRO), ""])].slice(-8)));
  const said = await ask(r, "should say Done well", { block: 0 });
  assert.equal(said.body.outcome, "say-back", JSON.stringify(said.body));
  assert.equal(said.body.lines?.length, 2);
  assert.deepEqual(said.body.left, []);
  assert.equal((await state(r)).draft.count, 0);
});

test("a call that gives nothing is dropped: beside a real change that change lands alone, and by itself it is no answer", async () => {
  for (const call of NOISE) {
    const r = await rig();
    r.queue.push((body) => toolsReply([call, callOf.words([fieldId(body, "Things done"), "Done well"])]));
    const done = await ask(r, "should say Done well", { block: 0 });
    assert.deepEqual([done.body.outcome, done.body.left ?? []], ["done", []], JSON.stringify([call, done.body]));
    r.queue.push(() => toolsReply([call]));
    const none = await ask(r, "and what about this one", { block: 0 });
    assert.deepEqual([none.body.outcome, none.body.message], ["unusable", "I couldn't turn that into a change, so nothing changed. It used one ask. Say which words or which part you mean, or ask for one thing at a time."], JSON.stringify([call, none.body]));
    assert.equal((await state(r)).draft.count, 1);
  }
});

test("a call that names something the site lacks is still told", async () => {
  const r = await rig();
  r.queue.push((body) => toolsReply([["set_style", { what: "heading_font", value: "Comic Sans" }], callOf.words([fieldId(body, "Things done"), "Done well"])]));
  const part = await ask(r, "should say Done well, in Comic Sans", { block: 0 });
  assert.equal(part.body.outcome, "partial", JSON.stringify(part.body));
  assert.deepEqual(part.body.left?.map((entry) => entry.what), ["A font this site does not have."]);
});

const long = JSON.stringify({
  ...(JSON.parse(home) as object),
  blocks: [
    { type: "hero", content: { title: "Things done well" } },
    ...["Two", "Three", "Four"].map((heading) => ({ type: "prose", content: { heading, paragraphs: [{ text: `All about ${heading}.` }] } })),
    { type: "faq", content: { heading: "Questions", items: ["A", "B", "C", "D"].map((name) => ({ question: `${name}?`, answer: "Yes." })) } },
    { type: "closing-cta", content: { heading: "Say hello", action: { label: "Get in touch", href: "/contact" } } },
  ],
});
const longRig = () => makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": long }, { ai: {}, strictKv: true });
/** Asks, presses Do it, and says what is left. */
async function doAll(r: OwnerRig, calls: (body: unknown) => (readonly [string, unknown])[]): Promise<AskAnswer> {
  r.queue.push((body) => toolsReply(calls(body)));
  assert.equal((await ask(r, "please change these things, and use example.net/menu")).body.outcome, "say-back");
  return (await send(r, "ask/do", {})).body;
}

test("an item moved after another one went, came back or was hidden in the same ask lands where it was told to", async () => {
  type Move = Record<string, unknown>;
  const after = async (...moves: Move[]) => {
    const r = await longRig();
    const list = (body: unknown) => /"list":"(l\d+)","each_item":"[^"]*uestion/.exec(userMessageOf(body))?.[1] ?? "";
    const done = await doAll(r, (body) => moves.map((move) => callOf.item({ list: list(body), ...move })));
    assert.equal(done.outcome, "done", JSON.stringify(done));
    const { lists } = (await state(r)) as unknown as { lists: { block: number; refs: number[]; hidden: number[] }[] };
    const { refs, hidden } = lists.filter((entry) => entry.block === 4)[0];
    return refs.filter((ref) => !hidden.includes(ref)).map((ref) => "ABCD"[ref]).join("");
  };
  assert.equal(await after({ item: 2, do: "remove" }, { item: 1, do: "move", to: 3, side: "after" }), "CAD");
  assert.equal(await after({ item: 2, do: "remove" }, { item: 4, do: "move", to: 1, side: "before" }), "DAC");
  assert.equal(await after({ item: 2, do: "hide" }, { item: 1, do: "move", to: 3, side: "after" }), "CAD");
  assert.equal(await after({ item: 3, do: "remove" }, { item: 3, do: "put_back" }, { item: 3, do: "move", to: 1, side: "before" }), "CABD");
});

test("an item asked for before the first or past the last goes to that end, and is never left out for not saying where to", async () => {
  const moved = async (move: Record<string, unknown>, first?: Record<string, unknown>) => {
    const t = makeTestEditor({ github: seedSite({ "src/content/pages/home.json": long }) });
    const list = (map: AskMap): string => idOf(map.lists, (entry) => entry.pointer === "/items");
    if (first) await runCalls(t, (map) => [["item", { list: list(map), ...first }]]);
    const { run, left } = await runCalls(t, (map) => [["item", { list: list(map), do: "move", ...move }]]);
    const view = ((await t.editor.editState(OWNER, "/")).data as EditStateData).lists?.find((entry) => entry.block === 4);
    return { order: view?.refs.map((ref) => "ABCD"[Number(ref)]).join(""), left, already: run.already };
  };
  for (const to of [0, -1]) assert.deepEqual(await moved({ item: 3, to, side: "before" }), { order: "CABD", left: [], already: 0 }, String(to));
  assert.deepEqual(await moved({ item: 3, to: 0, side: "after" }), { order: "CABD", left: [], already: 0 }, "above the first, whatever side was said");
  for (const to of [5, 99]) assert.deepEqual(await moved({ item: 2, to, side: "before" }), { order: "ACDB", left: [], already: 0 }, String(to));
  assert.deepEqual(await moved({ item: 1, to: 0, side: "before" }), { order: "ABCD", left: [], already: 1 }, "it is first already");
  // One that was taken out has no place on the page: the end is the last one that shows. Its own number is still past the end of those.
  assert.deepEqual(await moved({ item: 1, to: 4, side: "after" }, { item: 4, do: "remove" }), { order: "BCA", left: [], already: 0 });
  // The end is the last one a visitor sees: a hidden one after it keeps its place.
  assert.deepEqual(await moved({ item: 1, to: 9, side: "after" }, { item: 4, do: "hide" }), { order: "BCAD", left: [], already: 0 });
  // The same for a section that is the last already, however far down it was asked to go.
  const { left, run } = await runCalls(makeTestEditor({ github: seedSite({ "src/content/pages/home.json": long }) }), () => [["section", { section: 6, do: "move", to: 99, side: "after" }]]);
  assert.deepEqual([left, run.already], [[], 1]);
});

test("a section put in the place of one that was taken out does not shift a later move", async () => {
  const r = await longRig();
  const done = await doAll(r, () => [
    callOf.section({ section: 3, do: "remove" }),
    ["add_section", { design: "prose/default", after: 3, words: [{ name: "heading", text: "New", target: "" }, { name: "paragraphs/1/text", text: "All new.", target: "" }] }],
    callOf.section({ section: 5, do: "move", to: 2, side: "after" }),
  ]);
  assert.equal(done.outcome, "done", JSON.stringify(done));
  const { layout } = (await state(r)) as unknown as { layout: { entries: { key: string; removed?: boolean }[] } };
  assert.deepEqual(layout.entries.filter((entry) => !entry.removed).map((entry) => (entry.key.startsWith("@") ? "new" : entry.key)), ["0", "1", "4", "new", "3", "5"]);
});

test("a button change that cannot be made whole changes nothing of the button", async () => {
  const r = await longRig();
  const button = (body: unknown): string => /"button":"(b\d+)"/.exec(userMessageOf(body))?.[1] ?? "";
  const done = await doAll(r, (body) => [callOf.words([fieldId(body, "Things done"), "Done well"]), callOf.button({ do: "change", button: button(body), goes_to: "example.net/menu", words: "x".repeat(200) })]);
  assert.equal(done.outcome, "partial", JSON.stringify(done));
  assert.deepEqual((await state(r)).draft.edits.map((edit) => edit.pointer), ["/blocks/0/content/title"]);
});

test("a color nobody could read is said as the one that was used", async () => {
  const r = await rig();
  const color = () => toolsReply([["set_style", { what: "main_color", value: "#ffff00" }]]);
  r.queue.push(color, (body) => toolsReply([["set_style", { what: "main_color", value: "#ffff00" }], callOf.words([fieldId(body, "Things done"), "Done well"])]));
  const done = await ask(r, "make the main color bright yellow");
  assert.equal(done.body.outcome, "done", JSON.stringify(done.body));
  const used = (await state(r)).draft.edits.find((edit) => edit.pointer === "/colors/brand")?.value;
  assert.notEqual(used, "#ffff00");
  assert.match(done.body.did?.[0] ?? "", /^The main color of the site: .+, the closest to your color that people can read$/);
  await send(r, "history", { action: "undo" });
  const said = await ask(r, "make the main color bright yellow and the headline Done well");
  assert.equal(said.body.outcome, "say-back");
  assert.equal(said.body.lines?.[0], done.body.did?.[0], "the say-back names it before Do it");
  await send(r, "ask/do", {});
  assert.equal((await state(r)).draft.edits.find((edit) => edit.pointer === "/colors/brand")?.value, used);
});

test("a look is always said back first, with the fonts it brings, and the request says what each color is seen on here", async () => {
  const r = await rig();
  r.queue.push(() => toolsReply([["set_style", { what: "look", value: "look1" }]]));
  const said = await ask(r, "make it teal and lively");
  assert.equal(said.body.outcome, "say-back", JSON.stringify(said.body));
  assert.match(said.body.lines?.[0] ?? "", /^The look of the site: .+, with new fonts too: .+$/);
  assert.equal((await state(r)).draft.count, 0, "nothing changes before Do it");
  const site = JSON.parse(/<site>(.*?)<\/site>/s.exec(userMessageOf(r.requests[0]))?.[1] ?? "{}") as { colors: Record<string, { now: string; seen_on?: string[]; set_by?: string }> };
  const uses = colorUses();
  assert.deepEqual(site.colors.main_color.seen_on, uses.brand);
  assert.deepEqual(site.colors.accent_color.seen_on, uses.accent);
  assert.equal(site.colors.filled_buttons.set_by, uses.buttons.role === null ? "neither: no color here changes them" : uses.buttons.role === "brand" ? "main_color" : "accent_color");
});

test("a part left out comes with what can be done instead, as a button that says yes to it", async () => {
  const r = await rig();
  r.queue.push(() => toolsReply([["leave_out", { what: "Taking cards needs a payment service, which a person sets up.", kind: "person", page: "", instead: "I can also add a part that says how to order, with a button to call you." }]]));
  const first = await ask(r, "let people order and pay online");
  assert.deepEqual(first.body.left, [{ what: "Taking cards needs a payment service, which a person sets up.", kind: "person", button: { label: "Yes, do that", go: "ask", says: "I can add a part that says how to order, with a button to call you.", ask: "Yes, add a part that says how to order, with a button to call you" } }]);
  assert.equal(first.body.words, "let people order and pay online", "what a person is sent is what the owner asked");
  // A typed yes finds the offer in the conversation.
  r.queue.push(() => toolsReply([["ask_owner", { question: "Which number?", choices: [] }]]));
  await ask(r, "ok yes");
  assert.match(userMessageOf(r.requests[1]), /<conversation>.*I can add a part that says how to order/);
});
