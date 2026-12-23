// Quick changes, the Worker's half (design build 12, section 8.1): the state answer's jobs, the owner page's card and
// `/owner/edit?job=`. The screen itself is drawn by the editor's script.
import assert from "node:assert/strict";
import { test } from "node:test";
import { quickJobs, siteViewOf } from "../../src/edit-mode/capabilities.ts";
import { JOBS } from "../../src/edit-mode/jobs.ts";
import { buildEditorConfig, type WorkerSiteConfig } from "../config.ts";
import { makeOwnerRig, accessToken, RIG_SITE, type OwnerRig, type RigOptions } from "./edit-mode-rig.ts";

const file = (value: object) => JSON.stringify(value, null, 2) + "\n";
const DESCRIPTION = "Fresh bread, pastries and birthday cakes, baked every morning on Example Street.";
const action = { label: "Order", href: "/contact" };
const HOME = file({ path: "/", title: "Home", description: DESCRIPTION, status: "live", blocks: [{ type: "hero", content: { title: "Bread", action } }] });
const SHOP = file({
  path: "/shop",
  title: "Shop",
  description: DESCRIPTION,
  status: "live",
  menu: { label: "Shop", order: 10, places: ["header"] },
  blocks: [{ type: "hero", content: { title: "Shop" } }, { type: "faq", content: { heading: "Questions", items: [{ question: "Open?", answer: "Yes." }] } }],
});
const PAGES = { "src/content/pages/home.json": HOME, "src/content/pages/shop.json": SHOP };

const rigWith = (extra: Record<string, string> = {}, options: RigOptions = {}) => makeOwnerRig({ ...PAGES, ...extra }, options);
const request = async (r: OwnerRig, path: string, headers: Record<string, string> = {}) =>
  r.handle(new Request(`${RIG_SITE}${path}`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken(), ...headers } }));
const stateJobs = async (r: OwnerRig): Promise<{ id: string; words: string; go: object; where?: { page: string; block: number } }[]> => {
  const body = (await (await request(r, "/owner/edit/state?path=%2F")).json()) as { ok: boolean; jobs: { id: string; words: string; go: object }[] };
  assert.equal(body.ok, true);
  return body.jobs;
};
const location = async (r: OwnerRig, query: string) => (await request(r, `/owner/edit${query}`)).headers.get("location");

test("the state answer lists only the jobs this site can do, in the file's order, each with where it goes", async () => {
  const jobs = await stateJobs(await rigWith());
  const ids = jobs.map((job) => job.id);
  assert.deepEqual(ids.slice(0, 8), JOBS.map((job) => job.id).filter((id) => ids.includes(id)).slice(0, 8));
  for (const id of ["closed-day", "fix-words", "question-answer", "button-words", "new-page", "menu-links"]) assert.ok(ids.includes(id), id);
  for (const id of ["gallery-photos", "swap-photo", "add-review", "write-post", "booking-days", "gift-card-amounts", "catalog-piece"]) assert.ok(!ids.includes(id), id);
  assert.deepEqual(jobs.find((job) => job.id === "question-answer"), { id: "question-answer", words: "Add a question and answer", adds: "A question and answer", go: { add: "faq" }, where: { page: "/shop", block: 1 } });
});

test("the order file in the repo reorders the jobs and leaves some out", async () => {
  const r = await rigWith({ "src/content/quick-changes.json": file({ jobs: ["new-page", "gallery-photos", "closed-day"] }) });
  assert.deepEqual((await stateJobs(r)).map((job) => job.id), ["new-page", "closed-day"]);
});

test("a status answer, which never reads the site, carries no jobs", async () => {
  const r = await rigWith();
  const body = (await (await request(r, "/owner/edit/status")).json()) as Record<string, unknown>;
  assert.equal("jobs" in body, false);
});

test("GET /owner/edit carries a job to the page in the fragment", async () => {
  const r = await rigWith();
  assert.equal(await location(r, "?job=new-page"), "/#hl-job=new-page");
  assert.equal(await location(r, "?to=%2Fshop&job=question-answer"), "/shop#hl-job=question-answer");
  assert.equal(await location(r, "?job=list"), "/#hl-job=list");
  assert.equal(await location(r, "?job=changes"), "/#hl-job=changes");
  assert.equal(await location(r, "?job=closure"), "/#hl-job=closure");
  assert.equal(await location(r, "?job=closure&date=2026-12-24"), "/#hl-job=closure&date=2026-12-24");
  assert.equal(await location(r, "?to=%2Fshop%23faq&job=new-page"), "/shop#hl-job=new-page");
  assert.equal((await request(r, "/owner/edit?job=new-page")).headers.get("set-cookie"), "hl_edit=1; Path=/; Secure; SameSite=Lax; Max-Age=28800");
});

