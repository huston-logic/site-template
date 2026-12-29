// A section the owner added is on no page file yet, so the items of its lists are known by their place, and a place moves: when the last change
// is taken back, and when the first part of a long ask was made. A step always changes the item it names, and one that is gone is said.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import type { AskMap } from "./edit-mode/ask/context.ts";
import { accessToken, callOf, makeOwnerRig, RIG_SITE, toolsReply, userMessageOf, type OwnerRig } from "./edit-mode-rig.ts";
import { restOf, type Step } from "./edit-mode/ask/steps.ts";
import { idOf, publishedPage, runCalls, type Ran } from "./steps-test-support.ts";
import { makeTestEditor, seedFiles, type TestEditor } from "./test-support.ts";

type Calls = [string, Record<string, unknown>][];
const NAMES = ["Alpha", "Bravo", "Charlie", "Delta"];
const newSteps = (names: readonly string[] = NAMES): Calls => [["add_section", { design: "steps/default", after: 1, words: [{ name: "heading", text: "How it goes" }, ...names.flatMap((name, n) => [{ name: `steps/${n + 1}/lead`, text: name }, { name: `steps/${n + 1}/body`, text: `About ${name} here` }])] }]];
const listOf = (map: AskMap): string => idOf(map.lists, (list) => list.section.startsWith("@") && list.pointer === "/steps");
const itemOf = (map: AskMap, name: string): number => (map.lists.get(listOf(map))?.items.findIndex((item) => item.says === name) ?? -1) + 1;
const act = (name: string, does: string, more: Record<string, unknown> = {}) => (map: AskMap): Calls => [["item", { list: listOf(map), item: itemOf(map, name), do: does, ...more }]];
const reword = (from: string, to: string) => (map: AskMap): Calls => [["change_text", { changes: [{ field: idOf(map.fields, (ref) => ref.now === from), text: to }] }]];
const back = (first: Ran) => ({ last: { step: String(first.step), says: "" } });
const withBack = (calls: (map: AskMap) => Calls) => (map: AskMap): Calls => [["take_back", {}], ...calls(map)];
async function made(names?: readonly string[]): Promise<TestEditor> {
  const t = makeTestEditor();
  const { run, left } = await runCalls(t, () => newSteps(names));
  assert.equal(run.count, 1, JSON.stringify(left));
  return t;
}
async function leads(t: TestEditor): Promise<unknown[]> {
  const { blocks } = await publishedPage(t, "home.json");
  return (blocks.find((block) => block.type === "steps" && block.content.heading === "How it goes")?.content.steps as { lead: string }[]).map((item) => item.lead);
}

test("no, the other one: a step taken out comes back, and the one that is named goes", async () => {
  const t = await made();
  const first = await runCalls(t, act("Alpha", "remove"));
  const { lines, left } = await runCalls(t, withBack(act("Bravo", "remove")), back(first));
  assert.match(lines[1], /Bravo/);
  assert.deepEqual(left, []);
  assert.deepEqual(await leads(t), ["Alpha", "Charlie", "Delta"]);
});

test("a copy taken back: the words of the step that is named change, not of the one after it", async () => {
  const t = await made();
  const first = await runCalls(t, act("Alpha", "duplicate"));
  const { left } = await runCalls(t, withBack(reword("Bravo", "Bravo, better")), back(first));
  assert.deepEqual(left, []);
  assert.deepEqual(await leads(t), ["Alpha", "Bravo, better", "Charlie", "Delta"]);
});

test("a move taken back: a step is moved from where it then is to beside the one that is named", async () => {
  const t = await made();
  const first = await runCalls(t, (map) => act("Delta", "move", { to: 1, side: "before" })(map));
  const { left } = await runCalls(t, withBack((map) => act("Charlie", "move", { to: itemOf(map, "Alpha"), side: "before" })(map)), back(first));
  assert.deepEqual(left, []);
  assert.deepEqual(await leads(t), ["Charlie", "Alpha", "Bravo", "Delta"]);
});

