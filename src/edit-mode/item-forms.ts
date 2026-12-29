// Adding and taking out collection items by tapping (Edit mode build 9, T1): the short form each kind offers, the item it makes and the
// words that go with it. Import-free apart from the embed allowlist, so the Worker, the demo (scripts/brand-judge.mjs flattens it into
// `window.HLItems`) and the tests share one set of rules. Single-line imports only: the flattening drops them.
import type { BodyPart } from "../blocks/schema.ts";
import { parseAudioUrl, parseVideoUrl } from "../blocks/embeds.ts";
import { CANT } from "./limits.ts";
import { bodyProblems } from "./post-body.ts";

export type ItemKindWord = "posts" | "team" | "videos" | "episodes" | "testimonials" | "events";

export interface AddField {
  name: string;
  label: string;
  /** `video` and `audio` are addresses judged by the embed allowlist; `date` is a day written YYYY-MM-DD and `time` a time written HH:MM. */
  kind: "text" | "video" | "audio" | "date" | "time";
  max: number;
  /** The owner may leave it out. */
  optional?: true;
  help?: string;
}

/** A day that exists, written YYYY-MM-DD (no February 30). */
export function isDay(text: string): boolean {
  const date = new Date(`${text}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}
const isTime = (text: string): boolean => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text);
/** A day and a time, written YYYY-MM-DDTHH:MM. */
export const isDayAndTime = (text: string): boolean => text[10] === "T" && isDay(text.slice(0, 10)) && isTime(text.slice(11));

export const PICK_DAY = "Pick a day.";
export const END_TOO_SOON = "The end can't be before the start.";
export const START_TOO = "Type when it starts too.";

/** What the site's own settings allow: a review only while `editor.editMode.reviews` is on. */
export type AddOptions = { reviews?: boolean };

/** What each kind offers: the sentence a button says ("Add a team member") and its short form. A review is offered only while the site's `editor.editMode.reviews` is on (`addFormFor`). */
export const ITEM_ADD: Record<string, { singular: string; fields: AddField[] } | undefined> = {
  posts: {
    singular: "post",
    fields: [
      { name: "title", label: "Title", kind: "text", max: 90 },
      { name: "description", label: "Summary", kind: "text", max: 170, help: "Shown in the list of posts and in search results." },
      { name: "body", label: "First paragraph", kind: "text", max: 600 },
    ],
  },
  team: {
    singular: "team member",
    fields: [
      { name: "name", label: "Name", kind: "text", max: 80 },
      { name: "role", label: "Role", kind: "text", max: 60 },
    ],
  },
  videos: {
    singular: "video",
    fields: [
      { name: "title", label: "Title", kind: "text", max: 90 },
      { name: "url", label: "Video address", kind: "video", max: 300, help: "A YouTube or Vimeo address." },
    ],
  },
  episodes: {
    singular: "episode",
    fields: [
      { name: "title", label: "Title", kind: "text", max: 90 },
      { name: "url", label: "Episode address", kind: "audio", max: 400, help: "A Spotify or Apple Podcasts episode address." },
    ],
  },
  events: {
    singular: "event",
    fields: [
      { name: "name", label: "Name", kind: "text", max: 90 },
      { name: "day", label: "Day", kind: "date", max: 10 },
      { name: "time", label: "Starts (optional)", kind: "time", max: 5, optional: true },
      { name: "end", label: "Ends (optional)", kind: "time", max: 5, optional: true },
      { name: "place", label: "Where (optional)", kind: "text", max: 120, optional: true },
      { name: "description", label: "Description (optional)", kind: "text", max: 300, optional: true },
    ],
  },
  testimonials: {
    singular: "review",
    fields: [
      { name: "quote", label: "What they said", kind: "text", max: 600 },
      { name: "name", label: "Their name", kind: "text", max: 80 },
      { name: "role", label: "Who they are (optional)", kind: "text", max: 60, optional: true },
    ],
  },
};

/** The form a kind offers on this site, or undefined when the owner may not add one here. */
export const addFormFor = (kind: string, options: AddOptions = {}): { singular: string; fields: AddField[] } | undefined => ((kind === "testimonials" && options.reviews !== true) || !Object.prototype.hasOwnProperty.call(ITEM_ADD, kind) ? undefined : ITEM_ADD[kind]);

/** The singular word of every kind the owner may take an item out of. */
export const ITEM_WORD: Record<string, string | undefined> = { posts: "post", team: "team member", videos: "video", episodes: "episode", testimonials: "review", events: "event" };

export const TESTIMONIAL_WHY = "New reviews need the client's written OK first. Send to a person.";

/** With the reviews switch on, a new review still needs the owner's own tick. */
export const CONSENT_WHY = "Tick the box to say these are a real customer's words.";

export const VIDEO_WHY = "Use a YouTube or Vimeo address, like https://www.youtube.com/watch?v=dQw4w9WgXcQ or https://vimeo.com/76979871.";
export const AUDIO_WHY = "Use a Spotify or Apple Podcasts episode address, like https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk.";

/** The kinds whose address the owner may change by tapping, with the label of the screen and the plain words for a refusal. */
export const ITEM_LINK: Record<string, { label: string; kind: "video" | "audio"; why: string; max: number } | undefined> = {
  videos: { label: "Video address", kind: "video", why: VIDEO_WHY, max: 300 },
  episodes: { label: "Episode address", kind: "audio", why: AUDIO_WHY, max: 400 },
};

/** The plain refusal for an address that is not on the allowlist; null when it is fine. */
export function linkProblem(kind: string, value: unknown): string | null {
  const rule = ITEM_LINK[kind];
  if (!rule) return "That item has no address to change.";
  if (typeof value !== "string" || value.trim() === "") return `Type the address. ${rule.why}`;
  const ok = rule.kind === "video" ? parseVideoUrl(value.trim()) !== null : parseAudioUrl(value.trim()) !== null;
  return ok ? null : `That address isn't one this site can play. ${rule.why}`;
}

/** A slug from the words the owner typed: lowercase words and digits joined by hyphens, at most 60 characters. */
export function slugFrom(text: string, kind: string, taken: ReadonlySet<string>): string {
  let base = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).replace(/-+$/g, "");
  if (base === "" || (kind === "posts" && (base === "page" || base === "feed"))) base = `new-${(ITEM_WORD[kind] ?? "item").replace(/ /g, "-")}`;
  let slug = base;
  for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
  return slug;
}

