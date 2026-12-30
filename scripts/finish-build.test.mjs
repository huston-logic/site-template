import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { siteConfig } from "../site.config.ts";
import { exampleCatalog } from "../src/catalog/example.ts";
import { sampleSite } from "../src/content/sample-site.ts";
import { browserFilesWithConfig, CONFIG_ONLY_KEYS, copyCertificateFonts, copyEditFonts, finishBuild, writeTimedFile, writeTryItFiles } from "./finish-build.mjs";
import { headersText } from "./headers-text.mjs";
import { registry as blockRegistry } from "../src/blocks/definitions.ts";
import { blockFields, valueAt } from "../src/edit-mode/fields.ts";
import { endOfDay } from "../src/timed/moments.ts";
import { FIXTURE_TRACKING } from "../src/tracking/config.ts";

// What the pieces page (src/app/(site)/blocks/sections/page.tsx) builds, in small: a hero, a plain section and a list block.
const FAKE_SECTIONS = '<html><body><div><template data-hl-section="hero" data-hl-variant="default"><div data-block="hero"><h1>Hi</h1></div></template><template data-hl-section="faq" data-hl-variant="default"><div data-block="faq"><template id="B:0"></template>FAQ</div></template><template data-hl-section="latest-posts" data-hl-variant="default"><div data-block="latest-posts">Posts</div></template></div></body></html>';

function fakeOut() {
  const outDir = mkdtempSync(join(tmpdir(), "finish-build-"));
  writeFileSync(join(outDir, "index.html"), "home");
  writeFileSync(join(outDir, "blocks.html"), "showcase");
  writeFileSync(join(outDir, "blocks.txt"), "showcase");
  mkdirSync(join(outDir, "blocks"));
  writeFileSync(join(outDir, "blocks", "index.txt"), "showcase");
  writeFileSync(join(outDir, "blocks", "sections.html"), FAKE_SECTIONS);
  writeFileSync(join(outDir, "blocks", "sections.txt"), "x");
  mkdirSync(join(outDir, "blocks", "sections"));
  writeFileSync(join(outDir, "blocks", "sample.html"), "sample");
  writeFileSync(join(outDir, "blocks", "sample.txt"), "sample");
  writeFileSync(join(outDir, "blocks", "rows.html"), "rows");
  mkdirSync(join(outDir, "blocks", "sample"));
  writeFileSync(join(outDir, "blocks", "sample", "__next._tree.txt"), "sample");
  return outDir;
}
const stamp = (outDir) => JSON.parse(readFileSync(join(outDir, "site-version.json"), "utf8"));

test("the stamp uses WORKERS_CI_COMMIT_SHA first, then GITHUB_SHA, then null", () => {
  const a = fakeOut();
  assert.equal(finishBuild({ outDir: a, env: { WORKERS_CI_COMMIT_SHA: "aaa", GITHUB_SHA: "bbb" }, productionBranch: "main" }).commit, "aaa");
  assert.equal(stamp(a).commit, "aaa");
  const b = fakeOut();
  assert.equal(finishBuild({ outDir: b, env: { GITHUB_SHA: "bbb" }, productionBranch: "main" }).commit, "bbb");
  assert.equal(stamp(b).commit, "bbb");
  const c = fakeOut();
  assert.equal(finishBuild({ outDir: c, env: {}, productionBranch: "main" }).commit, null);
  assert.equal(stamp(c).commit, null);
});

test("the stamp is valid JSON with an ISO build time", () => {
  const outDir = fakeOut();
  finishBuild({ outDir, env: {}, productionBranch: "main" });
  const { builtAt } = stamp(outDir);
  assert.equal(new Date(builtAt).toISOString(), builtAt);
});

test("the showcase is removed only on the production branch", () => {
  const prod = fakeOut();
  assert.equal(finishBuild({ outDir: prod, env: { WORKERS_CI_BRANCH: "main" }, productionBranch: "main" }).showcaseRemoved, true);
  for (const name of ["blocks.html", "blocks.txt", "blocks"]) assert.equal(existsSync(join(prod, name)), false, name);
  for (const name of ["sample.html", "sample.txt", "sample", "rows.html"]) assert.equal(existsSync(join(prod, "blocks", name)), false, name);
  assert.equal(existsSync(join(prod, "index.html")), true);

  const preview = fakeOut();
  assert.equal(finishBuild({ outDir: preview, env: { WORKERS_CI_BRANCH: "change/owner-1" }, productionBranch: "main" }).showcaseRemoved, false);
  assert.equal(existsSync(join(preview, "blocks.html")), true);
  assert.equal(existsSync(join(preview, "blocks", "rows.html")), true);
  assert.equal(existsSync(join(preview, "blocks", "sample.html")), true);
});

test("a Workers Builds build with no branch is treated as production; with another branch it is not", () => {
  for (const env of [{ WORKERS_CI: "1" }, { WORKERS_CI: "1", WORKERS_CI_BRANCH: "" }]) {
    const outDir = fakeOut();
    assert.equal(finishBuild({ outDir, env, productionBranch: "main" }).showcaseRemoved, true);
    assert.equal(existsSync(join(outDir, "blocks.html")), false);
  }
  const preview = fakeOut();
  assert.equal(finishBuild({ outDir: preview, env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "feat/x" }, productionBranch: "main" }).showcaseRemoved, false);
});

test("nothing is removed when neither variable is set, or when productionBranch is missing", () => {
  const local = fakeOut();
  assert.equal(finishBuild({ outDir: local, env: {}, productionBranch: undefined }).showcaseRemoved, false);
  assert.equal(finishBuild({ outDir: local, env: { WORKERS_CI_BRANCH: undefined }, productionBranch: "" }).showcaseRemoved, false);
  assert.equal(existsSync(join(local, "blocks.html")), true);
  assert.equal(finishBuild({ outDir: local, env: { WORKERS_CI_BRANCH: "" }, productionBranch: "" }).showcaseRemoved, false);
});

test("a CI build (GITHUB_SHA, no Workers Builds branch) keeps the showcase", () => {
  const outDir = fakeOut();
  const result = finishBuild({ outDir, env: { GITHUB_SHA: "ccc" }, productionBranch: "main" });
  assert.deepEqual(result, { commit: "ccc", showcaseRemoved: false, drafts: true, giftCardsRemoved: true, bookingRemoved: true, tryItWritten: false, editFontsWritten: false, ownerGuideWritten: false });
  assert.equal(existsSync(join(outDir, "blocks", "index.txt")), true);
});

