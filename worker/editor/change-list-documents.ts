// The change list's sections for collection items and the three settings files. Like change-list.ts, it is built from the
// real before and after values (never from the operations) and prints every value as quoted plain text. A new item is shown
// whole. A changed post body shows only the parts that differ, each cut around what changed, and says so when changed words are cut.
import { INLINE_MARKS, plainText } from "../../src/lib/marks.ts";
import type { AnyBlockDefinition, Field } from "../../src/blocks/schema.ts";
import { CONTRAST_PAIRS, type ColorToken } from "../../src/brand/contrast-pairs.ts";
import { CURATED_FONTS, FONT_ROLES, type FontRole } from "../../src/brand/fonts.ts";
import { SETTINGS_NAMES } from "../../src/settings/names.ts";
import { defaultRange, formatRange } from "../../src/catalog/price.ts";
import type { CatalogSettings, PricingTable } from "../../src/catalog/schema.ts";
import { validateCatalogSettings, validatePricing } from "../../src/catalog/validate.ts";
import { catalogWords } from "../../src/content/catalog.ts";
import { BUSINESS_LABELS } from "../../src/settings/business.ts";
import { SPECIAL_HOURS_MAX, formatSpecialHours, specialName, specialHoursShapeProblems, type SpecialHours } from "../../src/settings/special-hours.ts";
import { NOTICE_LABELS } from "../../src/settings/notice.ts";
import { VOICE_KEYS, VOICE_LABELS } from "../../src/settings/voice.ts";
import { collectionFor } from "../../src/collections/definitions.ts";
import type { CollectionDefinition } from "../../src/collections/schema.ts";
import { siteWarnings } from "../../src/collections/site-validate.ts";
import { DEFAULT_FORM_SETTINGS, type FormDefinition, type FormSettings } from "../../src/forms/schema.ts";
import { dataKindLabel, newDataKinds } from "../../src/forms/sensitive.ts";
import { parseForm } from "../../src/forms/validate.ts";
import { SYMBOLS } from "../payments/money.ts";
import type { PaymentCurrency } from "../../src/payments/config.ts";
import { bookingSection } from "./change-list-booking.ts";
import { type Ctx, type Entry, diffValue, formatSize, leaves, photoText, quote, render, text } from "./change-list.ts";
import { isObject } from "./json.ts";
import { deepEqual } from "./operations.ts";
import { impactLines, priceImpact, type ImpactItem } from "./price-impact.ts";

export interface DocumentChange {
  before: { items: ReadonlyMap<string, unknown>; settings: ReadonlyMap<string, unknown>; forms?: ReadonlyMap<string, unknown> };
  after: { items: ReadonlyMap<string, unknown>; settings: ReadonlyMap<string, unknown>; forms?: ReadonlyMap<string, unknown> };
  touchedItems: readonly string[];
  /** The forms this change adds or changes, by id. */
  touchedForms?: readonly string[];
  /** For each archived form, the pages whose form sections the change removes. */
  removedFromPages?: ReadonlyMap<string, readonly string[]>;
  formSettings?: FormSettings;
  touchedSettings: readonly string[];
  /** The pages this change adds or changes. */
  touchedPages: readonly string[];
  /** The pages as they would be after the change, to say when a list section would show nothing. */
  pages: ReadonlyMap<string, unknown>;
  /** Today's date, YYYY-MM-DD, in the site's time zone. */
  today: string;
  /** Things with a last day come off the site on their own (worker/timed.ts). Missing means at the next publish. */
  timedAuto?: boolean;
  /** The site's payments currency; amounts in the booking section use its symbol. Missing or null reads as "$". */
  currency?: PaymentCurrency | null;
}

/** A post longer than this ends its change list entry with the preview line. */
export const LONG_POST = 1500;
export const LONG_POST_LINE = "This post is long: offer the owner the preview link.";

/** The block types that show a kind's items, from each definition's `collection`; a kind with none live leaves these sections empty. */
function listBlocks(registry: readonly AnyBlockDefinition[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const definition of registry) {
    if (definition.collection !== undefined) out.set(definition.collection, [...(out.get(definition.collection) ?? []), definition.type]);
  }
  return out;
}

const status = (item: unknown): string => (isObject(item) && typeof item.status === "string" ? item.status : "");

// ---- items ----

type Part = Record<string, unknown>;
const parts = (body: unknown): Part[] => (Array.isArray(body) ? body.filter(isObject) : []);

function inlineText(value: unknown): string {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value.map((piece) => (isObject(piece) ? `[${String(piece.text)}](${String(piece.href)})` : String(piece))).join("");
}

function partTexts(part: Part): string[] {
  if (part.type === "list") return Array.isArray(part.items) ? part.items.map((item) => inlineText(item)) : [];
  if (part.type === "quote") return [String(part.text ?? ""), ...(typeof part.source === "string" ? [part.source] : [])];
  if (part.type === "photo") return typeof part.caption === "string" ? [part.caption] : [];
  return [inlineText(part.text)];
}

/** Characters of text in a post body, links as their visible text. */
export function bodyLength(body: unknown): number {
  return parts(body).reduce((sum, part) => sum + partTexts(part).reduce((n, t) => n + t.replace(/\]\([^)]*\)/g, "").replace(/\[/g, "").length, 0), 0);
}

