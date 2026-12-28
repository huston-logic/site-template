import type { UploadStore } from "../uploads/store.ts";
import { pageValueFor, uploadRepoPath } from "../uploads/paths.ts";
import type { UploadKind, UploadRecord } from "../uploads/types.ts";
import type { AnyBlockDefinition, Field } from "../../src/blocks/schema.ts";
import { cardPathFor } from "../../src/catalog/schema.ts";
import { isObject } from "./json.ts";

/**
 * Turns the `upload:<id>` references an AI app writes into real repo paths. Photos go only in an image's `src`, PDFs only
 * in a link: a button's `href`, or the address of a link inside words. Nothing here reads file bytes: the proposal keeps references, and the bytes are read from the inbox
 * when a preview or a publish commits them.
 */

const REF = /^upload:([a-z0-9]{8})$/;
/** A PDF a link inside words goes to: `[our prices](upload:<id>)`. */
const REF_IN_WORDS = /\]\(upload:([a-z0-9]{8})\)/g;
const DAY_MS = 86_400_000;
/** An upload must outlive the proposal (3 days), so a waiting proposal never loses its file to expiry. */
const MIN_DAYS_LEFT = 3;

export interface ProposalUpload {
  id: string;
  kind: UploadKind;
  /** The path in the repo, for example public/images/uploads/<id>.webp. */
  path: string;
  name: string;
  sha256: string;
  bytes: number;
  width?: number;
  height?: number;
  /** True when a catalog photo uses this upload: the commit also adds its card file (public/images/uploads/<id>-card.webp). */
  card?: boolean;
  /** True when a section shows this upload in a field that asks for a phone copy: the commit also adds public/images/uploads/<id>-small.webp, when the inbox has one. */
  small?: boolean;
}

/** Where an upload's card goes in the repo: the photo's path with "-card" before the extension. */
export const cardRepoPath = (upload: { path: string }): string => cardPathFor(upload.path);

export const MISSING_CARD = "This photo was uploaded before catalog photos had cards; upload it again.";

/**
 * Marks the uploads that catalog items use as photos (photos[n].src) so their cards travel with them. Returns the uploads
 * with `card` set where a touched catalog item uses them, and the page values of those cards (/images/uploads/<id>-card.webp).
 */
export function markCardUploads(items: ReadonlyMap<string, unknown>, touchedItems: readonly string[], uploads: readonly ProposalUpload[]): { uploads: ProposalUpload[]; cards: Set<string> } {
  const used = new Set<string>();
  for (const key of touchedItems) {
    if (!key.startsWith("catalog/")) continue;
    const item = items.get(key);
    const photos = isObject(item) && Array.isArray(item.photos) ? item.photos : [];
    for (const photo of photos) if (isObject(photo) && typeof photo.src === "string") used.add(photo.src);
  }
  const marked = uploads.map((upload) => (upload.kind === "photo" && used.has(pageValueFor(upload.path)) ? { ...upload, card: true } : upload));
  return { uploads: marked, cards: new Set(marked.filter((upload) => upload.card === true).map((upload) => pageValueFor(cardRepoPath(upload)))) };
}

/** Where an upload's phone copy goes in the repo: the photo's path with "-small" before the extension. */
export const smallRepoPath = (upload: { path: string }): string => upload.path.replace(/\.webp$/, "-small.webp");

/** Whether a photo in this field, or in one inside it, gets a phone copy. */
export const asksForPhoneCopy = (field: Field): boolean =>
  field.kind === "image" ? field.phoneCopy === true : field.kind === "list" ? asksForPhoneCopy(field.of) : field.kind === "object" && Object.values(field.fields).some(asksForPhoneCopy);

/** Whether any section of the site asks for phone copies (`phoneCopy` in src/blocks/schema.ts). Most sites have none, and nothing more is read or counted there. */
export const asksForPhoneCopies = (registry: readonly AnyBlockDefinition[]): boolean => registry.some((def) => Object.values(def.fields).some(asksForPhoneCopy));

/** The `src` of every photo in this value that stands in a field asking for a phone copy. */
export function phonePhotosIn(field: Field, value: unknown, found: Set<string> = new Set()): Set<string> {
  if (field.kind === "image") {
    if (field.phoneCopy === true && isObject(value) && typeof value.src === "string") found.add(value.src);
  } else if (field.kind === "list") {
    if (Array.isArray(value)) for (const item of value) phonePhotosIn(field.of, item, found);
  } else if (field.kind === "object" && isObject(value)) {
    for (const [name, inner] of Object.entries(field.fields)) phonePhotosIn(inner, value[name], found);
  }
  return found;
}

/** The same for whole pages: every section of the touched ones, whichever way its photo got there. */
export function phonePhotosOn(pages: ReadonlyMap<string, unknown>, touched: readonly string[], registry: readonly AnyBlockDefinition[]): Set<string> {
  const found = new Set<string>();
  for (const path of touched) {
    const page = pages.get(path);
    for (const block of isObject(page) && Array.isArray(page.blocks) ? page.blocks : []) {
      const def = isObject(block) ? registry.find((entry) => entry.type === block.type) : undefined;
      if (def && isObject(block)) phonePhotosIn({ kind: "object", label: def.title, fields: def.fields }, block.content, found);
    }
  }
  return found;
}

