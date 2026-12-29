// The content check: judges page files against the block registry and returns problems in plain words, each naming the
// file, the block number and the field. Pure (no file access): the caller passes the pages and a small view of the repo.
// Import-free apart from its siblings, so Node scripts and Next both load it.
import { wordProblems } from "../edit-mode/owner-words.ts";
import { BOOKING_FORM_ID } from "../booking/schema.ts";
import { TRY_IT_STEPS } from "../edit-mode/try-it-steps.ts";
import {
  CATALOG_BLOCK,
  ID_RE,
  MAX_ITEM_FILTER_VALUES,
  MAX_ITEM_OPTIONS,
  PRICE_MAX,
  QUOTE_FORM_ID,
} from "../catalog/schema.ts";
import type { CatalogSettings, PricingTable } from "../catalog/schema.ts";
import { BLOG_PATH } from "../lib/blog.ts";
import { markProblems, plainText } from "../lib/marks.ts";
import { COLLECTION_KINDS, SLUG_RE } from "../collections/schema.ts";
import { CONTACT_FORM_ID, SHOWCASE_FORM_ID } from "../forms/schema.ts";
import type { FormStatus } from "../forms/schema.ts";
import { audioProviders, parseAudioUrl, parseVideoUrl, videoProviders } from "./embeds.ts";
import {
  ACTION_STYLES,
  BODY_HEADING_LEVELS,
  BODY_LIST_ITEMS_MAX,
  BODY_LIST_STYLES,
  BOOKING_LINK,
  FILE_LINK_RE,
  GENERIC_ALT_WORDS,
  IMAGE_FOCUS,
  IMAGE_SHAPES,
  MAX_BLOCKS,
  MENU_PLACES,
  PAGE_PATH_RE,
  REQUIRED_LIVE,
  RESERVED_FIRST_SEGMENTS,
  RESERVED_PATHS,
  THANKS_PATH,
  VAGUE_LINK_TEXT,
  exampleFor,
  fileForPath,
  pathForFile,
  presetMarks,
  rowRoom,
  textPreset,
  unheld,
} from "./schema.ts";
import type { AnyBlockDefinition, BodyField, Field, Fields, TextField } from "./schema.ts";

export type Repo = { imageExists(src: string): boolean; fileExists(href: string): boolean };
/** Every page in the set, by path, with the anchors a link may point to. */
export type PageIndex = ReadonlyMap<string, { status: string; anchors: ReadonlySet<string> }>;
/** `pages: null` checks only the shape of internal links (used for registry examples, which point at no real page). */
export type Context = {
  repo: Repo;
  pages: PageIndex | null;
  /** The page or item being checked is not live: it is not built, so a link to a section a page no longer has waits until it is live. */
  notLive?: true;
  /** Image src to the owner's upload name: alt text equal to that name is refused. */
  uploadNames?: ReadonlyMap<string, string>;
  /** Form id to status: what a `form` field may name. Missing or null means the site has no forms. */
  forms?: ReadonlyMap<string, FormStatus> | null;
  /**
   * The catalog the site has, for the catalog field kinds. Missing means only the shape of those values is checked (registry
   * examples). `items` is the slugs of the live catalog items a `catalog-item` field may name.
   */
  catalog?: { settings: CatalogSettings | null; pricing: PricingTable | null; items?: ReadonlySet<string> };
};
export type PageFile = { file: string; data: unknown; error?: string };

export const PAGE_KEYS = ["path", "title", "description", "status", "menu", "blocks"];
const MENU_KEYS = ["label", "order", "places"];
const BLOCK_KEYS = ["type", "variant", "anchor", "hidden", "content"];
const ANCHOR_RE = /^[a-z][a-z0-9-]{0,39}$/;
const KEBAB_RE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const IMAGE_RE = /^\/images\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i;
export const MAX_HEADER_LINKS = 6;
export const TITLE_MAX = 70;
export const DESCRIPTION_MAX = 170;
export const MENU_LABEL_MAX = 24;
export { MAX_BLOCKS };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const quoted = (names: readonly string[]) => names.map((n) => `"${n}"`).join(", ");

/**
 * Why a text value is not plain text (only **bold** and [[placeholder]] are allowed), or null. A block's field, whose other marks
 * `markProblems` judges, passes `marks`: new lines are then left to that judgement too, and so is anything written like a link.
 */
export function textProblem(value: string, marks = false): string | null {
  const tag = /<[A-Za-z/!][^>]*>?/.exec(value);
  if (tag) return `contains an HTML tag (${tag[0].slice(0, 20)}); only **bold** and [[placeholder]] are allowed`;
  const entity = /&(?:[A-Za-z][A-Za-z0-9]*|#\d+|#[xX][0-9A-Fa-f]+);/.exec(value);
  if (entity) return `contains an HTML entity (${entity[0]}); write the character itself`;
  const link = marks ? null : /\[[^\]]*\]\([^)]*\)/.exec(value);
  if (link) return `contains a markdown link (${link[0].slice(0, 30)}); links belong in a link field, not in text`;
  if (/[\u0000-\u001f\u007f-\u009f]/.test(marks ? value.replace(/\n/g, "") : value)) return "contains a control character (a line break, tab or hidden character); keep each text to one plain line";
  return null;
}

