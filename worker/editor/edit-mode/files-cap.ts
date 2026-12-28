// How many new uploaded files one draft may hold. A publish makes one GitHub call for every binary file it commits (`createCommit`
// in github.ts: one blob each) on top of about 13 fixed calls, and no editor request may make more than 25 (`BUDGET` in
// call-budget-support.ts), so 12 files is the most one publish can carry. edit-mode-files-cap.test.ts fails if the fixed part grows.
import type { AnyBlockDefinition, Field } from "../../../src/blocks/schema.ts";
import { isObject } from "../json.ts";
import { applyOperations, type Documents } from "../operations.ts";
import { asksForPhoneCopies, phonePhotosIn, phonePhotosOn } from "../uploads.ts";

export const NEW_FILES_PER_PUBLISH = 12;

/** Why a photo can take two of those places, in the owner's words. */
export const PHONE_TWICE = "A photo at the top of a page takes two places, because a smaller copy is made for phones.";
const CARD_TWICE = "A catalog photo takes two places, because a smaller copy is made for the catalog.";

/** The reasons that hold for these files; "" when each photo is one. */
export const twiceWhy = (files: ReadonlySet<string>): string =>
  [[PHONE_TWICE, "-small"], [CARD_TWICE, "-card"]].filter(([, end]) => [...files].some((file) => file.endsWith(end))).map(([why]) => why).join(" ");

/** What a refusal for room says: the number, why these photos fill it sooner when they do, and what to do next. `files` is what the draft would then hold. */
export const filesFull = (files: ReadonlySet<string>, next = "Publish what you have, then add this one."): string =>
  [`One publish can carry ${NEW_FILES_PER_PUBLISH} new photos and files.`, twiceWhy(files), next].filter((part) => part !== "").join(" ");

/** What an add of several at once says when not even the first has room. */
export const ADD_MORE = "Publish what you have, then add more.";

/** The same when the draft already holds more than one publish carries (something taken away gave its photos back): publishing is not the way on. */
export const TAKE_BACK_FIRST = "Your changes hold more than that now. Open Your changes and tap Take back on a few first.";

const REF = /^upload:([a-z0-9]{8})$/;
const REF_IN_WORDS = /\]\(upload:([a-z0-9]{8})\)/g;

/** The upload ids a value refers to, found where publish looks for them (`resolveUploads`): under a `src` or `href` key, and in a link inside words. */
export function uploadRefs(value: unknown, key = "", found: Set<string> = new Set()): Set<string> {
  if (typeof value === "string") {
    const match = key === "src" || key === "href" ? REF.exec(value) : null;
    if (match) found.add(match[1]);
    for (const [, id] of value.matchAll(REF_IN_WORDS)) found.add(id);
  } else if (Array.isArray(value)) {
    for (const item of value) uploadRefs(item, "", found);
  } else if (isObject(value)) {
    for (const [name, item] of Object.entries(value)) uploadRefs(item, name, found);
  }
  return found;
}

/** The upload a photo's address stands for: one waiting in the inbox, or one already on the site that the draft also places anew. */
const uploadOf = (src: string): string | undefined => /^(?:upload:|\/images\/uploads\/)([a-z0-9]{8})(?:\.webp)?$/.exec(src)?.[1];

/** The site a draft is counted against: its pages, and its documents for the operations that touch them. */
export type CountedSite = Documents & { pages: ReadonlyMap<string, unknown> };

/**
 * Of these files, the photos whose phone copy a publish commits too. The operations are applied and the pages read as the publish does
 * (`markSmallUploads`), so the count is the publish's own.
 */
function phoneCopies(operations: readonly unknown[], files: ReadonlySet<string>, site: CountedSite | null, registry: readonly AnyBlockDefinition[]): string[] {
  if (files.size === 0 || !asksForPhoneCopies(registry)) return [];
  const applied = site === null ? null : applyOperations(site.pages, operations, site);
  // With no site to read (the state of no page), or operations that do not apply, every upload counts as two: high is safe, low is not.
  if (!applied?.ok) return [...files];
  return [...phonePhotosOn(applied.after, applied.touched, registry)].map(uploadOf).filter((id): id is string => id !== undefined && files.has(id));
}

/**
 * The files a publish of these operations reads from the inbox and commits: each upload once, once more for the card of one a
 * catalog piece shows (`markCardUploads`), and once more for the phone copy of one in a field that asks for it. The count may be high (a
 * photo with no phone copy to send still counts two), never low. `site` is what the draft was made on, for the sections the
 * operations land in and for a touched piece whose own photo the draft also uses elsewhere; null when the caller has not read it.
 */
export function newFiles(operations: readonly unknown[], site: CountedSite | null, registry: readonly AnyBlockDefinition[]): Set<string> {
  const files = new Set<string>();
  const cards = new Set<string>();
  const pieces = new Set<string>();
  for (const op of operations) {
    if (!isObject(op)) continue;
    // A `set` names its field in the pointer, not in a key.
    const last = typeof op.pointer === "string" ? op.pointer.slice(op.pointer.lastIndexOf("/") + 1) : "";
    const refs = uploadRefs(op.value, last, uploadRefs(op));
    for (const id of refs) files.add(id);
    const piece = typeof op.item === "string" && op.item.startsWith("catalog/") ? op.item : null;
    if (piece !== null) pieces.add(piece);
    if (piece !== null || op.collection === "catalog") for (const id of refs) cards.add(id);
  }
  for (const key of pieces) {
    const item = site?.items.get(key);
    const photos = isObject(item) && Array.isArray(item.photos) ? item.photos : [];
    for (const photo of photos) {
      const id = isObject(photo) && typeof photo.src === "string" ? /^\/images\/uploads\/([a-z0-9]{8})\.webp$/.exec(photo.src)?.[1] : undefined;
      if (id !== undefined && files.has(id)) cards.add(id);
    }
  }
  const small = phoneCopies(operations, files, site, registry);
  for (const id of cards) files.add(`${id}-card`);
  for (const id of small) files.add(`${id}-small`);
  return files;
}

/** Whether going from `before` to `after` adds a file to a publish that would then carry too many. */
export const overFiles = (before: ReadonlySet<string>, after: ReadonlySet<string>): boolean => after.size > NEW_FILES_PER_PUBLISH && [...after].some((file) => !before.has(file));

/** How many of these new list items, from the first, a draft that holds `held` has room for, and what it would hold with the first that has none. `item` is what the list holds: a photo of it may bring a phone copy. */
export function itemsThatFit(held: ReadonlySet<string>, items: readonly unknown[], item: Field): { fit: number; over: ReadonlySet<string> } {
  let now = new Set(held);
  for (const [at, value] of items.entries()) {
    const next = uploadRefs(value, "", new Set(now));
    for (const id of [...phonePhotosIn(item, value)].map(uploadOf)) if (id !== undefined && next.has(id)) next.add(`${id}-small`);
    if (overFiles(now, next)) return { fit: at, over: next };
    now = next;
  }
  return { fit: items.length, over: now };
}
