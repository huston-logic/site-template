// The closure route and the ask box's set_closure tool (build 12, PR 4, Task 5), through the real /owner routes with the fake AI and a
// store that refuses a second write to one key in a request.
import assert from "node:assert/strict";
import { test } from "node:test";
import { dayAfter } from "../../src/settings/special-hours.ts";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import type { EditStateData } from "./edit-mode/drafts.ts";
import { accessToken, makeOwnerRig, RIG_SITE, callOf, noteHeld, toolReply, toolsReply, userMessageOf, withHeld, type OwnerRig } from "./edit-mode-rig.ts";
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
      ...(body === undefined ? {} : { body: JSON.stringify(withHeld(rig, path, body)) }),
    }),
  );
  return { status: response.status, body: noteHeld(rig, (await response.json()) as Answer) };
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
    assert.deepEqual([bad.status, bad.body.message, bad.body.held], [400, "Pick a time first.", said.body.held]);
  }
  // A time the day cannot have is said while the question is still up, and the next one is taken.
  const early = await send(rig, "POST", "/owner/edit/ask/do", { answer: "02:00" });
  assert.deepEqual([early.status, early.body.message, early.body.held], [400, "Friday closes at or before it opens. Pick a later closing time.", said.body.held]);
  const done = await send(rig, "POST", "/owner/edit/ask/do", { answer: "14:30", held: said.body.held });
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

test("a day taken back out of a longer closure splits it: the days before and after stay closed", async () => {
  const at = (days: number) => dayAfter(TODAY, days);
  const special = async (from: number, to: number) => {
    const rig = await make();
    await ask(rig, "we're closed the week of the 4th");
    rig.queue.push(tool({ do: "remove", from: at(from), to: at(to) }));
    const done = await ask(rig, "we're open after all");
    assert.equal(done.body.outcome, "done", JSON.stringify(done.body));
    return (await stateOf(rig)).business?.facts.specialHours ?? [];
  };
  assert.deepEqual(await special(7, 7), [{ from: at(8), to: at(13), closed: true }]);
  assert.deepEqual(await special(9, 10), [{ from: at(7), to: at(8), closed: true }, { from: at(11), to: at(13), closed: true }]);
  assert.deepEqual(await special(13, 20), [{ from: at(7), to: at(12), closed: true }]);
  assert.deepEqual(await special(7, 13), []);
});

test("new hours for two sets of days are one change that keeps both", async () => {
  const rig = await make();
  const hours = (days: string[], opens: string, closes: string) => ["set_hours", { days, closed: false, opens, closes }] as const;
  rig.queue.push(() => toolsReply([hours(["monday", "tuesday", "wednesday", "thursday", "friday"], "09:00", "18:00"), hours(["saturday"], "10:00", "14:00")]));
  const said = await ask(rig, "we're open 9 to 6 on weekdays now, and 10 to 2 on Saturdays");
  assert.equal(said.body.outcome, "done", JSON.stringify(said.body));
  const day = { opens: "09:00", closes: "18:00" };
  assert.deepEqual((await stateOf(rig)).business?.facts.hours, { monday: day, tuesday: day, wednesday: day, thursday: day, friday: day, saturday: { opens: "10:00", closes: "14:00" }, sunday: "closed" });
  assert.equal((await stateOf(rig)).draft.count, 1);
});

const notice = async (rig: OwnerRig) => {
  const { edits } = (await stateOf(rig)).draft;
  const at = (pointer: string) => edits.filter((edit) => edit.page === "settings:notice" && edit.pointer === pointer).map((edit) => edit.value);
  return { text: at("/text"), endsOn: at("/endsOn") };
};

test("the owner's own notice stays beside a closure, in either order, on a site that shows no hours", async () => {
  const day = dayAfter(TODAY, 2);
  const own = ["set_announcement", { do: "put_up", text: "Closed for our daughter's wedding.", last_day: day }] as const;
  for (const calls of [[own, callOf.closure({ from: day, to: day })], [callOf.closure({ from: day, to: day }), own]]) {
    const rig = await make(null);
    rig.queue.push(() => toolsReply(calls));
    assert.equal((await ask(rig, "put up a notice that says Closed for our daughter's wedding, and we're closed Saturday")).body.outcome, "say-back");
    assert.equal((await send(rig, "POST", "/owner/edit/ask/do", {})).body.outcome, "done");
    assert.deepEqual(await notice(rig), { text: ["Closed for our daughter's wedding."], endsOn: [day] });
    assert.deepEqual((await stateOf(rig)).business?.facts.specialHours, [{ from: day, to: day, closed: true }]);
  }
});

