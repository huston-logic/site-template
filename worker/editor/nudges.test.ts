// The site's questions (build 12, 8.2), over the real owner routes and the editor's fakes: what is asked, what each answer does and
// remembers, two owners, and the card on the owner home. The rules themselves are tested in src/nudges/.
import { CANT } from "../../src/edit-mode/limits.ts";
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { siteConfig } from "../../site.config.ts";
import type { Nudge } from "../../src/nudges/rules.ts";
import { dayAfter } from "../../src/settings/special-hours.ts";
import { moments } from "../../src/timed/moments.ts";
import { buildEditorConfig } from "../config.ts";
import { accessToken, makeOwnerRig, RIG_SITE, type OwnerRig } from "./edit-mode-rig.ts";
import { ownerKey } from "./owner-id.ts";
import { FakeGitHub } from "./fake-github.ts";
import { makeTestEditor, seedFiles } from "./test-support.ts";
import { JPEG, makeUploadsEditor } from "./uploads-test-support.ts";

const OWNER = "owner@example.test";
const SECOND = "second@example.test";
const KEY = `nudge:${await ownerKey(OWNER)}`;
const SECOND_KEY = `nudge:${await ownerKey(SECOND)}`;
const open = { opens: "09:00", closes: "17:00" };
const HOURS = { monday: open, tuesday: open, wednesday: open, thursday: open, friday: open, saturday: "closed", sunday: "closed" };
const business = { name: "Ridgeline", phone: "555 0142", email: "", address: [], hours: HOURS, social: [], listings: [], staffedLocation: false };
const file = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
const page = (path: string, name: string, order: number, blocks: unknown[]): string => file({ path, title: `${name} at the shop`, description: `The ${name} page of the shop, with everything in one place.`, status: "live", menu: { label: name, order, places: ["header"] }, blocks: [{ type: "hero", content: { title: name } }, ...blocks] });
const visit = page("/visit", "Visit", 1, [{ type: "business-details", content: { heading: "Find us" } }]);
const work = page("/work", "Work", 2, [{ type: "gallery", content: { heading: "Recent work", photos: [{ image: { src: "/images/team.png", alt: "The whole team outside the shop" } }, { image: { src: "/images/team.png", alt: "The team at the counter" } }] } }]);
const events = page("/events", "Events", 3, [{ type: "event-list", content: { heading: "Coming up", emptyText: "Nothing yet" } }]);
const event = (start: string, extra: object = {}): string => file({ status: "live", name: "Open house", start, place: "The shop", description: "Come and see the shop.", ...extra });

/** The seeded site's own pages (the rig starts with none), which show no hours, dates or photos. */
const PAGES = Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => path.startsWith("src/content/pages/") && !path.endsWith("/hours.json")));
const WITH_HOURS = { "src/content/business.json": file(business), "src/content/pages/visit.json": visit };
const WEDNESDAY = "2026-11-18T18:00:00.000Z";
const QUIET = "2026-03-10T18:00:00.000Z";

interface Answer {
  status: number;
  body: Record<string, unknown> & { nudges?: Nudge[]; message?: string };
}
interface Site {
  rig: OwnerRig;
  ask(email?: string): Promise<Nudge[]>;
  answer(id: string, answer: string, email?: string, extra?: object): Promise<Answer>;
  json(path: string, body: unknown): Promise<Answer>;
  home(email?: string, query?: string): Promise<string>;
  /** Sets the live build's own list of moments (_timed.json): what its pages were still waiting for when they were made. Null: no such file. */
  built(next: number[] | null): void;
  tap(fields: Record<string, string>, headers?: Record<string, string>): Promise<Response>;
  stored(key: string): unknown;
}

async function make(files: Record<string, string>, now: string, options: { nudges?: { country?: string } | false; timedAuto?: boolean } = {}): Promise<Site> {
  const rig = await makeOwnerRig({ ...PAGES, ...files }, { strictKv: true, now, timedAuto: options.timedAuto === true, ...(options.nudges === false ? {} : { nudges: options.nudges ?? {} }) });
  rig.t.config.ownerEmails.push(SECOND);
  const send = async (method: string, path: string, email: string, headers: Record<string, string> = {}, body?: string): Promise<Response> =>
    rig.handle(new Request(`${RIG_SITE}${path}`, { method, headers: { "Cf-Access-Jwt-Assertion": await accessToken(email), ...headers }, ...(body === undefined ? {} : { body }) }));
  const json = async (path: string, value: unknown, email = OWNER): Promise<Answer> => {
    const response = await send("POST", path, email, { origin: RIG_SITE, "content-type": "application/json" }, JSON.stringify(value));
    return { status: response.status, body: (await response.json()) as Answer["body"] };
  };
  return {
    rig,
    json,
    ask: async (email = OWNER) => {
      const response = await send("GET", "/owner/edit/nudges", email);
      assert.equal(response.status, 200);
      const body = (await response.json()) as { ok: boolean; nudges: Nudge[] };
      assert.equal(body.ok, true);
      return body.nudges;
    },
    answer: (id, answer, email = OWNER, extra = {}) => json("/owner/edit/nudge", { id, answer, ...extra }, email),
    built: (next) => {
      rig.t.assets.fetch = async (request) => (next !== null && request.url.endsWith("/_timed.json") ? Response.json({ v: 1, zone: "UTC", next }) : new Response("", { status: 404 }));
    },
    home: async (email = OWNER, query = "") => (await send("GET", `/owner${query}`, email)).text(),
    tap: (fields, headers = {}) => send("POST", "/owner/nudge", OWNER, { origin: RIG_SITE, "content-type": "application/x-www-form-urlencoded", ...headers }, new URLSearchParams(fields).toString()),
    stored: (key) => {
      const entry = rig.t.kv.store.get(key);
      return entry ? (JSON.parse(entry.value) as unknown) : null;
    },
  };
}
const questions = (list: Nudge[] | undefined): string[] => (list ?? []).map((nudge) => nudge.question);
const draftOf = async (site: Site) => {
  site.rig.t.kv.resetRequest();
  const state = await site.rig.t.editor.editState({ email: OWNER }, null);
  assert.ok(state.data);
  return state.data.draft;
};
const THANKS = "holiday:thanksgiving:2026";

