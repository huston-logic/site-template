// Gathers the facts the handoff guide states, from this site's own files, so the guide is true for this site
// (docs/superpowers/specs/2026-12-13-owner-home-guide-and-note-design.md, B2). Node only; src/handoff/guide.ts draws it.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { resolveFacts } from "../../src/handoff/facts.ts";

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
    const title = clean(block?.content?.title);
    if (title !== "") return title;
  }
  return "";
}

/** One small, one medium and one big ask, written from this site's own words and what it has off. */
export function asksFor({ headline, pages, booking, payments, aiOn }) {
  const quote = headline !== "" ? headline : null;
  const small = quote
    ? { say: `Make the home page headline shorter. It says: ${quote}`, what: "Changes one headline. It is the smallest kind of ask." }
    : { say: "Make the headline on the home page shorter.", what: "Changes one headline. It is the smallest kind of ask." };
  const other = pages.find((page) => page.path !== "/" && page.path !== "/privacy") ?? pages.find((page) => page.path !== "/");
  const medium = {
    say: other ? `Make the ${other.name} page friendlier.` : "Make the About page friendlier.",
    what: "Rewrites the words across one whole page. The ask box shows what it will do, then waits for you to press Build.",
  };
  let bigSay = "Add a blog with my first post.";
  let bigWhy = "A new feature changes how the site works. The ask box can write it up as a request, and Huston Logic builds it.";
  if (booking === null) bigSay = "Add online booking, so people can pick a time.";
  else if (payments === null) bigSay = "Sell gift cards on the site.";
  return { small, medium, big: { say: bigSay, what: bigWhy, aiOn } };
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
  const pages = files
    .map((name) => readJson(join(pagesDir, name)))
    .filter((file) => file && file.status === "live" && typeof file.path === "string")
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
      booking: bookingOn,
      payments: paymentsOn,
      signInLink: editor.enabled === true && editor.signInLink === true,
    },
    limits: { fixedBrand, fixedMenu },
    credits: facts.credits,
    asks: asksFor({ headline, pages, booking: bookingOn ? siteConfig.booking : null, payments: paymentsOn ? siteConfig.payments : null, aiOn }),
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
