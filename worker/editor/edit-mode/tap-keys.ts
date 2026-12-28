// Every way a tap changes the draft, by name, read from the draft code's own lists: the kinds of pointer `locate` takes (POINTER_FAMILIES), the layout
// route's actions and the routes that change the draft. src/edit-mode/abilities.ts must name each one, so a new tap cannot be added
// without saying how the busy owner (worker/editor/busy-owner/) proves it. Only tests and scripts read this file.
import { PIECE_WHOLE_FIELDS, PRICING_POINTERS, docEditableFields } from "../../../src/edit-mode/doc-fields.ts";
import { BUSINESS_KEY, NOTICE_KEY, PRICING_KEY, VOICE_KEY } from "../../../src/edit-mode/doc-keys.ts";
import type { EditableField } from "../../../src/edit-mode/fields.ts";
import { ITEM_LINK } from "../../../src/edit-mode/item-forms.ts";
import { ALL_MARKS, linksInWords, tokenize, type Token } from "../../../src/lib/marks.ts";
import { VOICE_KEYS } from "../../../src/settings/voice.ts";
import { collections } from "../../../src/collections/definitions.ts";
import { BRAND_FIELDS, BRAND_TARGET, FACT_FIELDS, ITEM_ACTIONS, LIST_ACTIONS, META_FIELDS, SECTION_ACTIONS, type POINTER_FAMILIES } from "./drafts.ts";
import { PLACE_KINDS, placeKindOf } from "./own-rules.ts";

/** The routes that change the draft and are taps of their own. `draft` and `layout` are named by what they carry (`set ...` and `layout ...`). */
const ROUTES = ["page", "page/drop", "closure", "revert", "history", "discard", "nudge", "catalog/new", "catalog/status", "catalog/save"] as const;
/** What the draft route reads from a save (routes.ts, `case "draft"`), and the tap each is: null where it belongs to the field it sets. tap-keys.test.ts fails on one that is not here. */
export const DRAFT_BODY: Readonly<Record<string, string | null>> = {
  page: null,
  pointer: null,
  value: null,
  was: null,
  end: null,
  endsOn: null,
  consent: null,
  spot: null,
  label: null,
  post: "draft post",
  targets: "draft everywhere",
};
/** The routes that leave the draft's content as it is, each with why. */
export const NOT_TAPS: Readonly<Record<string, string>> = {
  draft: "named by the field it sets",
  layout: "named by its action",
  review: "makes the proposal; every busy session ends in it",
  publish: "every busy session ends in it",
  undo: "publishes what the site held before, which has already been checked",
  request: "writes to Huston Logic, not to the site",
  same: "reads only",
  looks: "reads only",
  "catalog/check": "a trial of catalog/save",
};

/** A document with a value in every field a tap can change, so its list of fields is whole. */
const fullItem = (kind: string): unknown => {
  const fields = collections.find((entry) => entry.kind === kind)?.fields ?? {};
  const value = (field: { kind: string }): unknown => (field.kind === "image" ? { src: "x", alt: "x" } : field.kind === "body" || field.kind === "list" ? [] : "x");
  return { status: "live", ...Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, value(field)])) };
};

const itemKeys = collections.flatMap(({ kind }) => docEditableFields(`item:${kind}/x`, fullItem(kind)).map((field) => `set ${kind} ${field.pointer}`));
const noticeKeys = docEditableFields(NOTICE_KEY, {}).map((field) => `set notice ${field.pointer}`);
const businessKeys = docEditableFields(BUSINESS_KEY, { name: "x", phone: "x", email: "x", address: ["x"], hoursNote: "x" }).map((field) => `set business ${field.pointer.replace(/^\/address\/\d+$/, "/address/<line>")}`);

/** The tap a field of a section is, by its kind. A new kind does not compile until it is here. */
const SECTION_KINDS = { text: "text", image: "image", date: "date", datetime: "date" } satisfies Record<EditableField["kind"], string>;

/** The taps of each kind of pointer `locate` takes. A new one in drafts.ts does not compile until it is here. */
export const FAMILY_TAPS: Readonly<Record<keyof typeof POINTER_FAMILIES, readonly string[]>> = {
  brand: BRAND_FIELDS.map((field) => `set brand ${field.pointer}`),
  voice: VOICE_KEYS.map((key) => `set voice /${key}`),
  businessFact: FACT_FIELDS.map((field) => `set business ${field.pointer}`),
  notice: noticeKeys,
  pricing: [...PRICING_POINTERS.map((pointer) => `set pricing ${pointer}`), ...["amounts", "exact"].map((part) => `set pricing /${part}/<piece>`)],
  pieceWhole: PIECE_WHOLE_FIELDS.map((field) => `set catalog ${field.pointer}`),
  itemLink: Object.keys(ITEM_LINK).map((kind) => `set ${kind} /url`),
  docField: [...itemKeys, ...businessKeys],
  pageMeta: META_FIELDS.map((field) => `set page ${field.pointer}`),
  sectionDesign: ["set section variant"],
  ownButton: ["set section button"],
  buttonLook: ["set section style"],
  hidden: ["set section hidden", "set listed hidden"],
  buttonLink: ["set section href"],
  sectionField: Object.values(SECTION_KINDS).map((kind) => `set section ${kind}`),
};