function partLines(part: Part, n: number, ctx: Ctx): string[] {
  if (part.type === "heading") return [`Part ${n} (heading, level ${String(part.level)}): ${quote(inlineText(part.text))}`];
  if (part.type === "paragraph") return [`Part ${n} (paragraph): ${quote(inlineText(part.text))}`];
  if (part.type === "list") {
    const items = Array.isArray(part.items) ? part.items : [];
    return [`Part ${n} (${part.style === "number" ? "numbered" : "bulleted"} list):`, ...items.map((item, i) => `  ${part.style === "number" ? `${i + 1}.` : "-"} ${quote(inlineText(item))}`)];
  }
  if (part.type === "quote") return [`Part ${n} (quote): ${quote(part.text)}${typeof part.source === "string" ? `, said by ${quote(part.source)}` : ""}`];
  if (part.type === "photo") {
    const image = isObject(part.image) && typeof part.image.src === "string" && typeof part.image.alt === "string" ? photoText({ src: part.image.src, alt: part.image.alt, focus: part.image.focus }, ctx) : "Photo";
    return [`Part ${n} (photo): ${image}${typeof part.caption === "string" ? `, caption: ${quote(part.caption)}` : ""}`];
  }
  return [`Part ${n}: ${quote(part)}`];
}

const bodyLines = (body: unknown, ctx: Ctx): string[] => parts(body).flatMap((part, i) => partLines(part, i + 1, ctx));

/** A part of a changed body shows at most this many letters. */
const PART_MAX = 300;
/** The words kept before the first change in a part that is cut. */
const PART_LEAD = 60;
/** Ends the body's rows when some changed words are not in them. */
export const CUT_LINE = 'Some changed words are cut short here with "…": offer the owner the preview link.';

/** A part on one row: what it is, and its words (quoted when shown, unless they already hold their own quotes). */
function partRow(part: Part, ctx: Ctx): { kind: string; words: string; bare: boolean } {
  if (part.type === "heading") return { kind: `heading, level ${String(part.level)}`, words: inlineText(part.text), bare: true };
  if (part.type === "paragraph") return { kind: "paragraph", words: inlineText(part.text), bare: true };
  const [first, ...items] = partLines(part, 1, ctx);
  const head = /^Part 1 \(([^)]*)\): ?/.exec(first);
  return { kind: head?.[1] ?? "part", words: [first.slice(head?.[0].length ?? 0), ...items.map((item) => item.trim())].filter((line) => line !== "").join("; "), bare: false };
}

/** The longest run of pairs that match, in order, as [place in a, place in b]. */
function matches<T>(a: readonly T[], b: readonly T[], same: (x: T, y: T) => boolean): [number, number][] {
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) best[i][j] = same(a[i], b[j]) ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  const out: [number, number][] = [];
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (same(a[i], b[j])) out.push([i++, j++]);
    else if (best[i + 1][j] >= best[i][j + 1]) i += 1;
    else j += 1;
  }
  return out;
}

const lowHalf = (words: string, at: number): boolean => /[\udc00-\udfff]/.test(words.charAt(at));

/** Words cut to PART_MAX letters around the change that starts at `from` and ends at `to`; `hidden` when some of that change is cut off. */
function excerpt(words: string, from: number, to: number): { words: string; hidden: boolean } {
  if (words.length <= PART_MAX) return { words, hidden: false };
  let start = Math.max(0, Math.min(from - PART_LEAD, words.length - PART_MAX));
  let end = Math.min(words.length, start + PART_MAX);
  // Never half of an emoji.
  if (lowHalf(words, start)) start -= 1;
  if (lowHalf(words, end)) end -= 1;
  return { words: `${start > 0 ? "…" : ""}${words.slice(start, end)}${end < words.length ? "…" : ""}`, hidden: to > end };
}

/** Where one change of a body is, and its words cut around what changed. */
type BodyStep = { at: number; kind: string; words: string };
/** How the rows of a changed body read: in the chat's list, and in the owner's own. */
type BodyWords = { out: (step: BodyStep) => string; added: (step: BodyStep) => string; changed: (was: BodyStep, now: BodyStep) => string[]; none: string; cut: string; link: (text: string, href: string) => string; newLink: (at: number, text: string, href: string) => string };

const CHAT_WORDS: BodyWords = {
  out: ({ at, kind, words }) => `Takes out part ${at + 1} (${kind}): ${words}`,
  added: ({ at, kind, words }) => `Adds part ${at + 1} (${kind}): ${words}`,
  changed: (was, now) => [`Part ${was.at + 1} (${was.kind}), was: ${was.words}`, `Part ${now.at + 1} (${now.kind}), now: ${now.words}`],
  none: "No words change.",
  cut: CUT_LINE,
  link: (text, href) => `[${text}](${href})`,
  newLink: (at, text, href) => `New link in part ${at + 1}: ${quote(text)} goes to ${href}`,
};

