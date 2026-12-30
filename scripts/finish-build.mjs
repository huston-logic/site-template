// Runs after `next build` (see package.json `build`): stamps ./out with the commit it was built from
// (out/site-version.json, with whether drafts were built) and, on a Workers Builds production build, removes the /blocks showcase from ./out.
// While payments are off it also removes the gift card thank-you page (out/gift-cards), and while booking is off the booking thank-you page (out/booking).
// CI and preview builds keep /blocks so the accessibility and Lighthouse checks still scan it.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isProductionBuild } from "../src/lib/build-target.ts";
import { registry as blockRegistry } from "../src/blocks/definitions.ts";
import { spacingFor } from "../src/blocks/rhythm.ts";
import { exampleFor, looksOf } from "../src/blocks/schema.ts";
import { exampleCatalog } from "../src/catalog/example.ts";
import { QUICK_CHANGES_PATH, quickJobs, quickOrder, reviewsOn, siteViewOf } from "../src/edit-mode/capabilities.ts";
import { SAMPLE_PATH, sampleBlocks, sampleEvents, sampleSite } from "../src/content/sample-site.ts";
import { todayIn } from "../src/settings/notice.ts";
import { editMarkersFor } from "../src/edit-mode/build.ts";
import { tryItFor } from "../src/edit-mode/try-it-build.ts";
import { tryItDocs } from "../src/edit-mode/try-it-docs.ts";
import { tryItFileName, tryItLists, tryItPage } from "../src/edit-mode/try-it-pages.ts";
import { blocksShowHours } from "../src/edit-mode/business-state.ts";
import { tryItBrand, tryItSite } from "../src/edit-mode/try-it-site.ts";
import { blockFields, valueAt } from "../src/edit-mode/fields.ts";
import { tryItEditorJs, tryItOptionsFor } from "../worker/editor/edit-mode/try-it/editor-js.ts";
import { TRY_IT_DIR } from "../worker/editor/edit-mode/try-it/contract.ts";
import { bookingForBuild } from "../src/booking/config.ts";
import { paymentsForBuild } from "../src/payments/config.ts";
import { moments } from "../src/timed/moments.ts";
import { FIXTURE_ENV, FIXTURE_TRACKING } from "../src/tracking/config.ts";
import { brandJudgeScript, catalogScript, factsScript, itemsScript } from "./brand-judge.mjs";
import { headersText } from "./headers-text.mjs";
import { writeOwnerGuide } from "./handoff/write-guide.mjs";
import { writeOwnerNotes } from "./owner-note/site-notes.mjs";

const PAGES_DIR = fileURLToPath(new URL("../src/content/pages/", import.meta.url));
const CONTENT_DIR = fileURLToPath(new URL("../src/content/", import.meta.url));
/** The item kinds whose documents try-it mode can change (src/edit-mode/doc-fields.ts). */
const TRY_IT_ITEM_KINDS = ["posts", "team", "testimonials", "videos", "episodes", "events"];
const EDIT_FONTS_DIR = fileURLToPath(new URL("../src/brand/edit-fonts/", import.meta.url));
const CERTIFICATE_FONTS_DIR = fileURLToPath(new URL("../src/brand/certificate-fonts/", import.meta.url));

/**
 * While payments are on, copies the gift certificate's fonts for the site's brand into <outDir>/_certificate/, under the
 * fixed names the Worker reads (worker/gift-cards/certificate-assets.ts; design R10). Throws when a file is missing, so
 * a site that sells gift cards never deploys without them. `sourceDir` is for tests.
 */
export function copyCertificateFonts(outDir, brandFonts, sourceDir = CERTIFICATE_FONTS_DIR) {
  if (!brandFonts?.display || !brandFonts?.accent) throw new Error("brand.json has no display or accent font");
  const files = {
    "display.ttf": `display-${brandFonts.display}-400.ttf`,
    "display-bold.ttf": `display-${brandFonts.display}-600.ttf`,
    "accent.ttf": `accent-${brandFonts.accent}-italic.ttf`,
  };
  const target = join(outDir, "_certificate");
  mkdirSync(target, { recursive: true });
  for (const [name, source] of Object.entries(files)) {
    const from = join(sourceDir, source);
    if (!existsSync(from)) throw new Error(`Missing certificate font ${source}; run node scripts/fetch-certificate-fonts.mjs`);
    copyFileSync(from, join(target, name));
  }
}

