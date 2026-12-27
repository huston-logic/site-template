// What stands between the AI's calls and the site (build 13, 5.2 and 5.3): ids only from this request, words by the field's own rules,
// addresses only from the list or safe, a change of several parts said back and held, done once, and never published.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import { ASK_LIMITS } from "./edit-mode/ask/contract.ts";
import { accessToken, callOf, makeOwnerRig, pageOf, RIG_SITE, toolsReply, userMessageOf, type OwnerRig } from "./edit-mode-rig.ts";
import { seedFiles } from "./test-support.ts";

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
const rig = () => makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": home }, { ai: {}, strictKv: true });
async function send<T = AskAnswer>(r: OwnerRig, path: string, body: unknown): Promise<{ status: number; body: T }> {
  r.t.kv.resetRequest();
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" };
  const response = await r.handle(new Request(`${RIG_SITE}/owner/edit/${path}`, { method: "POST", headers, body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as T };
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

test("a held ask is gone after fifteen minutes, after Cancel, and when the site changed under it", async () => {
  const hold = async () => {
    const r = await rig();
    r.queue.push(() => toolsReply([callOf.section({ section: 2, do: "hide" })]));
    assert.equal((await ask(r, "hide who we are, please, for now")).body.outcome, "say-back");
    return r;
  };
  const late = await hold();
  // The store drops it by itself (the fake has no clock, so the time it was given is read, then the drop is played).
  const held = late.t.kv.puts.filter((put) => put.key.startsWith("askheld:"));
  assert.deepEqual(held.map((put) => put.ttl), [900]);
  late.t.kv.store.delete(held[0].key);
  assert.equal((await send(late, "ask/do", {})).body.message, "That timed out, so nothing changed. Say the whole thing again.");
  const cancelled = await hold();
  assert.equal((await send(cancelled, "ask/cancel", {})).status, 200);
  assert.equal((await send(cancelled, "ask/do", {})).status, 400);
  const moved = await hold();
  // Published another way while the ask waited, such as by chat: the numbers it holds may mean other things now.
  const changed = JSON.parse(home) as { blocks: unknown[] };
  changed.blocks.splice(1, 1);
  moved.t.github.commitToMain({ "src/content/pages/home.json": JSON.stringify(changed) });
  const refused = await send(moved, "ask/do", {});
  assert.deepEqual([refused.status, refused.body.message], [400, "Your site changed since you asked, so nothing was done. Say the whole thing again."]);
  assert.equal((await send(moved, "ask/do", {})).body.message, "That timed out, so nothing changed. Say the whole thing again.");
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
  assert.equal(answer.body.message, "Changed: headline on Home, not yet published.");
  assert.deepEqual(answer.body.left, [{ what: "Online ordering needs to be set up by a person.", kind: "person" }]);
  assert.equal((await state(r)).draft.count, 1);
  const sent = await send<{ ok: boolean }>(r, "ask/send", {});
  assert.equal(sent.body.ok, true);
  assert.match(r.t.github.issues[0].body, /Online ordering needs to be set up by a person/);
});

test("more steps than one ask may do, and a question beside a change, are never half done", async () => {
  const many = await rig();
  many.queue.push(() => toolsReply(Array.from({ length: ASK_LIMITS.maxSteps + 1 }, (_, n) => callOf.closure({ from: `2026-02-${10 + n}`, to: `2026-02-${10 + n}` }))));
  const answer = await ask(many, "closed on a lot of days");
  assert.notEqual(answer.body.outcome, "done");
  assert.equal((await state(many)).draft.count, 0);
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