/** Marks the uploads that now stand in a field asking for a phone copy on a touched page, so the copy travels with them. */
export function markSmallUploads(pages: ReadonlyMap<string, unknown>, touched: readonly string[], registry: readonly AnyBlockDefinition[], uploads: readonly ProposalUpload[]): ProposalUpload[] {
  const used = phonePhotosOn(pages, touched, registry);
  return uploads.map((upload) => (upload.kind === "photo" && used.has(pageValueFor(upload.path)) ? { ...upload, small: true } : upload));
}

const ON_SITE = /^\/images\/uploads\/[a-z0-9]{8}\.webp$/;

/**
 * The uploaded photos already on the site that stand in a field asking for a phone copy on a touched page, and have none beside them:
 * their ids. However such a photo got there (a chat change can name its address), a publish adds the copy while the inbox still has it.
 */
export function photosWithoutCopies(pages: ReadonlyMap<string, unknown>, touched: readonly string[], registry: readonly AnyBlockDefinition[], images: ReadonlySet<string>, uploads: readonly ProposalUpload[]): string[] {
  const travelling = new Set(uploads.map((upload) => pageValueFor(upload.path)));
  return [...phonePhotosOn(pages, touched, registry)].filter((src) => ON_SITE.test(src) && !travelling.has(src) && !images.has(smallRepoPath({ path: src }))).map((src) => src.slice(-13, -5));
}

export type ResolvedUploads =
  | { ok: true; after: Map<string, unknown>; uploads: ProposalUpload[]; names: Map<string, string> }
  | { ok: false; problems: string[] };

export const hasUploadRef = (value: unknown): boolean => {
  if (typeof value === "string") return REF.test(value) || value.search(REF_IN_WORDS) >= 0;
  if (Array.isArray(value)) return value.some(hasUploadRef);
  return isObject(value) && Object.values(value).some(hasUploadRef);
};

/** How a document key reads in a refusal: pages are "/path", items "item:posts/slug", settings "settings:brand". */
const labelOf = (key: string): string =>
  key.startsWith("item:") ? `Item ${key.slice(5)}` : key.startsWith("settings:") ? `The ${key.slice(9)} settings` : key.startsWith("form:") ? `Form ${key.slice(5)}` : `Page ${key}`;

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

export async function resolveUploads(
  after: ReadonlyMap<string, unknown>,
  touched: readonly string[],
  store: UploadStore,
  now: Date,
): Promise<ResolvedUploads> {
  const problems = new Set<string>();
  const records = new Map<string, UploadRecord | null>();
  const used = new Map<string, ProposalUpload>();
  const names = new Map<string, string>();
  const resolved = new Map(after);

  const recordFor = async (id: string): Promise<UploadRecord | null> => {
    if (!records.has(id)) records.set(id, await store.get(id));
    return records.get(id) ?? null;
  };

  /** The page value for a reference, or the original string when a problem was recorded. */
  async function swap(page: string, id: string, original: string, slot: string): Promise<string> {
    const record = await recordFor(id);
    if (!record) {
      problems.add(`There is no upload ${id}. Use list_uploads to see what the owner uploaded.`);
      return original;
    }
    const left = Date.parse(record.expiresAt) - now.getTime();
    if (left < MIN_DAYS_LEFT * DAY_MS) {
      problems.add(`Upload ${id}: This upload leaves your inbox in ${days(Math.max(0, Math.ceil(left / DAY_MS)))}; upload it again so it can wait for the owner's yes.`);
      return original;
    }
    if (record.kind === "pdf" && slot === "src") {
      problems.add(`${labelOf(page)}: upload ${id} is a PDF; a PDF goes in a link, not in a photo's place.`);
      return original;
    }
    if (record.kind === "photo" && slot === "href") {
      problems.add(`${labelOf(page)}: upload ${id} is a photo; a photo goes in a photo's place, not in a link.`);
      return original;
    }
    const path = uploadRepoPath(record);
    const value = pageValueFor(path);
    if (!used.has(id)) {
      used.set(id, {
        id,
        kind: record.kind,
        path,
        name: record.name,
        sha256: record.sha256,
        bytes: record.bytes,
        ...(record.width !== undefined ? { width: record.width } : {}),
        ...(record.height !== undefined ? { height: record.height } : {}),
      });
    }
    if (record.kind === "photo") names.set(value, record.name);
    return value;
  }

  async function inWords(page: string, text: string): Promise<string> {
    let out = text;
    for (const [written, id] of text.matchAll(REF_IN_WORDS)) out = out.replaceAll(written, `](${await swap(page, id, `upload:${id}`, "href")})`);
    return out;
  }

  async function walk(page: string, value: unknown): Promise<unknown> {
    if (Array.isArray(value)) return Promise.all(value.map((item) => walk(page, item)));
    if (!isObject(value)) return value;
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      const match = typeof item === "string" && (key === "src" || key === "href") ? REF.exec(item) : null;
      out[key] = match ? await swap(page, match[1], item as string, key) : typeof item === "string" ? await inWords(page, item) : await walk(page, item);
    }
    return out;
  }

  for (const path of touched) {
    if (!after.has(path)) continue;
    resolved.set(path, await walk(path, after.get(path)));
  }
  if (problems.size > 0) return { ok: false, problems: [...problems] };
  return { ok: true, after: resolved, uploads: [...used.values()], names };
}