/**
 * Copies the editor-only font files (src/brand/edit-fonts/, one latin woff2 per curated font and role) to <outDir>/_edit-fonts/,
 * where the Style screen loads the one the owner or demo visitor picks. Only a build that carries Edit mode markers or try-it
 * mode calls it. Returns how many files. `sourceDir` is for tests.
 */
export function copyEditFonts(outDir, sourceDir = EDIT_FONTS_DIR) {
  const names = readdirSync(sourceDir).filter((name) => name.endsWith(".woff2")).sort();
  const target = join(outDir, "_edit-fonts");
  mkdirSync(target, { recursive: true });
  for (const name of names) copyFileSync(join(sourceDir, name), join(target, name));
  return names.length;
}

/** The collections with a live item: a list section of any other is left out of the page. */
function kindsWithItems(contentDir) {
  const dir = join(contentDir, "collections");
  const kinds = existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name) : [];
  const isLive = (kind, name) => name.endsWith(".json") && JSON.parse(readFileSync(join(dir, kind, name), "utf8")).status === "live";
  return new Set(kinds.filter((kind) => readdirSync(join(dir, kind)).some((name) => isLive(kind, name))));
}

/**
 * Try-it mode's static files (docs/superpowers/specs/2026-12-10-edit-mode-build-3-design.md, T4): <outDir>/_try-it/editor.js and
 * <outDir>/_try-it/pages/<page file name>.json for every live page file, and <outDir>/_try-it/docs.json (the editable fields of the
 * live posts and team members, the business details a visitor can already see and the announcement, design E15), site.json (the live pages) and brand.json (the brand with its judged swatches, build 6 D8).
 * Except in a production build, which has no sample page, also pages/blocks--sample.json (trySamplePage). `pagesDir`, `registry` and
 * `contentDir` (the folder holding collections/ and business.json) are for tests.
 */