const ownerKind = (kind: string): string => (/list/.test(kind) ? "list" : kind.split(/[ ,]/)[0]);
/** A part's words without the marks the file writes them with. */
const plainWords = (words: string): string => plainText(words.replace(/\[([^\]]*)\]\(([^)\s]*)\)/g, "$1 (goes to $2)"), INLINE_MARKS).replace(/(^|; )(?:-|\d+\.) "([^"]*)"/g, "$1$2");
const OWNER_BODY_WORDS: BodyWords = {
  out: ({ kind, words }) => `Took out a ${ownerKind(kind)}: ${plainWords(words)}`,
  added: ({ kind, words }) => `Added a ${ownerKind(kind)}: ${plainWords(words)}`,
  changed: (was, now) => (plainWords(was.words) === plainWords(now.words) ? [`Changed what is bold: ${plainWords(now.words)}`] : [`Was: ${plainWords(was.words)}`, `Now: ${plainWords(now.words)}`]),
  none: "No words change.",
  cut: "Open the post to read all of it.",
  link: (text, href) => `${text} (goes to ${href})`,
  newLink: (_at, text, href) => `New link: ${quote(plainWords(text))} goes to ${href}`,
};
/** The most lines Edit mode shows under one changed post. */
const OWNER_ROWS = 10;

/** Every link of a body, with the place of its part. */
const linksOf = (body: unknown): { at: number; text: string; href: string }[] =>
  parts(body).flatMap((part, at) => (part.type === "list" && Array.isArray(part.items) ? part.items : [part.text]).flatMap((value) => (Array.isArray(value) ? value.flatMap((piece) => (isObject(piece) ? [{ at, text: String(piece.text), href: String(piece.href) }] : [])) : [])));

/** The new and changed links that none of the rows shows whole, each on a row of its own: cut words never hide where a link goes. */
function linksUnseen(was: unknown, now: unknown, rows: readonly string[], say: BodyWords): string[] {
  const old = new Map<string, number>();
  for (const { text, href } of linksOf(was)) old.set(`${text}\n${href}`, (old.get(`${text}\n${href}`) ?? 0) + 1);
  const seen = rows.join("\n");
  return linksOf(now).flatMap(({ at, text, href }) => {
    const left = old.get(`${text}\n${href}`) ?? 0;
    old.set(`${text}\n${href}`, left - 1);
    const line = say.newLink(at, text, href);
    return left > 0 || seen.includes(say.link(text, href)) || seen.includes(line) ? [] : [line];
  });
}

/** What changed in a post's body as Edit mode's own list says it (build 12): only the parts that differ, in the owner's words. */
export function ownerBodyChanges(was: unknown, now: unknown, ctx: Ctx): string[] {
  const rows = bodyChanges(was, now, ctx, OWNER_BODY_WORDS);
  if (rows.length <= OWNER_ROWS) return rows;
  const shown = rows.filter((row) => row !== OWNER_BODY_WORDS.cut).slice(0, OWNER_ROWS - 1);
  return [...shown, ...linksUnseen(was, now, shown, OWNER_BODY_WORDS), OWNER_BODY_WORDS.cut];
}

/** Where each link of a new post goes, one row each. */
export const newPostLinks = (body: unknown): string[] => linksUnseen([], body, [], OWNER_BODY_WORDS);

/** What changed in a post's body, one row for each part taken out or added and two for each part changed, in order. */
export function bodyChanges(was: unknown, now: unknown, ctx: Ctx, say: BodyWords = CHAT_WORDS): string[] {
  const before = parts(was).map((part) => partRow(part, ctx));
  const after = parts(now).map((part) => partRow(part, ctx));
  type Row = (typeof before)[number];
  const out: string[] = [];
  let hidden = false;
  const show = (row: Row, from: number, to: number): string => {
    const cut = excerpt(row.words, from, to);
    hidden ||= cut.hidden;
    return row.bare ? quote(cut.words) : cut.words;
  };
  const takesOut = (at: number) => void out.push(say.out({ at, kind: before[at].kind, words: show(before[at], 0, before[at].words.length) }));
  const adds = (at: number) => void out.push(say.added({ at, kind: after[at].kind, words: show(after[at], 0, after[at].words.length) }));
  const changes = (i: number, j: number): void => {
    const [old, next] = [before[i], after[j]];
    const least = Math.min(old.words.length, next.words.length);
    let head = 0;
    while (head < least && old.words[head] === next.words[head]) head += 1;
    let tail = 0;
    while (tail < least - head && old.words[old.words.length - 1 - tail] === next.words[next.words.length - 1 - tail]) tail += 1;
    out.push(...say.changed({ at: i, kind: old.kind, words: show(old, head, old.words.length - tail) }, { at: j, kind: next.kind, words: show(next, head, next.words.length - tail) }));
  };
  let [i, j] = [0, 0];
  const same = (a: Row, b: Row): boolean => a.kind === b.kind && a.words === b.words;
  const family = (row: Row): string => row.kind.split(/[ ,]/)[0].replace(/^(numbered|bulleted)$/, "list");
  for (const [keptOld, keptNew] of [...matches(before, after, same), [before.length, after.length] as const]) {
    // Between two parts that stayed, parts of one kind are read as changed; the rest were taken out or added.
    const [fromOld, fromNew] = [i, j];
    const pairs = matches(before.slice(i, keptOld), after.slice(j, keptNew), (a, b) => family(a) === family(b));
    for (const [x, y] of [...pairs, [keptOld - fromOld, keptNew - fromNew] as const]) {
      while (i < fromOld + x) takesOut(i++);
      while (j < fromNew + y) adds(j++);
      if (i < keptOld && j < keptNew) changes(i++, j++);
    }
    [i, j] = [keptOld + 1, keptNew + 1];
  }
  if (out.length === 0) return [say.none];
  return hidden ? [...out, ...linksUnseen(was, now, out, say), say.cut] : out;
}

