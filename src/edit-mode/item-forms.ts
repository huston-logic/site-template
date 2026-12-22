// Adding and taking out collection items by tapping (Edit mode build 9, T1): the short form each kind offers, the item it makes and the
// words that go with it. Import-free apart from the embed allowlist, so the Worker, the demo (scripts/brand-judge.mjs flattens it into
// `window.HLItems`) and the tests share one set of rules. Single-line imports only: the flattening drops them.
import type { BodyPart } from "../blocks/schema.ts";
import { parseAudioUrl, parseVideoUrl } from "../blocks/embeds.ts";
import { bodyProblems } from "./post-body.ts";

export type ItemKindWord = "posts" | "team" | "videos" | "episodes" | "testimonials" | "events";

export interface AddField {
  name: string;
  label: string;
  /** `video` and `audio` are addresses judged by the embed allowlist. */
  kind: "text" | "video" | "audio" | "datetime";
  max: number;
  help?: string;
}

const EVENT_START_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** What each kind offers: the sentence a button says ("Add a team member") and its short form. A testimonial is never added here. */
export const ITEM_ADD: Record<string, { singular: string; fields: AddField[] } | undefined> = {
  posts: {
    singular: "post",
    fields: [
      { name: "title", label: "Title", kind: "text", max: 90 },
      { name: "description", label: "Summary", kind: "text", max: 170, help: "One line for the list and for search results." },
      { name: "body", label: "First paragraph", kind: "text", max: 600, help: "You can add the rest by tapping the post once it is published." },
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
      { name: "start", label: "Starts", kind: "datetime", max: 16, help: "The day and time it begins, in your business's time zone." },
      { name: "place", label: "Place", kind: "text", max: 120 },
      { name: "description", label: "Description", kind: "text", max: 300, help: "A sentence or two." },
    ],
  },
};

/** The singular word of every kind the owner may take an item out of (a testimonial can be taken out, never added here). */
export const ITEM_WORD: Record<string, string | undefined> = { posts: "post", team: "team member", videos: "video", episodes: "episode", testimonials: "testimonial", events: "event" };

export const TESTIMONIAL_WHY = "New reviews need the client's written OK first. Send this to Huston Logic.";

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

/**
 * The item a filled form makes, as `add_item` takes it. `today` is YYYY-MM-DD, `nextOrder` the place after the last item of a
 * kind that is listed by order, `taken` the slugs the kind already holds. The first field is the item's name; nothing is invented.
 * A post's `body` is its first paragraph or its whole list of parts, and it may bring an `image` (build 12); the site's checks judge both.
 */
export function newItemFor(kind: string, values: unknown, today: string, nextOrder: number, taken: ReadonlySet<string>): NewItem {
  const form = ITEM_ADD[kind];
  if (!form) return { ok: false, problems: kind === "testimonials" ? [TESTIMONIAL_WHY] : ["That kind of item can't be added here."] };
  const given = typeof values === "object" && values !== null && !Array.isArray(values) ? (values as Record<string, unknown>) : {};
  const problems: string[] = [];
  const kept: Record<string, string> = {};
  for (const field of form.fields) {
    const raw = given[field.name];
    if (kind === "posts" && field.name === "body" && Array.isArray(raw)) {
      problems.push(...bodyProblems(raw));
      continue;
    }
    // A line break typed or pasted into a one-line answer is a space.
    const text = typeof raw === "string" ? raw.replace(/[\r\n\u2028\u2029]+/g, " ").trim() : "";
    if (text === "") problems.push(`Fill in "${field.label}".`);
    else if (text.length > field.max) problems.push(`"${field.label}" can hold at most ${field.max} characters.`);
    else if (field.kind === "video" || field.kind === "audio") {
      const bad = linkProblem(kind, text);
      if (bad) problems.push(bad);
      else kept[field.name] = text;
    } else if (field.kind === "datetime") {
      if (!EVENT_START_RE.test(text) || Number.isNaN(Date.parse(`${text}:00Z`))) problems.push(`"${field.label}" needs a day and a time.`);
      else kept[field.name] = text;
    } else kept[field.name] = text;
  }
  if (problems.length > 0) return { ok: false, problems };
  const nameField = form.fields[0].name;
  const slug = slugFrom(kept[nameField], kind, taken);
  const status = "live";
  if (kind === "posts") {
    const body = Array.isArray(given.body) ? (given.body as BodyPart[]) : [{ type: "paragraph", text: kept.body }];
    return { ok: true, slug, item: { status, title: kept.title, description: kept.description, date: today, ...(given.image === undefined || given.image === null ? {} : { image: given.image }), body } };
  }
  if (kind === "events") return { ok: true, slug, item: { status, name: kept.name, start: kept.start, place: kept.place, description: kept.description } };
  if (kind === "team") return { ok: true, slug, item: { status, name: kept.name, role: kept.role, order: nextOrder } };
  return { ok: true, slug, item: { status, title: kept.title, url: kept.url, date: today } };
}