export function writeTryItFiles(outDir, siteConfig, production, pagesDir = PAGES_DIR, registry = blockRegistry, contentDir = CONTENT_DIR) {
  const target = join(outDir, TRY_IT_DIR);
  mkdirSync(join(target, "pages"), { recursive: true });
  writeFileSync(join(target, "editor.js"), tryItEditorJs({ ...tryItOptionsFor(siteConfig, production), prelude: `${brandJudgeScript()}${factsScript()}${itemsScript()}${catalogScript()}` }));
  const files = readdirSync(pagesDir).filter((entry) => entry.endsWith(".json")).map((name) => [name, JSON.parse(readFileSync(join(pagesDir, name), "utf8"))]);
  // The page that holds the catalog block is the one that must keep it (src/edit-mode/sections.ts, mustKeep).
  const catalog = files.find(([, file]) => file?.status === "live" && Array.isArray(file.blocks) && file.blocks.some((block) => block?.type === "catalog"));
  const context = { contactPath: siteConfig.contact?.pagePath ?? "/contact", catalogPath: catalog ? catalog[1].path : null, shows: { today: todayIn(siteConfig.business?.timeZone ?? "UTC", new Date()), kinds: kindsWithItems(contentDir) } };
  const blockTypes = new Set();
  for (const [name, file] of files) {
    if (file?.status === "live" && Array.isArray(file.blocks)) for (const block of file.blocks) if (typeof block?.type === "string") blockTypes.add(block.type);
    const page = tryItPage(file, registry, context);
    if (page !== null) writeFileSync(join(target, "pages", name), `${JSON.stringify(page)}\n`);
  }
  const items = [];
  for (const kind of TRY_IT_ITEM_KINDS) {
    const dir = join(contentDir, "collections", kind);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).filter((entry) => entry.endsWith(".json")).sort()) {
      items.push({ kind, slug: name.replace(/\.json$/, ""), data: JSON.parse(readFileSync(join(dir, name), "utf8")) });
    }
  }
  if (!production) writeFileSync(join(target, "pages", `${tryItFileName(SAMPLE_PATH)}.json`), `${JSON.stringify(trySamplePage(siteConfig, registry))}\n`);
  const businessFile = join(contentDir, "business.json");
  const business = existsSync(businessFile) ? JSON.parse(readFileSync(businessFile, "utf8")) : null;
  const voiceFile = join(contentDir, "voice.json");
  const voice = existsSync(voiceFile) ? JSON.parse(readFileSync(voiceFile, "utf8")) : {};
  const pages = files.map(([, file]) => file);
  const noticeFile = join(contentDir, "notice.json");
  const notice = existsSync(noticeFile) ? JSON.parse(readFileSync(noticeFile, "utf8")) : { text: "", endsOn: null };
  const hours = { notice, today: todayIn(siteConfig.business?.timeZone ?? "UTC", new Date()), hoursOnPage: files.some(([, file]) => file?.status === "live" && blocksShowHours(file.blocks, registry)), timedAuto: siteConfig.timed?.rebuild === true };
  writeFileSync(join(target, "docs.json"), `${JSON.stringify(tryItDocs(items, business, { blockTypes }, voice, hours))}\n`);
  const orderFile = join(contentDir, basename(QUICK_CHANGES_PATH));
  const order = existsSync(orderFile) ? quickOrder(JSON.parse(readFileSync(orderFile, "utf8"))) : undefined;
  const settings = { ...tryItFlags(siteConfig), reviews: reviewsOn(siteConfig.editor?.editMode), booking: Boolean(siteConfig.booking), giftCards: Boolean(siteConfig.payments), catalog: siteConfig.editor?.editMode?.catalog?.enabled === true };
  writeFileSync(join(target, "site.json"), `${JSON.stringify({ ...tryItSite(pages, quickJobs(siteViewOf({ pages, business, notice, settings, sections: registry }), order), registry), ...tryItNudges(siteConfig) })}\n`);
  writeFileSync(join(target, "catalog.json"), `${JSON.stringify(tryItCatalog())}\n`);
  const brandFile = join(contentDir, "brand.json");
  const brand = existsSync(brandFile) ? tryItBrand(JSON.parse(readFileSync(brandFile, "utf8")), siteConfig.fixedBrand === true) : null;
  if (brand !== null) writeFileSync(join(target, "brand.json"), `${JSON.stringify(brand)}\n`);
}

/** What the demo shares with the real editor for Quick changes: the site's fixed parts, and photos, which stay in the browser. */
const tryItFlags = (siteConfig) => ({ fixedMenu: siteConfig.fixedMenu === true, fixedBrand: siteConfig.fixedBrand === true, uploads: true });

/** The site's questions in the demo: which country's holidays; nothing at all while they are off, and the demo then asks nothing. */
const tryItNudges = (siteConfig) => (siteConfig.editor?.editMode?.nudges?.enabled === false ? {} : { nudges: { country: siteConfig.editor?.editMode?.nudges?.country ?? "US" } });

/**
 * The demo's file for the sample page (src/content/sample-site.ts; docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md, 4.1): the
 * page like any other, plus `docs` (the sample business, announcement and items) and `site` (the sample's one page, and what the sample site
 * can do), which the demo uses there in place of docs.json and site.json.
 */
