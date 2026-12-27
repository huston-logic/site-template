// A new item of a list, whole (Edit mode build 12, section 7.1): what an item holds, as the new-item flow asks for it, and the check of
// what the owner filled in, in the owner's words. The Worker and the demo's build share it.
import { altProblem } from "../blocks/validate.ts";
import { IMAGE_FOCUS, presetMarks, textPreset } from "../blocks/schema.ts";
import type { Field, ImageShape, ListField, ObjectField } from "../blocks/schema.ts";
import { markProblems, visibleLength, type Mark } from "../lib/marks.ts";
import { ALT_MAX } from "./fields.ts";
import { VIDEO_WHY, isDay, linkProblem, PICK_DAY } from "./item-forms.ts";
import { EMPTY_LINE, UNFIT, boxName, ownerWord, thisThing, tooLong } from "./owner-words.ts";

/** One thing a new item holds. `example` is the design's own example words, for the stand-ins. */
export interface NewItemField {
  name: string;
  word: string;
  /** What its box is called when that is not the word: which of two photos it is ("Before"). */
  box?: string;
  kind: "text" | "image" | "date";
  max?: number;
  /** What the Format row offers for its words, as for an item that is there already (fields.ts). Missing where nothing is. */
  format?: readonly Mark[];
  /** A photo's shape on the page, for the crop the editor picks. */
  shape?: ImageShape;
  required: boolean;
}

/** A video's address is typed as words. */
const ADDRESS_MAX = 300;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const hasPhoto = (value: unknown): boolean => isRecord(value) && typeof value.src === "string";

function kindOf(field: Field): NewItemField["kind"] | null {
  if (field.kind === "text") return field.editInPlace === false ? null : "text";
  if (field.kind === "video") return "text";
  return field.kind === "image" || field.kind === "date" ? field.kind : null;
}

/** The marks a field's words may carry; none where it is not words on the page. */
const marksOf = (name: string, field: Field): readonly Mark[] => (field.kind === "text" ? presetMarks(textPreset(name, field)) : []);

/** The things an item of the list holds that the owner can fill in, in the definition's order. `type` is the section's type, `example` is the design's own example of the list: only how its values are written (a price) counts, no word of it is offered. */
export function newItemFields(type: string, list: ListField & { of: ObjectField }, example: unknown): NewItemField[] {
  const first: unknown = Array.isArray(example) ? example[0] : undefined;
  return Object.entries(list.of.fields).flatMap(([name, field]): NewItemField[] => {
    const kind = kindOf(field);
    if (kind === null) return [];
    const sample = isRecord(first) ? first[name] : undefined;
    const max = field.kind === "text" ? field.max : field.kind === "video" ? ADDRESS_MAX : undefined;
    const word = field.kind === "video" ? (field.word ?? "Link") : ownerWord({ kind, pointer: `/${name}`, label: field.label, word: field.word, value: sample, max });
    const box = field.word === undefined && field.kind !== "video" ? boxName(type, list.of.fields, name, word) : word;
    const format = marksOf(name, field);
    return [{ name, word: kind === "image" ? word : box, ...(kind === "image" && box !== word ? { box } : {}), kind, ...(max === undefined ? {} : { max }), ...(format.length === 0 ? {} : { format }), ...(field.kind === "image" ? { shape: field.shape } : {}), required: field.required !== false }];
  });
}

/** The optional photos every item of the list gives or none does, when the items there now have them. */
const photosHeld = (list: ListField & { of: ObjectField }, items: readonly unknown[]): string[] =>
  (list.together ?? []).filter((name) => list.of.fields[name]?.kind === "image" && items.some((item) => isRecord(item) && hasPhoto(item[name])));

/** Whether a new item must bring a photo because every other item has one. */
export const needsPhoto = (list: ListField & { of: ObjectField }, items: readonly unknown[]): boolean => photosHeld(list, items).length > 0;

type Checked = { ok: true; value: unknown } | { ok: false; problem: string };
const no = (problem: string): { ok: false; problem: string } => ({ ok: false, problem });
const DESCRIBE = "Say what the photo shows in a few words, like 'A baker shaping loaves'.";

