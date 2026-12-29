// What waits for the owner (design 2026-12-29, sections 2 and 10): it waits an hour, a typed yes presses its button, and a late one offers the
// same words again. Nothing ends it but an answer, a message the AI answers, Cancel or Start over.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import type { TurnView } from "./edit-mode/ask/thread.ts";
import { accessToken, callOf, makeOwnerRig, RIG_SITE, scripted, toolsReply, type OwnerRig } from "./edit-mode-rig.ts";
import { seedFiles } from "./test-support.ts";

const prose = (heading: string) => ({ type: "prose", content: { heading, paragraphs: [{ text: `All about ${heading.toLowerCase()}.` }] } });
const home = JSON.stringify({ path: "/", title: "Example Co", description: "A small shop that does things well.", status: "live", blocks: [
  { type: "hero", content: { title: "Things done well", intro: "A short line about the shop." } }, prose("Our breads"), prose("Our cakes"),
  { type: "closing-cta", content: { heading: "Say hello", action: { label: "Get in touch", href: "/contact" } } },
] });
const rigOf = () => makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": home }, { ai: {}, strictKv: true });
let made = 0;
async function send(r: OwnerRig, path: string, body: unknown): Promise<{ status: number; body: AskAnswer }> {
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" };
  const response = await r.handle(new Request(`${RIG_SITE}/owner/edit/${path}`, { method: "POST", headers, body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as AskAnswer };
}
const ask = (r: OwnerRig, words: string, more: Record<string, unknown> = {}) => (r.clock.advance(1000), send(r, "ask", { id: `message-${String((made += 1)).padStart(6, "0")}`, page: "/", block: null, ask: words, ...more }));
const threadOf = async (r: OwnerRig): Promise<TurnView[]> => ((await (await r.handle(new Request(`${RIG_SITE}/owner/edit/ask/thread`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }))).json()) as { thread: TurnView[] }).thread;
const both = () => toolsReply([callOf.section({ section: 2, do: "hide" }), callOf.section({ section: 3, do: "hide" })]);
const forget = (r: OwnerRig) => { for (const key of r.t.kv.store.keys()) if (/^ask(?:held|size|out):/.test(key)) r.t.kv.store.delete(key); };

test("a typed yes is Do it: free, no AI, and the new turn says what was made", async () => {
  for (const words of ["yes", "Yes please!", "ok, do it", "Go ahead.", "sounds good, thanks"]) {
    const r = await rigOf();
    r.queue.push(both);
    await ask(r, "hide the breads and the cakes");
    const yes = await ask(r, words);
    assert.deepEqual([yes.body.outcome, yes.body.credits?.left, r.requests.length], ["done", 99, 1], words);
    const turns = await threadOf(r);
    assert.deepEqual(turns.map((turn) => [turn.state, turn.waiting]), [["say-back", false], ["done", false]]);
    assert.deepEqual(turns[1].did, ["“Our breads” is hidden now", "“Our cakes” is hidden now"]);
  }
});

test("a yes with more in it is a message for the AI", async () => {
  const r = await rigOf();
  r.queue.push(both, () => toolsReply([callOf.section({ section: 2, do: "hide" })]));
  await ask(r, "hide the breads and the cakes");
  const changed = await ask(r, "yes but only the breads");
  assert.equal(r.requests.length, 2);
  assert.deepEqual(changed.body.lines, ["Hide “Our breads”"]);
  assert.deepEqual((await threadOf(r)).map((turn) => turn.waiting), [false, true]);
});

test("a typed yes is Build when a bigger job waits, and costs what Build costs", async () => {
  const r = await rigOf();
  assert.equal((await ask(r, "make over the home page")).body.outcome, "say-back");
  const yes = await ask(r, "yes, build it");
  assert.deepEqual([yes.body.outcome, yes.body.credits?.left], ["done", 95], JSON.stringify(yes.body));
});

test("a yes while a time is missing asks for the time again, for nothing", async () => {
  const r = await rigOf();
  r.queue.push(() => toolsReply([callOf.closure({ from: "2026-01-03", to: "2026-01-03", closed: false, opens: "09:00", closes: "" })]));
  const said = await ask(r, "we close early on Saturday");
  assert.ok(said.body.blank, JSON.stringify(said.body));
  const yes = await ask(r, "yes");
  assert.deepEqual([yes.body.outcome, yes.body.held, yes.body.blank, yes.body.lines, r.requests.length], ["say-back", said.body.held, said.body.blank, said.body.lines, 1]);
  assert.equal((await send(r, "ask/do", { held: yes.body.held, answer: "14:00" })).body.outcome, "done");
});

test("a yes that was asked for a time holds no words of its own: ask again sends the ask it said yes to", async () => {
  const r = await rigOf();
  r.queue.push(() => toolsReply([callOf.closure({ from: "2026-01-03", to: "2026-01-03", closed: false, opens: "09:00", closes: "" })]));
  await ask(r, "we close early on Saturday");
  const yes = await ask(r, "yes");
  forget(r);
  const late = await send(r, "ask/do", { held: yes.body.held, answer: "14:00" });
  assert.deepEqual([late.status, late.body.again], [400, "we close early on Saturday"]);
});

/** `then` runs while the Build is waiting for its plan. */
async function whileBuilding(then: (r: OwnerRig, held: string) => Promise<void>): Promise<{ r: OwnerRig; built: AskAnswer }> {
  const r = await rigOf();
  const said = await ask(r, "make over the home page");
  r.queue.push(async (body) => {
    r.t.kv.resetRequest();
    await then(r, String(said.body.held));
    r.t.kv.resetRequest();
    return scripted(body);
  });
  return { r, built: (await send(r, "ask/build", { held: said.body.held })).body };
}

test("stop, or Cancel, while a Build is going on: it says that it can't be stopped, and the Build ends as it would have", async () => {
  const stays = "Your changes are still being built, so this can't be stopped. When they are in, Undo takes them back.";
  const { r, built } = await whileBuilding(async (rig, held) => {
    const stop = await ask(rig, "stop");
    assert.deepEqual([stop.status, stop.body.outcome, stop.body.message], [200, "nothing", stays]);
    for (const body of [{ held }, {}]) {
      const cancel = await send(rig, "ask/cancel", body);
      assert.deepEqual([cancel.status, cancel.body.ok, cancel.body.message], [409, false, stays]);
    }
    assert.equal((await threadOf(rig))[0].waiting, true);
  });
  assert.deepEqual([built.outcome, built.credits?.left], ["done", 95], JSON.stringify(built));
  assert.deepEqual((await threadOf(r)).map((turn) => [turn.state, turn.waiting]), [["done", false], ["nothing", false]]);
});

test("a yes typed while a Build is going on is answered and kept: sent again after it, it asks no AI", async () => {
  const yes = { id: "message-yes-00001", page: "/", block: null, ask: "yes" };
  const { r, built } = await whileBuilding(async (rig) => {
    const said = await send(rig, "ask", yes);
    assert.deepEqual([said.status, said.body.message], [200, "Your changes are still being built."]);
  });
  assert.equal(built.outcome, "done");
  const calls = r.requests.length;
  const again = await send(r, "ask", yes);
  assert.deepEqual([again.status, again.body.message, again.body.credits?.left, r.requests.length], [200, "Your changes are still being built.", 95, calls]);
});

test("the yes that started a Build, sent again while it goes on, is still running; then it is answered with what was built", async () => {
  const r = await rigOf();
  await ask(r, "make over the home page");
  const yes = { id: "message-yes-00002", page: "/", block: null, ask: "yes" };
  let during: { status: number; body: AskAnswer } | null = null;
  r.queue.push(async (body) => {
    r.t.kv.resetRequest();
    during = await send(r, "ask", yes);
    r.t.kv.resetRequest();
    return scripted(body);
  });
  const built = await send(r, "ask", yes);
  const said = during as { status: number; body: AskAnswer } | null;
  assert.deepEqual([said?.status, said?.body.outcome, built.body.outcome], [202, "running", "done"]);
  assert.equal((await send(r, "ask", yes)).body.message, built.body.message);
  assert.equal(r.requests.length, 2);
});

test("a typed no is Cancel; a no with more in it is a message", async () => {
  const r = await rigOf();
  r.queue.push(both, both);
  const said = await ask(r, "hide the breads and the cakes");
  const no = await ask(r, "no thanks");
  assert.deepEqual([no.body.outcome, no.body.message, r.requests.length], ["nothing", "Cancelled. Nothing was changed.", 1]);
  assert.equal((await send(r, "ask/do", { held: said.body.held })).status, 400);
  assert.deepEqual((await threadOf(r)).map((turn) => turn.waiting), [false, false]);
  await ask(r, "no, hide both");
  assert.equal(r.requests.length, 2);
});

test("never mind ends a question too; a plain no is its answer", async () => {
  const r = await rigOf();
  await ask(r, "which days should it say");
  await ask(r, "no");
  assert.equal(r.requests.length, 2);
  await ask(r, "which days should it say");
  assert.equal((await ask(r, "never mind")).body.message, "Cancelled. Nothing was changed.");
  assert.equal(r.requests.length, 3);
});

test("it waits an hour; later, the button and a typed yes say so and offer the same words again", async () => {
  const r = await rigOf();
  r.queue.push(both);
  const said = await ask(r, "hide the breads and the cakes");
  const puts = r.t.kv.puts.filter((put) => put.key.startsWith("askheld:"));
  assert.deepEqual(puts.map((put) => put.ttl), [3600]);
  r.clock.advance(59 * 60_000);
  assert.equal((await threadOf(r))[0].waiting, true);
  r.clock.advance(2 * 60_000);
  forget(r);
  const late = await ask(r, "yes");
  assert.deepEqual([late.status, late.body.outcome, late.body.message, late.body.again], [400, "refused", "That waited too long, so the page may have changed.", "hide the breads and the cakes"]);
  const pressed = await send(r, "ask/do", { held: said.body.held });
  assert.deepEqual([pressed.status, pressed.body.message, pressed.body.again], [400, "That waited too long, so the page may have changed.", "hide the breads and the cakes"]);
  assert.equal(r.requests.length, 1);
  const size = await ask(r, "make over the home page");
  r.clock.advance(61 * 60_000);
  forget(r);
  assert.equal((await send(r, "ask/build", { held: size.body.held })).body.again, "make over the home page");
});

test("an answer to a question asked over an hour ago still goes with its question", async () => {
  const r = await rigOf();
  await ask(r, "which days should it say");
  r.clock.advance(2 * 3_600_000);
  r.queue.push(() => toolsReply([callOf.left("That needs a person.")]));
  const answer = await ask(r, "Monday", { answering: true });
  assert.equal(answer.body.words, "which days should it say\nMonday");
});

test("a reply that could not be used says it used an ask; one that never came says it did not", async () => {
  const r = await rigOf();
  r.queue.push(() => toolsReply([]), () => new Response("", { status: 500 }));
  const bad = await ask(r, "make it nicer");
  assert.deepEqual([bad.body.outcome, bad.body.message, bad.body.credits?.left], ["unusable", "I couldn't turn that into a change, so nothing changed. It used one ask. Say which words or which part you mean, or ask for one thing at a time.", 99]);
  const none = await ask(r, "make it nicer");
  assert.match(none.body.message, /no ask was used/);
  assert.deepEqual((await threadOf(r)).map((turn) => turn.state), ["refused", "failed"]);
});

test("eight asks go in a minute, and the ninth waits", async () => {
  const r = await rigOf();
  for (let i = 0; i < 8; i += 1) assert.notEqual((await ask(r, "make this shorter")).body.outcome, "too-fast");
  assert.equal((await ask(r, "make this shorter")).body.outcome, "too-fast");
});