export function trySamplePage(siteConfig, registry) {
  const { path, title, description, frame, business, notice, items } = sampleSite;
  const today = todayIn(siteConfig.business.timeZone, new Date());
  const blocks = sampleBlocks(today);
  const file = { path, title, description, status: "live", menu: { label: frame.menu[0].label, order: 1, places: ["header"] }, blocks };
  const events = sampleEvents(today);
  const shown = [...items.posts, ...items.team, ...items.testimonials, ...items.videos, ...events].map(({ kind, slug, status, data }) => ({ kind, slug, data: { status, ...data } }));
  // The sample is its own made-up site: its reviews are on, and it sells nothing.
  const view = siteViewOf({ pages: [file], business, notice: sampleSite.notice, sections: registry, settings: { ...tryItFlags(siteConfig), reviews: true, booking: false, giftCards: false, catalog: false } });
  return {
    ...tryItPage(file, registry, { contactPath: siteConfig.contact?.pagePath ?? "/contact", catalogPath: null }),
    docs: tryItDocs(shown, business, { blockTypes: new Set(blocks.map((block) => block.type)) }, {}, { notice, today, hoursOnPage: blocksShowHours(blocks, registry), timedAuto: siteConfig.timed?.rebuild === true }),
    site: { ...tryItSite([file], quickJobs(view), registry), can: { reviews: true } },
    ...tryItNudges(siteConfig),
  };
}

/**
 * Writes <outDir>/_timed.json: the site's time zone and `next`, the instants after `now` at which these pages would look different with
 * nobody publishing (src/timed/moments.ts). The Worker's timer reads it (worker/timed.ts); no page links it. `now` is when the pages began
 * to be made, so an end that passes during the build is still listed.
 */
export function writeTimedFile(outDir, siteConfig, now, { pagesDir = PAGES_DIR, contentDir = CONTENT_DIR, registry = blockRegistry } = {}) {
  const json = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null);
  const all = (dir) => (existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith(".json")).sort().map((name) => json(join(dir, name))) : []);
  const zone = siteConfig?.business?.timeZone ?? "UTC";
  const next = moments({ notice: json(join(contentDir, "notice.json")), specialHours: json(join(contentDir, "business.json"))?.specialHours, events: all(join(contentDir, "collections", "events")), pages: all(pagesDir), registry, timeZone: zone }, now.getTime());
  writeFileSync(join(outDir, "_timed.json"), `${JSON.stringify({ v: 1, zone, next })}\n`);
  return next.length;
}

/**
 * The example catalog of /blocks/catalog as try-it mode edits it (docs/superpowers/specs/2026-12-20-catalog-editing-design.md, K4): its settings,
 * its pricing table and every piece in the shape of a piece file, by slug. Built in code, so no site file is read.
 */
export function tryItCatalog(example = exampleCatalog) {
  const pieces = {};
  for (const item of example.items) pieces[item.slug] = { status: item.status, ...item.data };
  return { settings: example.settings, pricing: example.pricing, pieces };
}

/** The page that holds every section piece (src/app/(site)/blocks/sections/page.tsx) and the files Next writes for it. */
export const SECTION_PAGE_FILES = ["blocks/sections.html", "blocks/sections.txt", "blocks/sections"];