function fieldsWithoutBody(def: CollectionDefinition): Field {
  const rest = Object.fromEntries(Object.entries(def.fields as Record<string, Field>).filter(([name]) => name !== "body"));
  return { kind: "object", label: "", fields: rest };
}

function withoutStatusAndBody(item: unknown): Record<string, unknown> {
  if (!isObject(item)) return {};
  return Object.fromEntries(Object.entries(item).filter(([name]) => name !== "status" && name !== "body"));
}

function whereItAppears(kind: string, slug: string): string {
  if (kind === "catalog") return "in the catalog gallery and on its own page";
  return kind === "posts" ? `at /blog/${slug} and in the list on /blog` : `in the ${kind} sections of your pages`;
}

function statusChange(kind: string, slug: string, from: string, to: string): string {
  const where = whereItAppears(kind, slug);
  if (to === "live" && from === "archived") return `Status: restore. It comes back on the live site, ${where}.`;
  if (to === "live") return `Status: publish. It goes live ${where}.`;
  if (to === "draft" && from === "archived") return "Status: restore as a draft. It stays off the live site until you publish it.";
  if (to === "draft") return `Status: save as a draft. It leaves the live site (it was ${where}) and stays here as a draft.`;
  return `Status: archive. It leaves the site (it was ${where}). Nothing is deleted; it can be brought back.`;
}

const RANGE_WORDS = { about: catalogWords.about, to: catalogWords.to, onRequest: catalogWords.onRequest };
type ItemPrice = { low: number; high: number } | "ask";

/** The range an item's card shows (first choices, smallest party), as the owner reads it. */
function estimateText(item: Record<string, unknown>, pricing: PricingTable, slug: string): string {
  const options = Array.isArray(item.options) ? (item.options as string[]) : [];
  return formatRange(defaultRange({ price: item.price as ItemPrice, options, perPerson: item.perPerson === true }, pricing, slug), pricing.currency, RANGE_WORDS);
}

/** The pricing table or catalog settings when they pass their own check, else null (the section then shows without ranges). */
const pricingOf = (value: unknown): PricingTable | null => (isObject(value) && validatePricing(value).length === 0 ? (value as unknown as PricingTable) : null);
const catalogSettingsOf = (value: unknown): CatalogSettings | null => (isObject(value) && validateCatalogSettings(value).length === 0 ? (value as unknown as CatalogSettings) : null);

/** The pieces a pricing change can move: every catalog item that is not archived, as the price function reads it. */
function impactItems(items: ReadonlyMap<string, unknown>): ImpactItem[] {
  const out: ImpactItem[] = [];
  for (const [key, item] of items) {
    if (!key.startsWith("catalog/") || !isObject(item) || item.status === "archived") continue;
    const price = item.price;
    if (price !== "ask" && !(isObject(price) && typeof price.low === "number" && typeof price.high === "number")) continue;
    out.push({
      slug: key.slice("catalog/".length),
      name: typeof item.name === "string" ? item.name : key,
      order: typeof item.order === "number" ? item.order : 0,
      item: { price: price as ItemPrice, options: Array.isArray(item.options) ? (item.options as string[]) : [], perPerson: item.perPerson === true },
    });
  }
  return out;
}

function itemSection(key: string, old: unknown, now: unknown, ctx: Ctx, pricing: PricingTable | null): string | null {
  const at = key.indexOf("/");
  const kind = key.slice(0, at);
  const slug = key.slice(at + 1);
  const def = collectionFor(kind);
  if (!def || !isObject(now) || deepEqual(old, now)) return null;
  const label = typeof now[def.labelField] === "string" ? (now[def.labelField] as string) : slug;
  const objectDef = fieldsWithoutBody(def);
  const hasBody = "body" in def.fields;
  const lines: string[] = [];

  if (!isObject(old)) {
    const live = now.status === "live";
    lines.push(`New ${def.singular} ${quote(label)} (${key}).`);
    lines.push(
      live
        ? `  Status: publish. It goes live ${whereItAppears(kind, slug)}.`
        : "  Status: save as a draft. It is not on the live site until the owner says to publish it.",
    );
    lines.push(...leaves(withoutStatusAndBody(now), objectDef, [], [], ctx).map((line) => `  ${line}`));
    if (hasBody && "body" in now) {
      lines.push("  Post:", ...bodyLines(now.body, ctx).map((line) => `    ${line}`));
    }
  } else {
    lines.push(`${def.singular[0].toUpperCase()}${def.singular.slice(1)} ${quote(label)} (${key}):`);
    if (old.status !== now.status) lines.push(`  ${statusChange(kind, slug, status(old), status(now))}`);
    const entries: Entry[] = [];
    diffValue(withoutStatusAndBody(old), withoutStatusAndBody(now), objectDef, [], entries, ctx);
    lines.push(...render(entries));
    if (hasBody && !deepEqual(old.body, now.body)) {
      lines.push("  Post:", ...bodyChanges(old.body, now.body, ctx).map((line) => `    ${line}`));
    }
  }
  if (kind === "catalog" && pricing !== null && (!isObject(old) || !deepEqual(old.price, now.price))) {
    const range = estimateText(now, pricing, slug);
    lines.push(isObject(old) ? `  Estimate for the usual choices: ${estimateText(old, pricing, slug)} → ${range}` : `  Estimate for the usual choices: ${range}`);
  }
  const bodyChanged = !isObject(old) || !deepEqual(old.body, now.body);
  if (kind === "posts" && bodyChanged && bodyLength(now.body) > LONG_POST) lines.push(LONG_POST_LINE);
  return lines.join("\n");
}

