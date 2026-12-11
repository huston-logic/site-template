// Runs after `next build` (see package.json `build`): stamps ./out with the commit it was built from
// (out/site-version.json, with whether drafts were built) and, on a Workers Builds production build, removes the /blocks showcase from ./out.
// While payments are off it also removes the gift card thank-you page (out/gift-cards), and while booking is off the booking thank-you page (out/booking).
// CI and preview builds keep /blocks so the accessibility and Lighthouse checks still scan it.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isProductionBuild } from "../src/lib/build-target.ts";
import { registry as blockRegistry } from "../src/blocks/definitions.ts";
import { tryItFor } from "../src/edit-mode/try-it-build.ts";
import { tryItDocs } from "../src/edit-mode/try-it-docs.ts";
import { tryItPage } from "../src/edit-mode/try-it-pages.ts";
import { tryItEditorJs, tryItOptionsFor } from "../worker/editor/edit-mode/try-it/editor-js.ts";
import { TRY_IT_DIR } from "../worker/editor/edit-mode/try-it/contract.ts";
import { bookingForBuild } from "../src/booking/config.ts";
import { paymentsForBuild } from "../src/payments/config.ts";
import { FIXTURE_ENV, FIXTURE_TRACKING } from "../src/tracking/config.ts";
import { headersText } from "./headers-text.mjs";

const PAGES_DIR = fileURLToPath(new URL("../src/content/pages/", import.meta.url));
const CONTENT_DIR = fileURLToPath(new URL("../src/content/", import.meta.url));
/** The item kinds whose documents try-it mode can change (src/edit-mode/doc-fields.ts). */
const TRY_IT_ITEM_KINDS = ["posts", "team"];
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
 * Try-it mode's static files (docs/superpowers/specs/2026-12-10-edit-mode-build-3-design.md, T4): <outDir>/_try-it/editor.js and
 * <outDir>/_try-it/pages/<page file name>.json for every live page file, and <outDir>/_try-it/docs.json: the editable fields of the
 * live posts and team members and the business details a visitor can already see (design E15). `pagesDir`, `registry` and
 * `contentDir` (the folder holding collections/ and business.json) are for tests.
 */
export function writeTryItFiles(outDir, siteConfig, production, pagesDir = PAGES_DIR, registry = blockRegistry, contentDir = CONTENT_DIR) {
  const target = join(outDir, TRY_IT_DIR);
  mkdirSync(join(target, "pages"), { recursive: true });
  writeFileSync(join(target, "editor.js"), tryItEditorJs(tryItOptionsFor(siteConfig, production)));
  const blockTypes = new Set();
  for (const name of readdirSync(pagesDir).filter((entry) => entry.endsWith(".json"))) {
    const file = JSON.parse(readFileSync(join(pagesDir, name), "utf8"));
    if (file?.status === "live" && Array.isArray(file.blocks)) for (const block of file.blocks) if (typeof block?.type === "string") blockTypes.add(block.type);
    const page = tryItPage(file, registry);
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
  const businessFile = join(contentDir, "business.json");
  const business = existsSync(businessFile) ? JSON.parse(readFileSync(businessFile, "utf8")) : null;
  writeFileSync(join(target, "docs.json"), `${JSON.stringify(tryItDocs(items, business, { blockTypes }))}\n`);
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
 * First it throws if a browser file carries site.config.ts (browserFilesWithConfig).
 */
export function finishBuild({ outDir, env, productionBranch, siteConfig, brandFonts, pagesDir, registry }) {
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
  const tryItWritten = siteConfig?.editor !== undefined && tryItFor({ ...siteConfig, domain: { ...siteConfig.domain, productionBranch } }, env);
  if (tryItWritten) writeTryItFiles(outDir, siteConfig, showcaseRemoved, pagesDir, registry);
  return { commit, showcaseRemoved, drafts, giftCardsRemoved, bookingRemoved, tryItWritten };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const { siteConfig } = await import(pathToFileURL(join(root, "site.config.ts")).href);
  const { fonts: brandFonts } = JSON.parse(readFileSync(join(root, "src/content/brand.json"), "utf8"));
  const result = finishBuild({ outDir: join(root, "out"), env: process.env, productionBranch: siteConfig.domain.productionBranch, siteConfig, brandFonts });
  console.log(`Build stamp: ${result.commit ?? "no commit known"}${result.showcaseRemoved ? "; /blocks removed (production build)" : ""}${result.giftCardsRemoved ? "; gift cards not shipped (payments off)" : ""}${result.bookingRemoved ? "; booking not shipped (calendar off)" : ""}${result.tryItWritten ? "; try-it mode files written" : ""}`);
  if (result.drafts) console.log("Drafts included (not a production build)");
}