const unescapeAttr = (text) => text.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Every top-level `<template data-hl-section data-hl-variant>` in the page's HTML as { type, variant, html } (inner HTML; nested templates stay inside). */
export function cutTemplates(html) {
  const found = [];
  const tag = /<(\/?)template\b([^>]*)>/g;
  let depth = 0;
  let start = 0;
  let head = null;
  for (let m = tag.exec(html); m !== null; m = tag.exec(html)) {
    if (m[1] === "") {
      if (depth === 0) {
        const attrs = Object.fromEntries([...m[2].matchAll(/([a-z-]+)="([^"]*)"/g)].map((a) => [a[1], unescapeAttr(a[2])]));
        head = attrs["data-hl-section"] !== undefined ? attrs : null;
        start = m.index + m[0].length;
      }
      depth += 1;
    } else {
      depth -= 1;
      if (depth === 0 && head !== null) found.push({ type: head["data-hl-section"], variant: head["data-hl-variant"] ?? "", html: html.slice(start, m.index) });
    }
  }
  return found;
}

/** The padding a section gets, from the renderer's own rule: on its own, and right under the hero (the same unless it joins the hero). The editor holds no list of its own, so a site's rhythms work in it too. */
export function pieceSpacing(def, defs) {
  const hero = [...defs.values()].find((entry) => entry.placement.rhythm === "hero");
  const full = spacingFor(def, 0, undefined);
  return { full, bottom: hero === undefined ? full : spacingFor(def, 1, hero) };
}

/**
 * Edit mode's section pieces (docs/superpowers/specs/2026-12-10-edit-mode-build-4-design.md, S2): cuts every template out of
 * <outDir>/blocks/sections.html and writes <outDir>/_sections/pieces.json when `owner`, and <outDir>/_try-it/sections.json
 * (no list blocks that need items, no business details) when `tryIt`. The page's own files are always removed, so a build that writes
 * neither ships nothing new. A first-position block (a new page's hero) is a piece with `pickable: false`.
 * Throws when a file is wanted and the page holds no pieces.
 */
export function writeSectionPieces(outDir, { owner, tryIt, registry = blockRegistry }) {
  const page = join(outDir, "blocks", "sections.html");
  try {
    if (!owner && !tryIt) return { owner: 0, tryIt: 0 };
    if (!existsSync(page)) throw new Error("The section pieces page (out/blocks/sections.html) was not built, so Edit mode has no sections to offer.");
    const cut = cutTemplates(readFileSync(page, "utf8"));
    const defs = new Map(registry.map((def) => [def.type, def]));
    const sections = cut.map(({ type, variant, html }) => {
      const def = defs.get(type);
      if (def === undefined) throw new Error(`The section piece "${type}" is not a registered block.`);
      return {
        type,
        variant,
        ...(def.variants.length > 1 ? { looks: looksOf(def.variants.find((entry) => entry.name === variant) ?? def.variants[0]) } : {}),
        title: def.title,
        description: def.description,
        rhythm: def.placement.rhythm,
        joinsHero: def.placement.joinsHero === true,
        spacing: pieceSpacing(def, defs),
        position: def.placement.position,
        maxPerPage: def.placement.maxPerPage,
        pickable: def.placement.position !== "first",
        html,
      };
    });
    if (sections.length === 0) throw new Error("The section pieces page holds no sections, so Edit mode has nothing to offer.");
    const write = (dir, name, list) => {
      mkdirSync(join(outDir, dir), { recursive: true });
      writeFileSync(join(outDir, dir, name), `${JSON.stringify({ sections: list })}\n`);
    };
    if (owner) write("_sections", "pieces.json", sections);
    // A list that shows its own empty text (the events list) needs no items, so the demo can add it; its sample items are drawn into its piece.
    const shown = sections.filter((section) => (defs.get(section.type)?.collection === undefined || defs.get(section.type)?.showsWhenEmpty === true) && section.type !== "business-details");
    // Try-it keeps no server, so each section carries its tappable fields with the example's values (same shape as a try-it page's block fields).
    const withFields = shown.map((section) => {
      const def = defs.get(section.type);
      const example = exampleFor(def, section.variant);
      return { ...section, ...(def.collection === undefined ? {} : { collection: def.collection }), fields: blockFields(def.type, def.fields, example).map((f) => ({ ...f, value: valueAt(example, f.pointer) ?? null })), lists: tryItLists(def, example, -1, section.variant), ...(typeof def.buttons === "object" ? { noButtons: def.buttons.none } : {}) };
    });
    if (tryIt) write(TRY_IT_DIR, "sections.json", withFields);
    return { owner: owner ? sections.length : 0, tryIt: tryIt ? shown.length : 0 };
  } finally {
    for (const name of SECTION_PAGE_FILES) rmSync(join(outDir, name), { recursive: true, force: true });
  }
}

/**
 * Setting names that only site.config.ts holds. A browser file that names one carries the whole config object (STATUS item
 * 40, fixed by src/edit-mode/marker-flag.ts): the site never needs those values in the browser, so the build stops.
 */
export const CONFIG_ONLY_KEYS = ["ownerEmails", "rateLimitIds", "pageColors", "dailyChangeLimit", "productionBranch", "sheetTabs", "workerName"];

/** The files a browser reads (scripts, pages and their RSC payloads, anywhere under outDir) that name a CONFIG_ONLY_KEYS setting, as paths relative to outDir. */
export function browserFilesWithConfig(outDir) {
  const found = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.(js|html|txt)$/.test(entry.name)) {
        const text = readFileSync(path, "utf8");
        if (CONFIG_ONLY_KEYS.some((key) => text.includes(key))) found.push(path.slice(outDir.length + 1));
      }
    }
  };
  walk(outDir);
  return found.sort();
}

