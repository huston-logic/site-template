import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { siteConfig } from "../site.config.ts";
import { asksFor, featuresFor, gatherGuideData, liveItemCounts, homeHeadline, shotsIn } from "./handoff/guide-data.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

function fixture(extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), "guide-data-"));
  const content = join(dir, "src/content");
  mkdirSync(join(content, "pages"), { recursive: true });
  mkdirSync(join(content, "forms"), { recursive: true });
  mkdirSync(join(dir, "public/brand"), { recursive: true });
  const put = (path, value) => writeFileSync(join(content, path), JSON.stringify(value));
  put("pages/home.json", { path: "/", title: "Home", status: "live", blocks: [{ type: "hero", content: { title: "Fresh bread, baked at dawn" } }] });
  put("pages/about.json", { path: "/about", title: "About us | Bakery", status: "live", menu: { label: "About" }, blocks: [] });
  put("pages/old.json", { path: "/old", title: "Old", status: "archived", blocks: [] });
  put("forms/contact.json", { name: "Contact form", status: "live" });
  put("business.json", { name: "Dawn Bakery" });
  put("brand.json", { colors: { ink: "#111111", green: "#226633", tint: "#eef5ee", line: "#cccccc" }, logo: { src: "/brand/logo.svg", alt: "Dawn Bakery logo" } });
  put("handoff.json", JSON.parse(JSON.stringify(extra.handoff ?? { plan: "standard", fee: null, plans: { standard: { name: "Standard", price: "$17 a month", lines: ["Hosting", "100 AI credits a month"] } }, both: ["Grant answers within two business days."], from: { name: "Grant Huston", business: "Huston Logic" } })));
  writeFileSync(join(dir, "public/brand/logo.svg"), "<svg xmlns='http://www.w3.org/2000/svg'/>");
  return dir;
}
const config = { ...siteConfig, business: { name: "Dawn Bakery" }, domain: { ...siteConfig.domain, url: "https://dawn.test" } };

test("the pages, headline, name and address come from the site's files", () => {
  const data = gatherGuideData({ root: fixture(), siteConfig: config });
  assert.equal(data.name, "Dawn Bakery");
  assert.equal(data.host, "dawn.test");
  assert.deepEqual(data.pages.map((page) => page.path), ["/", "/about"]);
  assert.equal(data.pages[1].name, "About");
  assert.equal(data.headline, "Fresh bread, baked at dawn");
  assert.deepEqual(data.missing, []);
  assert.equal(data.credits, 100);
});

test("the three asks are written from the site", () => {
  const data = gatherGuideData({ root: fixture(), siteConfig: config });
  assert.match(data.asks.small.say, /It says: Fresh bread, baked at dawn/);
  assert.equal(data.asks.medium.say, "Make the About page friendlier.");
  assert.match(data.asks.big.say, /new page/);
  assert.deepEqual(data.asks.more, []);
  assert.equal(data.speaker, "neutral");
  assert.equal(homeHeadline({ blocks: [] }), "");
  assert.equal(homeHeadline({ blocks: [{ content: { title: "Fresh ==bread== **daily**" } }] }), "Fresh bread daily");
});

test("the logo is a site path in the site copy and a data address in the portable copy", () => {
  const dir = fixture();
  assert.equal(gatherGuideData({ root: dir, siteConfig: config }).brand.logo.src, "/brand/logo.svg");
  assert.match(gatherGuideData({ root: dir, siteConfig: config, target: "portable" }).brand.logo.src, /^data:image\/svg\+xml;base64,/);
  assert.equal(gatherGuideData({ root: dir, siteConfig: config }).brand.palette.accent, "#226633");
});

test("what is off is read from the settings", () => {
  const data = gatherGuideData({ root: fixture(), siteConfig: config });
  assert.equal(data.on.booking, false);
  assert.equal(data.on.payments, false);
  assert.equal(data.on.askBox, false);
  assert.deepEqual(data.forms, [{ id: "contact", name: "Contact form" }]);
});

test("blank facts and placeholders are listed, never thrown", () => {
  const dir = fixture({ handoff: { plan: "" } });
  const data = gatherGuideData({ root: dir, siteConfig: siteConfig });
  assert.ok(data.missing.includes("The site's address (domain.url)"));
  assert.ok(data.missing.includes("Which plan the client is on"));
});

test("the real template folder gathers", () => {
  const data = gatherGuideData({ root, siteConfig });
  assert.ok(data.pages.length > 0);
  assert.equal(data.facts.draft, false);
  assert.deepEqual(shotsIn(join(root, "no-such-folder")), []);
});