test("an unknown job, one the site cannot do, or a bad date is dropped and Edit mode opens plainly; `to` is judged as before", async () => {
  const r = await rigWith();
  assert.equal(await location(r, "?job=nope"), "/");
  assert.equal(await location(r, "?job=gallery-photos"), "/");
  assert.equal(await location(r, "?job=list%23x"), "/");
  assert.equal(await location(r, "?job="), "/");
  assert.equal(await location(r, "?to=%2Fshop&job=swap-photo"), "/shop");
  assert.equal(await location(r, "?job=closure&date=2026-02-30"), "/#hl-job=closure");
  assert.equal(await location(r, "?job=new-page&date=2026-12-24"), "/#hl-job=new-page");
  assert.equal(await location(r, "?date=2026-12-24"), "/");
  for (const bad of ["https%3A%2F%2Fevil.test%2F", "%2F%2Fevil.test", "%2Fa%5Cb", "about"]) assert.equal(await location(r, `?to=${bad}&job=list`), "/#hl-job=list", bad);
  // A job the order file leaves out is not offered, so a link to it opens Edit mode plainly. So does a job that is only an ask.
  const ordered = await rigWith({ "src/content/quick-changes.json": file({ jobs: ["closed-day"] }) });
  assert.equal(await location(ordered, "?job=new-page"), "/");
  assert.equal(await location(ordered, "?job=closed-day"), "/#hl-job=closed-day");
  assert.equal(await location(r, "?job=booking-days"), "/");
  const crossed = await request(r, "/owner/edit?job=new-page", { "sec-fetch-site": "cross-site" });
  assert.equal(crossed.status, 403);
  assert.equal(crossed.headers.get("set-cookie"), null);
  // Its one link keeps the checked job and date, so the tap from there lands where the first link meant.
  const link = async (query: string) => /<a[^>]* href="([^"]*)"[^>]*>Open Edit mode<\/a>/.exec(await (await request(r, `/owner/edit${query}`, { "sec-fetch-site": "cross-site" })).text())?.[1]?.replaceAll("&amp;", "&");
  assert.equal(await link("?job=new-page"), "/owner/edit?job=new-page");
  assert.equal(await link("?to=%2Fshop&job=closure&date=2026-12-24"), "/owner/edit?to=%2Fshop&job=closure&date=2026-12-24");
  assert.equal(await link("?job=closure&date=2026-02-30"), "/owner/edit?job=closure");
  assert.equal(await link("?job=nope&date=2026-12-24"), "/owner/edit");
  assert.equal(await link("?to=%2F%2Fevil.test&job=%22%3E%3Cb%3E"), "/owner/edit");
});

test("when the site cannot be read, a job is dropped and Edit mode still opens; list needs no reading", async () => {
  const r = await rigWith();
  r.t.github.headOfMain = async () => {
    throw new Error("GitHub is down");
  };
  assert.equal(await location(r, "?job=new-page"), "/");
  assert.equal(await location(r, "?job=list"), "/#hl-job=list");
});

test("the owner page offers Edit this site, the first four jobs and More, then the other tiles", async () => {
  const r = await rigWith();
  const page = await (await request(r, "/owner")).text();
  const card = page.slice(page.indexOf('<h2 id="quick-title">'), page.indexOf('<ul class="tiles rest'));
  assert.ok(page.indexOf(">Edit this site</a>") < page.indexOf('<h2 id="quick-title">'));
  assert.ok(card.startsWith('<h2 id="quick-title">What do you want to do?</h2>'));
  const links = [...card.matchAll(/<a class="btn" href="([^"]+)">([^<]+)<\/a>/g)].map((m) => [m[1].replaceAll("&amp;", "&"), m[2]]);
  const offered = await stateJobs(r);
  assert.equal(links.length, 5);
  assert.deepEqual(links.slice(0, 4).map(([href]) => new URL(href, RIG_SITE).searchParams.get("job")), offered.slice(0, 4).map((job) => job.id));
  assert.deepEqual(links[4], ["/owner/edit?job=list", "More things you can do"]);
  assert.doesNotMatch(card, /gallery-photos|swap-photo/);
  assert.doesNotMatch(page, /<script(?! src="\/owner\/uploads\.js")/);
});

test("a card link names the page to start on only when the job's thing is on another page than home", async () => {
  const r = await rigWith({ "src/content/quick-changes.json": file({ jobs: ["question-answer", "button-words", "closed-day"] }) });
  const page = await (await request(r, "/owner")).text();
  assert.match(page, /href="\/owner\/edit\?to=%2Fshop&amp;job=question-answer"/);
  assert.match(page, /href="\/owner\/edit\?job=button-words"/);
  assert.match(page, /href="\/owner\/edit\?job=closed-day"/);
});

test("with no job to offer, or Edit mode off, the owner page has no card", async () => {
  const none = await rigWith({ "src/content/quick-changes.json": file({ jobs: [] }) });
  assert.doesNotMatch(await (await request(none, "/owner")).text(), /What do you want to do/);
  const off = await rigWith();
  off.ctx.config.editMode = false;
  assert.doesNotMatch(await (await request(off, "/owner")).text(), /What do you want to do/);
});

test("the editor's settings: booking and gift cards follow their settings, and the reviews switch is off", () => {
  const base = { domain: { url: RIG_SITE, workerName: "w", previewHostSuffix: "x" }, business: { name: "B", tagline: "T" }, contact: {} } as unknown as WorkerSiteConfig;
  const off = buildEditorConfig(base);
  assert.deepEqual([off.booking, off.giftCards, off.reviews], [false, false, false]);
  const on = buildEditorConfig({ ...base, booking: { calendarId: "c", busyCalendarIds: [], previewCalendarId: null }, payments: { provider: "stripe", currency: "usd" } });
  assert.deepEqual([on.booking, on.giftCards], [true, true]);
  // And with every switch on, a site with no such section still offers none of it.
  const view = siteViewOf({ pages: [JSON.parse(HOME)], business: {}, notice: {}, settings: { fixedMenu: false, fixedBrand: false, uploads: true, reviews: true, booking: true, giftCards: true, catalog: true } });
  assert.deepEqual(quickJobs(view).filter((job) => ["booking-days", "gift-card-amounts", "catalog-piece", "add-review"].includes(job.id)), []);
});