/** One note per page whose list section would show nothing because the kind has no live item. */
function emptyListNotes(change: DocumentChange, registry: readonly AnyBlockDefinition[]): string[] {
  const notes: string[] = [];
  const touchedKinds = new Set(change.touchedItems.map((key) => key.slice(0, key.indexOf("/"))));
  for (const [kind, types] of listBlocks(registry)) {
    const live = [...change.after.items].some(([key, item]) => key.startsWith(`${kind}/`) && status(item) === "live");
    if (live) continue;
    for (const [path, page] of change.pages) {
      const blocks = isObject(page) && Array.isArray(page.blocks) ? page.blocks : [];
      const holds = blocks.some((block) => isObject(block) && typeof block.type === "string" && types.includes(block.type));
      if (holds && (touchedKinds.has(kind) || change.touchedPages.includes(path))) {
        notes.push(`Note: ${path} has a ${kind} section, and no ${collectionFor(kind)?.singular ?? "item"} is live. This section shows nothing until an item is live.`);
      }
    }
  }
  return notes;
}

// ---- forms ----

const FIELD_TYPE_NAMES: Record<string, string> = {
  "short-text": "short text",
  "long-text": "long text",
  email: "email",
  phone: "phone",
  dropdown: "dropdown",
  checkbox: "checkbox",
  consent: "consent box (unticked)",
};

type FormFieldData = Record<string, unknown>;
const fieldsOf = (form: unknown): FormFieldData[] => (isObject(form) && Array.isArray(form.fields) ? form.fields.filter(isObject) : []);

function fieldLine(field: FormFieldData, n: number, mark: string): string {
  const type = FIELD_TYPE_NAMES[String(field.type)] ?? String(field.type);
  // Email is always required and a missing "required" is the type's default, so only an explicit value is shown.
  const required = field.type === "email" || field.required === true ? "required" : field.required === false ? "optional" : "default for its type";
  const options = Array.isArray(field.options) ? `, options: ${field.options.map((option) => quote(option)).join(", ")}` : "";
  const size = typeof field.max === "number" ? `, up to ${field.max} characters` : "";
  const help = typeof field.help === "string" ? `, help: ${quote(field.help)}` : "";
  return `    ${n}. ${quote(field.label)}: ${type}, ${required}${options}${size}${help}${mark}`;
}

/** The full numbered field list, with lines marked [new], [changed] or [moved] against the old form; removed fields come last. */
function fieldList(old: unknown, now: unknown): string[] {
  const was = fieldsOf(old);
  const fields = fieldsOf(now);
  const lines = fields.map((field, i) => {
    const before = was.findIndex((candidate) => candidate.id === field.id);
    const mark = !isObject(old) ? "" : before < 0 ? "  [new]" : !deepEqual(was[before], field) ? "  [changed]" : before !== i ? "  [moved]" : "";
    return fieldLine(field, i + 1, mark);
  });
  if (isObject(old)) {
    for (const field of was) if (!fields.some((candidate) => candidate.id === field.id)) lines.push(`    Removed: ${quote(field.label)}`);
  }
  return ["  Fields:", ...lines];
}

function downloadText(download: unknown, ctx: Ctx): string {
  if (!isObject(download)) return "no file";
  const href = String(download.href);
  const upload = ctx.byValue.get(href);
  const from = upload ? `, from the upload ${quote(upload.name)} (PDF, ${formatSize(upload.bytes)})` : "";
  return `${quote(download.title)} at ${href}${from}`;
}

const GATE_NOTE =
  "  The file's link is emailed to each visitor after they send the form. It is a plain public link: anyone who has it can open it, and can share it. It collects an email address; it does not lock the file.";

function formStatusLine(status: string, was: string, id: string, pages: readonly string[]): string {
  if (status === "archived") {
    const where = pages.length > 0 ? `its form ${pages.length === 1 ? "section is" : "sections are"} removed from ${pages.join(", ")}` : "no page shows it";
    return `Status: archive. It leaves the site: ${where}. Nothing is deleted; it can be brought back, but its sections are not put back automatically.`;
  }
  if (was === "archived") return `Status: restore. It can be placed on a page again with a form section for "${id}". No page shows it until one does.`;
  return `Status: live. Nothing shows it until a page has a form section for "${id}".`;
}