export type NewItem = { ok: true; slug: string; item: Record<string, unknown> } | { ok: false; problems: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
/** One line of what the owner typed: a line break typed or pasted into a one-line answer is a space. */
const typed = (raw: unknown): string => (typeof raw === "string" ? raw.replace(/[\r\n\u2028\u2029]+/g, " ").trim() : "");
/** The field that names an item, in the address and in the list of changes. */
const nameFieldOf = (kind: string): string => (kind === "testimonials" || kind === "events" || kind === "team" ? "name" : "title");

/** The parts of a filled event form that are not plain text answers: when it starts and ends. The end is on the start's day. */
function eventParts(given: Record<string, unknown>, kept: Record<string, string>, problems: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  const start = typed(given.start);
  if (start !== "" && kept.day === undefined) {
    if (isDay(start) || isDayAndTime(start)) out.start = start;
    else problems.push(PICK_DAY);
  } else if (kept.day !== undefined) out.start = kept.time === undefined ? kept.day : `${kept.day}T${kept.time}`;
  if (kept.place !== undefined) out.place = kept.place;
  if (kept.end !== undefined && out.start !== undefined) {
    const end = `${out.start.slice(0, 10)}T${kept.end}`;
    if (!isDayAndTime(out.start)) problems.push(START_TOO);
    else if (end < out.start) problems.push(END_TOO_SOON);
    else out.end = end;
  }
  return out;
}

/**
 * The item a filled form makes, as `add_item` takes it. `today` is YYYY-MM-DD, `nextOrder` the place after the last item of a
 * kind that is listed by order, `taken` the slugs the kind already holds. Nothing is invented: an optional answer left empty is
 * left out. An event may give its whole `start` in place of the form's day and time, as a plan does. A post's `body` is its first
 * paragraph or its whole list of parts, and it may bring an `image` (build 12); the site's checks judge both.
 */
export function newItemFor(kind: string, values: unknown, today: string, nextOrder: number, taken: ReadonlySet<string>, options: AddOptions = {}): NewItem {
  const form = addFormFor(kind, options);
  if (!form) return { ok: false, problems: kind === "testimonials" ? [TESTIMONIAL_WHY] : [CANT.kind] };
  const given = isRecord(values) ? values : {};
  const wholeStart = kind === "events" && typed(given.start) !== "" && typed(given.day) === "";
  const problems: string[] = [];
  const kept: Record<string, string> = {};
  for (const field of form.fields) {
    const raw = given[field.name];
    if (kind === "posts" && field.name === "body" && Array.isArray(raw)) {
      problems.push(...bodyProblems(raw));
      continue;
    }
    const text = typed(given[field.name]);
    if (text === "") {
      if (field.optional !== true && !(field.name === "day" && wholeStart)) problems.push(`Fill in "${field.label}".`);
    } else if (field.kind === "date") {
      if (isDay(text)) kept[field.name] = text;
      else problems.push(PICK_DAY);
    } else if (field.kind === "time") {
      if (isTime(text)) kept[field.name] = text;
      else problems.push(`"${field.label}" needs a time, like 18:30, or nothing.`);
    } else if (text.length > field.max) problems.push(`"${field.label}" can hold at most ${field.max} characters.`);
    else if (field.kind === "video" || field.kind === "audio") {
      const bad = linkProblem(kind, text);
      if (bad) problems.push(bad);
      else kept[field.name] = text;
    } else kept[field.name] = text;
  }
  const event = kind === "events" ? eventParts(given, kept, problems) : {};
  if (problems.length > 0) return { ok: false, problems };
  const slug = slugFrom(kept[nameFieldOf(kind)], kind, taken);
  const status = "live";
  const line = kept.description === undefined ? {} : { description: kept.description };
  if (kind === "posts") {
    const body = Array.isArray(given.body) ? (given.body as BodyPart[]) : [{ type: "paragraph", text: kept.body }];
    return { ok: true, slug, item: { status, title: kept.title, ...line, date: today, ...(given.image === undefined || given.image === null ? {} : { image: given.image }), body } };
  }
  if (kind === "events") return { ok: true, slug, item: { status, name: kept.name, ...event, ...line } };
  if (kind === "team") return { ok: true, slug, item: { status, name: kept.name, role: kept.role, ...(isRecord(given.photo) ? { photo: given.photo } : {}), order: nextOrder } };
  if (kind === "testimonials") return { ok: true, slug, item: { status, quote: kept.quote, name: kept.name, ...(kept.role === undefined ? {} : { role: kept.role }), order: nextOrder } };
  return { ok: true, slug, item: { status, title: kept.title, url: kept.url, date: today } };
}

/** A review is somebody's own words about the shop: there is no second one of it. */
export const NO_REVIEW_COPY = "A review is somebody's own words, so it isn't duplicated. Add another review with its own words instead.";
const copied = (text: unknown, max: number, mark: string): string => { const said = typed(text); return `${said.length + mark.length > max ? said.slice(0, max - mark.length).trimEnd() : said}${mark}`; };
const MOST_COPIES = 200;
/**
 * A second one of an item as it is now, with an address of its own. It carries what its own screen can change before it is published, so nobody's
 * photo or story is left on somebody else: a person's name, role and place in the order, all of an event, all of a post. What goes by the day it was
 * added starts today, and a post's title and summary say "(copy)", then "(copy 2)" and
 * so on, because no two pages of a site may have the same ones: `isUsed` says whether a page or a post of the site has this one.
 */
export function copyItem(kind: string, was: unknown, today: string, taken: ReadonlySet<string>, isUsed: (text: string, field: "title" | "description") => boolean = () => false): { slug: string; item: Record<string, unknown> } {
  const own = new Set(["order", "image", ...(ITEM_ADD[kind]?.fields ?? []).map((field) => (field.name === "day" || field.name === "time" ? "start" : field.name))]);
  const item: Record<string, unknown> = { status: "live" };
  for (const [name, value] of Object.entries(isRecord(was) ? structuredClone(was) : {})) if (own.has(name) && value !== null && value !== "") item[name] = value;
  if (isRecord(was) && was.date !== undefined) item.date = today;
  if (kind === "posts") {
    const { title, description } = item;
    for (let n = 1; n <= MOST_COPIES; n++) {
      const mark = n === 1 ? " (copy)" : ` (copy ${n})`;
      item.title = copied(title, 90, mark);
      if (description !== undefined) item.description = copied(description, 170, mark);
      if (!isUsed(String(item.title), "title") && (description === undefined || !isUsed(String(item.description), "description"))) break;
    }
  }
  return { slug: slugFrom(typed(item[nameFieldOf(kind)]), kind, taken), item };
}

/** A body's first paragraph of plain words, the one the short form shows. */
const plainParagraph = (body: readonly unknown[]): { type: "paragraph"; text: string } | undefined =>
  body.find((part): part is { type: "paragraph"; text: string } => isRecord(part) && part.type === "paragraph" && typeof part.text === "string");

/** The answers that fill the form again for an item it made: the other way round of `newItemFor`. Empty for a kind with no form. */
export function formValuesOf(kind: string, item: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  const start = typed(item.start);
  for (const field of ITEM_ADD[kind]?.fields ?? []) {
    if (field.name === "day") out.day = start.slice(0, 10);
    else if (field.name === "time") out.time = start.slice(11);
    else if (field.name === "end") out.end = typed(item.end).slice(11);
    else if (field.name === "body") out.body = Array.isArray(item.body) ? typed(plainParagraph(item.body)?.text) : "";
    else out[field.name] = typed(item[field.name]);
  }
  return out;
}

/** A post added with more than one plain paragraph keeps the rest: the form's words replace only the paragraph it showed. */
function keptBody(body: unknown, values: unknown): unknown {
  if (!Array.isArray(body) || !isRecord(values) || Array.isArray(values.body)) return values;
  const shown = plainParagraph(body);
  if (body.length === 1 && shown) return values;
  const text = typed(values.body);
  if (shown) return text === "" ? values : { ...values, body: body.map((part) => (part !== shown ? part : text === shown.text.trim() ? shown : { ...shown, text })) };
  return { ...values, body: text === "" ? body : [{ type: "paragraph", text }, ...body] };
}

/** An item added in this draft with the form's new answers: its date and place in the list stay, and so does what the form does not ask for. */
export function changedItem(kind: string, was: Record<string, unknown>, values: unknown, options: AddOptions = {}): NewItem {
  const given = kind === "posts" ? keptBody(was.body, values) : values;
  const made = newItemFor(kind, given, typed(was.date), typeof was.order === "number" ? was.order : 0, new Set(), options);
  if (!made.ok) return made;
  const asked = new Set((ITEM_ADD[kind]?.fields ?? []).map((field) => (field.name === "day" || field.name === "time" ? "start" : field.name)));
  // The post screen says `image: null` when the owner took the photo out.
  if (kind === "posts" && isRecord(values) && values.image === null) asked.add("image");
  const kept = Object.fromEntries(Object.entries(was).filter(([key]) => !asked.has(key)));
  return { ok: true, slug: made.slug, item: { ...kept, ...made.item } };
}