/**
 * Writes <outDir>/site-version.json and, when env.WORKERS_CI_BRANCH is the production branch, removes the showcase.
 * With TRACKING_FIXTURE=1 (local test builds) and a `siteConfig`, <outDir>/_headers is rewritten with the CSP the fixture
 * IDs need, so the page can load the fake tags in a browser; the committed public/_headers is never touched.
 * While payments (`siteConfig.payments`, or PAYMENTS_FIXTURE=1) are off, removes the gift card thank-you page's files from <outDir>/gift-cards (and the folder if that leaves it empty).
 * While booking (`siteConfig.booking`, or BOOKING_FIXTURE=1) is off, removes the booking thank-you page's files from <outDir>/booking the same way.
 * In a build that carries try-it mode (`tryItFor`, with a `siteConfig`), writes <outDir>/_try-it/ (see writeTryItFiles); otherwise nothing.
 * With the editor on (`siteConfig.editor.enabled`), writes the owner's handoff guide to <outDir>/_owner/guide/ (scripts/handoff/write-guide.mjs); otherwise no _owner folder.
 * Every build writes <outDir>/_timed.json (writeTimedFile); `builtFrom` is when the pages began to be made (default: now).
 * First it throws if a browser file carries site.config.ts (browserFilesWithConfig).
 */
