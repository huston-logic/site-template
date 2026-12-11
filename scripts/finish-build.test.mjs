import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { siteConfig } from "../site.config.ts";
import { browserFilesWithConfig, CONFIG_ONLY_KEYS, copyCertificateFonts, finishBuild, writeTryItFiles } from "./finish-build.mjs";
import { headersText } from "./headers-text.mjs";
import { FIXTURE_TRACKING } from "../src/tracking/config.ts";

function fakeOut() {
  const outDir = mkdtempSync(join(tmpdir(), "finish-build-"));
  writeFileSync(join(outDir, "index.html"), "home");
  writeFileSync(join(outDir, "blocks.html"), "showcase");
  writeFileSync(join(outDir, "blocks.txt"), "showcase");
  mkdirSync(join(outDir, "blocks"));
  writeFileSync(join(outDir, "blocks", "index.txt"), "showcase");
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
  assert.equal(existsSync(join(prod, "index.html")), true);

  const preview = fakeOut();
  assert.equal(finishBuild({ outDir: preview, env: { WORKERS_CI_BRANCH: "change/owner-1" }, productionBranch: "main" }).showcaseRemoved, false);
  assert.equal(existsSync(join(preview, "blocks.html")), true);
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
  assert.deepEqual(result, { commit: "ccc", showcaseRemoved: false, drafts: true, giftCardsRemoved: true, bookingRemoved: true, tryItWritten: false });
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

const withTryIt = (tryIt) => ({ ...siteConfig, editor: { ...siteConfig.editor, editMode: { ...siteConfig.editor.editMode, tryIt: { ...siteConfig.editor.editMode.tryIt, ...tryIt } } } });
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
  assert.match(script, /^var HL_EDIT_BOOT = /);
  assert.match(script, /try-it mode/);
  assert.deepEqual(readdirSync(join(tryItFiles(outDir), "pages")).sort(), ["home.json", "services--big.json"]);
  const home = JSON.parse(readFileSync(join(tryItFiles(outDir), "pages", "home.json"), "utf8"));
  assert.equal(home.path, "/");
  assert.equal(home.blocks[0].fields.find((f) => f.pointer === "/title").value, "A headline");
});

test("a production build without tryIt.enabled writes no try-it files", () => {
  const outDir = fakeOut();
  assert.equal(finishBuild({ outDir, env: PROD, productionBranch: "main", siteConfig: withTryIt({ enabled: false, previews: true }) }).tryItWritten, false);
  assert.equal(existsSync(tryItFiles(outDir)), false);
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
  writeFileSync(join(pagesDir, "about.json"), JSON.stringify({ path: "/about", status: "live", blocks: [{ type: "team", content: {} }, { type: "business-details", content: {} }] }));
  writeTryItFiles(outDir, siteConfig, false, pagesDir, undefined, contentDir);
  const raw = readFileSync(join(tryItFiles(outDir), "docs.json"), "utf8");
  const docs = JSON.parse(raw);
  assert.deepEqual(docs.map((d) => d.key), ["item:posts/out", "item:team/sam", "settings:business"]);
  assert.deepEqual(docs[2].fields.map((f) => f.pointer), ["/phone", "/address/0"]);
  assert.ok(!raw.includes("Secret draft") && !raw.includes("A video"));
});

test("the browser-file check also reads pages and their RSC payloads", () => {
  const outDir = fakeOut();
  writeFileSync(join(outDir, "about.txt"), '0:{"P":null,"ownerEmails":[]}');
  assert.deepEqual(browserFilesWithConfig(outDir), ["about.txt"]);
});
