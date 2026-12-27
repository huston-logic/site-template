// The closure route and the ask box's set_closure tool (build 12, PR 4, Task 5), through the real /owner routes with the fake AI and a
// store that refuses a second write to one key in a request.
import assert from "node:assert/strict";
import { test } from "node:test";
import { dayAfter } from "../../src/settings/special-hours.ts";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import type { EditStateData } from "./edit-mode/drafts.ts";
import { accessToken, makeOwnerRig, RIG_SITE, toolReply, userMessageOf, type OwnerRig } from "./edit-mode-rig.ts";
import { TEST_NOW } from "./test-support.ts";

const TODAY = TEST_NOW.slice(0, 10);
const open = { opens: "09:00", closes: "17:00" };
const week = { monday: open, tuesday: open, wednesday: open, thursday: open, friday: open, saturday: "closed", sunday: "closed" };
const file = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
const page = (path: string, blocks: unknown[]) => file({ path, title: `The page at ${path}`, description: `The page of the shop at ${path}, with enough words here to describe it in search results.`, status: "live", blocks });
const files = (hours: unknown = week): Record<string, string> => ({
  "src/content/pages/home.json": page("/", [{ type: "hero", content: { title: "Things done well" } }, { type: "business-details", content: { heading: "Find us" } }]),
  "src/content/pages/contact.json": page("/contact", [{ type: "hero", content: { title: "Get in touch" } }, { type: "contact-form", content: { heading: "Write to me", body: "A line or two is enough.", buttonLabel: "Send", unsetNote: "Not set up yet." } }]),
  "src/content/business.json": file({ name: "Ridgeline", phone: "555 0142", email: "", address: [], hours, social: [], listings: [], staffedLocation: false }),
  "src/content/notice.json": file({ text: "", endsOn: null }),
});

