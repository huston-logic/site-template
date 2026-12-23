import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { sampleSite } from "../content/sample-site.ts";
import { JOB_DATE_RE, capabilities, jobFragment, jobsFor, quickCardJobs, quickJobs, quickOrder, quickOrderProblems, reviewsOn, siteViewOf, type SiteFlags } from "./capabilities.ts";
import { JOBS } from "./jobs.ts";

const FLAGS: SiteFlags = { fixedMenu: false, fixedBrand: false, uploads: true, reviews: false, booking: false, giftCards: false, catalog: false };

const block = (type: string, content: Record<string, unknown> = {}, extra: object = {}) => ({ type, content, ...extra });
const page = (path: string, blocks: object[], extra: object = {}) => ({ path, title: `T ${path}`, description: "D", status: "live", blocks, ...extra });
const menu = (label: string, order: number) => ({ menu: { label, order, places: ["header"] } });
const view = (pages: unknown[], flags: Partial<SiteFlags> = {}) => siteViewOf({ pages, business: {}, notice: {}, settings: { ...FLAGS, ...flags } });
const idsOf = (pages: unknown[], flags: Partial<SiteFlags> = {}, order?: string[]) => quickJobs(view(pages, flags), order).map((job) => job.id);

const action = { label: "Book", href: "@booking" };
const photo = { src: "/images/a.webp", alt: "A thing" };
/** The shape of the starter's own pages: words and buttons, a FAQ, a contact form, posts; no gallery and no photo. */
const starter = [
  page("/", [block("hero", { title: "Hi", action }), block("highlights", { items: [{ title: "A", body: "B" }] }), block("closing-cta", { action })]),
  page("/services", [block("hero", { title: "S" }), block("highlights", { items: [] }), block("faq", { items: [] })], menu("Services", 10)),
  page("/blog", [block("hero", { title: "News" }), block("post-index")], menu("Blog", 30)),
];

const sample = [{ path: "/blocks/sample", title: sampleSite.title, description: sampleSite.description, status: "live", blocks: sampleSite.blocks }];

test("a starter with no gallery and no photo hides the gallery and photo jobs, and keeps the ones words alone can do", () => {
  const ids = idsOf(starter);
  for (const hidden of ["gallery-photos", "swap-photo", "add-review", "team-member", "add-event", "add-video", "replace-pdf", "change-price", "price-list-item", "special-offer", "hiring", "before-and-after", "booking-days", "catalog-piece", "gift-card-amounts"]) assert.ok(!ids.includes(hidden), hidden);
  for (const shown of ["closed-day", "regular-hours", "announcement", "fix-words", "contact-details", "services", "question-answer", "write-post", "button-words", "book-now", "social-links", "menu-links", "new-page", "logo-colors", "search-text", "areas-served", "about-story", "hide-and-show"]) assert.ok(ids.includes(shown), shown);
});

test("the sample site shows the gallery, photo and list jobs; a review only while the reviews switch is on", () => {
  const ids = idsOf(sample, { reviews: true });
  for (const shown of ["add-review", "gallery-photos", "swap-photo", "team-member", "question-answer", "add-event", "add-video", "write-post", "services"]) assert.ok(ids.includes(shown), shown);
  assert.ok(!idsOf(sample).includes("add-review"));
  assert.equal(reviewsOn({}), false);
  assert.equal(reviewsOn({ reviews: true }), true);
  assert.equal(reviewsOn({ enabled: false, reviews: true }), false);
});

test("a gallery or a photo job also needs photo uploads", () => {
  const pages = [page("/", [block("gallery", { photos: [{ image: photo }] })])];
  assert.ok(idsOf(pages).includes("gallery-photos"));
  assert.ok(idsOf(pages).includes("swap-photo"));
  assert.ok(!idsOf(pages, { uploads: false }).includes("gallery-photos"));
  assert.ok(!idsOf(pages, { uploads: false }).includes("swap-photo"));
});

test("a fixed menu hides the menu job and a fixed brand hides the look job", () => {
  assert.ok(!idsOf(starter, { fixedMenu: true }).includes("menu-links"));
  assert.ok(idsOf(starter, { fixedMenu: true }).includes("logo-colors"));
  assert.ok(!idsOf(starter, { fixedBrand: true }).includes("logo-colors"));
});

test("a PDF job needs a button or link to /files/", () => {
  const linked = [page("/", [block("hero", { action: { label: "Menu", href: "/files/menu.pdf" } })])];
  assert.ok(idsOf(linked).includes("replace-pdf"));
  assert.ok(!idsOf([page("/", [block("hero", { title: "/files/menu.pdf", action })])]).includes("replace-pdf"));
});

