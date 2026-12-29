// The same message sent twice (design 2026-12-29, section 10, 1 and 3): a reply that was lost is given again, never made or charged twice.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskMark, AskMarks } from "./edit-mode/ask/about.ts";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import type { TurnView } from "./edit-mode/ask/thread.ts";
import { accessToken, callOf, makeOwnerRig, RIG_SITE, toolsReply, type OwnerRig } from "./edit-mode-rig.ts";
import { seedFiles } from "./test-support.ts";

const home = JSON.stringify({ path: "/", title: "Example Co", description: "A small shop that does things well.", status: "live", blocks: [
  { type: "hero", content: { title: "Things done well", intro: "A short line about the shop." } },
  { type: "prose", content: { heading: "Who we are", paragraphs: [{ text: "We have been here a while." }] } },
  { type: "prose", content: { heading: "What we make", paragraphs: [{ text: "Bread, mostly." }] } },
  { type: "closing-cta", content: { heading: "Say hello", action: { label: "Get in touch", href: "/contact" } } },
] });
const rigOf = () => makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": home }, { ai: {}, strictKv: true });
const ID = "message-000001";
async function send(r: OwnerRig, path: string, body: unknown): Promise<{ status: number; body: AskAnswer }> {
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" };
  const response = await r.handle(new Request(`${RIG_SITE}/owner/edit/${path}`, { method: "POST", headers, body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as AskAnswer };
}
const message = (id = ID, ask = "move what we make up") => ({ id, page: "/", block: null, ask });
const threadOf = async (r: OwnerRig): Promise<TurnView[]> => ((await (await r.handle(new Request(`${RIG_SITE}/owner/edit/ask/thread`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }))).json()) as { thread: TurnView[] }).thread;
const move = () => toolsReply([callOf.section({ section: 3, do: "move", to: 2, side: "before" })]);
const LINE = "Move “What we make” to just above “Who we are”";
const count = async (r: OwnerRig) => (await r.t.editor.editState({ email: "owner@example.test" }, "/")).data?.draft.count;
const drop = (r: OwnerRig, prefix: string) => { for (const key of r.t.kv.store.keys()) if (key.startsWith(prefix)) r.t.kv.store.delete(key); };

test("finished: the same answer comes again, with no AI, no ask used and nothing made twice", async () => {
  const r = await rigOf();
  r.queue.push(move);
  const first = await send(r, "ask", message());
  const again = await send(r, "ask", message());
  assert.deepEqual([again.status, again.body.outcome, again.body.message, again.body.did, again.body.credits], [200, "done", first.body.message, first.body.did, first.body.credits]);
  assert.equal(r.requests.length, 1);
  assert.equal(await count(r), 1);
  assert.equal((await threadOf(r)).length, 1);
});

test("an older message is answered with what it said and did", async () => {
  const r = await rigOf();
  r.queue.push(move);
  const first = await send(r, "ask", message());
  await send(r, "ask", message("message-000002", "make this shorter"));
  const again = await send(r, "ask", message());
  assert.deepEqual([again.body.outcome, again.body.message, again.body.did], ["done", first.body.message, [LINE]]);
  assert.equal(r.requests.length, 2);
});

test("a page opened while a message is still being worked on is told which one, with its words, until it is answered", async () => {
  const r = await rigOf();
  const thread = async (): Promise<{ running?: unknown; thread: unknown[] }> => {
    const response = await r.handle(new Request(`${RIG_SITE}/owner/edit/ask/thread`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }));
    return (await response.json()) as { running?: unknown; thread: unknown[] };
  };
  let during: { running?: unknown; thread: unknown[] } | null = null;
  r.queue.push(async () => {
    during = await thread();
    return move();
  });
  await send(r, "ask", message());
  const seen = during as { running?: unknown; thread: unknown[] } | null;
  const sent = message() as { id: string; ask: string; page: string };
  assert.deepEqual([seen?.running, seen?.thread], [{ id: sent.id, ask: sent.ask, page: sent.page, photos: [] }, []]);
  assert.equal((await thread()).running, null);

  // Started over meanwhile: the conversation stays empty, also while that message is finished.
  const over = await rigOf();
  over.queue.push(async () => {
    over.clock.advance(1000);
    await send(over, "ask/clear", {});
    over.t.kv.resetRequest();
    return move();
  });
  await send(over, "ask", message());
  const left = await over.handle(new Request(`${RIG_SITE}/owner/edit/ask/thread`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }));
  assert.deepEqual(await left.json(), { ok: true, thread: [], running: null });
});