function formSection(id: string, old: unknown, now: unknown, ctx: Ctx, removed: readonly string[]): string | null {
  if (!isObject(now) || deepEqual(old, now)) return null;
  const name = typeof now.name === "string" ? now.name : id;
  const lines: string[] = [];
  if (!isObject(old)) {
    lines.push(`New form ${quote(name)} (${id}).`, `  ${formStatusLine(String(now.status), "", id, [])}`);
    lines.push(`  Button: ${quote(now.button)}`, `  Thank-you: ${quote(now.thanks)}`);
    lines.push(`  File to send: ${downloadText(now.download, ctx)}`);
    if (isObject(now.download)) lines.push(GATE_NOTE);
  } else {
    lines.push(`Form ${quote(name)} (${id}):`);
    if (old.status !== now.status) lines.push(`  ${formStatusLine(String(now.status), String(old.status), id, removed)}`);
    for (const [key, label] of [["name", "Name"], ["button", "Button"], ["thanks", "Thank-you"]] as const) {
      if (old[key] !== now[key]) lines.push(`  ${label}, was: ${quote(old[key])}`, `  ${label}, now: ${quote(now[key])}`);
    }
    if (!deepEqual(old.download, now.download)) lines.push(`  File to send, was: ${downloadText(old.download, ctx)}`, `  File to send, now: ${downloadText(now.download, ctx)}`);
    if (isObject(now.download) && !deepEqual(old.download, now.download)) lines.push(GATE_NOTE);
  }
  if (!isObject(old) || old.status === now.status || now.status === "live") lines.push(...fieldList(old, now));
  return lines.join("\n");
}

function definitionsOf(forms: ReadonlyMap<string, unknown> | undefined, settings: FormSettings): FormDefinition[] {
  const out: FormDefinition[] = [];
  for (const [id, data] of forms ?? []) {
    const def = parseForm(data, settings, id);
    if (def !== null) out.push(def);
  }
  return out;
}

/** The warnings for the forms a change touches, and the privacy note when a live form now collects a kind of personal data no live form did. */
function formNotes(change: DocumentChange): string[] {
  const touched = change.touchedForms ?? [];
  if (touched.length === 0) return [];
  const settings = change.formSettings ?? DEFAULT_FORM_SETTINGS;
  const notes = siteWarnings({ forms: touched.map((id) => ({ id, data: change.after.forms?.get(id) })) }).map((warning) => `Warning: ${warning}`);
  const kinds = newDataKinds(definitionsOf(change.before.forms, settings), definitionsOf(change.after.forms, settings));
  if (kinds.length > 0) {
    notes.push(
      `Privacy: this change makes the site collect ${kinds.map(dataKindLabel).join(", ")}, which no form collected before. The privacy page should say so: offer the owner a change to it in this same proposal.`,
    );
  }
  return notes;
}

// ---- settings ----

const B = BUSINESS_LABELS;
const BUSINESS_FIELDS: Field = {
  kind: "object",
  label: "",
  fields: {
    name: text(B.name),
    phone: text(B.phone),
    email: text(B.email),
    address: { kind: "list", label: B.address, min: 0, max: 4, of: text(B.addressLine) },
    serviceArea: text(B.serviceArea),
    hours: {
      kind: "object",
      label: B.hours,
      fields: Object.fromEntries(
        ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((day) => [
          day,
          { kind: "object", label: `${day[0].toUpperCase()}${day.slice(1)}`, fields: { opens: text(B.opens), closes: text(B.closes) } } as Field,
        ]),
      ),
    },
    specialHours: { kind: "list", label: B.specialHours, min: 0, max: SPECIAL_HOURS_MAX, of: text(B.specialHours) },
    hoursNote: text(B.hoursNote),
    social: { kind: "list", label: B.social, min: 0, max: 8, of: { kind: "object", label: B.socialLink, fields: { network: text(B.network), url: text(B.url) } } },
    listings: { kind: "list", label: B.listings, min: 0, max: 6, of: text(B.listing) },
    staffedLocation: text(B.staffedLocation),
  },
};

const CATALOG_FIELDS: Field = {
  kind: "object",
  label: "",
  fields: {
    itemWord: { kind: "object", label: "Word for a piece", fields: { singular: text("Singular"), plural: text("Plural") } },
    filters: {
      kind: "list",
      label: "Filters",
      min: 0,
      max: 7,
      of: {
        kind: "object",
        label: "Filter",
        fields: {
          id: text("Id"),
          name: text("Name"),
          values: { kind: "list", label: "Values", min: 1, max: 24, of: { kind: "object", label: "Value", fields: { id: text("Id"), label: text("Label") } } },
        },
      },
    },
  },
};

