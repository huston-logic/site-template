// What Edit mode may change in one block (design E4): every text field, every button's label, every image and every day, inside
// objects and lists, where the content holds a value (a section's own optional day also where it holds none). Import-free apart from the block schema's types and the owner words, so the Worker,
// the content check and tests share it. Pointers are RFC 6901, relative to the block's `content`.
import { presetMarks, textPreset, type Field, type Fields, type ImageShape } from "../blocks/schema.ts";
import type { Mark } from "../lib/marks.ts";
import { distinctNames, ownerNames, type OwnerNames } from "./owner-words.ts";

/** A format the typing card may offer for a text (build 13): one of the marks (src/lib/marks.ts). */
export type Format = Mark;
export type EditableText = {
  pointer: string;
  kind: "text";
  label: string;
  max: number;
  min: number;
  required: boolean;
  /** Why the limit exists, shown with a refusal (build 7). */
  why?: string;
  /** A line under the box's name that says what it is, shown all the time. */
  help?: string;
  /** What the typing card's Format row offers for this text; absent means nothing (no Format button). */
  format?: readonly Format[];
  /** Set on the words of a section's own button: whether its design may do without the button, or needs one. */
  ownButton?: "optional" | "needed";
} & Partial<OwnerNames>;
export type EditableImage = { pointer: string; kind: "image"; label: string; shape: ImageShape; required: boolean; altMax: number } & Partial<OwnerNames>;
/** A day (`date`, written YYYY-MM-DD), or a day and a time (`datetime`, YYYY-MM-DDTHH:MM; with `dayAlone` the time may be left out). */
export type EditableDate = { pointer: string; kind: "date" | "datetime"; label: string; required: boolean; dayAlone?: true } & Partial<OwnerNames>;
export type EditableField = EditableText | EditableImage | EditableDate;
/** A document's field (doc-fields.ts): the same kinds; the announcement's last day has no element of its own on a page. */
export type EditableDocField = EditableField;

/** The fields an ask may change: words and photos. A day is only ever picked by the owner. */
export const isAskable = <F extends EditableField>(field: F): field is F & (EditableText | EditableImage) => field.kind === "text" || field.kind === "image";

/** The longest image description a page takes (validate.ts IMAGE_FIELDS). */
export const ALT_MAX = 200;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const escape = (key: string): string => key.replace(/~/g, "~0").replace(/\//g, "~1");

function walk(field: Field, value: unknown, pointer: string, name: string, label: string, out: EditableField[]): void {
  const required = field.required !== false;
  switch (field.kind) {
    case "text": {
      if (field.editInPlace === false || typeof value !== "string") return;
      const format = presetMarks(textPreset(name, field));
      out.push({ pointer, kind: "text", label, max: field.max, min: field.min ?? 1, required, ...(format.length > 0 ? { format } : {}) });
      return;
    }
    case "action":
      if (isRecord(value) && typeof value.label === "string") {
        out.push({ pointer: `${pointer}/label`, kind: "text", label: `${label}: button text`, max: field.labelMax, min: 1, required: true, ...(/^\/[^/]+$/.test(pointer) ? { ownButton: field.required === false ? ("optional" as const) : ("needed" as const) } : {}) });
      }
      return;
    case "image":
      if (isRecord(value) && typeof value.src === "string" && typeof value.alt === "string") {
        out.push({ pointer, kind: "image", label, shape: field.shape, required, altMax: ALT_MAX });
      }
      return;
    case "date":
    case "datetime":
      if (typeof value === "string" || value === undefined) out.push({ pointer, kind: field.kind, label, required, ...(field.kind === "datetime" && field.dayAlone ? { dayAlone: true as const } : {}) });
      return;
    case "object":
      if (isRecord(value)) walkFields(field.fields, value, pointer, `${label}: `, out);
      return;
    case "list":
      if (Array.isArray(value)) {
        value.forEach((entry, index) => walk(field.of, entry, `${pointer}/${index}`, name, `${label} ${index + 1}`, out));
      }
      return;
    default:
      return;
  }
}

function walkFields(fields: Fields, content: Record<string, unknown>, base: string, prefix: string, out: EditableField[]): void {
  for (const [name, field] of Object.entries(fields)) {
    // A section with no last day yet can be given one: its day is offered with no value.
    if (content[name] === undefined && !(base === "" && (field.kind === "date" || field.kind === "datetime") && field.required === false)) continue;
    walk(field, content[name], `${base}/${escape(name)}`, name, `${prefix}${field.label}`, out);
  }
}

/** Every field Edit mode may change in a block's content, in the order its definition lists them. */
export function editableFields(fields: Fields, content: unknown): EditableField[] {
  const out: EditableField[] = [];
  if (isRecord(content)) walkFields(fields, content, "", "", out);
  return out;
}

/** A block's editable fields with the words the owner reads for each (`word`, and `row` inside a list), judged on the values in `content`. */
export function blockFields(type: string, fields: Fields, content: unknown): (EditableField & OwnerNames)[] {
  return distinctNames(editableFields(fields, content).map((field) => ({ ...field, ...ownerNames(field, fields, { type }, valueAt(content, field.pointer)) })));
}

/** The value at an RFC 6901 pointer, or undefined when it goes through something that is not there. */
export function valueAt(root: unknown, pointer: string): unknown {
  if (pointer === "") return root;
  if (!pointer.startsWith("/")) return undefined;
  let current: unknown = root;
  for (const raw of pointer.slice(1).split("/")) {
    const key = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (Array.isArray(current)) {
      if (!/^(0|[1-9][0-9]*)$/.test(key)) return undefined;
      current = current[Number(key)];
    } else if (isRecord(current)) {
      current = Object.prototype.hasOwnProperty.call(current, key) ? current[key] : undefined;
    } else {
      return undefined;
    }
  }
  return current;
}