test("words taken back: the same step can be given others, and one that went with the change is said", async () => {
  const t = await made();
  const first = await runCalls(t, reword("Bravo", "Wrong"));
  const second = await runCalls(t, withBack(reword("Wrong", "Right")), back(first));
  assert.deepEqual(second.left, []);
  const copy = await runCalls(t, (map) => [["add_item", { list: listOf(map), words: [{ name: "lead", text: "Echo" }, { name: "body", text: "About Echo here" }] }]]);
  assert.equal(copy.run.count, 1, JSON.stringify(copy.left));
  const third = await runCalls(t, withBack((map) => [...reword("Echo", "Echo, better")(map), ...act("Delta", "remove")(map)]), back(copy));
  assert.equal(third.left.length, 1, JSON.stringify(third.left));
  assert.match(third.left[0].what, /Echo, better.*it is not there as it was/);
  assert.deepEqual(await leads(t), ["Alpha", "Right", "Charlie"]);
});

const rig = () => makeOwnerRig({ ...seedFiles() }, { ai: {}, strictKv: true });
let count = 0;
async function send(r: OwnerRig, path: string, body: Record<string, unknown>): Promise<AskAnswer> {
  r.t.kv.resetRequest();
  r.clock.advance(20_000);
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" };
  return (await (await r.handle(new Request(`${RIG_SITE}/owner/edit/${path}`, { method: "POST", headers, body: JSON.stringify(body) }))).json()) as AskAnswer;
}
const ask = (r: OwnerRig, words: string): Promise<AskAnswer> => send(r, "ask", { id: `new-lists-message-${(count += 1)}`, page: "/", block: null, ask: words });
const days = Array.from({ length: 7 }, (_, n) => callOf.closure({ from: `2026-02-${10 + n}`, to: `2026-02-${10 + n}` }));
/** `first` goes with the seven days, which is all one answer holds, and `then` is said back. */
async function twoParts(first: Record<string, unknown>, then: (list: string, field: (name: string) => string) => Calls): Promise<{ r: OwnerRig; answer: AskAnswer }> {
  const r = await rig();
  const { run } = await runCalls(r.t as unknown as TestEditor, () => newSteps());
  assert.equal(run.count, 1);
  r.queue.push((body) => {
    const said = userMessageOf(body);
    const [, list = ""] = /"list":"(l\d+)"(?:(?!"list":).)*"Alpha"/s.exec(said) ?? [];
    const field = (name: string): string => new RegExp(`"id":"(f\\d+)"[^{}]*"words":"${name}"`).exec(said)?.[1] ?? "";
    return toolsReply([["item", { list, ...first }], ...days, ...then(list, field)]);
  });
  const answer = await ask(r, "that step first, closed those seven days, and then the rest");
  assert.equal(answer.outcome, "say-back", JSON.stringify(answer));
  return { r, answer };
}

test("the second half of a long ask takes out the step it names, wherever the first half put it", async () => {
  const { r, answer } = await twoParts({ item: 4, do: "move", to: 1, side: "before" }, (list, field) => [["item", { list, item: 3, do: "remove" }], ["change_text", { changes: [{ field: field("Alpha"), text: "Alpha, better" }] }]]);
  assert.match(answer.lines?.join(" ") ?? "", /Charlie/);
  const done = await send(r, "ask/do", { held: answer.held });
  assert.equal(done.outcome, "done", JSON.stringify(done));
  assert.deepEqual(await leads(r.t as unknown as TestEditor), ["Delta", "Alpha, better", "Bravo"]);
});

test("a step the ask itself takes out is refused by its name afterwards, and no other one is changed in its place", async () => {
  const { r, answer } = await twoParts({ item: 1, do: "remove" }, (list, field) => [["change_text", { changes: [{ field: field("Alpha"), text: "Alpha, better" }, { field: field("Charlie"), text: "Charlie, better" }] }], ["item", { list, item: 4, do: "move", to: 1, side: "before" }]]);
  assert.match(JSON.stringify(answer.left), /Alpha, better.*taken out in the same ask.*Move the step “Delta”/);
  await send(r, "ask/do", { held: answer.held });
  assert.deepEqual(await leads(r.t as unknown as TestEditor), ["Bravo", "Charlie, better", "Delta"]);
});