export function finishBuild({ outDir, env, productionBranch, siteConfig, brandFonts, pagesDir, contentDir, registry, root, builtFrom = new Date() }) {
  const leaked = browserFilesWithConfig(outDir);
  if (leaked.length > 0) {
    throw new Error(`site.config.ts reached a browser file (${leaked.join(", ")}). Pass the browser only the values it needs, as src/edit-mode/marker-flag.ts does.`);
  }
  const commit = env.WORKERS_CI_COMMIT_SHA || env.GITHUB_SHA || null;
  const showcaseRemoved = isProductionBuild(env, productionBranch);
  // Drafts are built everywhere except production (src/lib/drafts.ts uses the same rule), so a build that says drafts: true is not a production build.
  const drafts = !showcaseRemoved;
  writeFileSync(join(outDir, "site-version.json"), `${JSON.stringify({ commit, builtAt: new Date().toISOString(), drafts })}\n`);
  if (env[FIXTURE_ENV] === "1") {
    if (showcaseRemoved || env.WORKERS_CI) throw new Error(`${FIXTURE_ENV}=1 is for local test builds only and must not be set on a Workers Builds build.`);
    if (siteConfig) writeFileSync(join(outDir, "_headers"), headersText({ ...siteConfig, tracking: FIXTURE_TRACKING }));
  }
  // Section pieces (build 4, S2) are cut out before /blocks is removed (the page lives under it); the page itself never ships.
  const tryItWritten = siteConfig?.editor !== undefined && tryItFor({ ...siteConfig, domain: { ...siteConfig.domain, productionBranch } }, env);
  const cfg = siteConfig?.editor !== undefined ? { ...siteConfig, domain: { ...siteConfig.domain, productionBranch } } : null;
  const ownerPieces = cfg !== null && editMarkersFor(cfg, env) && (!showcaseRemoved || (cfg.editor.enabled === true && cfg.editor.editMode?.enabled === true));
  writeSectionPieces(outDir, { owner: ownerPieces, tryIt: tryItWritten, registry });
  // The Style screen's font previews (build 7, E2) ship only with the markers or try-it mode; a production build with both off carries none.
  const editFontsWritten = cfg !== null && (editMarkersFor(cfg, env) || tryItWritten);
  if (editFontsWritten) copyEditFonts(outDir);
  if (showcaseRemoved) {
    for (const name of ["blocks.html", "blocks.txt", "blocks"]) rmSync(join(outDir, name), { recursive: true, force: true });
  }
  // With payments off the gift card thank-you page does not ship (design R1). `siteConfig` is optional so old callers and tests still work; without it payments count as off.
  const payments = paymentsForBuild({ payments: siteConfig?.payments ?? null, domain: { productionBranch } }, env);
  const giftCardsRemoved = payments === null;
  if (giftCardsRemoved) {
    // Only the thank-you page's own files, so a site page the owner put under /gift-cards/ is never removed with them.
    for (const name of ["thanks.html", "thanks.txt", "thanks"]) rmSync(join(outDir, "gift-cards", name), { recursive: true, force: true });
    if (existsSync(join(outDir, "gift-cards")) && readdirSync(join(outDir, "gift-cards")).length === 0) rmSync(join(outDir, "gift-cards"), { recursive: true });
  }
  else copyCertificateFonts(outDir, brandFonts);
  // With booking off the booking thank-you page does not ship either (design R1); only its own files go, so a site page under /booking/ stays.
  const booking = bookingForBuild({ booking: siteConfig?.booking ?? null, domain: { productionBranch } }, env);
  const bookingRemoved = booking === null;
  if (bookingRemoved) {
    for (const name of ["thanks.html", "thanks.txt", "thanks"]) rmSync(join(outDir, "booking", name), { recursive: true, force: true });
    if (existsSync(join(outDir, "booking")) && readdirSync(join(outDir, "booking")).length === 0) rmSync(join(outDir, "booking"), { recursive: true });
  }
  // Try-it mode (design T2, T4): only a build that carries it ships its files; `siteConfig` is optional, and without it try-it counts as off.
  if (tryItWritten) writeTryItFiles(outDir, siteConfig, showcaseRemoved, pagesDir, registry);
  // The owner's handoff guide (docs/superpowers/specs/2026-12-13-owner-home-guide-and-note-design.md, O2, B5): only a site with the editor on has an _owner folder.
  const ownerGuideWritten = siteConfig?.editor?.enabled === true;
  if (ownerGuideWritten) writeOwnerGuide(outDir, siteConfig, root);
  // The owner's saved monthly notes (src/content/owner-notes), only with the editor on; the Worker serves them to the signed-in owner.
  writeOwnerNotes(outDir, siteConfig);
  writeTimedFile(outDir, siteConfig, builtFrom, { pagesDir, contentDir, registry });
  return { commit, showcaseRemoved, drafts, giftCardsRemoved, bookingRemoved, tryItWritten, editFontsWritten, ownerGuideWritten };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const { siteConfig } = await import(pathToFileURL(join(root, "site.config.ts")).href);
  const { fonts: brandFonts } = JSON.parse(readFileSync(join(root, "src/content/brand.json"), "utf8"));
  // Next writes this file once the code is compiled, just before it makes the pages.
  const compiled = join(root, ".next", "build-manifest.json");
  const builtFrom = existsSync(compiled) ? statSync(compiled).mtime : new Date();
  const result = finishBuild({ builtFrom, outDir: join(root, "out"), env: process.env, productionBranch: siteConfig.domain.productionBranch, siteConfig, brandFonts });
  console.log(`Build stamp: ${result.commit ?? "no commit known"}${result.showcaseRemoved ? "; /blocks removed (production build)" : ""}${result.giftCardsRemoved ? "; gift cards not shipped (payments off)" : ""}${result.bookingRemoved ? "; booking not shipped (calendar off)" : ""}${result.tryItWritten ? "; try-it mode files written" : ""}${result.editFontsWritten ? "; editor font files copied" : ""}${result.ownerGuideWritten ? "; owner handoff guide written" : ""}`);
  if (result.drafts) console.log("Drafts included (not a production build)");
}
