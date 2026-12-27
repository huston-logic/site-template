// What Edit mode may change in a document (design E15): a post's title, summary, photo and body, a team member's photo, and the
// business details a page shows. A document is an item file under src/content/collections or a settings file. Import-free
// apart from the shared rules, so the Worker, the try-it build and the tests share it. Pointers are RFC 6901, relative to
// the document, and keys name a document: `item:<kind>/<slug>` and `settings:business`.
import type { Fields } from "../blocks/schema.ts";
import { COLLECTION_KINDS, SLUG_RE, type CollectionKind } from "../collections/schema.ts";
import { collections } from "../collections/definitions.ts";
import { BUSINESS_LABELS } from "../settings/business.ts";
import { VOICE_FIELDS, VOICE_KEYS } from "../settings/voice.ts";
import { NOTICE_MAX } from "../settings/notice.ts";
import { BUSINESS_KEY, NOTICE_KEY, PRICING_KEY, VOICE_KEY, itemKey } from "./doc-keys.ts";
import { editableFields, valueAt, type EditableDocField } from "./fields.ts";
import { distinctNames, ownerNames, type OwnerNames } from "./owner-words.ts";

export type DocTarget = { type: "item"; kind: CollectionKind; slug: string } | { type: "settings"; name: "business" | "voice" | "pricing" | "notice" };

/** The most document keys one state call may ask about. */
export const MAX_DOC_KEYS = 20;

/** A post's body (build 12): changed whole, never word by word, on a screen of its own (src/edit-mode/post-body.ts). */
export type EditableBody = { pointer: string; kind: "body"; label: string; required: boolean; maxParts: number; maxChars: number };
export type DocField = EditableDocField | EditableBody;
type NamedField = EditableDocField & OwnerNames;

/** Which fields of an item kind the owner may tap to change. */
const ITEM_FIELDS: Partial<Record<CollectionKind, readonly string[]>> = {
  posts: ["title", "description", "image", "body"],
  testimonials: ["quote", "name", "role", "organization"],
  videos: ["title", "caption"],
  episodes: ["title", "summary"],
  team: ["name", "role", "bio", "photo"],
  events: ["name", "start", "end", "place", "description"],
  catalog: ["name", "description"],
};

/** A catalog piece's fields that are not words: each is changed whole, through the draft's own checks (catalog editing, spec P1 and P2). */
export const PIECE_WHOLE_FIELDS = [
  { pointer: "/photos", label: "Photos" },
  { pointer: "/filters", label: "Filters" },
  { pointer: "/available", label: "Availability" },
  { pointer: "/price", label: "Price" },
  { pointer: "/options", label: "Options" },
] as const;
export const pieceWholeField = (pointer: string) => PIECE_WHOLE_FIELDS.find((field) => field.pointer === pointer);

/** The business details a page shows as text. The limits match src/settings/business.ts (phone: 7 to 20 characters, the build judges the rest). */
const BUSINESS_FIELDS: Fields = {
  name: { kind: "text", label: BUSINESS_LABELS.name, max: 80 },
  phone: { kind: "text", label: BUSINESS_LABELS.phone, max: 20 },
  email: { kind: "text", label: BUSINESS_LABELS.email, max: 120 },
  address: { kind: "list", label: BUSINESS_LABELS.addressLine, min: 0, max: 4, of: { kind: "text", label: BUSINESS_LABELS.addressLine, max: 80 } },
  hoursNote: { kind: "text", label: BUSINESS_LABELS.hoursNote, max: 120, required: false },
};

/** The one field of each kind of item that takes Format. */
const SENTENCES: Partial<Record<CollectionKind, string>> = { testimonials: "/quote", team: "/bio", episodes: "/summary", events: "/description" };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** The parts of the pricing table the Prices screen changes, each whole (catalog editing, D4); the site's own keys (a tax rate) are never written. */
export const PRICING_POINTERS = ["/groups", "/exact", "/amounts", "/perPerson", "/rounding", "/spread", "/note"] as const;
/** A piece's own entry in the table: `/amounts/<slug>` or `/exact/<slug>` (its group to choice to amount object, or null for none). */
export const PRICING_PIECE_RE = /^\/(amounts|exact)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;
export const PRICING_LABELS: Record<(typeof PRICING_POINTERS)[number], string> = {
  "/groups": "Options",
  "/exact": "Exact prices",
  "/amounts": "Amounts",
  "/perPerson": "Per-person fee",
  "/rounding": "Rounding",
  "/spread": "Spread",
  "/note": "Estimate note",
};

