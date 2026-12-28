// Gathers the facts the handoff guide states, from this site's own files, so the guide is true for this site
// (docs/superpowers/specs/2026-12-13-owner-home-guide-and-note-design.md, B2). Node only; src/handoff/guide.ts draws it.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { resolveFacts, speakerFor } from "../../src/handoff/facts.ts";
import { plainText } from "../../src/lib/marks.ts";

const PLACEHOLDER = /\[\[[^\]]*\]\]/;
const readJson = (file, fallback = null) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);
const clean = (value) => (typeof value === "string" ? value.trim() : "");
const MIME = { ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg" };

/** The page's name for an owner: its menu name, else the SEO title without its " | Business name" ending. */
export function pageName(file) {
  const title = clean(file.title).split(/\s+[|\u2013\u2014]\s+/)[0] ?? "";
  return clean(file.menu?.label) || title.trim() || file.path;
}

/** The first heading-like words on the home page: the hero's `title`, else the first block's `title`. */
export function homeHeadline(home) {
  const blocks = Array.isArray(home?.blocks) ? home.blocks : [];
  for (const block of blocks) {
    const title = plainText(clean(block?.content?.title)).trim();
    if (title !== "") return title;
  }
  return "";
}

/** The business in the site's own person: "our", "my", or "the" when the site does not speak as we or I. */
export const theBusiness = (speaker) => (speaker === "we" ? "our" : speaker === "I" ? "my" : "the");

/**
 * The example asks, written from this site's own words and only for what this site has.
 * `features` names what exists AND is used: { booking, catalog, events, team, posts, videos, episodes } each null or the
 * name of the live page that shows it. The three main asks and the photo ask are generic; the rest appear only with their feature.
 */
export function asksFor({ headline, pages, features = {}, uploads = false, speaker = "neutral" }) {
  const the = theBusiness(speaker);
  const quote = headline !== "" ? headline : null;
  const small = quote
    ? { say: `Make ${the} home page headline shorter. It says: ${quote}`, what: "Changes one headline. It is the smallest kind of ask." }
    : { say: `Make the headline on ${the} home page shorter.`, what: "Changes one headline. It is the smallest kind of ask." };
  const other = pages.find((page) => page.path !== "/" && page.path !== "/privacy") ?? pages.find((page) => page.path !== "/");
  const medium = {
    say: other ? `Make ${the} ${other.name} page friendlier.` : `Make ${the} About page friendlier.`,
    what: "Rewrites the words across one whole page. The ask box shows what it will do, then waits for you to press Build.",
  };
  const big = {
    say: `Add a new page about how ${speaker === "we" ? "we work" : speaker === "I" ? "I work" : "the business works"}, with a short intro and a button to ${the} contact page.`,
    what: "Adds a page, its sections and its menu entry in one go. The ask box shows the whole list first.",
  };
  const more = [];
  if (uploads) more.push({ say: `Swap the photo at the top of ${the} home page for the one I just uploaded.`, what: "Changes one photo. Add the new photo first, from Files." });
  if (features.booking) more.push({ say: `Make the words on ${the} ${features.booking} page shorter.`, what: "Changes the words around the booking times. The times themselves come from your calendar." });
  if (features.catalog) more.push({ say: `Make the descriptions on ${the} ${features.catalog} page shorter.`, what: "Changes words on one page." });
  if (features.events) more.push({ say: `Add a new event to ${the} ${features.events} page.`, what: "Adds one event. The ask box asks you for its date and details." });
  if (features.team) more.push({ say: `Add a new team member to ${the} ${features.team} page.`, what: "Adds one person. The ask box asks you for their name and role." });
  if (features.posts) more.push({ say: `Add a new post to ${the} ${features.posts} page.`, what: "Saves a draft post. It is not public until you publish." });
  if (features.videos) more.push({ say: `Change the title of the first video on ${the} ${features.videos} page.`, what: "Changes one title." });
  if (features.episodes) more.push({ say: `Change the summary of the newest episode on ${the} ${features.episodes} page.`, what: "Changes one summary." });
  return { small, medium, big, more };
}

/** Which features this site has and uses: the name of the first live page that shows each, else null. */
export function featuresFor({ pageFiles, itemCounts, siteConfig }) {
  const shownOn = (type) => {
    for (const file of pageFiles) if ((file.blocks ?? []).some((block) => block?.type === type)) return pageName(file);
    return null;
  };
  const live = (kind) => (itemCounts[kind] ?? 0) > 0;
  const has = (value) => value !== null && value !== undefined;
  return {
    booking: has(siteConfig.booking) ? shownOn("booking") : null,
    catalog: live("catalog") ? shownOn("catalog") : null,
    events: live("events") ? shownOn("event-list") : null,
    team: live("team") ? shownOn("team") : null,
    posts: live("posts") ? shownOn("post-index") ?? shownOn("latest-posts") : null,
    videos: live("videos") ? shownOn("video-list") ?? shownOn("video-grid") : null,
    episodes: live("episodes") ? shownOn("episode-list") : null,
  };
}

/** Live item files per collection kind. */
export function liveItemCounts(contentDir) {
  const counts = {};
  const dir = join(contentDir, "collections");
  if (!existsSync(dir)) return counts;
  for (const kind of readdirSync(dir)) {
    const folder = join(dir, kind);
    let n = 0;
    try {
      for (const name of readdirSync(folder)) if (name.endsWith(".json") && readJson(join(folder, name))?.status === "live") n += 1;
    } catch {
      continue;
    }
    counts[kind] = n;
  }
  return counts;
}

/**
 * @param {object} options
 * @param {string} options.root  the repo folder
 * @param {object} options.siteConfig  the site's config (site.config.ts)
 * @param {string[]} [options.shots]  the screenshot names that exist (without .jpg)
 * @param {"site" | "portable"} [options.target]  "portable" inlines the logo as a data URI
 */
export function gatherGuideData({ root, siteConfig, shots = [], target = "site" }) {
  const content = join(root, "src/content");
  const pagesDir = join(content, "pages");
  const files = existsSync(pagesDir) ? readdirSync(pagesDir).filter((name) => name.endsWith(".json")).sort() : [];
  const pageFiles = files
    .map((name) => readJson(join(pagesDir, name)))
    .filter((file) => file && file.status === "live" && typeof file.path === "string");
  const pages = pageFiles
    .map((file) => ({ path: file.path, name: pageName(file), title: clean(file.title) }))
    .sort((a, b) => (a.path === "/" ? -1 : b.path === "/" ? 1 : a.path.localeCompare(b.path)));
  const home = readJson(join(pagesDir, "home.json"));
  const headline = homeHeadline(home);

  const business = readJson(join(content, "business.json"), {});
  const brand = readJson(join(content, "brand.json"), {});
  const handoff = readJson(join(content, "handoff.json"), {});
  const fixedBrand = siteConfig.fixedBrand === true;
  const fixedMenu = siteConfig.fixedMenu === true;
  const name = clean(business.name) || clean(siteConfig.business?.name);
  const url = clean(siteConfig.domain?.url).replace(/\/+$/, "");
  const editor = siteConfig.editor ?? {};
  const edit = editor.editMode ?? {};

  // The other forms: a live form file that a `form` block on a live page shows. The contact form is always there.
  const used = new Set();
  for (const name of files) {
    const file = readJson(join(pagesDir, name));
    if (file?.status !== "live") continue;
    for (const block of file.blocks ?? []) if (block?.type === "form" && typeof block.content?.form === "string") used.add(block.content.form);
  }
  const forms = [];
  for (const id of ["contact", ...[...used].sort()]) {
    const form = readJson(join(content, "forms", `${id}.json`));
    if (form && form.status !== "archived") forms.push({ id, name: clean(form.name) || id });
  }

  // Colors: a fixed brand site keeps them in site.config.ts (theme.colors); the rest in brand.json.
  const colors = fixedBrand && siteConfig.theme?.colors ? siteConfig.theme.colors : brand.colors ?? {};
  const pick = (...keys) => keys.map((key) => colors[key]).find((value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value));
  const palette = {
    ink: pick("ink", "night") ?? "#1c1917",
    accent: pick("green", "dusk", "accent", "brand") ?? "#1e4fa3",
    tint: pick("tint", "mist", "silver") ?? "#f5f5f4",
    line: pick("line", "rule", "silver2") ?? "#d6d3d1",
  };

  // The logo: a fixed brand's file (siteConfig.brand.logo) or brand.json's. null means the name is shown as text.
  const logoSrc = clean(typeof siteConfig.brand?.logo === "string" ? siteConfig.brand.logo : siteConfig.brand?.logo?.src) || clean(brand.logo?.src);
  let logo = null;
  if (logoSrc.startsWith("/")) {
    const path = join(root, "public", logoSrc);
    const alt = clean(brand.logo?.alt) || `${name} logo`;
    if (existsSync(path)) {
      if (target === "portable") logo = { src: `data:${MIME[extname(path).toLowerCase()] ?? "image/png"};base64,${readFileSync(path).toString("base64")}`, alt };
      else logo = { src: logoSrc, alt };
    }
  }

  const aiOn = editor.enabled === true && edit.enabled === true && edit.ai?.enabled === true;
  const facts = resolveFacts(handoff);
  const siteMissing = [];
  if (name === "" || PLACEHOLDER.test(name)) siteMissing.push("The business name");
  if (url === "" || /^https?:\/\/(www\.)?example\.com$/.test(url) || PLACEHOLDER.test(url)) siteMissing.push("The site's address (domain.url)");
  if (headline === "" || PLACEHOLDER.test(headline)) siteMissing.push("The home page headline");
  const speaker = speakerFor(readJson(join(content, "voice.json"), {})?.speaks);
  const features = featuresFor({ pageFiles, itemCounts: liveItemCounts(content), siteConfig });
  const uploadsOn = editor.enabled === true && editor.uploads?.enabled === true;
  const bookingOn = siteConfig.booking !== null && siteConfig.booking !== undefined;
  const paymentsOn = siteConfig.payments !== null && siteConfig.payments !== undefined;

  return {
    name,
    url,
    host: url.replace(/^https?:\/\//, ""),
    pages,
    headline,
    forms,
    contactPath: clean(siteConfig.contact?.pagePath) || "/contact",
    on: {
      editor: editor.enabled === true,
      editMode: editor.enabled === true && edit.enabled === true,
      askBox: aiOn,
      uploads: editor.enabled === true && editor.uploads?.enabled === true,
      booking: bookingOn && features.booking !== null,
      payments: paymentsOn,
      signInLink: editor.enabled === true && editor.signInLink === true,
    },
    limits: { fixedBrand, fixedMenu },
    credits: facts.credits,
    speaker,
    asks: asksFor({ headline, pages, features, uploads: uploadsOn, speaker }),
    brand: { palette, logo },
    facts,
    missing: [...siteMissing, ...facts.missing],
    shots: shots.filter((shot) => /^[a-z0-9-]+$/.test(shot)),
  };
}

export const SHOT_NAMES = ["text", "photo", "button", "section", "switch-page", "style", "business", "files", "undo", "publish"];

/** The screenshot names present in a folder (only names of the form [a-z0-9-]+.jpg). */
export function shotsIn(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => /^[a-z0-9-]+\.jpg$/.test(name)).map((name) => name.slice(0, -4)).sort();
}

export async function loadSiteConfig(root) {
  const { siteConfig } = await import(pathToFileURL(join(root, "site.config.ts")).href);
  return siteConfig;
}
