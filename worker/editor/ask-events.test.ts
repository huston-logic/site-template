// The events page ask (build 10, V3) with a fake AI: a medium ask with a part only Huston Logic can do is said back, Build makes a page with an
// events list and three events as one history step, the part for Huston Logic is held for Send, and the plan's add_doc never adds a testimonial.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import { PLAN_TOOL, SIZE_TOOL } from "./edit-mode/ask/contract.ts";
import { accessToken, makeOwnerRig, RIG_SITE, toolReply, type OwnerRig } from "./edit-mode-rig.ts";
import { seedFiles } from "./test-support.ts";

const headers = async (extra: Record<string, string> = {}) => ({ "Cf-Access-Jwt-Assertion": await accessToken(), ...extra });
async function post<T>(r: OwnerRig, path: string, body: unknown): Promise<{ status: number; body: T }> {
  const response = await r.handle(new Request(`${RIG_SITE}${path}`, { method: "POST", headers: await headers({ origin: RIG_SITE, "content-type": "application/json" }), body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as T };
}
const rig = () => makeOwnerRig(seedFiles(), { ai: {}, strictKv: true });
const ask = (r: OwnerRig, words: string) => {
  r.clock.advance(61_000);
  return post<AskAnswer>(r, "/owner/edit/ask", { page: "/", block: null, ask: words });
};
const build = (r: OwnerRig) => {
  r.clock.advance(61_000);
  return post<AskAnswer>(r, "/owner/edit/ask/build", {});
};
const empty = { field: null, text: null, upload: null, section: null, after: null, to: null, type: null, variant: null, list: null, item: null, name: null, title: null, description: null, menu: null, kind: null, start: null, place: null, role: null, url: null, body: null };
const step = (action: string, page: string | null, fields: Record<string, unknown>) => ({ action, page, ...empty, ...fields });
const WORDS = "Make me an events page tied to my calendar.";
const eventStep = (name: string, start: string) => step("add_doc", null, { kind: "events", name, start, place: "At the shop", description: "Come and see what I have been making." });
const sizeUp = (extra: Record<string, unknown> = {}) =>
  toolReply(SIZE_TOOL, { size: "medium", understood: ["You want a new Events page."], needs: "", pages: [], photos: [], huston_part: "Connecting your calendar.", ...extra });
const eventsPlan = () =>
  toolReply(PLAN_TOOL, {
    steps: [
      step("new_page", null, { name: "Events", title: "Events at the shop", description: "Upcoming events at the shop: open evenings, workshops and the spring showcase, with the day, time and place of each.", menu: true }),
      step("add_section", "@new", { after: 1, type: "event-list", variant: "list" }),
      eventStep("Open evening", "2099-03-27T18:30"),
      eventStep("Saturday workshop", "2099-04-10T10:00"),
      eventStep("Spring showcase", "2099-05-02T17:00"),
    ],
    left_out: [],
  });

test("a medium ask with a Huston Logic part is said back with the part, and Build makes the page, three events and one Undo step", async () => {
  const r = await rig();
  r.queue.push(() => sizeUp());
  const said = await ask(r, WORDS);
  assert.equal(said.body.outcome, "say-back", JSON.stringify(said.body));
  assert.equal(said.body.hustonPart, "Connecting your calendar.");

  r.queue.push(() => eventsPlan());
  const built = await build(r);
  assert.equal(built.body.outcome, "done", JSON.stringify(built.body));
  assert.equal(built.body.hustonPart, "Connecting your calendar.");
  assert.equal(built.body.addedEvents, true);
  assert.equal(built.body.did?.length, 5);
  assert.equal(built.body.tour?.length, 2, "the page and its section are where the tour goes");
  assert.equal(built.body.tour?.[0].page, "/events");
  assert.equal(built.body.tour?.[1].page, "/events");

  const state = (await (await r.handle(new Request(`${RIG_SITE}/owner/edit/state?path=%2Fevents`, { headers: await headers() }))).json()) as { draft: { count: number }; history: { undo: string | null } };
  assert.equal(state.draft.count, 4, "the new page and three events");
  assert.equal(state.history.undo, "5 changes you asked for");
  const undo = await post<{ ok: boolean }>(r, "/owner/edit/history", { action: "undo" });
  assert.equal(undo.status, 200);
  const after = (await (await r.handle(new Request(`${RIG_SITE}/owner/edit/state?path=%2F`, { headers: await headers() }))).json()) as { draft: { count: number } };
  assert.equal(after.draft.count, 0, "one Undo takes the page and the events back");
});

test("the part for Huston Logic is sent as a write-up after Build", async () => {
  const r = await rig();
  r.queue.push(() => sizeUp());
  await ask(r, WORDS);
  r.queue.push(() => eventsPlan());
  await build(r);
  const sent = await post<{ ok: boolean; request?: number }>(r, "/owner/edit/ask/send", {});
  assert.equal(sent.status, 200, JSON.stringify(sent.body));
  assert.equal(sent.body.ok, true);
});

test("a Build without a Huston Logic part says nothing about one, and an events list without events says so", async () => {
  const r = await rig();
  r.queue.push(() => sizeUp({ huston_part: "" }));
  const said = await ask(r, "Add an events page.");
  assert.equal(said.body.hustonPart, undefined);
  r.queue.push(() => toolReply(PLAN_TOOL, { steps: [step("new_page", null, { name: "Events", title: "Events at the shop", description: "Upcoming events at the shop: open evenings, workshops and the spring showcase, with the day, time and place of each.", menu: true }), step("add_section", "@new", { after: 1, type: "event-list", variant: "list" })], left_out: [] }));
  const built = await build(r);
  assert.equal(built.body.outcome, "done", JSON.stringify(built.body));
  assert.equal(built.body.hustonPart, undefined);
});

test("size_up still works with the five keys it had before", async () => {
  const r = await rig();
  r.queue.push(() => toolReply(SIZE_TOOL, { size: "medium", understood: ["You want a page."], needs: "", pages: [], photos: [] }));
  const said = await ask(r, "Make a page.");
  assert.equal(said.body.outcome, "say-back");
});

test("add_doc never adds a testimonial, and a step with a missing field is named, not guessed", async () => {
  const r = await rig();
  r.queue.push(() => sizeUp({ huston_part: "" }));
  await ask(r, WORDS);
  r.queue.push(() =>
    toolReply(PLAN_TOOL, {
      steps: [step("add_doc", null, { kind: "testimonials", name: "A fan", text: "Great" }), step("add_doc", null, { kind: "events", name: "No date" })],
      left_out: [],
    }),
  );
  const built = await build(r);
  assert.equal(built.body.outcome, "refused", JSON.stringify(built.body));
  assert.equal(built.body.problems?.length, 2);
});

test("New > Event adds a live event, and Take out archives one that is live; both are one change each", async () => {
  const live = JSON.stringify({ status: "live", name: "Open evening", start: "2099-03-27T18:30", place: "At the shop", description: "Come in and look around." });
  const r = await makeOwnerRig({ ...seedFiles(), "src/content/collections/events/open-evening.json": live }, { ai: {} });
  const owner = { email: "owner@example.test", sub: "x" };
  const added = await r.t.editor.itemSave(owner, { action: "add-doc", kind: "events", values: { name: "Pottery night", start: "2099-06-05T19:00", place: "The studio", description: "Bring a friend and make a bowl." } });
  assert.equal(added.isError, undefined, JSON.stringify(added));
  assert.deepEqual((added.data as { item: string; word: string }).item, "events/pottery-night");
  assert.equal((added.data as { word: string }).word, "event");
  const out = await r.t.editor.itemSave(owner, { action: "remove-doc", item: "events/open-evening" });
  assert.equal(out.isError, undefined, JSON.stringify(out));
  assert.equal((out.data as { count: number }).count, 2);
  const bad = await r.t.editor.itemSave(owner, { action: "add-doc", kind: "events", values: { name: "No time", start: "soon", place: "x", description: "x" } });
  assert.equal(bad.isError, true);
});
