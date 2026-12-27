// Every way a tap changes the draft, by name, read from the draft code's own lists: the pointers `locate` (drafts.ts) accepts, the layout
// route's actions and the routes that change the draft. src/edit-mode/abilities.ts must name each one, so a new tap cannot be added
// without saying how the busy owner (worker/editor/busy-owner/) proves it. Only tests and scripts read this file.
import { PIECE_WHOLE_FIELDS, PRICING_POINTERS, docEditableFields } from "../../../src/edit-mode/doc-fields.ts";
import { BUSINESS_KEY, NOTICE_KEY, PRICING_KEY, VOICE_KEY } from "../../../src/edit-mode/doc-keys.ts";
import { ITEM_LINK } from "../../../src/edit-mode/item-forms.ts";
import { VOICE_KEYS } from "../../../src/settings/voice.ts";
import { collections } from "../../../src/collections/definitions.ts";
import { BRAND_FIELDS, BRAND_TARGET, FACT_FIELDS, ITEM_ACTIONS, LIST_ACTIONS, META_FIELDS, SECTION_ACTIONS } from "./drafts.ts";

/** What each `locate` function of drafts.ts stands for here. A new one fails tap-keys.test.ts until its pointers are on a list below. */
export const LOCATORS: Readonly<Record<string, string>> = {
  locate: "the pointers below",
  locateMeta: "a page's own words",
  locateHref: "a button's address",
  locateStyle: "a button's look",
  locateVariant: "a section's design",
  locateHidden: "hiding a section or a list item",
  locateBrand: "the brand",
  locateLogo: "the logo",
  locateVoice: "the voice",
  locateNotice: "the announcement",
  locateFact: "the business facts",
  locateBody: "a post's body",
  locatePiece: "a catalog piece",
  locatePricing: "the prices",
};

/** The routes that change the draft and are taps of their own. `draft` and `layout` are named by what they carry (`set ...` and `layout ...`). */
const ROUTES = ["page", "page/drop", "closure", "revert", "history", "discard", "nudge", "catalog/new", "catalog/status", "catalog/save"] as const;
/** What the draft route takes besides one field: a post's Save, and the same words in several places. */
const DRAFT_EXTRAS = ["draft post", "draft everywhere"] as const;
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

/** Every tap the draft code takes. */
export const TAP_KEYS: readonly string[] = [
  ...new Set([
    ...["text", "image", "date", "href", "style", "variant", "hidden"].map((part) => `set section ${part}`),
    "set list-item hidden",
    ...META_FIELDS.map((field) => `set page ${field.pointer}`),
    "set brand /look",
    ...BRAND_FIELDS.map((field) => `set brand ${field.pointer}`),
    ...businessKeys,
    ...FACT_FIELDS.map((field) => `set business ${field.pointer}`),
    ...VOICE_KEYS.map((key) => `set voice /${key}`),
    ...noticeKeys,
    ...PRICING_POINTERS.map((pointer) => `set pricing ${pointer}`),
    ...["amounts", "exact"].map((part) => `set pricing /${part}/<piece>`),
    ...itemKeys,
    ...Object.keys(ITEM_LINK).map((kind) => `set ${kind} /url`),
    ...PIECE_WHOLE_FIELDS.map((field) => `set catalog ${field.pointer}`),
    ...[...SECTION_ACTIONS, ...LIST_ACTIONS, ...ITEM_ACTIONS].map((action) => `layout ${action}`),
    ...DRAFT_EXTRAS,
    ...ROUTES,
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
  if (/^\/blocks\/\d+\/content\/[^/]+\/\d+\/hidden$/.test(pointer)) return "set list-item hidden";
  if (/^\/blocks\/\d+\/variant$/.test(pointer)) return "set section variant";
  if (pointer.endsWith("/href")) return "set section href";
  if (pointer.endsWith("/style")) return "set section style";
  return `set section ${kind === "datetime" ? "date" : (kind ?? "text")}`;
}

export { ROUTES as TAP_ROUTES };