/**
 * Taps told apart by what they carry (build 13): a row of buttons goes through the list actions, a place through a button's link, a mark
 * through the words (a link once for each kind of place, as a button), the menu through a page's own fields, and what was taken out in an earlier publish through the item actions.
 */
export const CARRIED_TAPS = {
  button: ["button add", "button move", "button remove"],
  place: PLACE_KINDS.map((kind) => `goes to ${kind}`),
  menu: ["menu in", "menu out", "menu move"],
  item: ["item put back"],
  mark: ALL_MARKS.flatMap((mark) => (mark === "link" ? PLACE_KINDS.map((kind) => `mark link to ${kind}`) : [`mark ${mark}`])),
} as const;

/** The taps a saved value carries besides the field it is in: where a button goes, and the marks and links in words. */
export function carriedBy(pointer: string, value: unknown, spot = false): string[] {
  if (pointer.endsWith("/href")) return spot ? ["goes to spot"] : typeof value === "string" ? [`goes to ${placeKindOf(value)}`] : [];
  if (typeof value !== "string") return [];
  const kinds = (tokens: readonly Token[]): string[] => tokens.flatMap((token) => (token.kind === "list" ? ["list", ...token.items.flatMap(kinds)] : token.kind === "link" ? kinds(token.children) : [token.kind === "break" ? "newline" : token.kind]));
  const marks = kinds(tokenize(value, ALL_MARKS)).filter((kind) => kind !== "text" && kind !== "placeholder");
  return [...new Set([...marks.map((mark) => `mark ${mark}`), ...linksInWords(value).map((href) => `mark link to ${placeKindOf(href)}`)])];
}

/** Every tap the draft code takes. */
export const TAP_KEYS: readonly string[] = [
  ...new Set([
    ...Object.values(FAMILY_TAPS).flat(),
    // A whole look, saved as its five brand fields.
    "set brand /look",
    ...[...SECTION_ACTIONS, ...LIST_ACTIONS, ...ITEM_ACTIONS].map((action) => `layout ${action}`),
    ...Object.values(DRAFT_BODY).filter((tap) => tap !== null),
    ...ROUTES,
    ...Object.values(CARRIED_TAPS).flat(),
  ]),
];

/** The tap a saved field is: its target and pointer as `editSave` takes them. Never one that is not on the list: an unknown pointer throws. */
export function tapKeyOf(page: string, pointer: string, kind?: string): string {
  const key = named(page, pointer, kind);
  if (!TAP_KEYS.includes(key)) throw new Error(`"${key}" (${page} ${pointer}) is not on the list of taps in worker/editor/edit-mode/tap-keys.ts.`);
  return key;
}

function named(page: string, pointer: string, kind?: string): string {
  const item = /^item:([a-z]+)\//.exec(page);
  if (item) return `set ${item[1]} ${pointer}`;
  if (page === BRAND_TARGET) return `set brand ${pointer}`;
  if (page === BUSINESS_KEY) return `set business ${pointer.replace(/^\/address\/\d+$/, "/address/<line>")}`;
  if (page === VOICE_KEY) return `set voice ${pointer}`;
  if (page === NOTICE_KEY) return `set notice ${pointer}`;
  if (page === PRICING_KEY) return `set pricing ${pointer.replace(/^\/(amounts|exact)\/.+$/, "/$1/<piece>")}`;
  if (META_FIELDS.some((field) => field.pointer === pointer)) return `set page ${pointer}`;
  if (/^\/blocks\/\d+\/hidden$/.test(pointer)) return "set section hidden";
  if (/^\/blocks\/\d+\/content\/[^/]+\/\d+\/hidden$/.test(pointer)) return "set listed hidden";
  if (/^\/blocks\/\d+\/variant$/.test(pointer)) return "set section variant";
  if (kind === "button") return "set section button";
  if (pointer.endsWith("/href")) return "set section href";
  if (pointer.endsWith("/style")) return "set section style";
  return `set section ${kind === undefined ? "text" : (SECTION_KINDS as Record<string, string>)[kind]}`;
}

export { ROUTES as TAP_ROUTES };