export { BUSINESS_KEY, NOTICE_KEY, PRICING_KEY, VOICE_KEY, itemKey };

/** The document a key names, or null when it is not a key (wrong shape, unknown kind, bad slug). */
export function parseDocKey(key: unknown): DocTarget | null {
  if (typeof key !== "string") return null;
  if (key === BUSINESS_KEY) return { type: "settings", name: "business" };
  if (key === VOICE_KEY) return { type: "settings", name: "voice" };
  if (key === PRICING_KEY) return { type: "settings", name: "pricing" };
  if (key === NOTICE_KEY) return { type: "settings", name: "notice" };
  const match = /^item:([a-z]+)\/([^/]+)$/.exec(key);
  if (!match) return null;
  const kind = COLLECTION_KINDS.find((entry) => entry === match[1]);
  return kind !== undefined && SLUG_RE.test(match[2]) ? { type: "item", kind, slug: match[2] } : null;
}

/** The field rules the key's document is judged by, or null for a document Edit mode does not change. */
function fieldsFor(target: DocTarget): Fields | null {
  if (target.type === "settings") return target.name === "voice" ? VOICE_FIELDS : target.name === "business" ? BUSINESS_FIELDS : null;
  const names = ITEM_FIELDS[target.kind];
  const definition = collections.find((entry) => entry.kind === target.kind);
  if (!names || !definition) return null;
  return Object.fromEntries(Object.entries(definition.fields).filter(([name]) => names.includes(name)));
}

/** The announcement: its words and its last day (build 12, 6.1). Both are offered while it is empty, so one can be added. Its link stays a chat task. */
const NOTICE_FIELDS: readonly NamedField[] = [
  { pointer: "/text", kind: "text", label: "Announcement", max: NOTICE_MAX, min: 0, required: false, word: "Announcement" },
  { pointer: "/endsOn", kind: "date", label: "Last day", required: false, word: "Date", row: "Last day" },
];

/** Every field Edit mode may change in the document `doc` (as its file holds it), where the document holds a value. Only a live item (a catalog piece may be in any state, so a hidden or draft piece can still be changed); an unknown key gives none. Each tapped field carries the word the owner reads for it. */
export function docEditableFields(key: string, doc: unknown): (NamedField | EditableBody)[] {
  const target = parseDocKey(key);
  if (!target || !isRecord(doc)) return [];
  if (target.type === "item" && doc.status !== "live" && target.kind !== "catalog") return [];
  if (target.type === "settings" && target.name === "notice") return [...NOTICE_FIELDS];
  const fields = fieldsFor(target);
  if (!fields) return [];
  // Every voice field is offered, even one the file leaves out: it is empty until the owner writes it.
  const found = target.type === "settings" && target.name === "voice" ? editableFields(fields, Object.fromEntries(VOICE_KEYS.map((name) => [name, typeof doc[name] === "string" ? doc[name] : ""]))) : editableFields(fields, doc);
  // Format is offered for the sentences a list section draws through `Text` (a quote, a bio, an episode's summary, an event's
  // description). Names and titles go into search data and the feed as written, and phone, hours and voice are not drawn that way.
  const out: (NamedField | EditableBody)[] = distinctNames(found.map((entry) => {
    const named = { ...entry, ...ownerNames(entry, fields, { target: key }, valueAt(doc, entry.pointer)) };
    if (named.kind === "text" && !(target.type === "item" && SENTENCES[target.kind] === entry.pointer)) delete named.format;
    // The voice screen shows each of its boxes under its own label.
    if (key === VOICE_KEY) named.row = entry.label;
    return named;
  }));
  for (const [name, field] of Object.entries(fields)) {
    if (field.kind === "body" && Array.isArray(doc[name])) out.push({ pointer: `/${name}`, kind: "body", label: "Post body", required: true, maxParts: field.maxParts, maxChars: field.maxChars });
  }
  return out;
}

/** The same, with a post's body apart from the fields that are tapped on the page: the state answer and the demo carry it under a key of its own, `body`. */
export function docFieldsAndBody(key: string, doc: unknown): { fields: NamedField[]; body?: EditableBody } {
  const offered = docEditableFields(key, doc);
  const body = offered.find((field) => field.kind === "body");
  return { fields: offered.filter((field): field is NamedField => field.kind !== "body"), ...(body ? { body } : {}) };
}
