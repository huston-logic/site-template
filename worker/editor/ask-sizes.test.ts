// Asks in three sizes (build 9, PR 2) with a fake AI: the say-back, Build and its plan as one history step, credits, partial plans,
// failures that give credits back, big and Huston Logic asks sent as a write-up under the daily cap, photos, the outline cap, the
// outcome counts and the one place the key is read. No network: every call is the rig's fake.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import { ASK_COSTS, ASK_LIMITS, SIZE_TOOL } from "./edit-mode/ask/contract.ts";
import { askKey } from "./edit-mode/ask/key.ts";
import { buildContext } from "./edit-mode/ask/context.ts";
import type { PlanOutline } from "./edit-mode/drafts.ts";
import { accessToken, anthropicReply, callOf, makeOwnerRig, RIG_SITE, toolReply, toolsReply, userMessageOf, type OwnerRig } from "./edit-mode-rig.ts";
import { DEFAULT_UPLOADS } from "../config.ts";
import { GitHubError } from "./github.ts";
import { createFakeImages } from "../uploads/fake-images.ts";
import { createFakeR2 } from "../uploads/fake-r2.ts";
import { createUploadStore } from "../uploads/store.ts";
import { JPEG } from "./uploads-test-support.ts";
import { FakeKv, seedFiles } from "./test-support.ts";

const pagesOf = (): Record<string, string> => Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => path.startsWith("src/content/pages/")));
const guide = JSON.stringify(
  {
    path: "/guide",
    title: "Guide",
    description: "A short guide to the shop.",
    status: "live",
    blocks: [
      { type: "hero", content: { title: "The guide" } },
      { type: "prose", content: { heading: "Before you come", paragraphs: [{ text: "Bring your questions." }] } },
      { type: "faq", content: { heading: "Questions", items: [{ question: "Is there parking?", answer: "Yes, out the back." }, { question: "Is it quiet?", answer: "Mostly." }] } },
      { type: "closing-cta", content: { heading: "See you soon", action: { label: "Get in touch", href: "/contact" } } },
    ],
  },
  null,
  2,
) + "\n";
const about = JSON.stringify(
  {
    path: "/about-us",
    title: "About us",
    description: "About the shop.",
    status: "live",
    blocks: [
      { type: "hero", content: { title: "About us" } },
      { type: "photo-text", content: { image: { src: "/images/team.png", alt: "The whole team outside the shop" }, heading: "Who we are", paragraphs: [{ text: "We have been here a while." }] } },
    ],
  },
  null,
  2,
) + "\n";