describe("the read", () => {
  test("a coming holiday is asked about, and the first read remembers the day", async () => {
    const site = await make(WITH_HOURS, WEDNESDAY);
    assert.deepEqual(questions(await site.ask()), ["Thursday, November 26 is Thanksgiving. Are you closed?"]);
    assert.deepEqual(site.stored("nudge:site"), { firstSeen: "2026-11-18" });
    assert.equal(site.stored(KEY), null);
    const puts = site.rig.t.kv.puts.filter((put) => put.key.startsWith("nudge:")).length;
    await site.ask();
    assert.equal(site.rig.t.kv.puts.filter((put) => put.key.startsWith("nudge:")).length, puts, "a second read writes nothing");
  });

  test("today is the site's own, not UTC's", async () => {
    // 03:00 UTC on the 27th is still Thanksgiving evening in Chicago.
    const site = await make(WITH_HOURS, "2026-11-27T03:00:00.000Z");
    assert.deepEqual(questions(await site.ask()), []);
    site.rig.t.config.timeZone = "America/Chicago";
    assert.deepEqual(questions(await site.ask()), ["Today is Thanksgiving. Are you closed?"]);
  });

  test("hours and photos wait their full time from the first day the site was seen", async () => {
    const site = await make({ ...WITH_HOURS, "src/content/pages/work.json": work }, QUIET, { nudges: {} });
    assert.deepEqual(await site.ask(), []);
    const day = (n: number): void => void (site.rig.t.now.value = new Date(Date.parse(QUIET) + n * 86_400_000));
    day(89);
    assert.ok(!questions(await site.ask()).includes("Got a photo of recent work?"));
    day(90);
    assert.ok(questions(await site.ask()).includes("Got a photo of recent work?"));
    day(182);
    assert.ok(!questions(await site.ask()).includes("Are these hours still right?"));
    day(183);
    assert.deepEqual(questions(await site.ask()), ["Are these hours still right?", "Got a photo of recent work?"]);
  });

  test("a passed date in a live page's words; the owner's own draft of those words counts; a policy page does not", async () => {
    const words = (text: string) => page("/visit", "Visit", 1, [{ type: "prose", content: { heading: "News", paragraphs: [{ text }] } }]);
    const policy = page("/terms", "Terms", 2, [{ type: "legal-sections", content: { sections: [{ heading: "Orders", body: "Orders after March 1, 2026 follow these terms." }] } }]);
    const site = await make({ "src/content/pages/visit.json": words("Open house March 3, 2026"), "src/content/pages/terms.json": policy }, QUIET);
    const [nudge, ...rest] = await site.ask();
    assert.equal(rest.length, 0);
    assert.equal(nudge.question, "Your Visit page says 'Open house March 3, 2026'. That date has passed.");
    const pointer = nudge.data?.pointer ?? "";
    assert.deepEqual((await site.answer(nudge.id, "show")).body.go, { page: "/visit", pointer });
    assert.equal((await site.json("/owner/edit/draft", { page: "/visit", pointer, value: "Open house April 3, 2026" })).status, 200);
    assert.deepEqual(await site.ask(), []);
  });

  test("an ended announcement, only while the live build still shows it, until the draft takes it down", async () => {
    const notice = { text: "Closed for the week", endsOn: "2026-03-08" };
    const site = await make({ "src/content/notice.json": file(notice) }, QUIET);
    assert.deepEqual(await site.ask(), [], "no list to read: never say what may be untrue");
    site.built([]);
    assert.deepEqual(await site.ask(), [], "built after it ended: it is already gone");
    site.built(moments({ notice, specialHours: [], events: [], pages: [], registry: [], timeZone: "UTC" }, 0));
    const [nudge] = await site.ask();
    assert.equal(nudge.question, "Your announcement ended on March 8 and still shows.");
    const done = await site.answer(nudge.id, "take-down");
    assert.equal(done.body.go, undefined);
    assert.equal(done.body.count, 1);
    assert.deepEqual(done.body.nudges, []);
    const { edits } = await draftOf(site);
    assert.deepEqual(edits.map(({ page: at, pointer, value }) => [at, pointer, value]), [["settings:notice", "/text", ""]]);
    assert.deepEqual(await site.ask(), []);
  });

  const offer = (endsOn: string | null) => ({ type: "offer", content: { heading: "Two for one through March 7, 2026", body: "Say the word at the counter.", ...(endsOn === null ? {} : { endsOn }) } });
  const offerPage = (endsOn: string | null) => ({ "src/content/pages/visit.json": page("/visit", "Visit", 1, [offer(endsOn)]) });
  const waitsFor = (endsOn: string) => moments({ notice: null, specialHours: [], events: [], pages: [{ status: "live", blocks: [offer(endsOn)] }], registry: [{ type: "offer", endsOn: "endsOn" }], timeZone: "UTC" }, 0);

  test("an offer whose last day has passed: asked about while the live build still shows it, and nothing in it is", async () => {
    const site = await make(offerPage("2026-03-08"), QUIET);
    assert.deepEqual(await site.ask(), [], "its words hold a passed date, but visitors no longer see them");
    site.built(waitsFor("2026-03-08"));
    const [nudge, ...rest] = await site.ask();
    assert.equal(nudge.question, "Your offer ended on March 8 and still shows. Publish to take it down?");
    assert.deepEqual(nudge.answers.map(({ label }) => label), ["Yes", "Not now"]);
    assert.equal(rest.length, 0);
    const running = await make(offerPage("2026-03-20"), QUIET);
    assert.deepEqual(questions(await running.ask()), ["Your Visit page says 'Two for one through March 7, 2026'. That date has passed."], "an offer that still runs is read like any part of the page");
  });

  test("Yes to an ended offer leads to publishing: with nothing waiting the offer is hidden first, with a change waiting nothing is added", async () => {
    const site = await make(offerPage("2026-03-08"), QUIET);
    site.built(waitsFor("2026-03-08"));
    const [nudge] = await site.ask();
    const done = await site.answer(nudge.id, "publish");
    assert.deepEqual(done.body.go, { screen: "publish", job: "publish" });
    assert.equal(done.body.count, 1);
    assert.deepEqual((await draftOf(site)).edits.map(({ page: at, pointer, value }) => [at, pointer, value]), [["/visit", "/blocks/1/hidden", true]]);
    assert.deepEqual(await site.ask(), []);

    const busy = await make(offerPage("2026-03-08"), QUIET);
    busy.built(waitsFor("2026-03-08"));
    assert.equal((await busy.json("/owner/edit/draft", { page: "/visit", pointer: "/blocks/0/content/title", value: "Come and see us" })).status, 200);
    const tapped = await busy.tap({ nudge: nudge.id, answer: "publish" });
    assert.equal(tapped.headers.get("location"), "/owner/edit?job=publish");
    assert.equal((await draftOf(busy)).count, 1);
  });

  test("another last day in the draft settles it", async () => {
    const site = await make(offerPage("2026-03-08"), QUIET);
    site.built(waitsFor("2026-03-08"));
    assert.equal((await site.ask()).length, 1);
    assert.equal((await site.json("/owner/edit/draft", { page: "/visit", pointer: "/blocks/1/content/endsOn", value: "2026-03-20" })).status, 200);
    assert.ok(!questions(await site.ask()).some((question) => question.startsWith("Your offer")));
  });

  test("an event that is over, only while the live build still lists it", async () => {
    const files = { "src/content/pages/events.json": events, "src/content/collections/events/open-house.json": event("2026-03-08T18:00", { end: "2026-03-08T20:00" }) };
    const site = await make(files, QUIET);
    assert.deepEqual(await site.ask(), [], "no list to read: never say what may be untrue");
    site.built(moments({ notice: null, specialHours: [], events: [JSON.parse(files["src/content/collections/events/open-house.json"])], pages: [], registry: [], timeZone: "UTC" }, 0));
    const [nudge] = await site.ask();
    assert.equal(nudge.question, "Your event 'Open house' is over and still shows.");
    assert.deepEqual((await site.answer(nudge.id, "show")).body.go, { page: "/events", pointer: "item:events/open-house/name", job: "item", item: "events/open-house" });
    site.built([]);
    assert.deepEqual(await site.ask(), [], "built after it ended: it is already gone");
    const none = await make({ "src/content/collections/events/open-house.json": event("2026-03-08T18:00") }, QUIET);
    assert.deepEqual(await none.ask(), [], "no page lists events");
  });

  test("an event the owner has moved to a later day is dealt with; Take it down takes it out; the home points at the event itself", async () => {
    const files = { "src/content/pages/events.json": events, "src/content/collections/events/open-house.json": event("2026-03-08T18:00", { end: "2026-03-08T20:00" }) };
    const waits = moments({ notice: null, specialHours: [], events: [JSON.parse(files["src/content/collections/events/open-house.json"])], pages: [], registry: [], timeZone: "UTC" }, 0);
    const moved = await make(files, QUIET);
    moved.built(waits);
    assert.equal((await moved.ask()).length, 1);
    assert.equal((await moved.json("/owner/edit/draft", { page: "item:events/open-house", pointer: "/start", value: "2026-04-08T18:00", end: "2026-04-08T20:00" })).status, 200);
    assert.deepEqual(await moved.ask(), []);

    const site = await make(files, QUIET);
    site.built(waits);
    const [nudge] = await site.ask();
    const home = await site.home();
    assert.match(home, /name="answer" value="show"/);
    assert.doesNotMatch(home, /Take it down/);
    assert.equal((await site.tap({ nudge: nudge.id, answer: "show" })).headers.get("location"), "/owner/edit?to=%2Fevents&job=item&item=events%2Fopen-house");
    const open = await site.rig.handle(new Request(`${RIG_SITE}/owner/edit?to=%2Fevents&job=item&item=events%2Fopen-house`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken(), "Sec-Fetch-Site": "same-origin" } }));
    assert.equal(open.headers.get("location"), "/events#hl-job=item&item=events/open-house");
    const done = await site.answer(nudge.id, "take-down");
    assert.equal(done.body.count, 1);
    assert.equal(done.body.go, undefined);
    assert.deepEqual(await site.ask(), []);
  });

  test("with the timer on, an ended thing is left to it until its second try has had its time", async () => {
    const notice = { text: "Closed for the week", endsOn: "2026-03-09" };
    const site = await make({ "src/content/notice.json": file(notice) }, "2026-03-10T00:05:00.000Z", { timedAuto: true });
    site.built(moments({ notice, specialHours: [], events: [], pages: [], registry: [], timeZone: "UTC" }, 0));
    assert.deepEqual(await site.ask(), []);
    site.rig.t.now.value = new Date("2026-03-10T06:29:00.000Z");
    assert.deepEqual(await site.ask(), []);
    site.rig.t.now.value = new Date("2026-03-10T06:31:00.000Z");
    assert.deepEqual(questions(await site.ask()), ["Your announcement ended on March 9 and still shows."]);
  });

  test("photos are asked for only where the gallery's own Add works: with uploads off, never", async () => {
    const github = (): FakeGitHub => new FakeGitHub({ ...seedFiles(), ...PAGES, "src/content/pages/work.json": work });
    const off = makeTestEditor({ github: github(), config: { editMode: true } });
    assert.equal((await off.editor.nudgeSite({ email: OWNER })).data?.gallery, null);
    const on = makeUploadsEditor({ github: github(), config: { editMode: true } });
    assert.deepEqual((await on.editor.nudgeSite({ email: OWNER })).data?.gallery, { page: "/work" });
  });

  test("a draft left for a day", async () => {
    // The draft's rows are stamped by the real clock, so the editor's clock is moved to it; a country with no holidays keeps the real day out of it.
    const site = await make(WITH_HOURS, QUIET, { nudges: { country: "ZZ" } });
    const real = (hours: number): void => void (site.rig.t.now.value = new Date(Date.now() + hours * 3_600_000));
    real(0);
    assert.equal((await site.json("/owner/edit/draft", { page: "/visit", pointer: "/blocks/0/content/title", value: "Come and visit" })).status, 200);
    const waiting = async () => (await site.ask()).filter((nudge) => nudge.id === "draft");
    real(23);
    assert.deepEqual(await waiting(), []);
    real(25);
    const [nudge] = await waiting();
    assert.equal(nudge.question, "You have 1 change waiting to be published.");
    assert.deepEqual((await site.answer("draft", "publish")).body.go, { screen: "publish", job: "publish" });
    assert.equal((await site.tap({ nudge: "draft", answer: "publish" })).headers.get("location"), "/owner/edit?job=publish");
  });

  test("GitHub down is an answer in plain words, and nothing is remembered", async () => {
    const site = await make(WITH_HOURS, WEDNESDAY);
    site.rig.t.editor.nudgeSite = async () => ({ text: "GitHub is not answering.", data: null, isError: true });
    const response = await site.rig.handle(new Request(`${RIG_SITE}/owner/edit/nudges`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }));
    assert.equal(response.status, 400);
    assert.equal(site.stored("nudge:site"), null);
    assert.doesNotMatch(await site.home(), /A quick question/);
    site.rig.t.editor.nudgeSite = async () => {
      throw new Error("KV is not answering");
    };
    assert.match(await site.home(), /Your guide/, "the home never breaks because of a question");
  });

  test("the first day's write failing does not lose the answer", async () => {
    const site = await make(WITH_HOURS, WEDNESDAY);
    const put = site.rig.t.kv.put.bind(site.rig.t.kv);
    site.rig.t.kv.put = async (key, value, options) => {
      if (key === "nudge:site") throw new Error("KV PUT failed: 429 Too Many Requests");
      return put(key, value, options);
    };
    assert.equal((await site.ask()).length, 1);
  });
});