test("a production build still succeeds when the showcase files are already absent", () => {
  const outDir = mkdtempSync(join(tmpdir(), "finish-build-"));
  assert.equal(finishBuild({ outDir, env: { WORKERS_CI_BRANCH: "main" }, productionBranch: "main" }).showcaseRemoved, true);
});

test("the stamp says whether drafts were built: yes off production, no on a production build", () => {
  const preview = fakeOut();
  const result = finishBuild({ outDir: preview, env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "change/owner-abc12345" }, productionBranch: "main" });
  assert.equal(result.drafts, true);
  assert.equal(stamp(preview).drafts, true);
  const production = fakeOut();
  assert.equal(finishBuild({ outDir: production, env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" }, productionBranch: "main" }).drafts, false);
  assert.equal(stamp(production).drafts, false);
  const unnamed = fakeOut();
  assert.equal(finishBuild({ outDir: unnamed, env: { WORKERS_CI: "1" }, productionBranch: "main" }).drafts, false);
  assert.equal(stamp(unnamed).drafts, false);
});

test("TRACKING_FIXTURE=1 rewrites out/_headers with the CSP the fixture IDs need", () => {
  const outDir = fakeOut();
  writeFileSync(join(outDir, "_headers"), "committed headers");
  finishBuild({ outDir, env: { TRACKING_FIXTURE: "1" }, productionBranch: "main", siteConfig });
  const written = readFileSync(join(outDir, "_headers"), "utf8");
  assert.equal(written, headersText({ ...siteConfig, tracking: FIXTURE_TRACKING }));
  assert.match(written, /script-src [^;]*https:\/\/www\.googletagmanager\.com/);
  assert.match(written, /connect-src [^;]*https:\/\/connect\.facebook\.net/);
});

test("without TRACKING_FIXTURE=1 out/_headers is left alone", () => {
  for (const env of [{}, { TRACKING_FIXTURE: "0" }, { TRACKING_FIXTURE: "true" }, { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" }]) {
    const outDir = fakeOut();
    writeFileSync(join(outDir, "_headers"), "committed headers");
    finishBuild({ outDir, env, productionBranch: "main", siteConfig });
    assert.equal(readFileSync(join(outDir, "_headers"), "utf8"), "committed headers", JSON.stringify(env));
  }
});

test("TRACKING_FIXTURE=1 on a production build throws and leaves _headers alone", () => {
  const outDir = fakeOut();
  writeFileSync(join(outDir, "_headers"), "committed headers");
  assert.throws(() => finishBuild({ outDir, env: { TRACKING_FIXTURE: "1", WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" }, productionBranch: "main", siteConfig }), /local test builds only/);
  assert.equal(readFileSync(join(outDir, "_headers"), "utf8"), "committed headers");
});

function withGiftCards(outDir) {
  mkdirSync(join(outDir, "gift-cards"));
  writeFileSync(join(outDir, "gift-cards", "thanks.html"), "thanks");
  writeFileSync(join(outDir, "gift-cards.html"), "keep: not the thank-you folder");
  return outDir;
}

test("with payments off (the template), out/gift-cards is removed and nothing else is", () => {
  const outDir = withGiftCards(fakeOut());
  const result = finishBuild({ outDir, env: {}, productionBranch: "main", siteConfig });
  assert.equal(result.giftCardsRemoved, true);
  assert.equal(existsSync(join(outDir, "gift-cards")), false);
  assert.equal(existsSync(join(outDir, "gift-cards.html")), true);
  assert.equal(existsSync(join(outDir, "index.html")), true);
  assert.equal(existsSync(join(outDir, "blocks.html")), true);
});

test("with payments off only the thank-you page's files go: a site page under /gift-cards/ stays, and the folder with it", () => {
  const outDir = withGiftCards(fakeOut());
  writeFileSync(join(outDir, "gift-cards", "thanks.txt"), "rsc");
  mkdirSync(join(outDir, "gift-cards", "thanks"));
  writeFileSync(join(outDir, "gift-cards", "thanks", "__next.txt"), "segment");
  writeFileSync(join(outDir, "gift-cards", "faq.html"), "a site page");
  finishBuild({ outDir, env: {}, productionBranch: "main", siteConfig });
  assert.deepEqual(readdirSync(join(outDir, "gift-cards")), ["faq.html"]);
});

test("a build without a gift-cards folder and without siteConfig still succeeds with payments off", () => {
  assert.equal(finishBuild({ outDir: fakeOut(), env: {}, productionBranch: "main" }).giftCardsRemoved, true);
});

test("with payments set, or PAYMENTS_FIXTURE=1 on a local build, out/gift-cards stays", () => {
  const set = withGiftCards(fakeOut());
  const fonts = { display: "outfit", body: "inter", accent: "newsreader" };
  const result = finishBuild({ outDir: set, env: {}, productionBranch: "main", siteConfig: { ...siteConfig, payments: { provider: "stripe", currency: "usd" } }, brandFonts: fonts });
  assert.equal(result.giftCardsRemoved, false);
  assert.equal(readFileSync(join(set, "gift-cards", "thanks.html"), "utf8"), "thanks");

  const fixture = withGiftCards(fakeOut());
  assert.equal(finishBuild({ outDir: fixture, env: { PAYMENTS_FIXTURE: "1" }, productionBranch: "main", siteConfig, brandFonts: fonts }).giftCardsRemoved, false);
  assert.equal(existsSync(join(fixture, "gift-cards", "thanks.html")), true);
});

test("PAYMENTS_FIXTURE=1 on a production build throws", () => {
  const outDir = withGiftCards(fakeOut());
  assert.throws(() => finishBuild({ outDir, env: { PAYMENTS_FIXTURE: "1", WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" }, productionBranch: "main", siteConfig }), /PAYMENTS_FIXTURE/);
});

test("a production build with payments set keeps the page and copies the certificate fonts", () => {
  const outDir = withGiftCards(fakeOut());
  const result = finishBuild({ outDir, env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" }, productionBranch: "main", siteConfig: { ...siteConfig, payments: { provider: "stripe", currency: "usd" } }, brandFonts: { display: "outfit", body: "inter", accent: "newsreader" } });
  assert.equal(result.giftCardsRemoved, false);
  assert.equal(existsSync(join(outDir, "gift-cards")), true);
  assert.equal(existsSync(join(outDir, "_certificate", "accent.ttf")), true);
});

test("with payments on, the brand's certificate fonts are copied under fixed names, and the thank-you page stays", () => {
  const outDir = fakeOut();
  mkdirSync(join(outDir, "gift-cards"));
  writeFileSync(join(outDir, "gift-cards", "thanks.html"), "thanks");
  const siteConfig = { payments: { provider: "stripe", currency: "usd" } };
  const result = finishBuild({ outDir, env: {}, productionBranch: "main", siteConfig, brandFonts: { display: "sora", body: "inter", accent: "lora" } });
  assert.equal(result.giftCardsRemoved, false);
  assert.equal(existsSync(join(outDir, "gift-cards", "thanks.html")), true);
  const real = (name) => readFileSync(new URL(`../src/brand/certificate-fonts/${name}`, import.meta.url));
  assert.deepEqual(readFileSync(join(outDir, "_certificate", "display.ttf")), real("display-sora-400.ttf"));
  assert.deepEqual(readFileSync(join(outDir, "_certificate", "display-bold.ttf")), real("display-sora-600.ttf"));
  assert.deepEqual(readFileSync(join(outDir, "_certificate", "accent.ttf")), real("accent-lora-italic.ttf"));
});

test("with payments off, no certificate fonts are copied", () => {
  const outDir = fakeOut();
  finishBuild({ outDir, env: {}, productionBranch: "main", siteConfig: { payments: null }, brandFonts: { display: "outfit", accent: "newsreader" } });
  assert.equal(existsSync(join(outDir, "_certificate")), false);
});

test("a missing certificate font stops the build", () => {
  assert.throws(() => copyCertificateFonts(fakeOut(), { display: "nope", accent: "newsreader" }), /Missing certificate font display-nope-400\.ttf/);
});

function withBooking(outDir) {
  mkdirSync(join(outDir, "booking"));
  writeFileSync(join(outDir, "booking", "thanks.html"), "thanks");
  writeFileSync(join(outDir, "booking.html"), "keep: not the thank-you folder");
  return outDir;
}

const calendar = { calendarId: "bookings@calendar.example.test", busyCalendarIds: [], previewCalendarId: null };

test("with booking off (the template), out/booking is removed and nothing else is", () => {
  const outDir = withBooking(fakeOut());
  const result = finishBuild({ outDir, env: {}, productionBranch: "main", siteConfig });
  assert.equal(result.bookingRemoved, true);
  assert.equal(existsSync(join(outDir, "booking")), false);
  assert.equal(existsSync(join(outDir, "booking.html")), true);
  assert.equal(existsSync(join(outDir, "index.html")), true);
});

test("with booking off only the thank-you page's files go: a site page under /booking/ stays, and the folder with it", () => {
  const outDir = withBooking(fakeOut());
  writeFileSync(join(outDir, "booking", "thanks.txt"), "rsc");
  mkdirSync(join(outDir, "booking", "thanks"));
  writeFileSync(join(outDir, "booking", "thanks", "__next.txt"), "segment");
  writeFileSync(join(outDir, "booking", "services.html"), "a site page");
  finishBuild({ outDir, env: {}, productionBranch: "main", siteConfig });
  assert.deepEqual(readdirSync(join(outDir, "booking")), ["services.html"]);
});

test("a build without a booking folder and without siteConfig still succeeds with booking off", () => {
  assert.equal(finishBuild({ outDir: fakeOut(), env: {}, productionBranch: "main" }).bookingRemoved, true);
});

test("with booking set, or BOOKING_FIXTURE=1 on a local build, out/booking stays", () => {
  const set = withBooking(fakeOut());
  const result = finishBuild({ outDir: set, env: {}, productionBranch: "main", siteConfig: { ...siteConfig, booking: calendar } });
  assert.equal(result.bookingRemoved, false);
  assert.equal(readFileSync(join(set, "booking", "thanks.html"), "utf8"), "thanks");

  const fixture = withBooking(fakeOut());
  assert.equal(finishBuild({ outDir: fixture, env: { BOOKING_FIXTURE: "1" }, productionBranch: "main", siteConfig }).bookingRemoved, false);
  assert.equal(existsSync(join(fixture, "booking", "thanks.html")), true);
});

test("BOOKING_FIXTURE=1 on a production build throws", () => {
  const outDir = withBooking(fakeOut());
  assert.throws(() => finishBuild({ outDir, env: { BOOKING_FIXTURE: "1", WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" }, productionBranch: "main", siteConfig }), /BOOKING_FIXTURE/);
});

test("a production build with booking set keeps the page", () => {
  const outDir = withBooking(fakeOut());
  const result = finishBuild({ outDir, env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" }, productionBranch: "main", siteConfig: { ...siteConfig, booking: calendar } });
  assert.equal(result.bookingRemoved, false);
  assert.equal(existsSync(join(outDir, "booking", "thanks.html")), true);
});

const withTryIt = (tryIt, base = siteConfig) => ({ ...base, editor: { ...base.editor, editMode: { ...base.editor.editMode, tryIt: { ...base.editor.editMode.tryIt, ...tryIt } } } });
const PROD = { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" };
const PREVIEW = { WORKERS_CI: "1", WORKERS_CI_BRANCH: "feat/x" };
const tryItFiles = (outDir) => join(outDir, "_try-it");

test("a local build writes try-it's script and one page file per live page", () => {
  const outDir = fakeOut();
  const pagesDir = mkdtempSync(join(tmpdir(), "try-it-pages-"));
  const hero = { type: "hero", content: { title: "A headline", intro: "An intro", eyebrow: "An eyebrow", action: { label: "Go", href: "/contact" } } };
  writeFileSync(join(pagesDir, "home.json"), JSON.stringify({ path: "/", status: "live", blocks: [hero] }));
  writeFileSync(join(pagesDir, "old--page.json"), JSON.stringify({ path: "/old/page", status: "archived", blocks: [hero] }));
  writeFileSync(join(pagesDir, "services--big.json"), JSON.stringify({ path: "/services/big", status: "live", blocks: [hero] }));
  const result = finishBuild({ outDir, env: {}, productionBranch: "main", siteConfig, pagesDir });
  assert.equal(result.tryItWritten, true);
  const script = readFileSync(join(tryItFiles(outDir), "editor.js"), "utf8");
  assert.match(script, /^\(function \(\) \{/);
  assert.ok(script.indexOf("window.HLJudge") < script.indexOf("var HL_EDIT_BOOT = "), "the judge comes before the editor");
  assert.match(script, /try-it mode/);
  assert.deepEqual(readdirSync(join(tryItFiles(outDir), "pages")).sort(), ["blocks--sample.json", "home.json", "services--big.json"]);
  const home = JSON.parse(readFileSync(join(tryItFiles(outDir), "pages", "home.json"), "utf8"));
  assert.equal(home.path, "/");
  assert.equal(home.blocks[0].fields.find((f) => f.pointer === "/title").value, "A headline");
});

const samplePage = (outDir) => JSON.parse(readFileSync(join(tryItFiles(outDir), "pages", "blocks--sample.json"), "utf8"));

test("the sample page's file carries its own documents and its own page list, whatever the site's files hold", () => {
  const outDir = fakeOut();
  const pagesDir = mkdtempSync(join(tmpdir(), "try-it-pages-"));
  const contentDir = mkdtempSync(join(tmpdir(), "try-it-content-"));
  writeFileSync(join(contentDir, "business.json"), JSON.stringify({ name: "Acme", phone: "555 0142", email: "", address: [], hours: null, social: [] }));
  writeTryItFiles(outDir, siteConfig, false, pagesDir, undefined, contentDir);
  const page = samplePage(outDir);
  assert.equal(page.path, "/blocks/sample");
  assert.equal(page.layout.length, sampleSite.blocks.length);
  assert.deepEqual(page.collections.map((c) => c.kind), ["testimonials", "team", "events", "videos", "posts"]);
  const doc = (key) => page.docs.find((d) => d.key === key);
  assert.equal(doc("settings:business").fields.find((f) => f.pointer === "/phone").value, sampleSite.business.phone);
  assert.equal(doc("facts:business").business.facts.name, sampleSite.business.name);
  assert.equal(doc("facts:business").business.hoursRows.length, 3);
  assert.ok(doc("settings:voice"));
  for (const kind of ["team", "testimonials", "events", "videos", "posts"]) for (const { slug } of sampleSite.items[kind]) assert.ok(doc(`item:${kind}/${slug}`), `${kind}/${slug}`);
  const { jobs, shows, ...site } = page.site;
  assert.deepEqual(site, { pages: [{ path: "/blocks/sample", name: "Home", title: sampleSite.title, description: sampleSite.description, menuLabel: "Home" }], can: { reviews: true } });
  assert.deepEqual(shows.team, { page: "/blocks/sample", key: String(sampleSite.blocks.findIndex((block) => block.type === "team")) });
  // Quick changes on the sample: the gallery, photo, review, question and new-section jobs are offered, each with where its thing is on this page.
  const job = (id) => jobs.find((entry) => entry.id === id);
  for (const id of ["gallery-photos", "swap-photo", "add-review", "question-answer", "special-offer", "price-list-item", "hiring", "before-and-after"]) assert.equal(job(id)?.where?.page, "/blocks/sample", id);
  assert.equal(job("booking-days"), undefined);
  // The site's own files never name the sample.
  for (const name of ["docs.json", "site.json"]) assert.doesNotMatch(readFileSync(join(tryItFiles(outDir), name), "utf8"), /Example Bakery|blocks\/sample/, name);
});

test("the sample page's posts are its own two, never the site's", () => {
  const outDir = fakeOut();
  const contentDir = mkdtempSync(join(tmpdir(), "try-it-content-"));
  mkdirSync(join(contentDir, "collections", "posts"), { recursive: true });
  writeFileSync(join(contentDir, "collections", "posts", "out.json"), JSON.stringify({ status: "live", title: "Out now", description: "Read me.", date: "2026-03-27", body: [] }));
  writeFileSync(join(contentDir, "collections", "posts", "later.json"), JSON.stringify({ status: "draft", title: "Secret draft", description: "Soon.", date: "2026-03-27", body: [] }));
  writeTryItFiles(outDir, siteConfig, false, mkdtempSync(join(tmpdir(), "try-it-pages-")), undefined, contentDir);
  assert.deepEqual(samplePage(outDir).docs.map((d) => d.key).filter((key) => key.startsWith("item:posts/")), ["item:posts/sample-holiday-orders", "item:posts/sample-new-rye"]);
});

test("a production build with try-it mode on has no sample page and no file for it; a preview with it on has both", () => {
  const prod = fakeOut();
  finishBuild({ outDir: prod, env: PROD, productionBranch: "main", siteConfig: withTryIt({ enabled: true }) });
  assert.equal(existsSync(join(tryItFiles(prod), "pages", "home.json")), true);
  assert.equal(existsSync(join(tryItFiles(prod), "pages", "blocks--sample.json")), false);
  assert.equal(existsSync(join(prod, "blocks")), false);
  const preview = fakeOut();
  finishBuild({ outDir: preview, env: PREVIEW, productionBranch: "main", siteConfig: withTryIt({ previews: true }) });
  assert.equal(existsSync(join(tryItFiles(preview), "pages", "blocks--sample.json")), true);
  assert.equal(existsSync(join(preview, "blocks", "sample.html")), true);
});

test("every live page gets a file with its layout, even with nothing editable, and the catalog page is the one that keeps its catalog", () => {
  const outDir = fakeOut();
  const pagesDir = mkdtempSync(join(tmpdir(), "try-it-pages-"));
  writeFileSync(join(pagesDir, "home.json"), JSON.stringify({ path: "/", status: "live", blocks: [{ type: "hero", content: { title: "A headline", intro: "An intro" } }] }));
  writeFileSync(join(pagesDir, "shop.json"), JSON.stringify({ path: "/shop", status: "live", blocks: [{ type: "hero", content: { title: "Shop", intro: "Our pieces" } }, { type: "catalog", content: {} }] }));
  writeTryItFiles(outDir, siteConfig, false, pagesDir);
  const shop = JSON.parse(readFileSync(join(tryItFiles(outDir), "pages", "shop.json"), "utf8"));
  assert.deepEqual(shop.layout.map((entry) => [entry.index, entry.type]), [[0, "hero"], [1, "catalog"]]);
  assert.match(shop.layout[0].keep, /top of the page/);
  assert.match(shop.layout[1].keep, /catalog/);
  const home = JSON.parse(readFileSync(join(tryItFiles(outDir), "pages", "home.json"), "utf8"));
  assert.equal(home.layout[0].keep.length > 0, true);
});

test("a production build without tryIt.enabled writes no try-it files", () => {
  const outDir = fakeOut();
  assert.equal(finishBuild({ outDir, env: PROD, productionBranch: "main", siteConfig: withTryIt({ enabled: false, previews: true }) }).tryItWritten, false);
  assert.equal(existsSync(tryItFiles(outDir)), false);
});

const withNudges = (nudges) => ({ ...siteConfig, editor: { ...siteConfig.editor, editMode: { ...siteConfig.editor.editMode, nudges } } });
const everyFile = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? everyFile(join(dir, entry.name)) : [join(dir, entry.name)]));

test("the demo carries the rules of the site's questions, and its files say which country's holidays", () => {
  const outDir = fakeOut();
  finishBuild({ outDir, env: {}, productionBranch: "main", siteConfig: withNudges({ enabled: true, country: "US" }) });
  const read = (name) => JSON.parse(readFileSync(join(tryItFiles(outDir), name), "utf8"));
  assert.match(readFileSync(join(tryItFiles(outDir), "editor.js"), "utf8"), /var HLNudges = /);
  assert.deepEqual(read("site.json").nudges, { country: "US" });
  assert.deepEqual(read("pages/blocks--sample.json").nudges, { country: "US" });
});

test("with the questions off the demo's files name no country, so it asks nothing, and a production build with try-it off carries none anywhere", () => {
  const off = fakeOut();
  finishBuild({ outDir: off, env: {}, productionBranch: "main", siteConfig: withNudges({ enabled: false, country: "US" }) });
  for (const name of ["site.json", "pages/blocks--sample.json"]) assert.equal("nudges" in JSON.parse(readFileSync(join(tryItFiles(off), name), "utf8")), false, name);
  const prod = fakeOut();
  finishBuild({ outDir: prod, env: PROD, productionBranch: "main", siteConfig: withTryIt({ enabled: false }, withNudges({ enabled: true, country: "US" })) });
  for (const file of everyFile(prod)) assert.doesNotMatch(readFileSync(file, "utf8"), /HLNudges|nudgesFor/, file);
});

test("a production build with tryIt.enabled writes them, and the demo ask only with tryIt.ai.enabled", () => {
  const plain = fakeOut();
  assert.equal(finishBuild({ outDir: plain, env: PROD, productionBranch: "main", siteConfig: withTryIt({ enabled: true }) }).tryItWritten, true);
  assert.doesNotMatch(readFileSync(join(tryItFiles(plain), "editor.js"), "utf8"), /askBuildUi/);
  const asking = fakeOut();
  finishBuild({ outDir: asking, env: PROD, productionBranch: "main", siteConfig: withTryIt({ enabled: true, ai: { ...siteConfig.editor.editMode.tryIt.ai, enabled: true } }) });
  assert.match(readFileSync(join(tryItFiles(asking), "editor.js"), "utf8"), /askBuildUi/);
});

test("a preview build writes try-it files only with tryIt.previews, and never the demo ask", () => {
  const off = fakeOut();
  assert.equal(finishBuild({ outDir: off, env: PREVIEW, productionBranch: "main", siteConfig: withTryIt({ enabled: true, previews: false }) }).tryItWritten, false);
  assert.equal(existsSync(tryItFiles(off)), false);
  const on = fakeOut();
  const ai = { ...siteConfig.editor.editMode.tryIt.ai, enabled: true };
  assert.equal(finishBuild({ outDir: on, env: PREVIEW, productionBranch: "main", siteConfig: withTryIt({ enabled: true, previews: true, ai }) }).tryItWritten, true);
  assert.doesNotMatch(readFileSync(join(tryItFiles(on), "editor.js"), "utf8"), /askBuildUi/);
});

test("a browser file that carries site.config.ts stops the build, and names the file", () => {
  const outDir = fakeOut();
  mkdirSync(join(outDir, "_next", "static", "chunks"), { recursive: true });
  writeFileSync(join(outDir, "_next", "static", "chunks", "clean.js"), "export const EDIT_MARKERS=!0;");
  assert.deepEqual(browserFilesWithConfig(outDir), []);
  assert.equal(finishBuild({ outDir, env: {}, productionBranch: "main" }).drafts, true);
  writeFileSync(join(outDir, "_next", "static", "chunks", "leak.js"), `const c=${JSON.stringify({ editor: { ownerEmails: [] } })};`);
  assert.deepEqual(browserFilesWithConfig(outDir), [join("_next", "static", "chunks", "leak.js")]);
  assert.throws(() => finishBuild({ outDir, env: {}, productionBranch: "main" }), /site\.config\.ts reached a browser file \(_next\/static\/chunks\/leak\.js\)/);
});

test("every setting name the browser check looks for is one site.config.ts holds", () => {
  const text = readFileSync(new URL("../site.config.ts", import.meta.url), "utf8");
  for (const key of CONFIG_ONLY_KEYS) assert.match(text, new RegExp(`\\b${key}:`), key);
});

// Section pieces (Edit mode build 4, S2).
const PIECES_PRIVATE = ["blocks/sections.html", "blocks/sections.txt", "blocks/sections"];
const piecesGone = (outDir) => PIECES_PRIVATE.every((name) => !existsSync(join(outDir, name)));
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const withEditMode = (enabled, editorEnabled = true) => ({ ...siteConfig, editor: { ...siteConfig.editor, enabled: editorEnabled, editMode: { ...siteConfig.editor.editMode, enabled } } });
const noTryIt = (config) => ({ ...config, editor: { ...config.editor, editMode: { ...config.editor.editMode, tryIt: { ...config.editor.editMode.tryIt, enabled: false, previews: false } } } });

test("cutTemplates keeps nested templates inside a piece and unescapes attributes", async () => {
  const { cutTemplates } = await import("./finish-build.mjs");
  const cut = cutTemplates(FAKE_SECTIONS + '<template data-hl-section="a&amp;b" data-hl-variant="x &quot;y&quot;">z</template><template id="other">no</template>');
  assert.deepEqual(cut.map((c) => [c.type, c.variant]), [["hero", "default"], ["faq", "default"], ["latest-posts", "default"], ["a&b", 'x "y"']]);
  assert.equal(cut[1].html, '<div data-block="faq"><template id="B:0"></template>FAQ</div>');
});

test("a build that is not production writes pieces.json, flags first-position blocks and removes the page", () => {
  const outDir = fakeOut();
  finishBuild({ outDir, env: PREVIEW, productionBranch: "main", siteConfig: noTryIt(siteConfig) });
  const { sections } = readJson(join(outDir, "_sections", "pieces.json"));
  assert.deepEqual(sections.map((s) => [s.type, s.pickable]), [["hero", false], ["faq", true], ["latest-posts", true]]);
  const faq = sections[1];
  assert.equal(faq.title.length > 0, true);
  assert.deepEqual(Object.keys(faq).sort(), ["description", "html", "joinsHero", "maxPerPage", "pickable", "position", "rhythm", "spacing", "title", "type", "variant"]);
  assert.equal(faq.position, "any");
  assert.equal(sections[0].position, "first");
  assert.equal(piecesGone(outDir), true);
  assert.equal(existsSync(join(outDir, "_try-it")), false);
});

test("every section's piece carries the padding the renderer gives it, on its own and right under the hero", async () => {
  const { pieceSpacing } = await import("./finish-build.mjs");
  const { registry } = await import("../src/blocks/definitions.ts");
  const { spacingFor } = await import("../src/blocks/rhythm.ts");
  const defs = new Map(registry.map((def) => [def.type, def]));
  const hero = registry.find((def) => def.placement.rhythm === "hero");
  for (const def of registry) assert.deepEqual(pieceSpacing(def, defs), { full: spacingFor(def, 0, undefined), bottom: spacingFor(def, 1, hero) }, def.type);
  assert.equal(registry.some((def) => { const own = pieceSpacing(def, defs); return own.full !== own.bottom; }), true);
});

test("a production build with Edit mode off writes no pieces and ships no pieces page", () => {
  const outDir = fakeOut();
  finishBuild({ outDir, env: PROD, productionBranch: "main", siteConfig: noTryIt(withEditMode(false)) });
  assert.equal(existsSync(join(outDir, "_sections")), false);
  assert.equal(piecesGone(outDir), true);
  assert.equal(existsSync(join(outDir, "blocks")), false);
});

test("a production build with the editor and Edit mode on writes pieces.json from the page under /blocks, then removes /blocks", () => {
  const outDir = fakeOut();
  finishBuild({ outDir, env: PROD, productionBranch: "main", siteConfig: noTryIt(withEditMode(true)) });
  assert.equal(readJson(join(outDir, "_sections", "pieces.json")).sections.length, 3);
  assert.equal(existsSync(join(outDir, "blocks")), false);
  const noEditor = fakeOut();
  finishBuild({ outDir: noEditor, env: PROD, productionBranch: "main", siteConfig: noTryIt(withEditMode(true, false)) });
  assert.equal(existsSync(join(noEditor, "_sections")), false);
});

test("a try-it build writes sections.json without list blocks or business details, but with the hero", () => {
  const outDir = fakeOut();
  finishBuild({ outDir, env: PREVIEW, productionBranch: "main", siteConfig: withTryIt({ enabled: true, previews: true }) });
  const { sections } = readJson(join(outDir, "_try-it", "sections.json"));
  assert.deepEqual(sections.map((s) => [s.type, s.pickable]), [["hero", false], ["faq", true]]);
  assert.equal(piecesGone(outDir), true);
});

test("try-it sections carry their tappable fields with the example's values; the owner's pieces do not", () => {
  const outDir = fakeOut();
  finishBuild({ outDir, env: PREVIEW, productionBranch: "main", siteConfig: withTryIt({ enabled: true, previews: true }, withEditMode(true)) });
  const { sections } = readJson(join(outDir, "_try-it", "sections.json"));
  for (const type of ["hero", "faq"]) {
    const def = blockRegistry.find((d) => d.type === type);
    const section = sections.find((s) => s.type === type);
    const expected = blockFields(def.type, def.fields, def.example).map((f) => ({ ...f, value: valueAt(def.example, f.pointer) }));
    assert.ok(expected.length > 0, type);
    assert.deepEqual(section.fields, expected);
  }
  const owner = readJson(join(outDir, "_sections", "pieces.json")).sections;
  assert.ok(owner.every((s) => !("fields" in s)));
});

test("a production try-it build without Edit mode writes only the try-it file", () => {
  const outDir = fakeOut();
  finishBuild({ outDir, env: PROD, productionBranch: "main", siteConfig: withTryIt({ enabled: true }) });
  assert.equal(existsSync(join(outDir, "_sections")), false);
  assert.equal(existsSync(join(outDir, "_try-it", "sections.json")), true);
});

test("a build that needs pieces fails loudly when the page is missing or empty", () => {
  const missing = fakeOut();
  rmSync(join(missing, "blocks", "sections.html"));
  assert.throws(() => finishBuild({ outDir: missing, env: PREVIEW, productionBranch: "main", siteConfig: noTryIt(siteConfig) }), /section pieces page/);
  const empty = fakeOut();
  writeFileSync(join(empty, "blocks", "sections.html"), "<html></html>");
  assert.throws(() => finishBuild({ outDir: empty, env: PREVIEW, productionBranch: "main", siteConfig: noTryIt(siteConfig) }), /no sections/);
  assert.equal(piecesGone(empty), true);
});

test("a local build writes docs.json: the live posts and team members and the business details a visitor can already see", () => {
  const outDir = fakeOut();
  const pagesDir = mkdtempSync(join(tmpdir(), "try-it-pages-"));
  const contentDir = mkdtempSync(join(tmpdir(), "try-it-content-"));
  mkdirSync(join(contentDir, "collections", "posts"), { recursive: true });
  mkdirSync(join(contentDir, "collections", "team"), { recursive: true });
  mkdirSync(join(contentDir, "collections", "videos"), { recursive: true });
  const photo = { src: "/images/a.jpg", alt: "A table by a window" };
  writeFileSync(join(contentDir, "collections", "posts", "out.json"), JSON.stringify({ status: "live", title: "Out now", description: "Read me.", date: "2026-03-27", body: [] }));
  writeFileSync(join(contentDir, "collections", "posts", "later.json"), JSON.stringify({ status: "draft", title: "Secret draft", description: "Soon.", date: "2026-03-27", body: [] }));
  writeFileSync(join(contentDir, "collections", "team", "sam.json"), JSON.stringify({ status: "live", name: "Sam", role: "Owner", photo, order: 1 }));
  writeFileSync(join(contentDir, "collections", "videos", "v.json"), JSON.stringify({ status: "live", title: "A video" }));
  writeFileSync(join(contentDir, "business.json"), JSON.stringify({ name: "Acme", phone: "555 0142", email: "", address: ["1 Main Street"], hours: null, social: [], listings: [], staffedLocation: false }));
  writeFileSync(join(contentDir, "notice.json"), JSON.stringify({ text: "Closed Monday.", endsOn: "2099-12-26" }));
  writeFileSync(join(pagesDir, "about.json"), JSON.stringify({ path: "/about", status: "live", blocks: [{ type: "team", content: {} }, { type: "business-details", content: {} }] }));
  writeTryItFiles(outDir, siteConfig, false, pagesDir, undefined, contentDir);
  const raw = readFileSync(join(tryItFiles(outDir), "docs.json"), "utf8");
  const docs = JSON.parse(raw);
  assert.deepEqual(docs.map((d) => d.key), ["item:posts/out", "item:team/sam", "settings:business", "settings:notice", "settings:voice", "facts:business"]);
  assert.deepEqual(docs[2].fields.map((f) => f.pointer), ["/name", "/phone", "/address/0"]);
  assert.deepEqual(docs[3].fields.map((f) => [f.pointer, f.value]), [["/text", "Closed Monday."], ["/endsOn", "2099-12-26"]]);
  assert.deepEqual(docs[4].fields.map((f) => f.pointer), ["/tone", "/speaks", "/use", "/avoid", "/example"]);
  assert.equal(docs[5].business.facts.name, "Acme");
  assert.deepEqual(docs[5].business.hoursRows, []);
  // The section is on a page, but the business has no hours to show.
  assert.deepEqual(docs[5].site, { showsHours: false, google: "https://business.google.com/", timed: { auto: false } });
  assert.ok(!raw.includes("Secret draft") && !raw.includes("A video"));
});

test("a local build writes site.json (home, then live pages by menu order) and brand.json (the brand with judged swatches)", () => {
  const outDir = fakeOut();
  const pagesDir = mkdtempSync(join(tmpdir(), "try-it-pages-"));
  const contentDir = mkdtempSync(join(tmpdir(), "try-it-content-"));
  const page = (path, extra) => JSON.stringify({ path, title: `Title ${path}`, description: `About ${path}`, status: "live", blocks: [], ...extra });
  writeFileSync(join(pagesDir, "home.json"), page("/", {}));
  writeFileSync(join(pagesDir, "zeta.json"), page("/zeta", {}));
  writeFileSync(join(pagesDir, "about.json"), page("/about", { menu: { label: "Who we are", order: 20, places: ["header"] } }));
  writeFileSync(join(pagesDir, "services.json"), page("/services", { menu: { label: "Services", order: 10, places: ["header"] } }));
  writeFileSync(join(pagesDir, "old.json"), page("/old", { status: "archived" }));
  writeFileSync(join(contentDir, "brand.json"), readFileSync(new URL("../worker/editor/fixtures/src/content/brand.json", import.meta.url), "utf8"));
  writeTryItFiles(outDir, siteConfig, false, pagesDir, undefined, contentDir);
  const site = readJson(join(tryItFiles(outDir), "site.json"));
  assert.deepEqual(site.pages.map((p) => [p.path, p.name, p.menuLabel]), [["/", "Home", null], ["/services", "Services", "Services"], ["/about", "Who we are", "Who we are"], ["/zeta", "Title /zeta", null]]);
  assert.deepEqual(Object.keys(site.pages[0]).sort(), ["description", "menuLabel", "name", "path", "title"]);
  const brand = readJson(join(tryItFiles(outDir), "brand.json"));
  assert.equal(brand.fixed, siteConfig.fixedBrand === true);
  assert.deepEqual(brand.colors, { brand: "#1e4fa3", accent: "#9a3412" });
  assert.deepEqual(brand.fonts, { display: "outfit", body: "inter", accent: "newsreader" });
  assert.equal(brand.logo, null);
  assert.deepEqual(Object.keys(brand.fontOptions), ["display", "body", "accent"]);
  assert.ok(brand.fontOptions.display.some((f) => f.id === "manrope" && f.name === "Manrope"));
  for (const role of ["brand", "accent"]) {
    const all = [...brand.approved[role], ...brand.swatches[role]];
    assert.equal(brand.swatches[role].length, role === "brand" ? 5 : 6);
    const passing = all.filter((s) => s.ok);
    assert.ok(passing.length >= 5 && passing.length < 8, role);
    for (const swatch of passing) assert.equal(swatch.palette.green === swatch.value.toLowerCase() || role === "accent", true);
    const refused = all.find((s) => !s.ok);
    assert.match(refused.reason, /^That color is too hard to read on this site\.( Try #[0-9a-f]{6}\.)?$/);
    assert.equal(refused.palette, undefined);
  }
  assert.equal(brand.approved.accent.find((s) => s.ok && s.value === "#b91c1c").palette.rust, "#b91c1c");
  assert.equal(brand.fontOptions.display[0].file, "/_edit-fonts/display-outfit.woff2");
  assert.equal(brand.fontVars.display, "--hl-outfit");
  assert.equal(brand.logoRules.minWidth, 160);
});

test("brand.json says when the brand is fixed", () => {
  const outDir = fakeOut();
  writeTryItFiles(outDir, { ...siteConfig, fixedBrand: true }, false);
  assert.equal(readJson(join(tryItFiles(outDir), "brand.json")).fixed, true);
  assert.ok(readJson(join(tryItFiles(outDir), "site.json")).pages.length > 0);
});

test("the browser-file check also reads pages and their RSC payloads", () => {
  const outDir = fakeOut();
  writeFileSync(join(outDir, "about.txt"), '0:{"P":null,"ownerEmails":[]}');
  assert.deepEqual(browserFilesWithConfig(outDir), ["about.txt"]);
});

const editFontNames = (outDir) => (existsSync(join(outDir, "_edit-fonts")) ? readdirSync(join(outDir, "_edit-fonts")).sort() : []);
const sourceFonts = readdirSync(new URL("../src/brand/edit-fonts/", import.meta.url)).filter((n) => n.endsWith(".woff2")).sort();

test("a build that carries Edit mode markers copies every editor font file", () => {
  const outDir = fakeOut();
  const result = finishBuild({ outDir, env: {}, productionBranch: "main", siteConfig });
  assert.equal(result.editFontsWritten, true);
  assert.deepEqual(editFontNames(outDir), sourceFonts);
  assert.equal(sourceFonts.length, 16);
});

test("a production build with try-it mode on copies the editor fonts", () => {
  const outDir = fakeOut();
  const config = withEditMode(false, false);
  assert.equal(finishBuild({ outDir, env: PROD, productionBranch: "main", siteConfig: withTryIt({ enabled: true }, config) }).editFontsWritten, true);
  assert.deepEqual(editFontNames(outDir), sourceFonts);
});

test("a production build with Edit mode and try-it off ships no editor fonts", () => {
  const outDir = fakeOut();
  const result = finishBuild({ outDir, env: PROD, productionBranch: "main", siteConfig: noTryIt(withEditMode(false, false)) });
  assert.equal(result.editFontsWritten, false);
  assert.equal(existsSync(join(outDir, "_edit-fonts")), false);
  assert.equal(finishBuild({ outDir: fakeOut(), env: PROD, productionBranch: "main" }).editFontsWritten, false);
});

test("copyEditFonts copies only woff2 files", () => {
  const source = mkdtempSync(join(tmpdir(), "edit-fonts-src-"));
  writeFileSync(join(source, "display-x.woff2"), "a");
  writeFileSync(join(source, "note.txt"), "b");
  const outDir = mkdtempSync(join(tmpdir(), "edit-fonts-out-"));
  assert.equal(copyEditFonts(outDir, source), 1);
  assert.deepEqual(editFontNames(outDir), ["display-x.woff2"]);
});

test("a build with the editor off writes no _owner folder", () => {
  const outDir = fakeOut();
  const result = finishBuild({ outDir, env: {}, productionBranch: "main", siteConfig });
  assert.equal(result.ownerGuideWritten, false);
  assert.equal(existsSync(join(outDir, "_owner")), false);
});

test("a build with the editor on writes the owner's handoff guide, its print script and nothing else under _owner", () => {
  const outDir = fakeOut();
  const config = { ...siteConfig, editor: { ...siteConfig.editor, enabled: true } };
  const result = finishBuild({ outDir, env: {}, productionBranch: "main", siteConfig: config });
  assert.equal(result.ownerGuideWritten, true);
  const html = readFileSync(join(outDir, "_owner", "guide", "index.html"), "utf8");
  assert.match(html, /<h1[^>]*>.*your site guide<\/h1>/);
  assert.match(html, /<script src="\/owner\/guide\/print.js" defer>/);
  assert.match(readFileSync(join(outDir, "_owner", "guide", "print.js"), "utf8"), /window\.print/);
  assert.ok(readdirSync(join(outDir, "_owner")).every((name) => name === "guide"));
});

test("a build with try-it mode writes the example catalog's settings, pricing and pieces by slug, and the editor carries HLCatalog before its boot line", () => {
  const outDir = fakeOut();
  const pagesDir = mkdtempSync(join(tmpdir(), "try-it-pages-"));
  writeFileSync(join(pagesDir, "home.json"), JSON.stringify({ path: "/", status: "live", blocks: [{ type: "hero", content: { title: "A headline", intro: "An intro" } }] }));
  writeTryItFiles(outDir, siteConfig, false, pagesDir);
  const file = JSON.parse(readFileSync(join(tryItFiles(outDir), "catalog.json"), "utf8"));
  assert.deepEqual(Object.keys(file), ["settings", "pricing", "pieces"]);
  assert.deepEqual(file.settings, exampleCatalog.settings);
  assert.deepEqual(file.pricing, exampleCatalog.pricing);
  assert.equal(Object.keys(file.pieces).length, exampleCatalog.items.length);
  const first = exampleCatalog.items[0];
  assert.deepEqual(file.pieces[first.slug], { status: "live", ...first.data });
  assert.equal(file.pieces["round-jug-celadon-glaze"].available, false);
  const script = readFileSync(join(tryItFiles(outDir), "editor.js"), "utf8");
  assert.ok(script.indexOf("window.HLCatalog") > 0 && script.indexOf("window.HLCatalog") < script.indexOf("var HL_EDIT_BOOT = "));
});

test("a build without try-it mode writes no catalog file", () => {
  const outDir = fakeOut();
  finishBuild({ outDir, env: PROD, productionBranch: "main", siteConfig: withTryIt({ enabled: false }) });
  assert.equal(existsSync(join(tryItFiles(outDir), "catalog.json")), false);
});

test("every build writes _timed.json: the zone and the instants ahead, from live content only", () => {
  const outDir = fakeOut();
  const pagesDir = mkdtempSync(join(tmpdir(), "timed-pages-"));
  const contentDir = mkdtempSync(join(tmpdir(), "timed-content-"));
  const put = (name, value) => writeFileSync(join(contentDir, name), JSON.stringify(value));
  const site = { ...siteConfig, business: { ...siteConfig.business, timeZone: "America/Chicago" } };
  const read = () => readFileSync(join(outDir, "_timed.json"), "utf8");
  const now = new Date("2026-12-01T12:00:00Z");
  put("notice.json", { text: "", endsOn: null });
  put("business.json", { hours: null });
  writeTimedFile(outDir, site, now, { pagesDir, contentDir });
  assert.equal(read(), '{"v":1,"zone":"America/Chicago","next":[]}\n');

  put("notice.json", { text: "Closed for the holidays", endsOn: "2026-12-26" });
  put("business.json", { specialHours: [{ from: "2026-12-24", to: "2026-12-26", closed: true }, { from: "2026-12-31", to: "2026-12-31", opens: "09:00", closes: "13:00" }] });
  mkdirSync(join(contentDir, "collections", "events"), { recursive: true });
  put(join("collections", "events", "a.json"), { status: "live", start: "2026-12-10T18:00" });
  put(join("collections", "events", "b.json"), { status: "draft", start: "2026-12-11T18:00" });
  writeTimedFile(outDir, site, now, { pagesDir, contentDir });
  assert.deepEqual(JSON.parse(read()).next.map((ms) => new Date(ms).toISOString()), ["2026-12-11T00:01:00.000Z", "2026-12-27T06:00:00.000Z", "2027-01-01T06:00:00.000Z"]);

  // An announcement that has ended is left out.
  put("notice.json", { text: "Closed for the storm", endsOn: "2026-11-30" });
  put("business.json", {});
  writeTimedFile(outDir, site, now, { pagesDir, contentDir });
  assert.equal(JSON.parse(read()).next.length, 1);
});

test("finishBuild writes _timed.json on every kind of build, counted from when the pages began to be made", () => {
  const contentDir = mkdtempSync(join(tmpdir(), "timed-content-"));
  writeFileSync(join(contentDir, "notice.json"), JSON.stringify({ text: "Closed today", endsOn: "2026-12-26" }));
  // The day ends in the business's own time zone, whichever this site has (none is UTC).
  const ends = endOfDay("2026-12-26", siteConfig.business.timeZone ?? "UTC");
  for (const env of [{}, { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" }]) {
    for (const [builtFrom, next] of [[ends - 60_000, [ends]], [ends, []]]) {
      const outDir = fakeOut();
      finishBuild({ outDir, env, productionBranch: "main", siteConfig: noTryIt(siteConfig), contentDir, builtFrom: new Date(builtFrom) });
      assert.deepEqual(readJson(join(outDir, "_timed.json")), { v: 1, zone: siteConfig.business.timeZone, next });
    }
  }
});