function checkPhoto(value: unknown): Checked {
  if (!isRecord(value) || Object.keys(value).some((key) => key !== "src" && key !== "alt" && key !== "focus")) return no(UNFIT);
  const { src, alt, focus } = value;
  if (typeof src !== "string" || !/^(?:upload:[a-z0-9]{8}|\/images\/[A-Za-z0-9/_.-]+)$/.test(src) || src.includes("..")) return no("Choose a photo from your uploads.");
  const said = typeof alt === "string" ? alt.replace(/\s+/g, " ").trim() : "";
  if (altProblem(said) !== null) return no(DESCRIBE);
  const long = tooLong("Description", said.length, ALT_MAX);
  if (long !== null) return no(long);
  if (focus !== undefined && !IMAGE_FOCUS.some((entry) => entry === focus)) return no(`Choose which part of the photo to keep from: ${IMAGE_FOCUS.join(", ")}.`);
  return { ok: true, value: { src, alt: said, ...(focus === undefined || focus === "center" ? {} : { focus }) } };
}

function checkWords(name: string, field: Field, word: string, value: unknown): Checked {
  if (typeof value !== "string") return no(`${thisThing(word)} only take${thisThing(word).startsWith("These") ? "" : "s"} words.`);
  const marks = marksOf(name, field);
  const lines = value.replace(/\r\n?|[\u2028\u2029]/g, "\n");
  // A long text keeps its new lines and lists; every other line is one line.
  const text = (marks.includes("newline") ? lines : lines.replace(/\n+/g, " ")).trim();
  if (field.kind === "video") return linkProblem("videos", text) === null ? { ok: true, value: text } : no(`That address isn't one this site can play. ${VIDEO_WHY}`);
  if (field.kind !== "text") return no(UNFIT);
  const wrong = markProblems(text, marks, () => null);
  if (wrong.length > 0) return no(wrong[0]);
  // The limit counts the words a visitor reads.
  const read = visibleLength(text, marks);
  const long = tooLong(word, read, field.max);
  if (long !== null) return no(long);
  return read < (field.min ?? 1) ? no(`${thisThing(word)} needs at least ${field.min ?? 1} letters.`) : { ok: true, value: text };
}

const isEmpty = (value: unknown): boolean => value === undefined || value === null || (typeof value === "string" && value.trim() === "");

/**
 * The item the owner filled in, checked field by field: the item to add, or the first thing wrong in the owner's words. `others` are the
 * items the list shows now. Optional things left empty are left out.
 */
export function checkNewItem(type: string, list: ListField & { of: ObjectField }, itemWord: string, content: unknown, others: readonly unknown[]): { ok: true; item: Record<string, unknown> } | { ok: false; problem: string } {
  const offered = newItemFields(type, list, undefined);
  if (!isRecord(content) || Object.keys(content).some((key) => !offered.some((field) => field.name === key))) return no(UNFIT);
  const one = itemWord.toLowerCase();
  const held = photosHeld(list, others);
  const item: Record<string, unknown> = {};
  for (const { name, word, kind, required } of offered) {
    const value = content[name];
    const field = list.of.fields[name];
    if (isEmpty(value)) {
      if (kind === "image" && (required || held.includes(name))) return no(one === "photo" ? "Choose a photo first." : `Every ${one} here has a photo. Choose one for this ${one}.`);
      if (required) return no(kind === "date" ? PICK_DAY : EMPTY_LINE);
      continue;
    }
    if (kind === "image" && list.together?.includes(name) && others.length > 0 && !held.includes(name)) return no(`The other ${one}s here have no photo, so this one can't have one.`);
    const checked: Checked = kind === "image" ? checkPhoto(value) : kind === "date" ? (typeof value === "string" && isDay(value) ? { ok: true, value } : no(PICK_DAY)) : checkWords(name, field, word, value);
    if (!checked.ok) return checked;
    item[name] = checked.value;
  }
  return { ok: true, item };
}