describe("the answers", () => {
  test("Yes, closed makes one change with the holiday's name, and the question goes", async () => {
    const site = await make(WITH_HOURS, WEDNESDAY);
    const done = await site.answer(THANKS, "closed");
    assert.equal(done.status, 200);
    assert.deepEqual(done.body.nudges, []);
    assert.equal(done.body.closure, "closed Thursday, November 26");
    assert.equal(done.body.announced, false);
    assert.equal(done.body.count, 1);
    assert.equal((done.body.history as { undo: string }).undo, "closed Thursday, November 26");
    const draft = await draftOf(site);
    assert.deepEqual(draft.edits.map(({ page, pointer, value }) => ({ page, pointer, value })), [{ page: "settings:business", pointer: "/specialHours", value: [{ from: "2026-11-26", to: "2026-11-26", label: "Thanksgiving", closed: true }] }]);
    assert.deepEqual(await site.ask(), []);
    assert.equal((await site.json("/owner/edit/history", { action: "undo" })).status, 200);
    assert.equal((await site.ask()).length, 1, "Undo brings the question back");
  });

  test("on a site that shows no hours the announcement says it", async () => {
    const site = await make({ "src/content/business.json": file({ ...business, hours: null }) }, WEDNESDAY);
    const done = await site.answer(THANKS, "closed");
    assert.equal(done.body.announced, true);
    assert.equal(done.body.text, "Closed Thursday, November 26.");
    assert.equal((await draftOf(site)).count, 1, "the day off and its announcement are one change");
  });

  test("where an announcement is showing, on a site with no hours, Yes saves nothing and opens the closure screen on that day", async () => {
    const noHours = file({ ...business, hours: null });
    for (const endsOn of [null, "2026-12-24", "2026-11-18"]) {
      const site = await make({ "src/content/business.json": noHours, "src/content/notice.json": file({ text: "Holiday sale: 20% off", endsOn }) }, WEDNESDAY);
      const done = await site.answer(THANKS, "closed");
      assert.equal(done.status, 200);
      assert.deepEqual(done.body.go, { screen: "closure", job: "closure", date: "2026-11-26" });
      assert.equal("closure" in done.body, false);
      assert.equal(done.body.nudges?.[0].id, THANKS, "nothing is settled yet");
      assert.equal((await draftOf(site)).count, 0);
      assert.equal((await site.tap({ nudge: THANKS, answer: "closed" })).headers.get("location"), "/owner/edit?job=closure&date=2026-11-26");
      assert.equal((await draftOf(site)).count, 0);
    }
    // With hours on a page the announcement is left alone, so one tap is enough; one that has ended is no longer showing.
    const hours = await make({ ...WITH_HOURS, "src/content/notice.json": file({ text: "Holiday sale: 20% off", endsOn: null }) }, WEDNESDAY);
    assert.equal((await hours.answer(THANKS, "closed")).body.announced, false);
    const ended = await make({ "src/content/business.json": noHours, "src/content/notice.json": file({ text: "Fall sale", endsOn: "2026-11-17" }) }, WEDNESDAY);
    assert.equal((await ended.answer(THANKS, "closed")).body.announced, true);
  });

  test("an announcement still in the draft counts as showing", async () => {
    const site = await make({ "src/content/business.json": file({ ...business, hours: null }) }, WEDNESDAY);
    assert.equal((await site.json("/owner/edit/draft", { page: "settings:notice", pointer: "/text", value: "Holiday sale" })).status, 200);
    assert.equal((await site.answer(THANKS, "closed")).body.closure, undefined);
  });

  test("a write KV refuses: a saved closure stands, and an answer that was not kept says so", async () => {
    const refuse = (site: Site, prefix: string): void => {
      const put = site.rig.t.kv.put.bind(site.rig.t.kv);
      site.rig.t.kv.put = async (key, value, options) => {
        if (key.startsWith(prefix)) throw new Error("KV PUT failed: 429 Too Many Requests");
        return put(key, value, options);
      };
    };
    const saved = await make(WITH_HOURS, WEDNESDAY);
    refuse(saved, "nudge:site");
    assert.equal((await saved.answer(THANKS, "closed")).status, 200);
    assert.equal((await draftOf(saved)).count, 1);
    for (const answer of ["not-now", "open"]) {
      const site = await make(WITH_HOURS, WEDNESDAY);
      refuse(site, "nudge:");
      const lost = await site.answer(THANKS, answer);
      assert.equal(lost.status, 400);
      assert.equal(lost.body.message, CANT.answer);
      assert.ok((await (await site.tap({ nudge: THANKS, answer })).text()).replaceAll("&#39;", "'").includes(CANT.answer));
      assert.equal((await site.ask()).length, 1);
    }
    // The first day not being kept loses nothing: the answer itself was.
    const first = await make(WITH_HOURS, WEDNESDAY);
    refuse(first, "nudge:site");
    assert.equal((await first.answer(THANKS, "not-now")).status, 200);
    assert.deepEqual(await first.ask(), []);
  });

  test("No, open as usual is remembered for the site, for that year", async () => {
    const site = await make(WITH_HOURS, WEDNESDAY);
    const done = await site.answer(THANKS, "open");
    assert.deepEqual(done.body.nudges, []);
    assert.deepEqual(site.stored("nudge:site"), { firstSeen: "2026-11-18", openOn: ["thanksgiving:2026"] });
    assert.deepEqual(await site.ask(SECOND), [], "one owner's answer is the site's");
    assert.equal((await draftOf(site)).count, 0);
    site.rig.t.now.value = new Date("2027-11-20T18:00:00.000Z");
    assert.ok(questions(await site.ask()).some((question) => question.includes("Thanksgiving")));
  });

  test("Yes to the hours starts their six months again", async () => {
    const site = await make(WITH_HOURS, QUIET);
    await site.ask();
    site.rig.t.now.value = new Date("2026-09-20T18:00:00.000Z");
    const done = await site.answer("hours", "hours-ok");
    assert.deepEqual(done.body.nudges, []);
    assert.deepEqual(site.stored("nudge:site"), { firstSeen: "2026-03-10", hoursOk: "2026-09-20" });
  });

  test("the answers that open something say where and store nothing", async () => {
    const site = await make({ ...WITH_HOURS, "src/content/pages/work.json": work }, QUIET);
    await site.ask();
    site.rig.t.now.value = new Date("2026-09-20T18:00:00.000Z");
    const before = site.rig.t.kv.puts.length;
    assert.deepEqual((await site.answer("hours", "change-hours")).body.go, { screen: "hours", job: "regular-hours" });
    const photos = await site.answer("photos", "add-photos");
    assert.deepEqual(photos.body.go, { page: "/work", job: "gallery-photos" });
    assert.equal(photos.body.nudges?.length, 2);
    assert.equal(site.rig.t.kv.puts.length, before);
  });

  test("a photo added with the gallery's own Add starts the 90 days again", async () => {
    const site = await make({ "src/content/pages/work.json": work }, QUIET);
    await site.ask();
    const form = new FormData();
    form.append("file", new File([JPEG], "shelves.jpg", { type: "image/jpeg" }));
    await site.rig.handle(new Request(`${RIG_SITE}/owner/uploads`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE }, body: form }));
    const [{ id }] = (await site.rig.t.editor.uploads()).data;
    site.rig.t.now.value = new Date("2026-03-20T18:00:00.000Z");
    const added = await site.json("/owner/edit/layout", { page: "/work", action: "add-item", block: 1, list: "/photos", content: { image: { src: `upload:${id}`, alt: "The new shelves by the door" } } });
    assert.equal(added.status, 200, JSON.stringify(added.body));
    assert.deepEqual(site.stored("nudge:site"), { firstSeen: "2026-03-10", lastPhoto: "2026-03-20" });
  });

  test("photos added several at once count too", async () => {
    const site = await make({ "src/content/pages/work.json": work }, QUIET);
    await site.ask();
    const form = new FormData();
    form.append("file", new File([JPEG], "shelves.jpg", { type: "image/jpeg" }));
    await site.rig.handle(new Request(`${RIG_SITE}/owner/uploads`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE }, body: form }));
    const [{ id }] = (await site.rig.t.editor.uploads()).data;
    site.rig.t.now.value = new Date("2026-03-20T18:00:00.000Z");
    const added = await site.json("/owner/edit/layout", { page: "/work", action: "add-item", block: 1, list: "/photos", items: [{ image: { src: `upload:${id}`, alt: "The new shelves by the door" } }, { image: { src: "/images/team.png", alt: "Everyone at the counter" } }] });
    assert.equal(added.status, 200, JSON.stringify(added.body));
    assert.deepEqual(site.stored("nudge:site"), { firstSeen: "2026-03-10", lastPhoto: "2026-03-20" });
  });

  test("Not now hides it for 30 days for that owner only", async () => {
    const site = await make(WITH_HOURS, "2026-11-25T18:00:00.000Z");
    const id = THANKS;
    assert.deepEqual((await site.answer(id, "not-now")).body.nudges, []);
    assert.deepEqual(site.stored(KEY), { [id]: "2026-12-25" });
    assert.ok((site.rig.t.kv.ttlOf(KEY) ?? 0) > 30 * 86_400);
    assert.deepEqual(await site.ask(), []);
    assert.equal((await site.ask(SECOND)).length, 1);
    assert.equal(site.stored(SECOND_KEY), null);
    // A later one drops what has run out.
    site.rig.t.now.value = new Date("2026-12-26T18:00:00.000Z");
    await site.answer("holiday:new-years-day:2027", "not-now");
    assert.deepEqual(site.stored(KEY), { "holiday:new-years-day:2027": "2027-01-25" });
  });

  test("a question that is not being asked, or an answer it does not offer, changes nothing", async () => {
    const site = await make(WITH_HOURS, WEDNESDAY);
    for (const [id, answer] of [["holiday:thanksgiving:2027", "closed"], ["holiday:christmas-day:2026", "closed"], [THANKS, "hours-ok"], ["", "closed"], ["constructor", "not-now"]]) {
      const refused = await site.answer(id, answer, OWNER, { data: { date: "2026-12-01", name: "Party" } });
      assert.equal(refused.status, 409, `${id} ${answer}`);
      assert.equal(refused.body.message, "That question is already settled.");
      assert.equal(refused.body.nudges?.length, 1);
    }
    assert.equal((await draftOf(site)).count, 0);
    // The date in the request is never used, only the question's own.
    const done = await site.answer(THANKS, "closed", OWNER, { data: { date: "2026-12-01", name: "Party" } });
    assert.equal(done.body.closure, "closed Thursday, November 26");
  });

  test("a second tap on the same answer is told so, and makes no second change", async () => {
    const site = await make(WITH_HOURS, WEDNESDAY);
    await site.answer(THANKS, "closed");
    assert.equal((await site.answer(THANKS, "closed")).status, 409);
    assert.equal((await draftOf(site)).count, 1);
  });

  test("a photo saved in a gallery starts the 90 days again, in the same request; another photo does not", async () => {
    const about = page("/about", "About", 4, [{ type: "photo-text", content: { image: { src: "/images/team.png", alt: "The whole team outside the shop" }, heading: "Who we are", paragraphs: [{ text: "We have been here a while." }] } }]);
    const site = await make({ "src/content/pages/work.json": work, "src/content/pages/about.json": about }, QUIET);
    await site.ask();
    const form = new FormData();
    form.append("file", new File([JPEG], "bench.jpg", { type: "image/jpeg" }));
    await site.rig.handle(new Request(`${RIG_SITE}/owner/uploads`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE }, body: form }));
    const src = `upload:${(await site.rig.t.editor.uploads()).data[0].id}`;
    site.rig.t.now.value = new Date("2026-03-20T18:00:00.000Z");
    const put = (at: string, pointer: string) => site.json("/owner/edit/draft", { page: at, pointer, value: { src, alt: "A finished oak bench by the window" } });
    assert.equal((await put("/about", "/blocks/1/content/image")).status, 200);
    assert.deepEqual(site.stored("nudge:site"), { firstSeen: "2026-03-10" });
    assert.equal((await put("/work", "/blocks/1/content/photos/0/image")).status, 200);
    assert.deepEqual(site.stored("nudge:site"), { firstSeen: "2026-03-10", lastPhoto: "2026-03-20" });
  });
});

