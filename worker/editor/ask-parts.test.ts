// More steps than one answer holds (design 2026-12-29, section 5, the last row): the first are made, the rest is said back as the next step, and
// what is told, cancelled, taken back or asked for again afterwards is told of the right part.
import assert from "node:assert/strict";
import { test } from "node:test";
import { moreStepsLine } from "../../src/edit-mode/limits.ts";
import { ASK_LIMITS, type AskAnswer } from "./edit-mode/ask/contract.ts";
import { accessToken, callOf, makeOwnerRig, RIG_SITE, toolsReply, userMessageOf, type OwnerRig } from "./edit-mode-rig.ts";
import { seedFiles } from "./test-support.ts";

const rig = () => makeOwnerRig({ ...seedFiles() }, { ai: {}, strictKv: true });
let count = 0;
async function send(r: OwnerRig, path: string, body: Record<string, unknown>): Promise<{ status: number; body: AskAnswer }> {
  r.t.kv.resetRequest();
  r.clock.advance(20_000);
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" };
  const response = await r.handle(new Request(`${RIG_SITE}/owner/edit/${path}`, { method: "POST", headers, body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as AskAnswer };
}
const ask = (r: OwnerRig, words: string, more: Record<string, unknown> = {}) => send(r, "ask", { id: `parts-message-${(count += 1)}`, page: "/", block: null, ask: words, ...more });
interface State { draft: { edits: { pointer: string; value: unknown }[] }; ask: { thread: { state: string; said: string; did: string[]; waiting: boolean; held: string | null }[] } }
const state = async (r: OwnerRig): Promise<State> => (await (await r.handle(new Request(`${RIG_SITE}/owner/edit/state?path=%2F`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }))).json()) as State;
const days = async (r: OwnerRig): Promise<number> => ((await state(r)).draft.edits.find((edit) => edit.pointer === "/specialHours")?.value as unknown[] | undefined)?.length ?? 0;
const closed = (n: number) => callOf.closure({ from: `2026-02-${10 + n}`, to: `2026-02-${10 + n}` });
const MOST = ASK_LIMITS.maxSteps;
/** Two more days than one answer holds. */
async function parts(r: OwnerRig) {
  const before = await days(r);
  r.queue.push(() => toolsReply(Array.from({ length: MOST + 2 }, (_, n) => closed(n))));
  const answer = await ask(r, "closed on a lot of days in February");
  return { before, answer };
}
const told = (body: unknown): { taken_back?: unknown; waiting?: string; did?: string[] }[] => JSON.parse(/<conversation>(.*?)<\/conversation>/s.exec(userMessageOf(body))?.[1] ?? "[]") as { taken_back?: unknown; waiting?: string; did?: string[] }[];

test("the first steps are made and the rest is said back; Do it makes the rest, and asks no AI again", async () => {
  const r = await rig();
  const { answer } = await parts(r);
  assert.equal(answer.body.outcome, "say-back", JSON.stringify(answer.body));
  assert.equal(answer.body.message, moreStepsLine(2));
  assert.equal(answer.body.lines?.length, 2);
  assert.equal(answer.body.did?.length, MOST);
  assert.equal(await days(r), MOST);
  const [turn] = (await state(r)).ask.thread;
  assert.deepEqual([turn.state, turn.waiting, turn.did.length], ["say-back", true, MOST]);
  const done = await send(r, "ask/do", { held: answer.body.held });
  assert.equal(done.body.outcome, "done", JSON.stringify(done.body));
  assert.equal(await days(r), MOST + 2);
  assert.equal(r.requests.length, 1);
  const [after] = (await state(r)).ask.thread;
  assert.deepEqual([after.state, after.waiting, after.did.length], ["done", false, MOST + 2]);
  const twice = await send(r, "ask/do", { held: answer.body.held });
  assert.equal(twice.body.outcome, "done");
  assert.equal(await days(r), MOST + 2);
});

test("while the rest waits the AI is told what is done and what is not; taking back takes only the newest part", async () => {
  const r = await rig();
  const { answer } = await parts(r);
  const question = () => toolsReply([["ask_owner", { question: "Which day?", choices: [] }]]);
  r.queue.push(question);
  await ask(r, "what about the other days");
  assert.match(told(r.requests[1])[0].waiting ?? "", /only what is in did is done/);
  const again = await rig();
  const second = await parts(again);
  await send(again, "ask/do", { held: second.answer.body.held });
  again.queue.push(() => toolsReply([["take_back", {}]]));
  const back = await ask(again, "no, put that last bit back");
  assert.equal(back.body.outcome, "done", JSON.stringify(back.body));
  assert.equal(await days(again), MOST);
  again.queue.push(question);
  await ask(again, "and now what");
  const [first] = told(again.requests[2]);
  assert.match(String(first.taken_back), /^only this: /);
  assert.equal(first.did?.length, MOST + 2);
  assert.equal(answer.body.credits?.left, 99);
});

test("Cancel leaves the first part and says so, and a rest that waited too long is asked for again without the first part", async () => {
  const r = await rig();
  const { answer } = await parts(r);
  const cancelled = await send(r, "ask/cancel", { held: answer.body.held });
  assert.match(cancelled.body.message, /The first part stays/);
  assert.equal(await days(r), MOST);
  const [turn] = (await state(r)).ask.thread;
  assert.deepEqual([turn.state, turn.waiting], ["done", false]);
  const typed = await rig();
  await parts(typed);
  assert.match((await ask(typed, "never mind")).body.message, /The first part stays/);
  const late = await rig();
  const waited = await parts(late);
  for (const key of late.t.kv.store.keys()) if (key.startsWith("askheld:")) late.t.kv.store.delete(key);
  const gone = await send(late, "ask/do", { held: waited.answer.body.held });
  assert.equal(gone.status, 400);
  assert.equal(gone.body.again, waited.answer.body.lines?.map((line) => `${line}.`).join(" "));
});

test("nothing is taken away before a yes: a long ask that starts with it is said back whole", async () => {
  const r = await rig();
  r.queue.push(() => toolsReply([callOf.section({ section: 2, do: "hide" }), ...Array.from({ length: MOST }, (_, n) => closed(n))]));
  const answer = await ask(r, "hide the second part and we are closed on all these days");
  assert.equal(answer.body.outcome, "say-back", JSON.stringify(answer.body));
  assert.equal(answer.body.message, "Here is what will change:");
  assert.equal(answer.body.lines?.length, MOST + 1);
  assert.equal(answer.body.did, undefined);
  assert.equal(await days(r), 0);
});

test("a reply that was lost after the first part says that the rest is still to do", async () => {
  const r = await rig();
  r.queue.push(() => toolsReply(Array.from({ length: MOST + 1 }, (_, n) => closed(n))));
  const id = "parts-message-lost";
  await ask(r, "closed on a lot of days", { id });
  for (const key of r.t.kv.store.keys()) if (key.startsWith("askthread:") || key.startsWith("askheld:")) r.t.kv.store.delete(key);
  const again = await ask(r, "closed on a lot of days", { id });
  assert.equal(again.body.outcome, "done", JSON.stringify(again.body));
  assert.match(again.body.message, /The rest is not made yet: ask for it again\.$/);
  assert.equal(r.requests.length, 1);
  assert.equal(await days(r), MOST);
});