const PRICING_FIELDS: Field = {
  kind: "object",
  label: "",
  fields: {
    currency: text("Currency"),
    rounding: text("Rounds to"),
    spread: text("Spread (percent)"),
    note: text("Note shown with every estimate"),
    groups: {
      kind: "list",
      label: "Option groups",
      min: 0,
      max: 6,
      of: {
        kind: "object",
        label: "Option group",
        fields: {
          id: text("Id"),
          name: text("Name"),
          choices: {
            kind: "list",
            label: "Choices",
            min: 2,
            max: 12,
            of: { kind: "object", label: "Choice", fields: { id: text("Id"), label: text("Label"), add: text("Adds"), multiply: text("Multiplies by") } },
          },
        },
      },
    },
    perPerson: { kind: "object", label: "Per-person fee", fields: { label: text("Label"), amount: text("Amount per person"), min: text("Fewest people"), max: text("Most people") } },
    exact: text("Exact prices"),
    amounts: text("Added amounts"),
  },
};

const GIFT_CARD_FIELDS: Field = {
  kind: "object",
  label: "",
  fields: {
    selling: text("Selling gift cards"),
    amounts: { kind: "list", label: "Amounts", min: 1, max: 8, of: { kind: "object", label: "Amount", fields: { amount: text("Amount"), label: text("Label") } } },
    custom: { kind: "object", label: "Other amount", fields: { min: text("Smallest"), max: text("Largest") } },
    redeemWording: text("How to redeem"),
    termsLine: text("Terms line"),
    validForMonths: text("Valid for (months)"),
  },
};

const giftCardsSection = (old: Record<string, unknown>, now: Record<string, unknown>, ctx: Ctx): string => {
  const entries: Entry[] = [];
  diffValue(old, now, GIFT_CARD_FIELDS, [], entries, ctx);
  const lines = ["Gift card settings:", ...render(entries)];
  if (old.selling !== true && now.selling === true) lines.push("  Gift cards go on sale on the live site when this is published.");
  if (old.selling === true && now.selling !== true) lines.push("  Gift cards stop being sold on the live site when this is published. Cards already bought still work.");
  return lines.join("\n");
};

const catalogSection = (old: Record<string, unknown>, now: Record<string, unknown>, ctx: Ctx): string => {
  const entries: Entry[] = [];
  diffValue(old, now, CATALOG_FIELDS, [], entries, ctx);
  return ["Catalog settings (filters and the word for a piece):", ...render(entries)].join("\n");
};

const pricingSection = (old: Record<string, unknown>, now: Record<string, unknown>, ctx: Ctx): string => {
  const entries: Entry[] = [];
  diffValue(old, now, PRICING_FIELDS, [], entries, ctx);
  return ["Pricing table:", ...render(entries)].join("\n");
};

/** The closing lines of any change to the pricing table: how many pieces change price, and the first changed range of each. */
function pricingImpactLines(change: DocumentChange): string[] {
  const before = pricingOf(change.before.settings.get("pricing"));
  const after = pricingOf(change.after.settings.get("pricing"));
  if (before === null || after === null) return [];
  const word = catalogSettingsOf(change.after.settings.get("catalog"))?.itemWord ?? { singular: "piece", plural: "pieces" };
  return impactLines(priceImpact(before, after, impactItems(change.after.items)), word);
}

const N = NOTICE_LABELS;
const NOTICE_FIELDS: Field = {
  kind: "object",
  label: "",
  fields: { text: text(N.text), link: { kind: "object", label: N.link, fields: { label: text(N.linkText), href: text(N.linkHref) } }, endsOn: text(N.endsOn) },
};

/** A null value as "nothing", so the diff prints it as an addition or a removal. */
const nothing = (value: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null));

const COLOR_NAMES: Record<ColorToken, string> = {
  silver: "Page background",
  silver2: "Footer background",
  white: "White",
  ink: "Text",
  ink2: "Secondary text",
  green: "Brand color",
  greenDeep: "Deep brand color",
  greenEdge: "Brand edge color",
  tint: "Brand tint",
  glow: "Brand glow",
  mint: "Brand mint",
  rust: "Accent color",
  line: "Lines",
};

function fontLabel(role: FontRole, id: unknown): string {
  return CURATED_FONTS[role].find((font) => font.id === id)?.label ?? String(id);
}

function logoText(logo: unknown, ctx: Ctx): string {
  if (!isObject(logo) || typeof logo.src !== "string" || typeof logo.alt !== "string") return "(the business name as text)";
  const size = typeof logo.width === "number" && typeof logo.height === "number" ? `, ${logo.width} x ${logo.height} pixels` : "";
  return `${photoText({ src: logo.src, alt: logo.alt }, ctx)}${size}`;
}

function brandSection(old: Record<string, unknown>, now: Record<string, unknown>, ctx: Ctx): string {
  const lines = ["Brand settings:"];
  const was = isObject(old.colors) ? old.colors : {};
  const colors = isObject(now.colors) ? now.colors : {};
  const changed = (Object.keys(COLOR_NAMES) as ColorToken[]).filter((token) => was[token] !== colors[token]);
  for (const token of changed) lines.push(`  ${COLOR_NAMES[token]} (${token}): ${String(was[token])} → ${String(colors[token])}`);
  if (changed.length > 0) lines.push(`  All ${CONTRAST_PAIRS.length} color pairs keep AA contrast.`);
  const wasFonts = isObject(old.fonts) ? old.fonts : {};
  const fonts = isObject(now.fonts) ? now.fonts : {};
  for (const role of FONT_ROLES) {
    if (wasFonts[role] !== fonts[role]) lines.push(`  ${role[0].toUpperCase()}${role.slice(1)} font: ${fontLabel(role, wasFonts[role])} → ${fontLabel(role, fonts[role])}`);
  }
  if (!deepEqual(old.logo, now.logo)) lines.push("  Logo:", `    was: ${logoText(old.logo, ctx)}`, `    now: ${logoText(now.logo, ctx)}`);
  lines.push("  This changes how every page looks. Before it can be published, run preview_change for this proposal and give the owner the preview link to look at.");
  return lines.join("\n");
}