test("booking, gift cards and the catalog need their setting and a live page that holds their section", () => {
  const pages = [page("/book", [block("booking")]), page("/gifts", [block("gift-card")]), page("/shop", [block("catalog")])];
  const on = { booking: true, giftCards: true, catalog: true };
  for (const id of ["catalog-piece"]) {
    assert.ok(idsOf(pages, on).includes(id), id);
    assert.ok(!idsOf(pages).includes(id), `${id} with its setting off`);
    assert.ok(!idsOf(starter, on).includes(id), `${id} with no section`);
  }
});

test("a job that could only fill in the ask line is never listed: nothing can carry it out yet", () => {
  const pages = [page("/book", [block("booking")]), page("/gifts", [block("gift-card")])];
  const caps = capabilities(view(pages, { booking: true, giftCards: true }));
  assert.equal(caps.asks, false);
  const asks = JOBS.filter((job) => "ask" in job.go).map((job) => job.id);
  assert.deepEqual(asks, ["booking-days", "gift-card-amounts"]);
  const listed = jobsFor(JOBS, caps).map((job) => job.id);
  for (const id of asks) assert.ok(!listed.includes(id), id);
  // Booking and gift cards are still things this site can do; only the job has nowhere to go.
  assert.deepEqual([caps.can.booking, caps.can.giftCards, caps.can.announcement], [true, true, true]);
  for (const id of asks) assert.ok(jobsFor(JOBS, { ...caps, asks: true }).some((job) => job.id === id), id);
});

test("a video job goes to a video list, which can take one more, before a single video", () => {
  const pages = [page("/", [block("video"), block("video-grid")]), page("/films", [block("video"), block("video-list")], menu("Films", 10))];
  assert.deepEqual(capabilities(view(pages)).where.video, { page: "/films", block: 1 });
  assert.deepEqual(capabilities(view([pages[0]])).where.video, { page: "/", block: 0 });
});

test("a site's own video list comes before a single video", () => {
  const sections = [{ type: "our-films", serves: ["video"] as const }];
  const pages = [page("/", [block("video"), block("our-films", { items: [] })])];
  assert.deepEqual(capabilities(siteViewOf({ pages, business: {}, notice: {}, settings: FLAGS, sections })).where.video, { page: "/", block: 1 });
});

test("where is the first such page in menu order and the section's place in the page file; hidden sections and archived pages do not count", () => {
  const pages = [
    page("/zeta", [block("gallery")]),
    page("/later", [block("gallery")], menu("Later", 20)),
    page("/early", [block("hero"), block("gallery", {}, { hidden: true }), block("gallery")], menu("Early", 10)),
    page("/gone", [block("faq")], { status: "archived" }),
    page("/", [block("hero", { action })]),
  ];
  const caps = capabilities(view(pages));
  assert.deepEqual(caps.where.gallery, { page: "/early", block: 2 });
  assert.deepEqual(caps.where.button, { page: "/", block: 0 });
  assert.equal(caps.can.faq, false);
  assert.equal(caps.where.faq, undefined);
});

test("a job's where is the one its first need was found at; a job with nothing to find has none", () => {
  const jobs = quickJobs(view(sample, { reviews: true }));
  const of = (id: string) => jobs.find((job) => job.id === id);
  assert.equal(sampleSite.blocks[of("gallery-photos")?.where?.block ?? -1]?.type, "gallery");
  assert.equal(sampleSite.blocks[of("swap-photo")?.where?.block ?? -1]?.type, "photo-text");
  assert.equal(of("gallery-photos")?.where?.page, "/blocks/sample");
  assert.equal(of("fix-words")?.where, undefined);
  assert.equal(of("closed-day")?.where, undefined);
});

test("a price is a price field with words in it", () => {
  const priced = [page("/menu", [block("price-list", { items: [{ name: "Loaf", price: "$8" }] })])];
  assert.ok(idsOf(priced).includes("change-price"));
  assert.deepEqual(quickJobs(view(priced)).find((job) => job.id === "price-list-item")?.where, { page: "/menu", block: 0 });
});

test("jobs keep the file's order; an order list reorders and leaves out, and never brings back a job the site cannot do", () => {
  assert.deepEqual(idsOf(starter, {}, ["new-page", "gallery-photos", "booking-days", "closed-day", "new-page", "not-a-job"]), ["new-page", "closed-day"]);
  assert.deepEqual(jobsFor(JOBS, capabilities(view(starter)), []), []);
});

test("each job carries its words and where it goes, and nothing else the screen does not need", () => {
  const jobs = quickJobs(view(starter));
  for (const job of jobs) {
    const source = JOBS.find((entry) => entry.id === job.id);
    assert.equal(job.words, source?.words);
    assert.deepEqual(job.go, source?.go);
    assert.equal(job.adds, source?.adds);
    assert.deepEqual(Object.keys(job).sort(), [...(source?.adds === undefined ? [] : ["adds"]), "go", "id", ...(job.where ? ["where"] : []), "words"]);
  }
});