describe("the switch and the guards", () => {
  test("off: both routes and the owner home's post are 404, the home has no card, and nothing is remembered", async () => {
    const site = await make(WITH_HOURS, WEDNESDAY, { nudges: false });
    const read = await site.rig.handle(new Request(`${RIG_SITE}/owner/edit/nudges`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }));
    assert.equal(read.status, 404);
    assert.equal((await site.answer(THANKS, "closed")).status, 404);
    assert.equal((await site.tap({ nudge: THANKS, answer: "closed" })).status, 404);
    assert.doesNotMatch(await site.home(), /A quick question/);
    assert.deepEqual(site.rig.t.kv.keysExceptBlobs().filter((key) => key.startsWith("nudge:")), []);
  });

  test("the setting: on by default with Edit mode, off with it, the country kept", () => {
    const build = (editor: boolean, editMode: object) => buildEditorConfig({ ...siteConfig, editor: { ...siteConfig.editor, enabled: editor, editMode: { enabled: true, ...editMode } } }).nudges;
    assert.deepEqual(build(true, {}), { enabled: true, country: "US" });
    assert.deepEqual(build(true, { nudges: { enabled: false, country: "US" } }), { enabled: false, country: "US" });
    assert.equal(build(true, { enabled: false }).enabled, false);
    assert.equal(build(false, {}).enabled, false);
  });

  test("the wrong method and another site's page are refused", async () => {
    const site = await make(WITH_HOURS, WEDNESDAY);
    const send = async (method: string, path: string, headers: Record<string, string> = {}) => (await site.rig.handle(new Request(`${RIG_SITE}${path}`, { method, headers: { "Cf-Access-Jwt-Assertion": await accessToken(), ...headers }, ...(method === "POST" ? { body: "{}" } : {}) }))).status;
    assert.equal(await send("POST", "/owner/edit/nudges"), 405);
    assert.equal(await send("GET", "/owner/edit/nudge"), 405);
    assert.equal(await send("GET", "/owner/nudge"), 405);
    assert.equal(await send("POST", "/owner/edit/nudge", { origin: "https://evil.test", "content-type": "application/json" }), 403);
    assert.equal((await site.tap({ nudge: THANKS, answer: "closed" }, { origin: "https://evil.test" })).status, 403);
    assert.equal((await draftOf(site)).count, 0);
  });
});