test("a page is named by its menu name, else its SEO title without the business name ending", async () => {
  const { pageName } = await import("./handoff/guide-data.mjs");
  assert.equal(pageName({ path: "/about-us", title: "About Dylan | Structural Integrity Engineering" }), "About Dylan");
  assert.equal(pageName({ path: "/x", title: "Services — Example Co" }), "Services");
  assert.equal(pageName({ path: "/x", title: "Plain title", menu: { label: "Menu name" } }), "Menu name");
  assert.equal(pageName({ path: "/x", title: "" }), "/x");
});

const everything = (guide) => JSON.stringify(guide.asks);

test("example asks follow what the site has and uses", () => {
  const dir = fixture();
  const content = join(dir, "src/content");
  const put = (path, value) => { mkdirSync(join(content, path, ".."), { recursive: true }); writeFileSync(join(content, path), JSON.stringify(value)); };
  // An engineering firm: nothing to book, sell or list.
  const plain = gatherGuideData({ root: dir, siteConfig: config });
  assert.ok(!/book|event|team|post|video|episode/i.test(everything(plain).replace(/\bheadline\b/g, "")));
  // Booking is on in settings but no live page uses the block: still not shown.
  const bookingNoPage = gatherGuideData({ root: dir, siteConfig: { ...config, booking: { calendarId: "x" } } });
  assert.ok(!/booking|book/i.test(everything(bookingNoPage)));
  // A live page with the block, and live items, bring their examples.
  put("pages/book.json", { path: "/book", title: "Book a visit | Dawn", status: "live", blocks: [{ type: "booking", content: {} }] });
  put("pages/team.json", { path: "/team", title: "Team | Dawn", status: "live", blocks: [{ type: "team", content: {} }] });
  put("pages/events.json", { path: "/events", title: "Events | Dawn", status: "live", blocks: [{ type: "event-list", content: {} }] });
  put("collections/team/a.json", { status: "live", name: "A" });
  put("collections/events/e.json", { status: "archived" });
  const some = gatherGuideData({ root: dir, siteConfig: { ...config, booking: { calendarId: "x" } } });
  const text = everything(some);
  assert.match(text, /Book a visit page/);
  assert.match(text, /new team member to the Team page/);
  assert.ok(!/new event/.test(text), "an archived event is not live");
  put("collections/events/f.json", { status: "live" });
  assert.match(everything(gatherGuideData({ root: dir, siteConfig: config })), /new event to the Events page/);
  assert.ok(!/Book a visit/.test(everything(gatherGuideData({ root: dir, siteConfig: config }))), "booking is off in settings");
  assert.deepEqual(liveItemCounts(content).team, 1);
  assert.equal(featuresFor({ pageFiles: [], itemCounts: { team: 3 }, siteConfig: {} }).team, null);
});

test("the photo example needs uploads, and the asks use the site's person", () => {
  assert.ok(!asksFor({ headline: "H", pages: [], uploads: false }).more.length);
  assert.match(asksFor({ headline: "H", pages: [], uploads: true }).more[0].say, /Swap the photo/);
  const we = asksFor({ headline: "H", pages: [{ path: "/a", name: "Services" }], speaker: "we" });
  assert.equal(we.medium.say, "Make our Services page friendlier.");
  assert.match(we.big.say, /how we work.*our contact page/);
  assert.match(asksFor({ headline: "", pages: [], speaker: "I" }).small.say, /my home page/);
});

test("the site's voice file picks the speaker", () => {
  const dir = fixture();
  writeFileSync(join(dir, "src/content/voice.json"), JSON.stringify({ speaks: "We speak as a small firm, in our own voice." }));
  assert.equal(gatherGuideData({ root: dir, siteConfig: config }).speaker, "we");
  assert.match(gatherGuideData({ root: dir, siteConfig: config }).asks.medium.say, /our About page/);
  writeFileSync(join(dir, "src/content/voice.json"), JSON.stringify({ speaks: "" }));
  assert.equal(gatherGuideData({ root: dir, siteConfig: config }).speaker, "neutral");
});

test("the glance says visitors can book only when a live page shows booking, and a lone video block is no videos example", () => {
  const dir = fixture();
  const content = join(dir, "src/content");
  const put = (path, value) => { mkdirSync(join(content, path, ".."), { recursive: true }); writeFileSync(join(content, path), JSON.stringify(value)); };
  const withBooking = { ...config, booking: { calendarId: "x" } };
  assert.equal(gatherGuideData({ root: dir, siteConfig: withBooking }).on.booking, false);
  put("pages/book.json", { path: "/book", title: "Book | Dawn", status: "live", blocks: [{ type: "booking", content: {} }] });
  assert.equal(gatherGuideData({ root: dir, siteConfig: withBooking }).on.booking, true);
  put("pages/film.json", { path: "/film", title: "Film | Dawn", status: "live", blocks: [{ type: "video", content: {} }] });
  put("collections/videos/v.json", { status: "live" });
  assert.ok(!/video/i.test(JSON.stringify(gatherGuideData({ root: dir, siteConfig: config }).asks.more)));
});