test("the order file: a list of job ids, no repeats and nothing else", () => {
  assert.equal(quickOrder(undefined), undefined);
  assert.equal(quickOrder({ jobs: "x" }), undefined);
  assert.deepEqual(quickOrder({ jobs: ["new-page"] }), ["new-page"]);
  assert.deepEqual(quickOrderProblems({ jobs: ["new-page", "closed-day"] }), []);
  assert.match(quickOrderProblems({ jobs: ["nope"] }).join(), /no job "nope"/);
  assert.match(quickOrderProblems({ jobs: ["new-page", "new-page"] }).join(), /"new-page" twice/);
  for (const bad of [null, [], {}, { jobs: "new-page" }, { jobs: [1] }, { jobs: [], extra: 1 }]) assert.notDeepEqual(quickOrderProblems(bad), [], JSON.stringify(bad));
});

test("the fragment the editor's page reads: a known job, list, changes, or closure with a real date", () => {
  const doable = ["new-page"];
  assert.equal(jobFragment("new-page", null, doable), "#hl-job=new-page");
  assert.equal(jobFragment("list", null, []), "#hl-job=list");
  assert.equal(jobFragment("changes", null, []), "#hl-job=changes");
  assert.equal(jobFragment("publish", null, []), "#hl-job=publish");
  assert.equal(jobFragment("item", null, [], "events/open-house"), "#hl-job=item&item=events/open-house");
  for (const bad of [null, "", "events", "events/a&x=1", "../a", "Events/A"]) assert.equal(jobFragment("item", null, [], bad), "", String(bad));
  assert.equal(jobFragment("closure", "2026-12-24", []), "#hl-job=closure&date=2026-12-24");
  assert.equal(jobFragment("closure", null, []), "#hl-job=closure");
  for (const bad of ["2026-13-01", "2026-02-30", "tomorrow", "2026-1-1", "2026-12-24&x=1", ""]) assert.equal(jobFragment("closure", bad, []), "#hl-job=closure", bad);
  assert.equal(jobFragment("new-page", "2026-12-24", doable), "#hl-job=new-page");
  for (const bad of [null, "", "nope", "gallery-photos", "new-page&x=1", "LIST"]) assert.equal(jobFragment(bad, null, doable), "", String(bad));
  assert.ok(JOB_DATE_RE.test("2026-12-24"));
});

test("a site's own sections answer the jobs their definitions say they serve, and a pointing job knows its part by its own type", () => {
  const sections = [{ type: "our-questions", serves: ["faq"] as const }, { type: "our-menu", serves: ["priceList", "services"] as const }, { type: "our-band" }];
  const pages = [page("/", [block("our-band"), block("our-menu", { items: [{ name: "Loaf", price: "$8" }] }), block("our-questions", { items: [] })])];
  const of = (id: string, given?: typeof sections) => quickJobs(siteViewOf({ pages, business: {}, notice: {}, settings: FLAGS, sections: given })).find((job) => job.id === id);
  for (const id of ["question-answer", "services", "price-list-item"]) assert.equal(of(id), undefined, `${id} without the registry`);
  assert.deepEqual(of("question-answer", sections)?.where, { page: "/", block: 2 });
  assert.deepEqual(of("services", sections)?.where, { page: "/", block: 1 });
  assert.equal(of("price-list-item", sections)?.part, "our-menu");
  // A library section keeps its own rule: no part is named.
  assert.equal(quickJobs(view([page("/", [block("price-list", { items: [{ price: "$8" }] })])])).find((job) => job.id === "price-list-item")?.part, undefined);
});

test("the owner page offers the first four", () => {
  const jobs = quickJobs(view(starter));
  assert.deepEqual(quickCardJobs(jobs), jobs.slice(0, 4));
});

test("the module reads no file and no environment, so the Worker, the build and the tests can all use it", () => {
  const source = readFileSync(new URL("./capabilities.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /node:|process\.env|site\.ts|site\.config/);
});

test("past the first eight: what can be added, then social links, towns, the look and Google; a site's own order is left as it is", () => {
  const all = idsOf(sample, { reviews: true });
  const adds = ["write-post", "add-event", "question-answer", "services", "team-member", "add-video", "add-review", "before-and-after"].filter((id) => !all.slice(0, 8).includes(id));
  assert.deepEqual(all.slice(8, 8 + adds.length), adds);
  assert.ok(all.slice(8 + adds.length).every((id) => JOBS.find((job) => job.id === id)?.adds === undefined));
  const ids = idsOf(starter);
  assert.deepEqual(ids.slice(8, 16), ["social-links", "areas-served", "logo-colors", "search-text", "menu-links", "new-page", "about-story", "hide-and-show"]);
  assert.deepEqual(ids.slice(0, 8), JOBS.map((job) => job.id).filter((id) => ids.includes(id)).slice(0, 8));
  assert.deepEqual(idsOf(starter, {}, ["new-page", "social-links"]), ["new-page", "social-links"]);
});
