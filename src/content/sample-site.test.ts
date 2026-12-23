import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { registry } from "../blocks/definitions.ts";
import { nowIn, upcomingEvents } from "../blocks/event-time.ts";
import { validateContent, type Context } from "../blocks/validate.ts";
import type { LoadedItem } from "../collections/schema.ts";
import { validateItems } from "../collections/validate.ts";
import { formatHours, validateBusiness } from "../settings/business.ts";
import { noticeShows, validateNotice } from "../settings/notice.ts";
import { SAMPLE_PATH, sampleBlocks, sampleEvents, sampleSite } from "./sample-site.ts";

const inPublic = (path: string) => existsSync(fileURLToPath(new URL(`../../public${path}`, import.meta.url)));
const ctx: Context = { repo: { imageExists: inPublic, fileExists: inPublic }, pages: null };
const fileOf = (item: LoadedItem) => ({ kind: item.kind, slug: item.slug, data: { status: item.status, ...item.data } });
const content = (type: string) => sampleSite.blocks.find((block) => block.type === type)?.content ?? {};

test("the sample page holds the sections the plan names, in order", () => {
  assert.equal(sampleSite.path, SAMPLE_PATH);
  assert.equal(SAMPLE_PATH, "/blocks/sample");
  assert.deepEqual(
    sampleSite.blocks.map((block) => block.type),
    ["hero", "offer", "photo-text", "highlights", "price-list", "gallery", "before-after", "testimonials", "team", "faq", "event-list", "video-list", "latest-posts", "business-details", "hiring", "closing-cta"],
  );
});

test("every section passes its block's rules, and sits where the block allows", () => {
  sampleSite.blocks.forEach((block, index) => {
    const def = registry.find((entry) => entry.type === block.type);
    assert.ok(def, block.type);
    assert.deepEqual(validateContent(def, block.content, block.type, ctx), []);
    if (block.variant !== undefined) assert.ok(def.variants.some((variant) => variant.name === block.variant), block.type);
    assert.equal(def.placement.position, index === 0 ? "first" : index === sampleSite.blocks.length - 1 ? "last" : "any", block.type);
  });
});

test("the parts the owner jobs need are there: a hero button, three services without photos, six gallery photos", () => {
  assert.ok(content("hero").action);
  const services = content("highlights").items as { image?: unknown }[];
  assert.equal(services.length, 3);
  assert.ok(services.every((service) => service.image === undefined));
  assert.equal((content("gallery").photos as unknown[]).length, 6);
});

test("the offer is always three weeks from ending", () => {
  const offer = sampleBlocks("2026-12-22").find((block) => block.type === "offer");
  assert.equal((offer?.content as { endsOn: string }).endsOn, "2027-01-12");
  assert.equal(sampleBlocks("2026-12-22").length, sampleSite.blocks.length);
});

test("the sample business passes the business rules, with hours, and is plainly an example", () => {
  const { business } = sampleSite;
  assert.deepEqual(validateBusiness(business, ctx), []);
  assert.deepEqual(
    formatHours(business.hours).map((row) => row.days),
    ["Monday to Friday", "Saturday", "Sunday"],
  );
  assert.deepEqual([business.hours?.monday, business.hours?.friday, business.hours?.saturday, business.hours?.sunday], [{ opens: "08:00", closes: "17:00" }, { opens: "08:00", closes: "17:00" }, { opens: "09:00", closes: "13:00" }, "closed"]);
  assert.match(business.email, /@example\.com$/);
  assert.match(business.phone, /555/);
});

test("the sample announcement passes the notice rules and always shows", () => {
  assert.deepEqual(validateNotice(sampleSite.notice, ctx), []);
  assert.deepEqual(sampleSite.notice, { text: "Now taking holiday orders", endsOn: null });
  assert.equal(noticeShows(sampleSite.notice, "2099-01-01"), true);
});

test("every sample item passes its collection's rules, is live and sits under its own kind", () => {
  for (const [kind, items] of Object.entries(sampleSite.items)) {
    assert.ok(items.length > 0, kind);
    assert.ok(items.every((item) => item.kind === kind && item.status === "live"), kind);
    assert.deepEqual(validateItems(items.map(fileOf), ctx), [], kind);
  }
});

test("sampleEvents gives three valid events that start after the day it is given", () => {
  for (const today of ["2026-12-22", "2028-02-28"]) {
    const events = sampleEvents(today);
    assert.equal(events.length, 3);
    for (const event of events) assert.ok(String(event.data.start).slice(0, 10) > today, String(event.data.start));
    assert.deepEqual(validateItems(events.map(fileOf), ctx), []);
    assert.equal(upcomingEvents(events, nowIn("UTC", new Date(`${today}T23:59:00Z`))).length, 3);
  }
});

test("no word of the sample is a placeholder, and its posts say they are samples", () => {
  assert.doesNotMatch(JSON.stringify(sampleSite), /\[\[/);
  assert.deepEqual(sampleSite.items.posts.map((post) => post.slug), ["sample-holiday-orders", "sample-new-rye"]);
});