test("still running: it says so and starts nothing; long after, it runs again on the ask already taken", async () => {
  const r = await rigOf();
  let during: { status: number; body: AskAnswer } | null = null;
  r.queue.push(async () => {
    during = await send(r, "ask", message());
    r.t.kv.resetRequest();
    return move();
  });
  assert.equal((await send(r, "ask", message())).body.outcome, "done");
  const said = during as { status: number; body: AskAnswer } | null;
  assert.deepEqual([said?.status, said?.body.outcome, said?.body.ok], [202, "running", true]);
  assert.equal(r.requests.length, 1);

  // Cut off before it could answer: the run is all that is left of it.
  const cut = await rigOf();
  cut.queue.push(move);
  await send(cut, "ask", message());
  const run = [...cut.t.kv.store].find(([key]) => key.startsWith("askrun:"));
  assert.ok(run);
  drop(cut, "askthread:");
  drop(cut, "editdraft:");
  drop(cut, "edithist:");
  assert.equal((await send(cut, "ask", message())).body.outcome, "running");
  cut.clock.advance(60_000);
  cut.queue.push(move);
  const late = await send(cut, "ask", message());
  assert.deepEqual([late.body.outcome, late.body.credits?.left], ["done", 99], "one ask in all");
  assert.equal(cut.requests.length, 2);
});

test("sent again while it runs, with another message sent in between: it is still running, and is made and charged once", async () => {
  const r = await rigOf();
  const copy = () => toolsReply([callOf.section({ section: 3, do: "duplicate" })]);
  let during: { status: number; body: AskAnswer } | null = null;
  r.queue.push(async () => {
    r.t.kv.resetRequest();
    await send(r, "ask", message("message-000002", "take card payments"));
    during = await send(r, "ask", message());
    r.t.kv.resetRequest();
    return copy();
  }, () => toolsReply([callOf.left("That needs a person.")]), copy);
  assert.equal((await send(r, "ask", message())).body.outcome, "done");
  const said = during as { status: number; body: AskAnswer } | null;
  assert.deepEqual([said?.status, said?.body.outcome], [202, "running"]);
  assert.equal(r.requests.length, 2);
  const later = await send(r, "ask", message());
  assert.deepEqual([later.body.outcome, later.body.credits?.left], ["done", 98]);
  assert.equal(await count(r), 1);
});

test("two runs of one message, where the second could not see the first: its change is made once and paid once", async () => {
  const r = await rigOf();
  const copy = () => toolsReply([callOf.section({ section: 3, do: "duplicate" })]);
  let inner: AskAnswer | null = null;
  r.queue.push(async () => {
    r.t.kv.resetRequest();
    drop(r, "askrun:");
    inner = (await send(r, "ask", message())).body;
    r.t.kv.resetRequest();
    return copy();
  }, copy);
  const outer = await send(r, "ask", message());
  assert.deepEqual([outer.body.outcome, outer.body.message], ["done", (inner as AskAnswer | null)?.message]);
  assert.equal(await count(r), 1);
  assert.equal((await threadOf(r)).length, 1);
  assert.equal(outer.body.credits?.left, 99);
});

test("the reply was cut off and another message changed the draft since: the first is still told, not made again", async () => {
  const r = await rigOf();
  r.queue.push(move, () => toolsReply([callOf.section({ section: 2, do: "duplicate" })]));
  const first = await send(r, "ask", message());
  drop(r, "askthread:");
  await send(r, "ask", message("message-000002", "one more of that"));
  const again = await send(r, "ask", message());
  assert.deepEqual([again.body.outcome, again.body.message, again.body.did], ["done", first.body.message, [LINE]]);
  assert.equal(r.requests.length, 2);
});