const normalise = (text: string) =>
  text
    .replace(/&(?:#x?[0-9a-f]+|[a-z]+);/gi, " ")
    .replace(/[​-‏⁠­﻿]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const GENERIC_PHRASE = /^(?:images?|photos?|pictures?|photographs?|graphics?|icons?|logos?)(?: of)?$/;
const CAMERA_NAME = /^(?:img|dsc|dscn|dscf|pxl|image|photo|pic|picture|screenshot) ?\d[\d ]*$/;

/** Why a photo's description does not describe it, or null. Same rules as altTextProblem in scripts/image-alt.mjs. */
export function altProblem(text: string): string | null {
  const trimmed = text.trim();
  const words = normalise(text);
  if (trimmed === "" || (words === "" && /^[\s​-‏⁠­﻿]*$/.test(trimmed))) return "the alt text is empty";
  if (trimmed.includes("[[")) return "the alt text is still a [[placeholder]]";
  const core = words.replace(/^(?:a|an|the) /, "");
  if (GENERIC_ALT_WORDS.includes(words) || GENERIC_ALT_WORDS.includes(core) || GENERIC_PHRASE.test(core)) return `the alt text "${trimmed}" says nothing about the picture`;
  if (CAMERA_NAME.test(words)) return `the alt text "${trimmed}" looks like a camera file name, not a description`;
  if (!/\s/.test(trimmed) && /\.(jpe?g|png|webp)$/i.test(trimmed)) return `the alt text "${trimmed}" is a file name, not a description`;
  if (words.replace(/ /g, "").length < 3) return `the alt text "${trimmed}" is too short to describe a picture`;
  return null;
}

// Spaces, punctuation and arrows that link text may start or end with ("→ Read more", "Learn more »").
const LINK_TEXT_TRIM = new Set([..." \t\n.,;:!?…→←»«›‹><–—-"]);

/** Why link text is too vague to say where the link goes, or null. `what` names it for the message, such as "the button text". */
export function vagueLinkProblem(text: string, what: string): string | null {
  const chars = [...text.toLowerCase()];
  let start = 0;
  let end = chars.length;
  while (start < end && LINK_TEXT_TRIM.has(chars[start] as string)) start += 1;
  while (end > start && LINK_TEXT_TRIM.has(chars[end - 1] as string)) end -= 1;
  const plain = chars.slice(start, end).join("").replace(/\s+/g, " ");
  if (!VAGUE_LINK_TEXT.includes(plain)) return null;
  return `${what} "${text.trim()}" does not say where the link goes. Name the page or action, such as "See our services".`;
}

const LINK_HELP = "Use /page, /page#anchor, https://..., mailto:, tel:, @booking or a PDF like /files/price-sheet-k3x9q2mz.pdf.";

// `?try-it` or `?try-it=<step>` (src/edit-mode/try-it-steps.ts): nothing else after it.
const TRY_IT_SUFFIX = new RegExp(`\\?try-it(?:=(?:${TRY_IT_STEPS.join("|")}))?$`);

/** Why a link is not allowed, or null. */
export function linkProblem(href: string, ctx: Context): string | null {
  if (href === BOOKING_LINK) return null;
  const lower = href.trim().toLowerCase();
  if (href.length > 300) return "is longer than 300 characters";
  // Script and data schemes are named here so the message says why; anything else not listed below is refused too.
  const scheme = /^(javascript|vbscript|data):/.exec(lower)?.[1];
  if (scheme !== undefined) return `is a ${scheme}: link, which is never allowed`;
  if (lower.startsWith("http:")) return "is an http: link; use https:// so the visitor's connection is secure";
  if (lower.startsWith("//")) return "starts with //, which can point anywhere; write the full https:// address";
  if (/[\s\u0000-\u001f]/.test(href)) return "contains a space or hidden character";
  if (lower.startsWith("https://")) {
    try {
      const url = new URL(href);
      if (url.protocol !== "https:" || url.hostname === "") return "has no website name after https://";
      if (url.username !== "" || url.password !== "") return "has a user name or password in it, which is never allowed";
    } catch {
      return "is not a valid https:// address";
    }
    return null;
  }
  if (lower.startsWith("mailto:")) {
    return /^mailto:[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(href) ? null : "is not a mailto: link with one email address";
  }
  if (lower.startsWith("tel:")) {
    return /^tel:\+?\d[\d().-]*$/.test(href) && href.replace(/\D/g, "").length >= 3 ? null : "is not a tel: link with a phone number (digits only)";
  }
  if (href.startsWith("/files/")) {
    if (!FILE_LINK_RE.test(href)) return "is not a file link this site allows. A /files/ link must look like /files/price-sheet-k3x9q2mz.pdf (lowercase words, digits and hyphens, ending in .pdf)";
    return ctx.repo.fileExists(href) ? null : "is not a file in public/files/. Upload it first";
  }
  if (href.startsWith("/")) {
    // Try-it mode's way in (docs/superpowers/specs/2026-12-10-edit-mode-build-3-design.md, T3): `<page path>?try-it`, nothing after it.
    const tryIt = TRY_IT_SUFFIX.exec(href);
    const target = tryIt !== null && !href.includes("#") ? href.slice(0, tryIt.index) : href;
    const hash = target.indexOf("#");
    const path = hash === -1 ? target : target.slice(0, hash);
    const anchor = hash === -1 ? null : target.slice(hash + 1);
    if (!PAGE_PATH_RE.test(path) && path !== THANKS_PATH) return `is not a page address. ${LINK_HELP}`;
    if (anchor !== null && !ANCHOR_RE.test(anchor)) return `has a section name "${anchor}" that is not lowercase letters, numbers and hyphens`;
    if (ctx.pages === null) return null;
    if (path === THANKS_PATH) return anchor === null ? null : "points to a section of the thanks page, which has none";
    const page = ctx.pages.get(path);
    if (page === undefined) return `points to ${path}, which is not a page on this site`;
    if (page.status !== "live") return `points to ${path}, which is archived; link to a live page or restore it`;
    if (anchor !== null && !page.anchors.has(anchor) && ctx.notLive !== true) return `points to #${anchor} on ${path}, but that page has no section with that anchor`;
    return null;
  }
  return `is not a link this site allows. ${LINK_HELP}`;
}

const articleFor = (noun: string) => `a ${noun.toLowerCase()}`;
const isRequired = (field: Field) => field.required !== false;

const IMAGE_FIELDS: Fields = {
  src: { kind: "text", label: "Image file", max: 200, editInPlace: false },
  alt: { kind: "text", label: "Alt text", max: 200, editInPlace: false },
  focus: { kind: "choice", label: "Focus", options: IMAGE_FOCUS, required: false },
};

function actionFields(field: Field): Fields {
  return {
    label: { kind: "text", label: "Label", max: field.kind === "action" ? field.labelMax : 40, format: "none" },
    href: { kind: "link", label: "Link" },
    style: { kind: "choice", label: "Style", options: ACTION_STYLES, required: false },
  };
}

const childLabel = (parent: string, key: string) => (parent === "" ? `"${key}"` : `${parent}, "${key}"`);

/** Checks an object's keys against its fields, then each value. `noun` names what accepts the fields, for the message. */
function checkObject(value: unknown, fields: Fields, label: string, noun: string, where: string, ctx: Context, out: string[], listEntry = false): void {
  const prefix = label === "" ? where : `${where}: ${label}`;
  if (!isRecord(value)) {
    out.push(label === "" ? `${where}: the content must be an object.` : `${prefix} must be an object.`);
    return;
  }
  const names = Object.keys(fields);
  for (const key of Object.keys(value)) {
    if (listEntry && key === "hidden") {
      if (value[key] !== true) out.push(`${where}: ${childLabel(label, key)} must be true (to hide the entry) or left out.`);
    } else if (!Object.hasOwn(fields, key)) out.push(`${where}: ${childLabel(label, key)} is not a field ${noun}. It accepts: ${names.join(", ")}.`);
  }
  for (const name of names) {
    const field = fields[name] as Field;
    const present = value[name] !== undefined;
    if (!present) {
      if (isRequired(field)) out.push(`${where}: ${childLabel(label, name)} is required.`);
      continue;
    }
    checkField(field, value[name], childLabel(label, name), where, ctx, out, name);
  }
}

/** A text field's words: plain, within the marks its preset allows, and as long as a visitor reads them. `name` is the field's key. */
function checkText(field: TextField, name: string, value: string, label: string, where: string, ctx: Context, out: string[]): void {
  const say = (message: string): void => {
    out.push(`${where}: ${label} ${message}`);
  };
  // Text that is not words on the page takes no marks and is counted as written.
  const words = field.editInPlace !== false;
  const allowed = words ? presetMarks(textPreset(name, field)) : [];
  const read = plainText(value, allowed);
  const min = field.min ?? 1;
  if (read.trim().length < min) return say(min <= 1 ? "is empty; it needs some text." : `is too short; it needs at least ${min} characters.`);
  if (read.length > field.max) return say(`is ${read.length} characters; this block takes at most ${field.max}.`);
  const bad = textProblem(value, words);
  if (bad) return say(`${bad}.`);
  if (!words) return;
  const problems = markProblems(value, allowed, (href) => linkProblem(href, ctx));
  for (const problem of problems) out.push(`${where}: ${label}: ${problem}`);
  if (problems.length > 0) return;
  for (const [, linkWords] of value.matchAll(/\[((?:[^\[\]\n]|\[[^\[\]\n]*\])+)\]\(/g)) {
    const vague = vagueLinkProblem(plainText(linkWords as string), `the link text in ${label}`);
    if (vague) out.push(`${where}: ${vague}`);
  }
}

function checkField(field: Field, value: unknown, label: string, where: string, ctx: Context, out: string[], name = ""): void {
  const say = (message: string): void => {
    out.push(`${where}: ${label} ${message}`);
  };
  switch (field.kind) {
    case "text":
      if (typeof value !== "string") return say("must be text.");
      return checkText(field, name, value, label, where, ctx, out);
    case "link": {
      if (typeof value !== "string") return say("must be a link written as text.");
      const bad = linkProblem(value, ctx);
      if (bad) say(`"${value}" ${bad}.`);
      return;
    }
    case "action": {
      const before = out.length;
      checkObject(value, actionFields(field), label, "a button accepts", where, ctx, out);
      if (out.length === before && isRecord(value) && typeof value["label"] === "string") {
        const vague = vagueLinkProblem(value["label"], `the button text in ${label}`);
        if (vague) out.push(`${where}: ${vague}`);
      }
      return;
    }
    case "image": {
      const before = out.length;
      checkObject(value, IMAGE_FIELDS, label, "an image accepts", where, ctx, out);
      if (out.length > before || !isRecord(value)) return;
      const src = value["src"] as string;
      const alt = value["alt"] as string;
      if (!IMAGE_RE.test(src) || src.includes("..")) say(`"${src}" is not an image under /images/ (jpg, png or webp).`);
      else if (!ctx.repo.imageExists(src)) say(`"${src}" is not a file in public/images/. Add the picture first.`);
      const bad = altProblem(alt);
      if (bad) say(`${bad}. Write what the picture shows.`);
      else if (ctx.uploadNames?.get(src)?.trim().toLowerCase() === alt.trim().toLowerCase()) say("The description is the file's name; describe what the photo shows.");
      return;
    }
    case "video": {
      if (typeof value !== "string") return say("must be a video address written as text.");
      if (parseVideoUrl(value) === null) {
        say(`"${value.slice(0, 80)}" is not an address this site can play. Use ${videoProviders.map((p) => `${p.name} (like ${p.example})`).join(" or ")}.`);
      }
      return;
    }
    case "audio": {
      if (typeof value !== "string") return say("must be an episode address written as text.");
      if (parseAudioUrl(value) === null) {
        say(`"${value.slice(0, 80)}" is not an address this site can play. Use ${audioProviders.map((p) => `${p.name} (like ${p.example})`).join(" or ")}.`);
      }
      return;
    }
    case "form": {
      if (typeof value !== "string") return say("must be the id of a form, written as text.");
      if (value === CONTACT_FORM_ID) return say(`"${value}" is the contact form, which only the contact-form block shows; pick another form.`);
      if (value === QUOTE_FORM_ID) return say(`"${value}" is the quote form, which only the quote builder shows; pick another form.`);
      if (value === BOOKING_FORM_ID) return say(`"${value}" is the booking form, which only the booking section shows; pick another form.`);
      const status = ctx.forms?.get(value);
      if (status === undefined) say(`"${value}" is not a form on this site.`);
      else if (status !== "live") say(`"${value}" is archived; pick a live form or restore it.`);
      return;
    }
    case "date": {
      if (typeof value !== "string" || !DATE_RE.test(value)) return say("must be a date written YYYY-MM-DD, like 2026-03-27.");
      if (!isRealDate(value)) say(`"${value}" is not a real date.`);
      return;
    }
    case "datetime": {
      if (field.dayAlone === true && typeof value === "string" && DATE_RE.test(value)) return isRealDate(value) ? undefined : say(`"${value}" is not a real date.`);
      if (field.dayAlone === true && (typeof value !== "string" || !DATE_TIME_RE.test(value))) return say("must be a day written YYYY-MM-DD, or a day and a time written YYYY-MM-DDTHH:MM, like 2026-03-27T18:30.");
      if (typeof value !== "string" || !DATE_TIME_RE.test(value)) return say("must be a date and a time written YYYY-MM-DDTHH:MM, like 2026-03-27T18:30.");
      if (!isRealDate(value.slice(0, 10)) || Number(value.slice(11, 13)) > 23 || Number(value.slice(14, 16)) > 59) say(`"${value}" is not a real date and time.`);
      return;
    }
    case "number": {
      if (typeof value !== "number" || !Number.isInteger(value)) return say("must be a whole number.");
      if (value < field.min) say(`is ${value}; it needs to be at least ${field.min}.`);
      else if (value > field.max) say(`is ${value}; it takes at most ${field.max}.`);
      return;
    }
    case "body":
      checkBody(field, value, label, where, ctx, out);
      return;
    case "price": {
      if (value === "ask") return;
      if (!isRecord(value)) return say('must be { "low": n, "high": n } in whole currency units, or "ask".');
      for (const key of Object.keys(value)) if (key !== "low" && key !== "high") return say(`has "${key}", which is not part of a price. A price has "low" and "high".`);
      const { low, high } = value;
      const whole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= PRICE_MAX;
      if (!whole(low) || !whole(high)) return say(`needs a whole "low" and "high" from 0 to ${bigNumber(PRICE_MAX)}.`);
      if (low > high) say(`has a low of ${bigNumber(low)} above its high of ${bigNumber(high)}.`);
      return;
    }
    case "filter-values": {
      if (!isRecord(value)) return say("must be an object of filter ids, each with a list of value ids.");
      const settings = ctx.catalog?.settings ?? null;
      for (const [filterId, valueIds] of Object.entries(value)) {
        if (!ID_RE.test(filterId)) return say(`has "${filterId.slice(0, 40)}", which is not a filter id (lowercase words and digits joined by hyphens).`);
        const filter = settings?.filters.find((f) => f.id === filterId);
        if (settings !== null && filter === undefined) {
          say(`names the filter "${filterId}", which is not in src/content/catalog.json. Add it there first.`);
          continue;
        }
        if (!Array.isArray(valueIds) || valueIds.length < 1 || valueIds.length > MAX_ITEM_FILTER_VALUES) {
          say(`"${filterId}" needs a list of 1 to ${MAX_ITEM_FILTER_VALUES} value ids.`);
          continue;
        }
        const seen = new Set<unknown>();
        for (const valueId of valueIds) {
          if (typeof valueId !== "string" || !ID_RE.test(valueId)) say(`"${filterId}" has a value that is not a value id (lowercase words and digits joined by hyphens).`);
          else if (seen.has(valueId)) say(`"${filterId}" lists "${valueId}" twice.`);
          else if (filter !== undefined && !filter.values.some((v) => v.id === valueId)) {
            say(`"${filterId}" names the value "${valueId}", which is not in src/content/catalog.json. Add it there first; a value a piece uses cannot be removed.`);
          }
          seen.add(valueId);
        }
      }
      return;
    }
    case "option-groups": {
      if (!Array.isArray(value)) return say("must be a list of option group ids.");
      if (value.length > MAX_ITEM_OPTIONS) say(`has ${count(value.length, "option group", "option groups")}; a piece takes at most ${MAX_ITEM_OPTIONS}.`);
      const pricing = ctx.catalog?.pricing ?? null;
      const seen = new Set<unknown>();
      for (const groupId of value) {
        if (typeof groupId !== "string" || !ID_RE.test(groupId)) say("has an entry that is not an option group id (lowercase words and digits joined by hyphens).");
        else if (seen.has(groupId)) say(`lists "${groupId}" twice.`);
        else if (pricing !== null && !pricing.groups.some((g) => g.id === groupId)) say(`names the option group "${groupId}", which is not in src/content/pricing.json. Add it there first.`);
        seen.add(groupId);
      }
      return;
    }
    case "catalog-item": {
      if (typeof value !== "string" || !SLUG_RE.test(value)) return say("must be the slug of a catalog piece, written as text.");
      const items = ctx.catalog?.items;
      if (items !== undefined && !items.has(value)) say(`"${value}" is not a live piece in the catalog.`);
      return;
    }
    case "boolean":
      if (typeof value !== "boolean") say("must be true or false.");
      return;
    case "choice":
      if (typeof value !== "string" || !field.options.includes(value)) say(`must be one of: ${field.options.join(", ")}.`);
      return;
    case "list": {
      if (!Array.isArray(value)) return say("must be a list.");
      if (value.length > field.max) say(`has ${count(value.length, "entry", "entries")}; this block takes at most ${field.max}.`);
      else if (value.filter((entry) => !(isRecord(entry) && entry["hidden"] === true)).length < field.min) say(`has ${count(value.length, "entry", "entries")}; this block needs at least ${field.min}${value.some((entry) => isRecord(entry) && entry["hidden"] === true) ? " that are not hidden" : ""}.`);
      value.forEach((item, index) => {
        const entry = `${label} entry ${index + 1}`;
        if (field.of.kind === "object") checkObject(item, field.of.fields, entry, "this entry accepts", where, ctx, out, true);
        else checkField(field.of, item, entry, where, ctx, out, name);
      });
      if (field.of.kind === "object" && field.together !== undefined) {
        const items = value.filter(isRecord);
        for (const name of field.together) {
          const given = items.filter((item) => item[name] !== undefined).length;
          if (given === 0 || given === items.length) continue;
          const inner = field.of.fields[name];
          out.push(`${where}: ${label}: give every ${field.of.label.toLowerCase()} ${articleFor(inner?.label ?? name)}, or none.`);
        }
      }
      return;
    }
    case "object":
      checkObject(value, field.fields, label, "this group accepts", where, ctx, out);
      return;
  }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** True when a YYYY-MM-DD string is a day that exists (no February 30). */
function isRealDate(text: string): boolean {
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

const bigNumber = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

const LINK_FIELDS: Fields = {
  text: { kind: "text", label: "Link text", max: 200, editInPlace: false },
  href: { kind: "link", label: "Link" },
};
const PART_TYPES = ["heading", "paragraph", "list", "quote", "photo"] as const;
const PART_FIELDS: Record<"heading" | "quote" | "photo", Fields> = {
  heading: {
    type: { kind: "choice", label: "Type", options: ["heading"] },
    level: { kind: "number", label: "Level", min: BODY_HEADING_LEVELS[0], max: BODY_HEADING_LEVELS[1] },
    text: { kind: "text", label: "Heading", max: 120 },
  },
  quote: {
    type: { kind: "choice", label: "Type", options: ["quote"] },
    text: { kind: "text", label: "Quote", max: 600 },
    source: { kind: "text", label: "Source", max: 120, required: false },
  },
  photo: {
    type: { kind: "choice", label: "Type", options: ["photo"] },
    image: { kind: "image", label: "Photo", shape: "3:2" },
    caption: { kind: "text", label: "Caption", max: 200, required: false },
  },
};
const PARAGRAPH_MAX = 5000;
const LIST_ITEM_MAX = 500;

/** Checks text with links in it (a string, or a list of strings and link objects). */
function checkInline(value: unknown, label: string, max: number, where: string, ctx: Context, out: string[]): void {
  const say = (message: string): void => {
    out.push(`${where}: ${label} ${message}`);
  };
  if (typeof value !== "string" && !Array.isArray(value)) return say("must be text, or a list of text and links.");
  const pieces = typeof value === "string" ? [value] : value;
  if (pieces.length === 0) return say("is empty; it needs some text.");
  let length = 0;
  let visible = false;
  pieces.forEach((piece, index) => {
    const here = `${label} piece ${index + 1}`;
    if (typeof piece === "string") {
      if (piece === "") return out.push(`${where}: ${here} is empty.`);
      length += piece.length;
      visible ||= piece.trim() !== "";
      const bad = textProblem(piece);
      if (bad) out.push(`${where}: ${here} ${bad}.`);
      return;
    }
    const before = out.length;
    checkObject(piece, LINK_FIELDS, here, "a link accepts", where, ctx, out);
    if (out.length === before && isRecord(piece)) {
      length += (piece["text"] as string).length;
      visible = true;
      const vague = vagueLinkProblem(piece["text"] as string, `the link text in ${here}`);
      if (vague) out.push(`${where}: ${vague}`);
    }
  });
  if (!visible && pieces.every((p) => typeof p === "string")) say("is empty; it needs some text.");
  if (length > max) say(`is ${bigNumber(length)} characters; this part takes at most ${bigNumber(max)}.`);
}

/** The characters a body part adds to the body's total (defensive: a malformed part counts what it has). */
function partChars(part: Record<string, unknown>): number {
  const len = (v: unknown): number => (typeof v === "string" ? v.length : 0);
  const inline = (v: unknown): number =>
    typeof v === "string" ? v.length : Array.isArray(v) ? v.reduce<number>((sum, p) => sum + (isRecord(p) ? len(p["text"]) : len(p)), 0) : 0;
  const image = isRecord(part["image"]) ? len(part["image"]["alt"]) : 0;
  const items = Array.isArray(part["items"]) ? part["items"].reduce<number>((sum, item) => sum + inline(item), 0) : 0;
  return inline(part["text"]) + len(part["source"]) + len(part["caption"]) + image + items;
}

function checkBody(field: BodyField, value: unknown, label: string, where: string, ctx: Context, out: string[]): void {
  const say = (message: string): void => {
    out.push(`${where}: ${label} ${message}`);
  };
  if (!Array.isArray(value)) return say("must be a list of parts.");
  if (value.length === 0) return say("is empty; a body needs at least one part.");
  if (value.length > field.maxParts) say(`has ${count(value.length, "part", "parts")}; a body takes at most ${field.maxParts}.`);
  let chars = 0;
  value.forEach((part, index) => {
    const here = `${label} part ${index + 1}`;
    if (!isRecord(part)) return void out.push(`${where}: ${here} must be an object with a "type".`);
    chars += partChars(part);
    const type = part["type"];
    if (typeof type !== "string" || !(PART_TYPES as readonly string[]).includes(type)) {
      return void out.push(`${where}: ${here}: ${JSON.stringify(type)} is not a body part. Parts are: ${PART_TYPES.join(", ")}.`);
    }
    if (type === "heading" || type === "quote" || type === "photo") {
      checkObject(part, PART_FIELDS[type], here, "this part accepts", where, ctx, out);
      return;
    }
    const allowed = type === "paragraph" ? ["type", "text"] : ["type", "style", "items"];
    for (const key of Object.keys(part)) if (!allowed.includes(key)) out.push(`${where}: ${here}, "${key}" is not a field this part accepts. It accepts: ${allowed.join(", ")}.`);
    if (type === "paragraph") {
      if (part["text"] === undefined) out.push(`${where}: ${here}, "text" is required.`);
      else checkInline(part["text"], `${here}, "text"`, PARAGRAPH_MAX, where, ctx, out);
      return;
    }
    if (!(BODY_LIST_STYLES as readonly unknown[]).includes(part["style"])) out.push(`${where}: ${here}, "style" must be one of: ${BODY_LIST_STYLES.join(", ")}.`);
    const items = part["items"];
    if (!Array.isArray(items)) return void out.push(`${where}: ${here}, "items" must be a list.`);
    if (items.length < 1) out.push(`${where}: ${here}, "items" has 0 items; a list needs at least 1.`);
    else if (items.length > BODY_LIST_ITEMS_MAX) out.push(`${where}: ${here}, "items" has ${items.length} items; a list takes at most ${BODY_LIST_ITEMS_MAX}.`);
    items.forEach((item, i) => checkInline(item, `${here}, "items" item ${i + 1}`, LIST_ITEM_MAX, where, ctx, out));
  });
  if (chars > field.maxChars) say(`has ${bigNumber(chars)} characters in all; a body takes at most ${bigNumber(field.maxChars)}.`);
}

/** Checks the fields of one item (or any object) against a field schema. `where` names the place, such as the item's file. */
export function validateFields(fields: Fields, value: unknown, where: string, ctx: Context): string[] {
  const out: string[] = [];
  checkObject(value, fields, "", "this item accepts", where, ctx, out);
  return out;
}

/** Checks one block's content against its definition. `where` names the place, such as "services.json, block 3 (faq)". */
export function validateContent(def: AnyBlockDefinition, content: unknown, where: string, ctx: Context): string[] {
  const out: string[] = [];
  checkObject(withoutRefusedRow(def, content, where, out), withRowRoom(def, content), "", "this block accepts", where, ctx, out);
  return out;
}

/** The section's fields with the room its row of buttons has beside this content (`rowRoom`). */
function withRowRoom(def: AnyBlockDefinition, content: unknown): Fields {
  const row = def.buttons === "row" ? def.fields["buttons"] : undefined;
  return row?.kind === "list" ? { ...def.fields, buttons: { ...row, max: rowRoom(def.fields, content) } } : def.fields;
}

/** A `buttons` list on a section that takes none is refused in its own words, then left out so it is not refused twice. */
function withoutRefusedRow(def: AnyBlockDefinition, content: unknown, where: string, out: string[]): unknown {
  if (typeof def.buttons !== "object" || def.fields.buttons !== undefined || !isRecord(content) || !Object.hasOwn(content, "buttons")) return content;
  out.push(`${where}: "buttons": this section takes no buttons of its own. Take the list out.`);
  return Object.fromEntries(Object.entries(content).filter(([key]) => key !== "buttons"));
}

/** The registry's check of what a section says about a row of buttons. Only a library section must say something. */
function buttonsProblems(def: AnyBlockDefinition, name: string): string[] {
  const choice = def.buttons;
  if (choice === undefined) {
    return def.source === "library" ? [`${name}: say whether it takes a row of buttons: buttons: "row", or buttons: { none: "why not" }.`] : [];
  }
  if (choice === "row") {
    const field = def.fields.buttons;
    const isRow = field?.kind === "list" && field.of.kind === "object" && field.of.fields.action?.kind === "action";
    return isRow ? [] : [`${name}: it already has a field called "buttons", so it cannot take the row of buttons. Rename that field.`];
  }
  return (choice.none ?? "").trim().length < 20 ? [`${name}: buttons { none } needs a reason of at least 20 characters.`] : [];
}

/** Image fields (at any depth) that do not name one of the allowed shapes. */
function shapeProblems(fields: Fields, owner: string, path: string): string[] {
  const out: string[] = [];
  for (const [key, field] of Object.entries(fields)) {
    const here = path === "" ? key : `${path}.${key}`;
    const inner = field.kind === "list" ? field.of : field;
    if (inner.kind === "image" && !(IMAGE_SHAPES as readonly unknown[]).includes((inner as { shape?: unknown }).shape)) {
      out.push(`${owner}: the image field "${here}" needs a shape: ${IMAGE_SHAPES.slice(0, -1).join(", ")} or ${IMAGE_SHAPES[IMAGE_SHAPES.length - 1]}.`);
    }
    if (inner.kind === "object") out.push(...shapeProblems(inner.fields, owner, here));
  }
  return out;
}

/** Fields (at any depth) that ask for a phone copy and cannot have one: only an image field of a section gets one (`phoneCopy` in schema.ts). */
export function phoneCopyProblems(fields: Fields, owner: string, inSection = true, path = ""): string[] {
  const out: string[] = [];
  const check = (field: Field, here: string): void => {
    const asked = (field as { phoneCopy?: unknown }).phoneCopy;
    if (asked !== undefined) {
      if (!inSection) out.push(`${owner}: the field "${here}" asks for a phone copy (phoneCopy), but only a picture in a section gets one. Take it out.`);
      else if (field.kind !== "image") out.push(`${owner}: the field "${here}" asks for a phone copy (phoneCopy), but it is not an image. Put it on an image field.`);
      else if (asked !== true) out.push(`${owner}: phoneCopy on the image field "${here}" must be true, or be left out.`);
    }
    if (field.kind === "list") check(field.of, here);
    if (field.kind === "object") out.push(...phoneCopyProblems(field.fields, owner, inSection, here));
  };
  for (const [key, field] of Object.entries(fields)) check(field, path === "" ? key : `${path}.${key}`);
  return out;
}

/** Problems in the registry itself: duplicate types, bad names, missing reasons, examples that break their own schema. */
export function validateRegistry(registry: readonly AnyBlockDefinition[], repo: Repo = { imageExists: () => true, fileExists: () => true }): string[] {
  const out: string[] = [];
  const seen = new Map<string, AnyBlockDefinition>();
  for (const def of registry) {
    const name = `block "${def.type}"`;
    const first = seen.get(def.type);
    if (first) {
      out.push(
        first.source !== def.source
          ? `${name}: a site block may not reuse the name of a library block; pick another type name.`
          : `${name} is defined twice; every block type needs its own name.`,
      );
      continue;
    }
    seen.set(def.type, def);
    if (!KEBAB_RE.test(def.type)) out.push(`${name}: the type must be lowercase words joined by hyphens (like closing-cta).`);
    if (def.title.trim() === "") out.push(`${name}: the title is empty.`);
    if (def.description.trim() === "") out.push(`${name}: the description is empty; say in plain words what the block is for.`);
    if (def.variants.length === 0) out.push(`${name}: it has no variants; it needs at least one (the first is the default).`);
    const names = new Set<string>();
    for (const variant of def.variants) {
      if (variant.name.trim() === "") out.push(`${name}: a variant has no name.`);
      else if (names.has(variant.name)) out.push(`${name}: the variant "${variant.name}" is listed twice.`);
      names.add(variant.name);
      for (const [list, held] of Object.entries(variant.holds ?? {})) {
        const field = def.fields[list];
        const says = `${name}: the variant "${variant.name}" says how many "${list}" it holds`;
        if (field?.kind !== "list") out.push(`${says}, but the block has no list of that name.`);
        else {
          const min = held.min ?? field.min;
          const max = held.max ?? field.max;
          if (!Number.isInteger(min) || !Number.isInteger(max) || min > max || min < field.min || max > field.max) out.push(`${says}, but it needs whole numbers inside the list's own ${field.min} to ${field.max}.`);
        }
      }
      for (const short of unheld(def, variant.name, exampleFor(def, variant.name))) out.push(`${name}: the example has ${count(short.shown, "entry", "entries")} in "${short.list}", and the variant "${variant.name}" needs at least ${short.min}.`);
    }
    if (def.fixedAnchor !== undefined && !ANCHOR_RE.test(def.fixedAnchor)) out.push(`${name}: the fixed anchor "${def.fixedAnchor}" must be lowercase letters, numbers and hyphens.`);
    if (def.motion.entrance === "none" && (def.motion.reason ?? "").trim().length < 20) out.push(`${name}: motion "none" needs a reason of at least 20 characters.`);
    const signature = def.motion.signature;
    if (signature !== undefined && (signature.keyframes.trim() === "" || signature.reason.trim() === "")) {
      out.push(`${name}: a signature animation needs the name of its keyframes and a reason.`);
    }
    if (def.notInPicker !== undefined && (typeof def.notInPicker !== "string" || def.notInPicker.trim() === "")) {
      out.push(`${name}: notInPicker needs a plain reason (like "It needs a form made first.") or must be left out.`);
    }
    if (def.endsOn !== undefined && def.fields[def.endsOn]?.kind !== "date") out.push(`${name}: endsOn "${def.endsOn}" must be the name of one of its date fields.`);
    const onlyOn = def.placement.onlyOn;
    if (onlyOn !== undefined && !PAGE_PATH_RE.test(onlyOn)) out.push(`${name}: placement onlyOn "${onlyOn}" must be a page path like /blog.`);
    if (def.collection !== undefined && !(COLLECTION_KINDS as readonly string[]).includes(def.collection)) {
      out.push(`${name}: the collection "${def.collection}" is not one of ${COLLECTION_KINDS.join(", ")}.`);
    }
    out.push(...buttonsProblems(def, name));
    out.push(...shapeProblems(def.fields, name, ""), ...phoneCopyProblems(def.fields, name), ...wordProblems(def.fields, name));
    const problems = validateContent(def, def.example, `${name}, example`, { repo, pages: null, forms: new Map<string, FormStatus>([[SHOWCASE_FORM_ID, "live"]]) });
    out.push(...problems.map((line) => `${line} (the example must pass its own schema)`));
  }
  return out;
}

type Readable = { file: string; data: Record<string, unknown>; path: string };

/** The spots a visitor can be sent to: a hidden section is not on the page, so a link to it leads nowhere. */
function anchorsOf(page: Record<string, unknown>, defs: Map<string, AnyBlockDefinition>): Set<string> {
  const anchors = new Set<string>();
  if (!Array.isArray(page["blocks"])) return anchors;
  for (const block of page["blocks"]) {
    if (!isRecord(block) || block["hidden"] === true) continue;
    if (typeof block["anchor"] === "string") anchors.add(block["anchor"]);
    const def = typeof block["type"] === "string" ? defs.get(block["type"]) : undefined;
    if (def?.fixedAnchor !== undefined) anchors.add(def.fixedAnchor);
  }
  return anchors;
}

/** Every readable page by path, with its status and anchors: what an internal link is judged against. */
export function buildPageIndex(files: readonly PageFile[], registry: readonly AnyBlockDefinition[]): Map<string, { status: string; anchors: ReadonlySet<string> }> {
  const defs = new Map<string, AnyBlockDefinition>();
  for (const def of registry) if (!defs.has(def.type)) defs.set(def.type, def);
  const index = new Map<string, { status: string; anchors: ReadonlySet<string> }>();
  for (const { data, error } of files) {
    if (error !== undefined || !isRecord(data) || typeof data["path"] !== "string" || data["path"] === "" || index.has(data["path"])) continue;
    index.set(data["path"], { status: String(data["status"]), anchors: anchorsOf(data, defs) });
  }
  return index;
}

function checkString(data: Record<string, unknown>, key: string, min: number, max: number, file: string, out: string[]): void {
  const value = data[key];
  if (value === undefined) return;
  if (typeof value !== "string") {
    out.push(`${file}: "${key}" must be text.`);
    return;
  }
  if (value.trim().length < min) out.push(`${file}: "${key}" is empty.`);
  else if (value.length > max) out.push(`${file}: "${key}" is ${value.length} characters; a page takes at most ${max}.`);
  else {
    const bad = textProblem(value);
    if (bad) out.push(`${file}: "${key}" ${bad}.`);
  }
}

export type SeoEntry = { file: string; title: unknown; description: unknown };

/** Compared as they are published: without marks (metadata.ts). */
export const seoKey = (text: string) => plainText(text).trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Titles and descriptions that repeat one from `earlier` or from an earlier entry in `entries`. The problem lands on the
 * later file, so search engines can tell each page apart.
 */
export function duplicateSeoProblems(earlier: readonly SeoEntry[], entries: readonly SeoEntry[]): string[] {
  const out: string[] = [];
  const seen = { title: new Map<string, string>(), description: new Map<string, string>() };
  const remember = (entry: SeoEntry): void => {
    for (const key of ["title", "description"] as const) {
      const text = entry[key];
      if (typeof text === "string" && seoKey(text) !== "" && !seen[key].has(seoKey(text))) seen[key].set(seoKey(text), entry.file);
    }
  };
  earlier.forEach(remember);
  for (const entry of entries) {
    for (const key of ["title", "description"] as const) {
      const text = entry[key];
      if (typeof text !== "string" || seoKey(text) === "") continue;
      const other = seen[key].get(seoKey(text));
      if (other !== undefined) {
        out.push(`${entry.file}: the ${key} "${text.trim()}" is the same as ${other}'s; every page needs its own ${key} so search engines can tell the pages apart.`);
      }
    }
    remember(entry);
  }
  return out;
}

/** The live pages' SEO text, for the duplicate check. Archived pages are not built, so they do not count. */
export function liveSeoEntries(files: readonly PageFile[]): SeoEntry[] {
  return files.flatMap(({ file, data, error }) => (error === undefined && isRecord(data) && data["status"] === "live" ? [{ file, title: data["title"], description: data["description"] }] : []));
}

function checkMenu(menu: unknown, file: string, out: string[]): void {
  if (!isRecord(menu)) {
    out.push(`${file}: "menu" must be an object with ${quoted(MENU_KEYS)}.`);
    return;
  }
  for (const key of Object.keys(menu)) if (!MENU_KEYS.includes(key)) out.push(`${file}: menu "${key}" is not a menu field. A menu has: ${MENU_KEYS.join(", ")}.`);
  for (const key of MENU_KEYS) if (menu[key] === undefined) out.push(`${file}: menu "${key}" is missing.`);
  const label = menu["label"];
  if (label !== undefined) {
    if (typeof label !== "string") out.push(`${file}: menu "label" must be text.`);
    else if (label.trim().length < 1 || label.length > MENU_LABEL_MAX) out.push(`${file}: menu "label" is ${label.length} characters; it takes 1 to ${MENU_LABEL_MAX}.`);
    else {
      const bad = textProblem(label);
      if (bad) out.push(`${file}: menu "label" ${bad}.`);
      const vague = vagueLinkProblem(label, 'the menu label');
      if (vague) out.push(`${file}: ${vague}`);
    }
  }
  if (menu["order"] !== undefined && !Number.isInteger(menu["order"])) out.push(`${file}: menu "order" must be a whole number.`);
  const places = menu["places"];
  if (places !== undefined) {
    if (!Array.isArray(places) || places.length === 0) out.push(`${file}: menu "places" must list at least one of ${MENU_PLACES.join(", ")}.`);
    else {
      for (const place of places) if (!(MENU_PLACES as readonly unknown[]).includes(place)) out.push(`${file}: menu place ${JSON.stringify(place)} is not one of ${MENU_PLACES.join(", ")}.`);
      if (new Set(places).size !== places.length) out.push(`${file}: menu "places" lists a place twice.`);
    }
  }
}

function checkBlocks(file: string, path: string, blocks: unknown, defs: Map<string, AnyBlockDefinition>, ctx: Context, out: string[]): void {
  if (!Array.isArray(blocks)) {
    out.push(`${file}: "blocks" must be a list.`);
    return;
  }
  if (blocks.length < 1) out.push(`${file}: "blocks" has 0 blocks; a page needs at least 1.`);
  if (blocks.length > MAX_BLOCKS) out.push(`${file}: "blocks" has ${blocks.length} blocks; a page takes at most ${MAX_BLOCKS}.`);
  const firstTypes = [...defs.values()].filter((d) => d.placement.position === "first").map((d) => d.type);
  const ids = new Map<string, number>();
  const known: { index: number; def: AnyBlockDefinition }[] = [];

  blocks.forEach((block, index) => {
    const n = index + 1;
    if (!isRecord(block)) {
      out.push(`${file}, block ${n}: must be an object with "type" and "content".`);
      return;
    }
    const type = block["type"];
    const def = typeof type === "string" ? defs.get(type) : undefined;
    const where = `${file}, block ${n}${typeof type === "string" ? ` (${type})` : ""}`;
    for (const key of Object.keys(block)) if (!BLOCK_KEYS.includes(key)) out.push(`${where}: "${key}" is not a block field. A block has: ${BLOCK_KEYS.join(", ")}.`);
    if (typeof type !== "string") {
      out.push(`${where}: "type" is missing or not text.`);
      return;
    }
    if (def === undefined) {
      out.push(`${where}: unknown block type "${type}". Known types: ${[...defs.keys()].join(", ")}.`);
      return;
    }
    known.push({ index, def });
    if (block["content"] === undefined) out.push(`${where}: "content" is missing.`);
    else out.push(...validateContent(def, block["content"], where, ctx));

    if (block["hidden"] !== undefined && block["hidden"] !== true) out.push(`${where}: "hidden" must be true (to hide the section) or left out.`);
    const variant = block["variant"];
    if (variant !== undefined && (typeof variant !== "string" || !def.variants.some((v) => v.name === variant))) {
      out.push(`${where}: variant ${JSON.stringify(variant)} does not exist; this block has: ${def.variants.map((v) => v.name).join(", ")}.`);
    } else {
      for (const wrong of unheld(def, variant, block["content"])) {
        const design = `the design "${variant ?? def.variants[0]?.name}"`;
        out.push(wrong.all > wrong.max ? `${where}: "${wrong.list}" has ${count(wrong.all, "entry", "entries")}; ${design} takes at most ${wrong.max}.` : `${where}: "${wrong.list}" has ${count(wrong.shown, "entry", "entries")}; ${design} needs at least ${wrong.min}.`);
      }
    }
    const anchor = block["anchor"];
    if (def.fixedAnchor !== undefined) {
      if (anchor !== undefined) out.push(`${where}: this block has a fixed anchor ("${def.fixedAnchor}"); remove "anchor".`);
      const owner = ids.get(def.fixedAnchor);
      if (owner !== undefined) out.push(`${where}: the fixed anchor "${def.fixedAnchor}" is already used by block ${owner}.`);
      else ids.set(def.fixedAnchor, n);
    } else if (anchor !== undefined) {
      if (typeof anchor !== "string" || !ANCHOR_RE.test(anchor)) {
        out.push(`${where}: "anchor" must be lowercase letters, numbers and hyphens, starting with a letter, up to 40 characters.`);
      } else if (ids.has(anchor)) out.push(`${where}: the anchor "${anchor}" is already used by block ${ids.get(anchor)} on this page.`);
      else ids.set(anchor, n);
    }
  });

  const total = blocks.length;
  const perType = new Map<string, number>();
  const focal: { index: number; type: string }[] = [];
  for (const { index, def } of known) {
    const n = index + 1;
    const where = `${file}, block ${n} (${def.type})`;
    const { position, maxPerPage, onlyOn } = def.placement;
    if (onlyOn !== undefined && path !== onlyOn) out.push(`${where}: "${def.type}" can only be used on the page ${onlyOn}; this page is ${path === "" ? "missing its path" : path}.`);
    if (index === 0 && position !== "first") out.push(`${where}: a page must open with ${firstTypes.length === 1 ? `a "${firstTypes[0]}" block` : `one of: ${firstTypes.join(", ")}`}; this page opens with "${def.type}".`);
    if (index > 0 && position === "first") out.push(`${where}: "${def.type}" opens a page, so it can only be block 1; it is block ${n}.`);
    if (position === "last" && index !== total - 1) out.push(`${where}: "${def.type}" closes a page, so it must be the last block; it is block ${n} of ${total}.`);
    const seenOfType = (perType.get(def.type) ?? 0) + 1;
    perType.set(def.type, seenOfType);
    if (seenOfType === maxPerPage + 1) out.push(`${where}: a page takes at most ${count(maxPerPage, "block", "blocks")} of type "${def.type}".`);
    if (def.motion.signature !== undefined) focal.push({ index, type: def.type });
  }
  if (focal.length > 1) {
    const second = focal[1] as { index: number; type: string };
    out.push(`${file}, block ${second.index + 1} (${second.type}): a page may have only one focal animation, and block ${(focal[0] as { index: number }).index + 1} already has it.`);
  }
}

/**
 * Why a two-level path is refused: its first segment already owns the addresses under it. null when the path is fine. An
 * archived page is not built, so it never meets the catalog's pieces and is judged against the catalog only once it is live
 * again (page files are never deleted, so it must not fail the check while it waits).
 */
function firstSegmentProblem(path: string, catalogPaths: ReadonlySet<string>, live: boolean): string | null {
  const [first, second] = path.slice(1).split("/");
  if (second === undefined || first === undefined) return null;
  const owner = `/${first}`;
  if (RESERVED_FIRST_SEGMENTS.includes(first)) return `starts with ${owner}, which the site reserves; choose another first word`;
  if (owner === BLOG_PATH) return `starts with ${owner}, where the posts live; put the page elsewhere`;
  if (live && catalogPaths.has(owner)) return `starts with ${owner}, the catalog page, whose pieces live under it; put the page elsewhere`;
  return null;
}

/**
 * Judges a whole set of page files. Unreadable files are reported by name. Problems come back as plain sentences, in file
 * order; an empty list means the content is good.
 */
export function validatePages(
  files: readonly PageFile[],
  registry: readonly AnyBlockDefinition[],
  repo: Repo,
  extra: { links?: readonly { where: string; href: string }[]; uploadNames?: ReadonlyMap<string, string>; forms?: ReadonlyMap<string, FormStatus>; catalog?: Context["catalog"] } = {},
): string[] {
  const out: string[] = [];
  const defs = new Map<string, AnyBlockDefinition>();
  for (const def of registry) if (!defs.has(def.type)) defs.set(def.type, def);

  const readable: Readable[] = [];
  const failedPaths = new Set<string>();
  for (const { file, data, error } of files) {
    if (error !== undefined) {
      out.push(`${file}: ${error}`);
      failedPaths.add(pathForFile(file));
    } else if (!isRecord(data)) out.push(`${file}: a page file must hold one object with ${quoted(PAGE_KEYS)}.`);
    else readable.push({ file, data, path: typeof data["path"] === "string" ? data["path"] : "" });
  }

  const index = new Map<string, { status: string; anchors: ReadonlySet<string> }>();
  for (const page of readable) {
    if (page.path !== "" && !index.has(page.path)) {
      index.set(page.path, { status: String(page.data["status"]), anchors: anchorsOf(page.data, defs) });
    }
  }
  const ctx: Context = {
    repo,
    pages: index,
    ...(extra.uploadNames !== undefined ? { uploadNames: extra.uploadNames } : {}),
    ...(extra.forms !== undefined ? { forms: extra.forms } : {}),
    ...(extra.catalog !== undefined ? { catalog: extra.catalog } : {}),
  };

  const catalogPaths = new Set(readable.filter((page) => page.data["status"] === "live" && Array.isArray(page.data["blocks"]) && page.data["blocks"].some((block) => isRecord(block) && block["type"] === CATALOG_BLOCK)).map((page) => page.path));
  const fileByPath = new Map<string, string>();
  let headerLinks = 0;
  for (const { file, data, path } of readable) {
    for (const key of Object.keys(data)) if (!PAGE_KEYS.includes(key)) out.push(`${file}: "${key}" is not a page field. A page has: ${PAGE_KEYS.join(", ")}.`);
    for (const key of PAGE_KEYS) if (key !== "menu" && data[key] === undefined) out.push(`${file}: "${key}" is missing.`);

    if (data["path"] !== undefined) {
      if (typeof data["path"] !== "string") out.push(`${file}: "path" must be text.`);
      else if (RESERVED_PATHS.includes(path)) out.push(`${file}: the path "${path}" is reserved by the site; choose another.`);
      else if (!PAGE_PATH_RE.test(path)) out.push(`${file}: the path "${path}" must be /, one lowercase word like /about, or two like /services/residential (letters, numbers and hyphens; never deeper).`);
      else if (firstSegmentProblem(path, catalogPaths, data["status"] === "live") !== null) out.push(`${file}: the path "${path}" ${firstSegmentProblem(path, catalogPaths, data["status"] === "live")}.`);
      else {
        if (pathForFile(file) !== path) out.push(`${file}: the file name must match the path. The path "${path}" belongs in ${fileForPath(path)}.`);
        const other = fileByPath.get(path);
        if (other !== undefined) out.push(`${file}: the path "${path}" is already used by ${other}; every page needs its own path.`);
        else fileByPath.set(path, file);
      }
    }
    checkString(data, "title", 1, TITLE_MAX, file, out);
    checkString(data, "description", 1, DESCRIPTION_MAX, file, out);
    const status = data["status"];
    if (status !== undefined && status !== "live" && status !== "archived") out.push(`${file}: "status" must be "live" or "archived".`);
    if (data["menu"] !== undefined) {
      checkMenu(data["menu"], file, out);
      const menu = data["menu"];
      if (status === "live" && isRecord(menu) && Array.isArray(menu["places"]) && menu["places"].includes("header")) headerLinks += 1;
    }
    if (data["blocks"] !== undefined) checkBlocks(file, path, data["blocks"], defs, status === "archived" ? { ...ctx, notLive: true } : ctx, out);
  }

  out.push(...duplicateSeoProblems([], liveSeoEntries(files)));

  for (const { where, href } of extra.links ?? []) {
    if (failedPaths.has(href.split("#")[0] as string)) continue;
    const problem = linkProblem(href, ctx);
    if (problem !== null) out.push(`${where}: "${href}" ${problem}.`);
  }
  if (headerLinks > MAX_HEADER_LINKS) out.push(`The header menu lists ${headerLinks} pages; at most ${MAX_HEADER_LINKS} fit. Remove some from the header or archive them.`);
  for (const path of REQUIRED_LIVE) {
    if (failedPaths.has(path)) continue;
    const page = index.get(path);
    if (page === undefined) out.push(`The page ${path} is missing; add ${fileForPath(path)}. The site needs it.`);
    else if (page.status !== "live") out.push(`The page ${path} must be live (${fileForPath(path)} has status "${page.status}"); the site needs it.`);
  }
  return out;
}