describe("the owner home's card", () => {
  test("a question, its answers as plain forms, under Edit this site and above Quick changes; the address asks nothing of a script", async () => {
    const site = await make(WITH_HOURS, WEDNESDAY);
    const home = await site.home();
    const [edit, card, quick, guide] = [">Edit this site<", "A quick question", "What do you want to do?", "Your guide"].map((words) => home.indexOf(words));
    assert.ok(edit > 0 && edit < card && card < quick && quick < guide);
    assert.match(home, /<h3>Thursday, November 26 is Thanksgiving\. Are you closed\?<\/h3>/);
    assert.equal(home.match(/action="\/owner\/nudge"/g)?.length, 3);
    assert.match(home, /<input type="hidden" name="nudge" value="holiday:thanksgiving:2026"><input type="hidden" name="answer" value="closed">/);
  });

  test("the two cards share one read of the site, and Quick changes stands when the questions fail", async () => {
    const reads = async (site: Site): Promise<number> => {
      const { github } = site.rig.t;
      const base = github.headOfMain.bind(github);
      let count = 0;
      github.headOfMain = () => {
        count += 1;
        return base();
      };
      assert.match(await site.home(), /What do you want to do\?/);
      github.headOfMain = base;
      return count;
    };
    const on = await reads(await make(WITH_HOURS, WEDNESDAY));
    assert.equal(on, await reads(await make(WITH_HOURS, WEDNESDAY, { nudges: false })));
    const failing = await make(WITH_HOURS, WEDNESDAY);
    failing.rig.t.editor.nudgeSite = () => Promise.reject(new Error("no"));
    const home = await failing.home();
    assert.match(home, /What do you want to do\?/);
    assert.doesNotMatch(home, /A quick question/);
  });

  test("without a question the page is the one with the switch off, to the byte", async () => {
    const quiet = await make(WITH_HOURS, QUIET);
    const off = await make(WITH_HOURS, QUIET, { nudges: false });
    assert.equal(await quiet.home(), await off.home());
  });

  test("an answer that is done comes back to the home; the change is in the draft", async () => {
    const site = await make(WITH_HOURS, WEDNESDAY);
    const done = await site.tap({ nudge: THANKS, answer: "closed" });
    assert.equal(done.status, 303);
    assert.equal(done.headers.get("location"), "/owner?saved=draft");
    assert.equal((await draftOf(site)).count, 1);
    const home = await site.home(OWNER, "?saved=draft");
    assert.match(home, /<p class="results" id="saved-note" role="status">Saved, not published\. Choose Edit this site to publish it\.<\/p>/);
    assert.ok(home.indexOf("Saved, not published.") < home.indexOf('class="tiles'));
    assert.doesNotMatch(home, /A quick question/);
    assert.doesNotMatch(await site.home(), /Saved, not published/);
    assert.doesNotMatch(await site.home(OWNER, "?saved=Buy+now"), /Saved, not published|Buy now/, "only the one fixed token is read");
    // A second press of a stale page's button goes home too: the question is settled.
    assert.equal((await site.tap({ nudge: THANKS, answer: "closed" })).headers.get("location"), "/owner?saved=settled");
    assert.match(await site.home(OWNER, "?saved=settled"), /role="status">That question is already settled\.</);
    assert.equal((await draftOf(site)).count, 1);
  });

  test("an answer that opens something goes to Edit mode, at the job or the page", async () => {
    const words = page("/visit", "Visit", 1, [{ type: "prose", content: { heading: "News", paragraphs: [{ text: "Open house March 3, 2026" }] } }]);
    const site = await make({ "src/content/business.json": file(business), "src/content/pages/visit.json": words }, QUIET);
    const [nudge] = await site.ask();
    assert.equal((await site.tap({ nudge: nudge.id, answer: "show" })).headers.get("location"), "/owner/edit?to=%2Fvisit");
    site.rig.t.now.value = new Date("2026-09-20T18:00:00.000Z");
    assert.equal((await site.tap({ nudge: "hours", answer: "change-hours" })).headers.get("location"), "/owner/edit?job=regular-hours");
  });

  test("photos: the gallery's page and the job", async () => {
    const site = await make({ "src/content/pages/work.json": work }, QUIET);
    await site.ask();
    site.rig.t.now.value = new Date("2026-06-28T18:00:00.000Z");
    assert.equal((await site.tap({ nudge: "photos", answer: "add-photos" })).headers.get("location"), "/owner/edit?to=%2Fwork&job=gallery-photos");
  });

  test("the saved line needs something waiting, so a kept address never says it falsely, and an answer that only records says so in fixed words", async () => {
    const site = await make(WITH_HOURS, WEDNESDAY);
    assert.doesNotMatch(await site.home(OWNER, "?saved=draft"), /Saved, not published/);
    assert.equal((await site.tap({ nudge: THANKS, answer: "open" })).headers.get("location"), "/owner?saved=open");
    assert.match(await site.home(OWNER, "?saved=open"), /role="status">Your hours stay as they are\.</);
    assert.match(await site.home(OWNER, "?saved=not-now"), /role="status">We(?:&#39;|')ll ask again in a month\.</);
    assert.doesNotMatch(await site.home(OWNER, "?saved=toString"), /saved-note/);
  });

  test("a closure that cannot be saved says why", async () => {
    const full = Array.from({ length: 30 }, (_, i) => ({ from: dayAfter("2027-01-04", i * 2), to: dayAfter("2027-01-04", i * 2), closed: true }));
    const site = await make({ ...WITH_HOURS, "src/content/business.json": file({ ...business, specialHours: full }) }, WEDNESDAY);
    const refused = await site.tap({ nudge: THANKS, answer: "closed" });
    assert.equal(refused.status, 400);
    assert.match(await refused.text(), /at most 30 days off/);
  });
});