test("cut off, and tried again a quarter of an hour later: it runs on the ask it took", async () => {
  const r = await rigOf();
  r.queue.push(move, move);
  await send(r, "ask", message());
  for (const kind of ["askthread:", "editdraft:", "edithist:"]) drop(r, kind);
  const kept = r.t.kv.puts.filter((put) => put.key.startsWith("askrun:") && put.key.endsWith(ID));
  assert.deepEqual(kept.map((put) => put.ttl), [86_400]);
  r.clock.advance(15 * 60_000);
  assert.deepEqual((await send(r, "ask", message())).body.credits?.left, 99);
});

test("a failed message runs again under its own id, stays one turn, and costs one ask when it works", async () => {
  const r = await rigOf();
  r.queue.push(() => new Response("", { status: 529 }), move);
  assert.equal((await send(r, "ask", message())).body.outcome, "unavailable");
  const again = await send(r, "ask", message());
  assert.deepEqual([again.body.outcome, again.body.credits?.left], ["done", 99]);
  assert.deepEqual((await threadOf(r)).map((turn) => turn.state), ["done"]);
});

test("answered by the AI, then GitHub was down: trying again does not cost a second ask", async () => {
  const r = await rigOf();
  const { planApply } = r.t.editor;
  r.queue.push(move, move);
  r.t.editor.planApply = async () => ({ text: "GitHub could not be reached right now.", data: null, isError: true });
  assert.equal((await send(r, "ask", message())).body.credits?.left, 99);
  r.t.editor.planApply = planApply;
  const again = await send(r, "ask", message());
  assert.deepEqual([again.body.outcome, again.body.credits?.left], ["done", 99]);
});

test("the change was saved but the reply was cut off before the thread was written: the draft tells it", async () => {
  const r = await rigOf();
  const editor = r.t.editor as typeof r.t.editor & { askMarks: () => Promise<AskMarks> };
  const mark: AskMark = { id: ID, said: "Changed: moved.", did: [{ line: LINE, about: [] }] };
  editor.askMarks = async () => ({ last: { ...mark, step: "2026-01-01T12:00:01.000Z", count: 1 }, steps: ["2026-01-01T12:00:01.000Z"], published: null });
  const again = await send(r, "ask", message());
  assert.deepEqual([again.body.outcome, again.body.message, again.body.did], ["done", mark.said, [LINE]]);
  assert.equal(r.requests.length, 0);
  assert.deepEqual((await threadOf(r)).map((turn) => [turn.state, turn.did]), [["done", [LINE]]]);
});

test("Build sent again after it was made answers what it made, and is not charged again", async () => {
  const r = await rigOf();
  const said = await send(r, "ask", message(ID, "make over the home page"));
  assert.ok(said.body.held);
  const built = await send(r, "ask/build", { held: said.body.held });
  assert.equal(built.body.outcome, "done", JSON.stringify(built.body));
  const again = await send(r, "ask/build", { held: said.body.held });
  assert.deepEqual([again.status, again.body.outcome, again.body.message, again.body.credits?.left], [200, "done", built.body.message, 95]);
  assert.equal(r.requests.length, 2);
});

test("an ask goes on when the browser leaves: the Worker is told to wait for it", async () => {
  const { createAsk } = await import("./edit-mode/ask/service.ts");
  const { DEFAULT_ASK_SETTINGS } = await import("./edit-mode/ask/contract.ts");
  const r = await rigOf();
  const kept: Promise<unknown>[] = [];
  const service = createAsk({ editor: r.t.editor, kv: r.t.kv.asNamespace(), settings: { ...DEFAULT_ASK_SETTINGS, enabled: true }, timeZone: "UTC", env: { ANTHROPIC_API_KEY: "test-key" }, fetch: (async () => move()) as typeof fetch, waitUntil: (work) => void kept.push(work) });
  void service.ask({ email: "owner@example.test" }, message());
  assert.equal(kept.length, 1);
  await Promise.all(kept);
  assert.equal((await threadOf(r)).length, 1, "it was written down, though nobody waited");
});