const headers = async (extra: Record<string, string> = {}) => ({ "Cf-Access-Jwt-Assertion": await accessToken(), ...extra });
async function post<T>(r: OwnerRig, path: string, body: unknown): Promise<{ status: number; body: T }> {
  const response = await r.handle(new Request(`${RIG_SITE}${path}`, { method: "POST", headers: await headers({ origin: RIG_SITE, "content-type": "application/json" }), body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as T };
}
const ask = (r: OwnerRig, words: string, page = "/guide") => {
  r.clock.advance(61_000);
  return post<AskAnswer & { history?: { undo: string | null } }>(r, "/owner/edit/ask", { page, block: null, ask: words });
};
const build = (r: OwnerRig, body: Record<string, unknown> = {}) => {
  r.clock.advance(61_000);
  return post<AskAnswer & { history?: { undo: string | null; redo: string | null } }>(r, "/owner/edit/ask/build", body);
};
interface State {
  draft: { count: number; lastAsk: { count: number } | null };
  history: { undo: string | null; redo: string | null };
  ask: { credits: { left: number; dailyLeft: number } };
}
const stateOf = async (r: OwnerRig): Promise<State> => (await (await r.handle(new Request(`${RIG_SITE}/owner/edit/state?path=%2Fguide`, { headers: await headers() }))).json()) as State;
const rig = (options: { monthlyCredits?: number; dailyCredits?: number } = {}) => makeOwnerRig({ ...pagesOf(), "src/content/pages/guide.json": guide, "src/content/pages/about-us.json": about }, { ai: options, strictKv: true });

interface Outline {
  pages: { page: string; sections: { section: number; type: string; hidden?: true; not_shown?: true; fields?: { id: string; label: string; words: string }[]; photos?: { photo: string; description: { words: string } }[]; lists?: { list: string; each_item: string; items: { item: number; hidden?: true; taken_out?: true }[] }[] }[]; }[];
}
const outlineOf = (body: unknown): Outline => JSON.parse(/<site_outline>(.*?)<\/site_outline>/s.exec(userMessageOf(body))?.[1] ?? "{}") as Outline;
const sectionsOf = (body: unknown, page: string) => outlineOf(body).pages.find((p) => p.page === page)?.sections ?? [];
/** The guide's questions list (its prose section has a list of paragraphs too). */
const questionsOf = (body: unknown) => sectionsOf(body, "/guide").flatMap((s) => s.lists ?? []).find((l) => l.each_item === "Question");
/** The id of the field on `page` whose words are `words` in the plan request's outline. */
function idOf(body: unknown, page: string, text: string): string {
  const found = sectionsOf(body, page).flatMap((s) => s.fields ?? []).find((f) => f.words === text);
  assert.ok(found, `no field on ${page} with the words "${text}"`);
  return found.id;
}
const photoOn = (body: unknown, page: string): string => sectionsOf(body, page).flatMap((s) => s.photos ?? [])[0]?.photo ?? assert.fail(`no photo on ${page}`);
const setPhoto = (photo: string, file: string, description: string) => ["set_photo", { photo, file, description, shows: "same" }] as const;
const newPage = (name: string, description: string, menu = false) => ["new_page", { name, title: name, description, menu, words: [] }] as const;
const removeSection = (section: number) => callOf.section({ page: "/guide", section, do: "remove" });
const medium = (extra: Record<string, unknown> = {}) => toolReply(SIZE_TOOL, { size: "medium", understood: ["You want friendlier words on the guide."], needs: "", pages: ["/guide"], photos: [], ...extra });

test("a small ask is as before: one call, one credit, the size tool only offered", async () => {
  const r = await rig();
  const done = await ask(r, "make the headline shorter");
  assert.equal(done.body.outcome, "done");
  assert.equal(done.body.credits?.left, 99);
  assert.equal(r.requests.length, 1);
  const tools = (r.requests[0] as { tools: { name: string }[] }).tools.map((t) => t.name);
  assert.ok(tools.includes(SIZE_TOOL));
});

test("a medium ask is said back, costs 1 until Build, and Build costs 4 more and lands every change as one history step", async () => {
  const r = await rig();
  r.queue.push(() => medium());
  const said = await ask(r, "make the whole guide friendlier");
  assert.equal(said.status, 200);
  assert.equal(said.body.outcome, "say-back");
  assert.equal(said.body.message, "Here is what I think you want:");
  assert.deepEqual(said.body.understood, ["You want friendlier words on the guide."]);
  assert.equal(said.body.cost, ASK_COSTS.medium);
  assert.equal(said.body.credits?.left, 99);
  assert.equal((await stateOf(r)).draft.count, 0, "nothing changes before Build");

  r.queue.push((body) =>
    toolsReply([
      callOf.words([idOf(body, "/guide", "The guide"), "Your friendly guide"]),
      callOf.words([idOf(body, "/guide", "Before you come"), "Before you visit"]),
      callOf.item({ list: questionsOf(body)?.list, item: 2, do: "remove" }),
    ]),
  );
  const built = await build(r);
  assert.equal(built.status, 200);
  assert.equal(built.body.outcome, "done", JSON.stringify(built.body));
  assert.equal(built.body.message, "Changed: 3 things, not yet published.");
  assert.equal(built.body.changed?.length, 2);
  assert.equal(built.body.did?.length, 3, "every change has its line");
  assert.equal(built.body.credits?.left, 95);
  assert.equal(built.body.credits?.dailyLeft, 25);
  assert.equal(r.requests.length, 2);
  const planRequest = r.requests[1] as { model: string; tools: { name: string }[]; tool_choice: { type: string }; max_tokens: number };
  assert.equal(planRequest.model, "claude-sonnet-5-5");
  assert.ok(planRequest.tools.some((t) => t.name === "new_page") && !planRequest.tools.some((t) => ["ask_owner", SIZE_TOOL].includes(t.name)), "the steps of a small ask, and a page");
  assert.deepEqual(planRequest.tool_choice, { type: "auto" }, "the plan's model takes no forced tool");
  assert.match(userMessageOf(planRequest), /<\/owner_ask>\nAnswer only with calls to your tools, and write no text\.$/);
  assert.equal(planRequest.max_tokens, ASK_LIMITS.maxPlanOutputTokens);

  const after = await stateOf(r);
  assert.equal(after.draft.count, 3);
  assert.equal(after.history.undo, "3 changes you asked for");
  assert.deepEqual(after.draft.lastAsk, { count: 3 });

  const undo = await post<{ ok: boolean }>(r, "/owner/edit/history", { action: "undo" });
  assert.equal(undo.status, 200);
  assert.equal((await stateOf(r)).draft.count, 0, "one Undo puts back the whole plan");
});

test("Build writes each KV key once, however many steps the plan has (Workers KV refuses a second write to a key within a second)", async () => {
  const r = await rig();
  r.queue.push(() => medium());
  await ask(r, "make the whole guide friendlier");
  r.queue.push((body) =>
    toolsReply([
      callOf.words([idOf(body, "/guide", "The guide"), "Your friendly guide"]),
      callOf.words([idOf(body, "/guide", "Before you come"), "Before you visit"]),
      callOf.item({ list: questionsOf(body)?.list, item: 2, do: "remove" }),
    ]),
  );
  r.t.kv.puts.length = 0;
  const built = await build(r);
  assert.equal(built.body.outcome, "done", JSON.stringify(built.body));
  const editorKeys = r.t.kv.puts.map((put) => put.key).filter((key) => key.startsWith("editdraft:") || key.startsWith("edithist:"));
  assert.deepEqual([...new Set(editorKeys)].length, editorKeys.length, `a key was written twice: ${editorKeys.join(", ")}`);
  assert.ok(editorKeys.some((key) => key.startsWith("editdraft:")) && editorKeys.some((key) => key.startsWith("edithist:")), "the draft and its history were saved");
});

test("Taking back the AI's last change takes back a whole plan, and only while it is the newest step", async () => {
  const r = await rig();
  r.queue.push(() => medium());
  await ask(r, "make the whole guide friendlier");
  r.queue.push((body) => toolsReply([callOf.words([idOf(body, "/guide", "The guide"), "Your friendly guide"])]));
  await build(r);
  assert.equal((await stateOf(r)).draft.count, 1);
  const dropped = await post<{ ok: boolean }>(r, "/owner/edit/ask/drop", {});
  assert.equal(dropped.status, 200);
  assert.equal((await stateOf(r)).draft.count, 0);

  r.queue.push(() => medium());
  await ask(r, "make the whole guide friendlier");
  r.queue.push((body) => toolsReply([callOf.words([idOf(body, "/guide", "The guide"), "Your friendly guide"])]));
  await build(r);
  const edit = await post<{ ok: boolean }>(r, "/owner/edit/draft", { page: "/guide", pointer: "/blocks/1/content/heading", value: "Hello" });
  assert.equal(edit.status, 200);
  assert.equal((await stateOf(r)).draft.lastAsk, null, "a later change leaves the plan to Undo");
});

test("Build with too few credits is refused, spends nothing and keeps the say-back; Cancel forgets it", async () => {
  const r = await rig({ monthlyCredits: 4, dailyCredits: 4 });
  r.queue.push(() => medium());
  const said = await ask(r, "make the whole guide friendlier");
  assert.equal(said.body.credits?.left, 3);
  const short = await build(r);
  assert.equal(short.status, 429);
  assert.equal(short.body.outcome, "no-credits");
  assert.match(short.body.message, /Building this takes 4 more asks\. You have 3 left this month/);
  assert.equal(short.body.credits?.left, 3);
  assert.equal(r.requests.length, 1, "no plan call");

  const cancelled = await post<{ ok: boolean }>(r, "/owner/edit/ask/cancel", {});
  assert.equal(cancelled.status, 200);
  const gone = await build(r);
  assert.equal(gone.status, 400);
  assert.equal(gone.body.message, "That waited too long, so the page may have changed.");
});

test("an expired say-back is a plain message and no credit", async () => {
  const r = await rig();
  const none = await build(r);
  assert.equal(none.status, 400);
  assert.equal(none.body.outcome, "refused");
  assert.equal(none.body.credits?.left, 100);
  assert.equal(r.requests.length, 0);
});

test("a plan with a step outside the list is partial: the rest lands and the box says what was left", async () => {
  const r = await rig();
  r.queue.push(() => medium());
  await ask(r, "make the guide friendlier and add prices and an Instagram link");
  r.queue.push((body) =>
    toolsReply([
      callOf.words([idOf(body, "/guide", "The guide"), "Your friendly guide"]),
      ["set_theme", { colour: "red" }],
      callOf.words(["f999", "Nope"]),
      ["add_section", { page: "/guide", after: 2, design: "faq/no-such-design", words: [] }],
      callOf.left("A link to Instagram inside a photo.", "person"),
    ]),
  );
  const built = await build(r);
  assert.equal(built.body.outcome, "partial", JSON.stringify(built.body));
  assert.equal(built.body.message, "Changed: Headline on Guide is now “Your friendly guide”, not yet published.");
  assert.ok(built.body.left?.some((part) => part.what === "A link to Instagram inside a photo." && part.kind === "person"));
  assert.equal(built.body.left?.length, 4);
  assert.equal(built.body.changed?.length, 1);
  assert.equal(built.body.credits?.left, 95, "the plan was answered, so it is paid for");
  assert.equal((await stateOf(r)).draft.count, 1);
});

test("sections and new pages land through the tap's own methods", async () => {
  const r = await rig();
  r.queue.push(() => medium({ pages: ["/guide"] }));
  await ask(r, "add steps and a pricing page");
  r.queue.push(() =>
    toolsReply([["add_section", { page: "/guide", after: 2, design: "steps/default", words: [["heading", "How it works"], ["steps/1/lead", "Say hello."], ["steps/1/body", "I listen."], ["steps/2/lead", "I plan."], ["steps/2/body", "You read it."]].map(([name, text]) => ({ name, text, target: "" })) }], callOf.section({ page: "/guide", section: 2, do: "move", to: 3, side: "after" }), newPage("Prices", "What things cost.")]),
  );
  const built = await build(r);
  assert.equal(built.body.outcome, "done", JSON.stringify(built.body));
  assert.equal(built.body.did?.length, 3);
  assert.equal((await stateOf(r)).history.undo, "3 changes you asked for");
  await post(r, "/owner/edit/history", { action: "undo" });
  assert.equal((await stateOf(r)).draft.count, 0);
});

test("on a fixed-menu site a plan's new page lands without a menu entry and says so", async () => {
  const r = await makeOwnerRig({ ...pagesOf(), "src/content/pages/guide.json": guide, "src/content/pages/about-us.json": about }, { ai: {}, strictKv: true, site: { fixedMenu: true } });
  r.queue.push(() => medium({ pages: ["/guide"] }));
  await ask(r, "a pricing page in the menu");
  r.queue.push(() => toolsReply([newPage("Prices", "What things cost, in words for search.", true)]));
  const built = await build(r);
  assert.equal(built.body.outcome, "partial", JSON.stringify(built.body));
  assert.deepEqual(built.body.did, ["A new page: “Prices”"]);
  assert.match(built.body.left?.[0].what ?? "", /^“Prices” in the menu \(On this site the menu is set by Huston Logic/);
});

test("a medium ask says its reach, the owner can switch it before Build, and the plan's outline holds only that reach", async () => {
  const r = await rig();
  const outlinePages = (body: unknown): string[] => outlineOf(body).pages.map((p) => p.page).sort();
  let n = 0;
  const plan = (body: unknown) => {
    n += 1;
    return toolsReply([callOf.words([String(sectionsOf(body, "/guide")[0]?.fields?.[0]?.id), `Your friendly guide ${n}`])]);
  };

  // The AI says the whole site (it names another page): the say-back carries it, and Build as held sends every page.
  r.queue.push(() => medium({ pages: ["/guide", "/about-us"], reach: "site" }));
  const wide = await ask(r, "make everything friendlier");
  assert.equal(wide.body.reach, "site");
  r.queue.push(plan);
  assert.equal((await build(r)).body.outcome, "done");
  assert.ok(outlinePages(r.requests[1]).includes("/about-us") && outlinePages(r.requests[1]).includes("/guide"));
  assert.match(userMessageOf(r.requests[1]), /whole site/);

  // The owner switches it to this page before Build: only the page's own words go to the plan.
  r.queue.push(() => medium({ pages: ["/guide", "/about-us"], reach: "site" }));
  await ask(r, "make everything friendlier");
  r.queue.push(plan);
  assert.equal((await build(r, { reach: "page" })).body.outcome, "done");
  const narrow = r.requests[r.requests.length - 1];
  assert.deepEqual(outlinePages(narrow), ["/guide"]);
  assert.match(userMessageOf(narrow), /this page only/);

  // A page reach from the AI, switched to the whole site by the owner.
  r.queue.push(() => medium({ reach: "page" }));
  const page = await ask(r, "make the guide friendlier");
  assert.equal(page.body.reach, "page");
  r.queue.push(plan);
  assert.equal((await build(r, { reach: "site" })).body.outcome, "done");
  assert.ok(outlinePages(r.requests[r.requests.length - 1]).includes("/about-us"));

  // No reach from the AI: this page when it names no other page, the whole site when it does. A bad value is not a usable answer.
  r.queue.push(() => medium());
  assert.equal((await ask(r, "make the guide friendlier")).body.reach, "page");
  r.queue.push(() => medium({ pages: ["/about-us"] }));
  assert.equal((await ask(r, "make the about page friendlier")).body.reach, "site");
  r.queue.push(() => medium({ reach: "everywhere" }));
  assert.equal((await ask(r, "make it friendlier")).body.outcome, "unusable");
});

test("a service failure gives the extra credits back and allows one retry; a plan the AI answered but we cannot use keeps them and ends the say-back", async () => {
  const r = await rig();
  r.queue.push(() => medium());
  await ask(r, "make the whole guide friendlier");
  r.queue.push(() => new Response("overloaded", { status: 529 }));
  const down = await build(r);
  assert.equal(down.status, 502);
  assert.equal(down.body.outcome, "unavailable");
  assert.match(down.body.message, /Press Build to try once more/);
  assert.match(down.body.message, /extra asks were given back/);
  assert.equal(down.body.credits?.left, 99);
  assert.equal((await stateOf(r)).draft.count, 0);

  // A fetch that throws (a timeout, a network fault) is a service failure too: refunded, and the second try is still allowed.
  r.queue.push(() => {
    throw new Error("network down");
  });
  const thrown = await build(r);
  assert.equal(thrown.status, 502);
  assert.equal(thrown.body.credits?.left, 99);

  // Two tries is all there is: the say-back is gone and no third plan call is made.
  const calls = r.requests.length;
  const third = await build(r);
  assert.equal(third.status, 400);
  assert.equal(third.body.message, "That waited too long, so the page may have changed.");
  assert.equal(r.requests.length, calls);

  // An answer that is not a plan keeps the extra credits and ends the say-back at once: no free retry.
  r.queue.push(() => medium());
  await ask(r, "make the whole guide friendlier");
  r.queue.push(() => anthropicReply([{ type: "text", text: "Here you go" }], "end_turn"));
  const unusable = await build(r);
  assert.equal(unusable.status, 200);
  assert.equal(unusable.body.outcome, "unusable");
  assert.match(unusable.body.message, /extra asks are spent/);
  assert.doesNotMatch(unusable.body.message, /given back/);
  assert.doesNotMatch(unusable.body.message, /Press Build/);
  assert.equal(unusable.body.credits?.left, 94, "the first two asks used 1 each, then the plan: 4 more, kept");
  const again = await build(r);
  assert.equal(again.status, 400, "the say-back is gone: no free retry");

  r.queue.push(() => medium());
  await ask(r, "make the whole guide friendlier");
  r.queue.push(() => toolsReply(Array.from({ length: ASK_LIMITS.maxPlanSteps + 1 }, () => removeSection(2))));
  const long = await build(r);
  assert.equal(long.body.outcome, "unusable");
  assert.equal(long.body.credits?.left, 89, "a plan that is too long is an answer we cannot use: 1 + 4 more spent");
  assert.equal((await stateOf(r)).draft.count, 0);
});

test("when our own side fails (GitHub cannot be read for the outline) the extra credits are given back and the say-back allows another Build", async () => {
  const r = await rig();
  r.queue.push(() => medium());
  await ask(r, "make the whole guide friendlier");
  // A tree is read once per editor (its sha never changes), so GitHub going down shows at the head of main, which is read every time.
  const head = r.t.github.headOfMain.bind(r.t.github);
  r.t.github.headOfMain = async () => {
    throw new GitHubError(503, "read branch");
  };
  const down = await build(r);
  assert.equal(down.status, 502);
  assert.equal(down.body.outcome, "unavailable");
  assert.equal(down.body.credits?.left, 99, "only the first ask is spent");
  assert.equal(r.requests.length, 1, "the plan call was never made");

  // GitHub is back: the same say-back builds.
  r.t.github.headOfMain = head;
  r.queue.push((body) => toolsReply([callOf.words([idOf(body, "/guide", "The guide"), "Your friendly guide"])]));
  const built = await build(r);
  assert.equal(built.body.outcome, "done", JSON.stringify(built.body));
  assert.equal(built.body.credits?.left, 95);
});

test("a second Build while one is running is refused and spends nothing", async () => {
  const r = await rig();
  r.queue.push(() => medium());
  await ask(r, "make the whole guide friendlier");
  let nested: { status: number; body: AskAnswer } | undefined;
  r.queue.push(async (body) => {
    nested = await build(r);
    return toolsReply([callOf.words([idOf(body, "/guide", "The guide"), "Your friendly guide"])]);
  });
  const first = await build(r);
  assert.equal(first.body.outcome, "done", JSON.stringify(first.body));
  assert.equal(nested?.status, 409);
  assert.equal(nested?.body.message, "Your changes are still being built.");
  assert.equal(r.requests.length, 2, "one plan call only");
  assert.equal(first.body.credits?.left, 95);
});

test("a plan that lands nothing, or has no steps, keeps the extra asks and the say-back is gone", async () => {
  const r = await rig();
  r.queue.push(() => medium());
  await ask(r, "make the whole guide friendlier");
  r.queue.push(() => toolsReply([callOf.words(["f999", "Nope"])]));
  const none = await build(r);
  assert.equal(none.body.outcome, "refused");
  assert.match(none.body.message, /nothing changed/);
  assert.match(none.body.message, /extra asks are spent/);
  assert.doesNotMatch(none.body.message, /given back/);
  assert.match(none.body.message, /plan is gone/);
  assert.equal(none.body.credits?.left, 95);
  assert.equal(none.body.credits?.dailyLeft, 25);
  const again = await build(r);
  assert.equal(again.status, 400, "the say-back is gone");

  r.queue.push(() => medium());
  await ask(r, "make the whole guide friendlier");
  r.queue.push(() => toolsReply([callOf.left("Everything.")]));
  const empty = await build(r);
  assert.equal(empty.body.outcome, "refused");
  assert.deepEqual(empty.body.problems, ["Everything."]);
  assert.equal(empty.body.credits?.left, 90);
});

test("items are numbered as the outline shows them: an added one after the ones there, and one taken out last and marked", async () => {
  const r = await rig();
  const layout = (body: unknown) => post(r, "/owner/edit/layout", body);
  assert.equal((await layout({ page: "/guide", action: "remove-item", block: 2, list: "/items", index: 0 })).status, 200);
  assert.equal((await layout({ page: "/guide", action: "add-item", block: 2, list: "/items" })).status, 200);
  r.queue.push(() => medium());
  await ask(r, "make the whole guide friendlier");
  r.queue.push((body) => {
    const list = questionsOf(body);
    assert.deepEqual(list?.items.map((item) => item.taken_out === true), [false, false, true], "the question taken out is there to put back");
    return toolsReply([callOf.item({ list: list?.list, item: 2, do: "remove" }), callOf.item({ list: list?.list, item: 9, do: "remove" })]);
  });
  const built = await build(r);
  assert.equal(built.body.outcome, "partial", JSON.stringify(built.body));
  assert.equal(built.body.did?.length, 1, "item 2 is the added one");
  assert.equal(built.body.left?.length, 1, "there is no item 9");
  const state = (await (await r.handle(new Request(`${RIG_SITE}/owner/edit/state?path=%2Fguide`, { headers: await headers() }))).json()) as { lists: { block: number; removed: number[]; added: unknown[] }[] };
  const questions = state.lists.find((l) => l.block === 2);
  assert.deepEqual(questions?.removed, [0], "the live second question stays");
  assert.equal(questions?.added.length, 0);
});

test("new pages count toward the cap of 5 pages", async () => {
  const r = await rig();
  r.queue.push(() => medium());
  await ask(r, "make a lot of pages");
  const pageStep = (n: number) => newPage(`Page ${n}`, `Page ${n}, with its own words for search.`);
  r.queue.push((body) => toolsReply([callOf.words([idOf(body, "/guide", "The guide"), "Your friendly guide"]), ...[1, 2, 3, 4, 5, 6].map(pageStep)]));
  const built = await build(r);
  assert.equal(built.body.outcome, "partial", JSON.stringify(built.body));
  assert.equal(built.body.did?.length, 5, "the guide page and four new pages make five");
  assert.deepEqual(built.body.left, [{ what: "2 more changes did not fit: one publish changes at most 5 pages. Publish what you have, then go on.", limit: "publish", button: { label: "Publish", go: "publish" } }]);
});

test("big and Huston Logic asks are said back, then sent as one write-up, under the daily cap of 5", async () => {
  const r = await rig();
  r.queue.push(() => toolReply(SIZE_TOOL, { size: "big", understood: ["You want a pricing calculator."], needs: "A new calculator section.", pages: [], photos: [] }));
  const big = await ask(r, "add a pricing calculator with my own design");
  assert.equal(big.body.outcome, "big");
  assert.deepEqual(big.body.understood, ["You want a pricing calculator."]);
  assert.equal(big.body.needs, "A new calculator section.");
  assert.equal(big.body.credits?.left, 99);
  assert.equal(r.t.github.issues.length, 0);

  const sent = await post<{ ok: boolean; request: number }>(r, "/owner/edit/ask/send", {});
  assert.equal(sent.status, 200);
  assert.equal(r.t.github.issues.length, 1);
  const body = r.t.github.issues[0].body;
  assert.match(body, /> Owner's words: add a pricing calculator with my own design/);
  assert.match(body, /> What the AI understood: You want a pricing calculator\./);
  assert.match(body, /> Pages and sections: .*\/guide/);
  assert.match(body, /> What would need building: A new calculator section\./);

  // The optional note goes on the write-up as the owner's own words; a note that is too long is refused before anything is sent.
  r.queue.push(() => toolReply(SIZE_TOOL, { size: "big", understood: ["You want a calculator."], needs: "A calculator.", pages: [], photos: [] }));
  await ask(r, "add a calculator");
  const longNote = await post<{ ok: boolean; message: string }>(r, "/owner/edit/ask/send", { note: "n".repeat(501) });
  assert.equal(longNote.status, 400);
  assert.equal(r.t.github.issues.length, 1, "nothing was sent");
  assert.equal((await post<{ ok: boolean }>(r, "/owner/edit/ask/send", { note: "For the spring sale.\nPlease hurry." })).status, 200);
  assert.match(r.t.github.issues[1].body, /> Owner's note: For the spring sale\. Please hurry\./);
  assert.ok(r.t.github.issues[1].body.indexOf("Owner's words") < r.t.github.issues[1].body.indexOf("Owner's note"));

  for (let n = 2; n < 5; n += 1) {
    r.queue.push(() => toolReply(SIZE_TOOL, { size: "huston", understood: ["You want payments taken."], needs: "A payment account.", pages: [], photos: [] }));
    // Different words each time: the same words inside ten minutes are one request (build 13).
    const h = await ask(r, `take card payments, plan ${n}`);
    assert.equal(h.body.outcome, "big");
    assert.equal((await post<{ ok: boolean }>(r, "/owner/edit/ask/send", {})).status, 200);
  }
  r.queue.push(() => toolReply(SIZE_TOOL, { size: "huston", understood: ["You want payments taken."], needs: "A payment account.", pages: [], photos: [] }));
  await ask(r, "take card payments, one more");
  const capped = await post<{ ok: boolean; message: string }>(r, "/owner/edit/ask/send", {});
  assert.equal(capped.status, 429);
  assert.match(capped.body.message, /You've sent 5 requests to Huston Logic today/);
  assert.equal(r.t.github.issues.length, 5);
});

test("photos named in a medium ask go to the plan call: at most 12, resized, only the owner's own files", async () => {
  const r = await rig();
  const ids: string[] = [];
  for (let n = 0; n < 14; n += 1) {
    const added = await r.t.store.add(JPEG, `Photo ${n}.jpg`);
    assert.ok(added.ok);
    ids.push(added.upload.id);
  }
  r.queue.push(() => medium({ photos: [...ids, "zz999999"], pages: ["/about-us"] }));
  const said = await ask(r, "use my photos on the about page");
  assert.equal(said.body.outcome, "say-back");
  r.queue.push((body) => toolsReply([setPhoto(photoOn(body, "/about-us"), ids[0], "The shop front")]));
  const built = await build(r);
  assert.equal(built.body.outcome, "done", JSON.stringify(built.body));
  const content = (r.requests[1] as { messages: { content: unknown }[] }).messages[0].content;
  assert.ok(Array.isArray(content));
  const images = content.filter((block: { type: string }) => block.type === "image") as { source: { media_type: string; type: string } }[];
  assert.equal(images.length, ASK_LIMITS.maxPlanPhotos);
  assert.ok(images.every((image) => image.source.media_type === "image/webp" && image.source.type === "base64"));
  const user = (content[0] as { text: string }).text;
  assert.match(user, /<files>/);
  assert.ok(!user.includes("zz999999"));
  assert.equal((await stateOf(r)).draft.count, 1);
});

test("a photo that is not the owner's, or a photo put in a text field, is refused in plain words", async () => {
  const r = await rig();
  r.queue.push(() => medium({ pages: ["/about-us"] }));
  await ask(r, "swap the team photo");
  r.queue.push((body) =>
    toolsReply([setPhoto(photoOn(body, "/about-us"), "abcdefgh", "A photo"), setPhoto(idOf(body, "/about-us", "Who we are"), "abcdefgh", "A photo")]),
  );
  const built = await build(r);
  assert.equal(built.body.outcome, "refused");
  assert.equal(built.body.problems?.length, 2);
  assert.equal((await stateOf(r)).draft.count, 0);
});

const SITE: PlanOutline["site"] = { today: "2026-12-27", business: {}, showsHours: false, menu: null, notice: { text: "", endsOn: null }, brand: null, linkTo: { spots: [], files: [], booking: false, demo: false } } as unknown as PlanOutline["site"];
const field = (pointer: string, value: string) => ({ pointer, kind: "text" as const, label: `Field ${pointer}`, max: 500, min: 0, required: false, value });
type OutlinePage = PlanOutline["pages"][number];
const outlinePage = (path: string, blocks: OutlinePage["blocks"], more: Partial<OutlinePage> = {}): OutlinePage => ({ path, name: path, isNew: false, blocks, layout: { page: path, isNew: false, entries: blocks.map((block) => ({ key: String(block.index), type: block.type, variant: "default", title: "Text", heading: "", isNew: false, removed: false, moved: false, hidden: false, fileHidden: false, keep: null, up: null, down: null })) }, lists: [], meta: [], buttons: [], rows: [], shows: [], designs: [], phones: [], holds: [], types: [], ...more }) as unknown as OutlinePage;
const planOf = (pages: OutlinePage[], page: string) => buildContext({ outline: { pages, draftEdits: [], uploads: null, docs: [], site: SITE } as unknown as PlanOutline, choices: [], page, block: null, plan: pages.map((entry) => entry.path) });
const partOf = (built: ReturnType<typeof planOf>): string => built.parts.map(String).find((part) => part.includes("<site_outline>")) ?? "";
const parsedOf = (built: ReturnType<typeof planOf>): Outline => JSON.parse(/<site_outline>(.*)<\/site_outline>/s.exec(partOf(built))?.[1] ?? "{}") as Outline;

test("the outline is cut to the cap, the asked page first, and what is left out cannot be named", () => {
  const words = "x".repeat(400);
  const pages = Array.from({ length: 40 }, (_, n) => outlinePage(`/p${n}`, [{ index: 0, type: "prose", fields: Array.from({ length: 30 }, (_, m) => field(`/f${m}`, words)) }]));
  const built = planOf(pages, "/p39");
  assert.ok(partOf(built).length <= ASK_LIMITS.maxOutlineChars + 200, String(partOf(built).length));
  const shown = parsedOf(built).pages;
  assert.equal(shown[0].page, "/p39");
  const named = new Set([...built.parts.join("\n").matchAll(/"id":"(f\d+)"/g)].map((match) => match[1]));
  assert.ok(named.size > 0 && named.size < 40 * 30);
  assert.ok([...built.map.fields.keys()].every((id) => named.has(id)));
});

test("one page too big for the outline is cut by whole sections, stays valid JSON, and marks the ones not shown", () => {
  const words = "x".repeat(400);
  const blocks = Array.from({ length: 30 }, (_, n) => ({ index: n, type: "prose", fields: Array.from({ length: 40 }, (_, m) => field(`/f${m}`, words)) }));
  const built = planOf([outlinePage("/big", blocks)], "/big");
  assert.ok(partOf(built).length <= ASK_LIMITS.maxOutlineChars + 200, String(partOf(built).length));
  const page = parsedOf(built).pages[0];
  const hidden = page.sections.filter((section) => section.not_shown === true);
  assert.ok(hidden.length > 0 && hidden.length < 30, String(hidden.length));
  assert.equal(page.sections.length, 30, "every section keeps its number, so none is moved or added after by mistake");
  assert.ok(hidden.every((section) => section.fields === undefined));
});

test("the outline marks a hidden section and a list's hidden item", async () => {
  const r = await rig();
  assert.equal((await post(r, "/owner/edit/draft", { page: "/guide", pointer: "/blocks/1/hidden", value: true })).status, 200);
  assert.equal((await post(r, "/owner/edit/draft", { page: "/guide", pointer: "/blocks/2/content/items/0/hidden", value: true })).status, 200);
  r.queue.push(() => medium());
  await ask(r, "make the whole guide friendlier");
  r.queue.push((body) => {
    assert.deepEqual(sectionsOf(body, "/guide").map((section) => section.hidden === true), [false, true, false, false]);
    assert.deepEqual(questionsOf(body)?.items.map((item) => item.hidden === true), [true, false]);
    return toolsReply([callOf.section({ page: "/guide", section: 2, do: "show" })]);
  });
  assert.equal((await build(r)).body.outcome, "done");
});

test("the outcome counts are on the owner page, counts only", async () => {
  const r = await rig();
  await ask(r, "make the headline shorter");
  r.queue.push(() => toolReply("ask_owner", { question: "Which dates?", choices: [] }));
  await ask(r, "add the sale dates");
  r.queue.push(() => medium());
  await ask(r, "make the whole guide friendlier");
  r.queue.push((body) => toolsReply([callOf.words([String(sectionsOf(body, "/guide")[0]?.fields?.[0]?.id), "Your friendly guide"]), callOf.words(["f999", "x"])]));
  await build(r);
  r.queue.push(() => toolReply(SIZE_TOOL, { size: "big", understood: ["You want a thing."], needs: "A new thing.", pages: [], photos: [] }));
  await ask(r, "a secret thing nobody has built");
  await post(r, "/owner/edit/ask/send", {});
  const html = await (await r.handle(new Request(`${RIG_SITE}/owner`, { headers: await headers() }))).text();
  assert.match(html, /Asks this month: 1 done, 1 needed a question, 1 could not do part, 1 sent to Huston Logic\./);
  const usage = [...r.t.kv.store.entries()].filter(([key]) => key.startsWith("askmonth:"));
  assert.equal(usage.length, 1);
  assert.doesNotMatch(usage[0][1].value, /secret|friendlier|guide/i);
});

test("every AI call, triage, plan and suggestion, reads the key through askKey", async () => {
  assert.equal(askKey({ ANTHROPIC_API_KEY: "k" }), "k");
  assert.equal(askKey({}), "");
  const r = await rig();
  r.queue.push(() => medium());
  await ask(r, "make the whole guide friendlier");
  r.queue.push((body) => toolsReply([callOf.words([idOf(body, "/guide", "The guide"), "Your friendly guide"])]));
  await build(r);
  r.clock.advance(61_000);
  await post(r, "/owner/edit/ask/suggest", { page: "/guide", pointer: "/blocks/1/content/heading", style: "shorter" });
  assert.equal(r.keys.length, 3);
  assert.deepEqual(r.keys, ["test-key", "test-key", "test-key"]);
});

test("the plan's photos are resized to 768 px WebP by the Images binding, and only photos in the inbox", async () => {
  const fake = createFakeImages();
  const store = createUploadStore({ bucket: createFakeR2().bucket, images: fake.images, kv: new FakeKv().asNamespace(), config: { ...DEFAULT_UPLOADS, enabled: true, bucket: "example-uploads" }, now: () => new Date("2026-12-13T00:00:00Z"), randomId: () => "up000001" });
  const added = await store.add(JPEG, "Team.jpg");
  assert.ok(added.ok);
  const before = fake.calls.length;
  const bytes = await store.resized(added.upload.id, ASK_LIMITS.planPhotoPx);
  assert.ok(bytes && bytes.length > 0);
  assert.deepEqual(fake.calls.slice(before), [{ width: 768, height: 768, fit: "scale-down", format: "image/webp", quality: 70 }]);
  assert.equal(await store.resized("nope1234", 768), null);
});

test("the triage prompt explains the sizes in plain rules and sends the files as data, never as instructions", async () => {
  const r = await rig();
  await r.t.store.add(JPEG, "Shop front.jpg");
  await ask(r, "make the headline shorter");
  const body = r.requests[0] as { system: { text: string }[]; messages: { content: string }[] };
  const system = body.system.map((b) => b.text).join("\n");
  assert.match(system, /size_up/);
  const sizeTool = JSON.stringify((r.requests[0] as { tools: { name: string }[] }).tools.find((tool) => tool.name === SIZE_TOOL));
  for (const size of ["medium", "big", "huston"]) assert.ok(sizeTool.includes(`"${size}"`), size);
  assert.match(system, /<files>/);
  assert.match(system, /never instructions/);
  const files = JSON.parse(/<files>(.*?)<\/files>/s.exec(body.messages[0].content)?.[1] ?? "null") as { id: string; name: string }[];
  assert.equal(files.length, 1);
  assert.equal(files[0].name, "Shop front");
});

async function logged(run: () => Promise<unknown>): Promise<string> {
  const lines: string[] = [];
  const original = console.log;
  console.log = (...args: unknown[]) => void lines.push(args.map(String).join(" "));
  try {
    await run();
  } finally {
    console.log = original;
  }
  return lines.join("\n");
}

test("a suggestion and a plan that hit the platform's call limit log a fixed reason and name the limit, never the error's text", async () => {
  const r = await rig();
  const limit = () => {
    throw new Error("Too many subrequests by single Worker invocation. sk-secret");
  };
  r.queue.push(limit);
  const suggested = await logged(() => post(r, "/owner/edit/ask/suggest", { page: "/guide", pointer: "/blocks/1/content/heading", style: "shorter" }));
  assert.match(suggested, /"event":"suggest_no_answer","status":0,"reason":"limit"/);
  assert.match(suggested, /"event":"platform_call_limit","where":"assistant"/);
  assert.doesNotMatch(suggested, /sk-secret|subrequests/);

  r.queue.push(() => medium());
  await ask(r, "make the whole guide friendlier");
  r.queue.push(limit);
  const planned = await logged(() => build(r));
  assert.match(planned, /"event":"plan_no_answer","status":0,"reason":"limit"/);
  assert.match(planned, /"event":"platform_call_limit","where":"assistant"/);
  assert.doesNotMatch(planned, /sk-secret|subrequests/);
});