function noticeSection(old: Record<string, unknown>, now: Record<string, unknown>, today: string, timedAuto: boolean, ctx: Ctx): string {
  const lines = ["Notice:"];
  const entries: Entry[] = [];
  diffValue(nothing(old), nothing(now), NOTICE_FIELDS, [], entries, ctx);
  lines.push(...render(entries));
  const text = typeof now.text === "string" ? now.text.trim() : "";
  const endsOn = typeof now.endsOn === "string" ? now.endsOn : null;
  if (text === "") lines.push("  The notice comes down: it no longer shows on any page.");
  else if (endsOn !== null && endsOn < today) lines.push("  This notice will not show: its end date has passed.");
  else if (endsOn !== null) lines.push(`  The notice shows above the header on every page. Shows through ${endsOn}; ${timedAuto ? "it comes down on its own after that day." : "it comes down at the first publish after that date."}`);
  else lines.push("  The notice shows above the header on every page.");
  return lines.join("\n");
}

const VOICE_CHANGE_FIELDS: Field = {
  kind: "object",
  label: "",
  fields: Object.fromEntries(VOICE_KEYS.map((key) => [key, text(VOICE_LABELS[key])])),
};

function voiceSection(old: Record<string, unknown>, now: Record<string, unknown>, ctx: Ctx): string {
  const entries: Entry[] = [];
  diffValue(nothing(old), nothing(now), VOICE_CHANGE_FIELDS, [], entries, ctx);
  return ["Voice:", ...render(entries), "  Suggestions will sound like this. The voice shows on no page."].join("\n");
}

/** The business details with each day off or different hours as one line, the way the site words it. */
function withHoursWords(value: Record<string, unknown>, today: string): Record<string, unknown> {
  const list = value.specialHours;
  if (!Array.isArray(list) || specialHoursShapeProblems(list).length > 0) return value;
  return {
    ...value,
    specialHours: (list as SpecialHours[]).map((entry) => {
      const { days, time } = formatSpecialHours(entry, today);
      return `${days}: ${time}${specialName(entry)}`;
    }),
  };
}

function businessSection(old: Record<string, unknown>, now: Record<string, unknown>, today: string, ctx: Ctx): string {
  const entries: Entry[] = [];
  diffValue(nothing(withHoursWords(old, today)), nothing(withHoursWords(now, today)), BUSINESS_FIELDS, [], entries, ctx);
  return ["Business details:", ...render(entries)].join("\n");
}

/** The change list's sections for the items and settings a change touches (items first, then business, brand, notice). */
export function documentSections(change: DocumentChange, ctx: Ctx, registry: readonly AnyBlockDefinition[]): string[] {
  const sections: string[] = [];
  const pricing = pricingOf(change.after.settings.get("pricing"));
  for (const key of change.touchedItems) {
    const section = itemSection(key, change.before.items.get(key), change.after.items.get(key), ctx, pricing);
    if (section !== null) sections.push(section);
  }
  for (const id of change.touchedForms ?? []) {
    const section = formSection(id, change.before.forms?.get(id), change.after.forms?.get(id), ctx, change.removedFromPages?.get(id) ?? []);
    if (section !== null) sections.push(section);
  }
  for (const name of SETTINGS_NAMES) {
    if (!change.touchedSettings.includes(name)) continue;
    const old = change.before.settings.get(name);
    const now = change.after.settings.get(name);
    if (!isObject(old) || !isObject(now)) continue;
    if (name === "business") sections.push(businessSection(old, now, change.today, ctx));
    else if (name === "brand") sections.push(brandSection(old, now, ctx));
    else if (name === "catalog") sections.push(catalogSection(old, now, ctx));
    else if (name === "pricing") sections.push(pricingSection(old, now, ctx));
    else if (name === "gift-cards") sections.push(giftCardsSection(old, now, ctx));
    else if (name === "booking") sections.push(bookingSection(old, now, change.currency ? SYMBOLS[change.currency] : "$"));
    else if (name === "voice") sections.push(voiceSection(old, now, ctx));
    else sections.push(noticeSection(old, now, change.today, change.timedAuto === true, ctx));
  }
  const notes = [...emptyListNotes(change, registry), ...formNotes(change)];
  if (notes.length > 0) sections.push(notes.join("\n"));
  if (change.touchedSettings.includes("pricing")) {
    const impact = pricingImpactLines(change);
    if (impact.length > 0) sections.push(impact.join("\n"));
  }
  return sections;
}