test("a step written for the places of before is written for the ones of now, or named when its item is gone", () => {
  const places = new Map([["/|@abcdef|/steps", [2, "new0", 0]]]);
  const list = { page: "/", where: "Home", section: "@abcdef", block: "@abcdef", pointer: "/steps", word: "step" };
  const step = (ref: number, to?: number): Step => ({ do: "item", list, ref, says: NAMES[ref], act: to === undefined ? "remove" : "move", ...(to === undefined ? {} : { next: { to, says: NAMES[to], side: "before" } }) });
  const published = { ...step(1), list: { ...list, section: "1", block: 1 } } as Step;
  const { steps, left } = restOf([step(0), step(1), step(0, 2), step(2, 1), published], places, "2026-02-01");
  assert.deepEqual(steps.map((entry) => (entry.do === "item" ? [entry.ref, entry.next?.to] : [])), [[2, undefined], [2, 0], [1, undefined]]);
  assert.deepEqual(left.map((part) => part.what), ["Take out the step “Bravo” (it was taken out in the same ask)", "Move the step “Charlie” to just above “Bravo” (it was taken out in the same ask)"]);
});

test("the buttons of a new section: after the last change is taken back, the one that is named goes", async () => {
  const t = makeTestEditor();
  const button = (words: string): Calls[number] => ["button", { do: "add", section: 2, button: "", words, goes_to: "/contact", look: "same" }];
  const row = await runCalls(t, () => [button("First one"), button("Second one")]);
  assert.equal(row.run.count, 2, JSON.stringify(row.left));
  const copy = await runCalls(t, () => [["section", { section: 2, do: "duplicate" }]]);
  assert.equal(copy.run.count, 1, JSON.stringify(copy.left));
  const inCopy = (map: AskMap, words: string): string => idOf(map.buttons, (ref) => ref.section.startsWith("@") && ref.words === words);
  const first = await runCalls(t, (map) => [["button", { do: "move", section: 0, button: inCopy(map, "Second one"), words: "", goes_to: "", look: "same" }]]);
  assert.equal(first.run.count, 1, JSON.stringify(first.left));
  const second = await runCalls(t, withBack((map) => [["button", { do: "remove", section: 0, button: inCopy(map, "First one"), words: "", goes_to: "", look: "same" }]]), back(first));
  assert.deepEqual(second.left, []);
  const { blocks } = await publishedPage(t, "home.json");
  assert.deepEqual((blocks[2].content.buttons as { action: { label: string } }[]).map((entry) => entry.action.label), ["Second one"]);
});

test("the conversation never says that a step was the one that has its place now", async () => {
  const r = await rig();
  await runCalls(r.t as unknown as TestEditor, () => newSteps());
  r.queue.push((body) => toolsReply([["item", { list: /"list":"(l\d+)"(?:(?!"list":).)*"Alpha"/s.exec(userMessageOf(body))?.[1] ?? "", item: 1, do: "remove" }]]));
  const first = await ask(r, "take out the first step");
  if (first.outcome === "say-back") await send(r, "ask/do", { held: first.held });
  r.queue.push(() => toolsReply([["ask_owner", { question: "Which one?", choices: [] }]]));
  await ask(r, "no, the other one");
  const [turn] = JSON.parse(/<conversation>(.*?)<\/conversation>/s.exec(userMessageOf(r.requests[1]))?.[1] ?? "[]") as Record<string, unknown>[];
  assert.match(JSON.stringify(turn), /The step “Alpha” is taken out/);
  assert.match(JSON.stringify(turn), /something in section 2/);
  assert.doesNotMatch(JSON.stringify(turn), /item 1 of/);
});