test("several days said at the top are one announcement that names them all, up to the last", async () => {
  const [first, second] = [dayAfter(TODAY, 1), dayAfter(TODAY, 4)];
  const short = (day: string, closes: string) => callOf.closure({ from: day, to: day, closed: false, opens: "usual", closes, announce: true });
  const rig = await make();
  rig.queue.push(() => toolsReply([short(second, "15:00"), short(first, "14:00")]));
  const said = await ask(rig, "we close at 2 on Friday and at 3 on Monday, tell people");
  assert.equal(said.body.outcome, "say-back", JSON.stringify(said.body));
  const done = await send(rig, "POST", "/owner/edit/ask/do", {});
  assert.equal(done.body.outcome, "done", JSON.stringify(done.body));
  assert.deepEqual(await notice(rig), { text: ["Open Friday, January 2, 9 am to 2 pm. Open Monday, January 5, 9 am to 3 pm."], endsOn: [second] });
  // More days than the line holds in full are named by their dates, and more than that by the first and the last.
  const many = async (days: number[]) => {
    const r = await make(null);
    r.queue.push(() => toolsReply(days.map((at) => callOf.closure({ from: dayAfter(TODAY, at), to: dayAfter(TODAY, at) }))));
    await ask(r, "we're closed those days");
    await send(r, "POST", "/owner/edit/ask/do", {});
    return notice(r);
  };
  assert.deepEqual(await many([14, 21, 28, 35, 42]), { text: ["Closed January 15. Closed January 22. Closed January 29. Closed February 5. Closed February 12."], endsOn: [dayAfter(TODAY, 42)] });
  assert.deepEqual(await many([14, 21, 28, 35, 42, 49, 56]), { text: ["Different hours on some days from Thursday, January 15 to Thursday, February 26."], endsOn: [dayAfter(TODAY, 56)] });
});

test("two days that each miss a time are asked about one after the other, and each answer fills only its own", async () => {
  const [saturday, monday] = [dayAfter(TODAY, 9), dayAfter(TODAY, 11)];
  const both = async () => {
    const rig = await make({ ...week, saturday: open });
    rig.queue.push(() => toolsReply([callOf.closure({ from: saturday, to: saturday, closed: false, opens: "usual" }), callOf.closure({ from: monday, to: monday, closed: false, closes: "usual" })]));
    return { rig, said: await ask(rig, "we're closing early on Saturday and opening late on Monday") };
  };
  const { rig, said } = await both();
  assert.equal(said.body.blank?.question, "What time do you close on Saturday, January 10?");
  assert.deepEqual(said.body.blank?.choices, ["13:00", "14:00", "15:00", "16:00"]);
  const next = await send(rig, "POST", "/owner/edit/ask/do", { answer: "14:00" });
  assert.equal(next.body.outcome, "say-back", JSON.stringify(next.body));
  assert.equal(next.body.blank?.question, "What time do you open on Monday, January 12?");
  assert.deepEqual(next.body.blank?.choices, ["10:00", "11:00", "12:00", "13:00"]);
  assert.match(next.body.lines?.[0] ?? "", /: open 9 am to 2 pm$/);
  assert.equal((await stateOf(rig)).draft.count, 0, "nothing lands before both are known");
  const done = await send(rig, "POST", "/owner/edit/ask/do", { answer: "11:00" });
  assert.equal(done.body.outcome, "done", JSON.stringify(done.body));
  assert.deepEqual((await stateOf(rig)).business?.facts.specialHours, [{ from: saturday, to: saturday, opens: "09:00", closes: "14:00" }, { from: monday, to: monday, opens: "11:00", closes: "17:00" }]);
  assert.equal(done.body.credits?.left, 99, "one ask in all");
});

test("asking for the same closure twice changes nothing the second time", async () => {
  const rig = await make();
  await ask(rig, "we're closed");
  const again = await ask(rig, "we're closed");
  assert.equal(again.body.outcome, "done");
  assert.deepEqual(again.body.changed, []);
  assert.equal(again.body.message, "Your site already says that, so nothing changed.");
});

test("an announcement that takes another one's place says which, for a closure and for the owner's own words", async () => {
  const day = dayAfter(TODAY, 2);
  const showing = { ...files(null), "src/content/notice.json": file({ text: "Now taking holiday orders", endsOn: null }) };
  for (const call of [callOf.closure({ from: day, to: day }), ["set_announcement", { do: "put_up", text: "New menu on Saturday", last_day: day }] as const]) {
    const rig = await makeOwnerRig(showing, { ai: {}, strictKv: true });
    rig.queue.push(() => toolsReply([call]));
    let done = await ask(rig, "tell people at the top of the site");
    if (done.body.outcome === "say-back") done = await send(rig, "POST", "/owner/edit/ask/do", {});
    assert.equal(done.body.outcome, "done", JSON.stringify(done.body));
    assert.match(done.body.message, / It replaces “Now taking holiday orders”\.$/);
    assert.equal(rig.requests.length, 1, "no second call");
  }
  const none = await make(null);
  none.queue.push(() => toolsReply([["set_announcement", { do: "put_up", text: "New menu on Saturday", last_day: day }]]));
  assert.doesNotMatch((await ask(none, "say new menu on Saturday at the top")).body.message, /replaces/);
});

test("a next weekday that could be either of two days is asked about, with both days to pick, and nothing changes until one is", async () => {
  // Said on a day when the weekday it names is less than a week away, "next" is either of two days.
  const [near, far] = [dayAfter(TODAY, 3), dayAfter(TODAY, 10)];
  const weekday = new Date(`${near}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  for (const picked of [near, far]) {
    const rig = await make();
    rig.queue.push(tool({ from: picked, to: picked }));
    const said = await ask(rig, `We'll be closed next ${weekday} for the wedding`);
    assert.equal(said.body.outcome, "question", JSON.stringify(said.body));
    assert.equal(said.body.question, `Which ${weekday} do you mean?`);
    assert.equal(said.body.choices?.length, 2);
    for (const choice of said.body.choices ?? []) assert.match(JSON.stringify(choice), new RegExp(weekday));
    assert.equal((await stateOf(rig)).draft.count, 0);
  }
  const plain = await make();
  plain.queue.push(tool({ from: near, to: near }));
  assert.equal((await ask(plain, `We'll be closed this ${weekday} for the wedding`)).body.outcome, "done");
});