type Answer = AskAnswer & Record<string, unknown>;
async function send(rig: OwnerRig, method: string, path: string, body?: unknown): Promise<{ status: number; body: Answer }> {
  const response = await rig.handle(
    new Request(`${RIG_SITE}${path}`, {
      method,
      headers: { "Cf-Access-Jwt-Assertion": await accessToken(), Origin: RIG_SITE, "Sec-Fetch-Site": "same-origin", "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );
  return { status: response.status, body: (await response.json()) as Answer };
}
const ask = (rig: OwnerRig, words: string, extra: Record<string, unknown> = {}) => send(rig, "POST", "/owner/edit/ask", { page: "/", block: null, ask: words, ...extra });
const closure = (rig: OwnerRig, body: unknown) => send(rig, "POST", "/owner/edit/closure", body);
const stateOf = async (rig: OwnerRig): Promise<EditStateData> => (await send(rig, "GET", "/owner/edit/state?path=%2F")).body as unknown as EditStateData;
const make = (hours?: unknown) => makeOwnerRig(files(hours), { ai: {}, strictKv: true });
const tool = (input: Record<string, unknown>) => () => toolReply("set_closure", { do: "set", from: dayAfter(TODAY, 3), to: dayAfter(TODAY, 3), closed: true, opens: "", closes: "", announce: false, ...input });

test("POST closure: one step with both parts, the new Undo words in the answer, and Undo takes both back", async () => {
  const rig = await make();
  const day = dayAfter(TODAY, 3);
  const done = await closure(rig, { entry: { from: day, to: day, closed: true }, announce: { text: "Closed for a day." } });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.equal(done.body.ok, true);
  assert.equal(done.body.announced, true);
  assert.equal(done.body.text, "Closed for a day.");
  assert.equal(done.body.count, 1);
  assert.equal((done.body.history as { undo: string }).undo, done.body.closure);
  assert.equal(rig.requests.length, 0, "no AI");
  const back = await send(rig, "POST", "/owner/edit/history", { action: "undo" });
  assert.equal(back.body.count, 0);
});

test("POST closure: announce true uses the standard words, a bad entry is a 400 in plain words, and GET is refused", async () => {
  const rig = await make();
  const day = dayAfter(TODAY, 3);
  assert.match(String((await closure(rig, { entry: { from: day, to: day, closed: true }, announce: true })).body.text), /^Closed .+\.$/);
  for (const body of [{}, { entry: null }, { entry: { from: day, to: dayAfter(TODAY, 1), closed: true } }, { entry: { from: "2020-01-01", to: "2020-01-01", closed: true } }]) {
    const refused = await closure(rig, body);
    assert.equal(refused.status, 400);
    assert.equal(refused.body.problems?.length, 1, JSON.stringify(refused.body));
  }
  assert.equal((await send(rig, "GET", "/owner/edit/closure")).status, 405);
});

test("the ask: the tool and today's date are offered in the first call, and the closure costs that one credit", async () => {
  const rig = await make();
  const done = await ask(rig, "we're closed the week of the 4th");
  assert.equal(done.body.outcome, "done", JSON.stringify(done.body));
  assert.equal(done.body.credits?.left, 99);
  assert.equal(rig.requests.length, 1);
  const sent = rig.requests[0];
  assert.match(userMessageOf(sent), new RegExp(`<today>\\{"date":"${TODAY}","weekday":"[A-Z][a-z]+"\\}</today>`));
  assert.match(userMessageOf(sent), new RegExp(`<calendar>\\["[A-Z][a-z]+ ${TODAY}","[A-Z][a-z]+ ${dayAfter(TODAY, 1)}"`));
  assert.deepEqual(done.body.changed?.map((item) => item.pointer), ["settings:business/specialHours"]);
  assert.match(done.body.message, /^Changed: closed .+ to .+, not yet published\.$/);
  const state = await stateOf(rig);
  assert.deepEqual(state.business?.facts.specialHours, [{ from: dayAfter(TODAY, 7), to: dayAfter(TODAY, 13), closed: true }]);
  assert.match(state.history.undo ?? "", /^closed .+ to /);
  assert.deepEqual(state.draft.lastAsk, { count: 1 });
  const dropped = await send(rig, "POST", "/owner/edit/ask/drop", {});
  assert.equal(dropped.body.count, 0);
});

test("the ask on a site that shows no hours sets the announcement too, and says so", async () => {
  const rig = await make(null);
  const done = await ask(rig, "we're closed that day");
  assert.deepEqual(done.body.changed?.map((item) => item.pointer), ["settings:business/specialHours", "settings:notice/text"]);
  assert.match(done.body.message, /Your site doesn't show opening hours, so the announcement at the top says it\.$/);
  const said = await ask(await make(), "we're closed, say so at the top");
  assert.match(said.body.message, /The announcement at the top of your site says so too\.$/);
});

test("different hours with no time are said back with that one blank: four times from the regular hours, or any time typed", async () => {
  const rig = await make();
  rig.queue.push(tool({ from: dayAfter(TODAY, 8), to: dayAfter(TODAY, 8), closed: false, opens: "usual" }));
  const said = await ask(rig, "we're closing early that day");
  assert.equal(said.body.outcome, "say-back", JSON.stringify(said.body));
  assert.deepEqual(said.body.lines?.map((line) => line.replace(/^.*: /, "")), ["a different closing time"]);
  assert.match(said.body.blank?.question ?? "", /^What time do you close on [A-Z][a-z]+, January 9\?$/);
  assert.deepEqual([said.body.blank?.kind, said.body.blank?.day, said.body.blank?.choices], ["time", dayAfter(TODAY, 8), ["13:00", "14:00", "15:00", "16:00"]]);
  assert.equal((await stateOf(rig)).draft.count, 0);
  for (const answer of [undefined, "2 pm", "25:00"]) {
    const bad = await send(rig, "POST", "/owner/edit/ask/do", answer === undefined ? {} : { answer });
    assert.deepEqual([bad.status, bad.body.message], [400, "Pick a time first."]);
  }
  const done = await send(rig, "POST", "/owner/edit/ask/do", { answer: "14:30" });
  assert.equal(done.body.outcome, "done", JSON.stringify(done.body));
  assert.deepEqual((await stateOf(rig)).business?.facts.specialHours, [{ from: dayAfter(TODAY, 8), to: dayAfter(TODAY, 8), opens: "09:00", closes: "14:30" }]);
  assert.equal(done.body.credits?.left, 99, "one ask in all");
  assert.equal(rig.requests.length, 1);
});

test("both times empty: the owner's own words say which is meant, and when they do not it is asked", async () => {
  const day = dayAfter(TODAY, 8);
  const blank = async (words: string) => { const rig = await make(); rig.queue.push(tool({ from: day, to: day, closed: false })); return (await ask(rig, words)).body; };
  assert.match((await blank("closing early that day")).blank?.question ?? "", /What time do you close/);
  assert.deepEqual((await blank("closing later that day")).blank?.choices, ["18:00", "19:00", "20:00", "21:00"]);
  assert.match((await blank("we open late that day")).blank?.question ?? "", /What time do you open/);
  const both = await blank("different hours that day");
  assert.equal(both.outcome, "question");
  assert.match(both.question ?? "", /^What time do you open and close on /);
});

test("different hours in the coming week are also said at the top, which the say-back shows before it takes another announcement's place", async () => {
  const rig = await makeOwnerRig({ ...files(), "src/content/notice.json": file({ text: "Now taking orders", endsOn: null }) }, { ai: {}, strictKv: true });
  rig.queue.push(tool({ closed: false, opens: "10:00", closes: "14:00" }));
  const said = await ask(rig, "we're open ten to two that day");
  assert.equal(said.body.outcome, "say-back");
  assert.match(said.body.lines?.[0] ?? "", /: open 10 am to 2 pm, and say so at the top of the site$/);
});

test("days the rules refuse are named in plain words, and an input that is not the tool's is no answer: nothing changes, the ask is spent", async () => {
  const rig = await make();
  rig.queue.push(tool({ from: "2020-01-01", to: "2020-01-02" }), tool({ from: "2026-02-30", to: "2026-02-30" }), tool({ closed: "yes" }));
  const past = await ask(rig, "closed one");
  assert.equal(past.status, 200);
  assert.equal(past.body.outcome, "nothing");
  assert.match(past.body.left?.[0].what ?? "", /\(Pick today or a later day\)$/);
  assert.equal((await ask(rig, "closed two")).body.outcome, "unusable");
  const odd = await ask(rig, "closed three");
  assert.equal(odd.status, 200);
  assert.equal(odd.body.outcome, "unusable");
  assert.equal(odd.body.credits?.left, 97);
  assert.equal((await stateOf(rig)).draft.count, 0);
});

test("days off can be taken back by asking", async () => {
  const rig = await make();
  await ask(rig, "we're closed");
  rig.queue.push(tool({ do: "remove", from: dayAfter(TODAY, 7), to: dayAfter(TODAY, 7) }));
  assert.equal((await ask(rig, "we're open after all")).body.outcome, "done");
  assert.equal((await stateOf(rig)).draft.count, 0);
});

test("asking for the same closure twice changes nothing the second time", async () => {
  const rig = await make();
  await ask(rig, "we're closed");
  const again = await ask(rig, "we're closed");
  assert.equal(again.body.outcome, "done");
  assert.deepEqual(again.body.changed, []);
  assert.equal(again.body.message, "Your site already says that, so nothing changed.");
});
