// What Edit mode may change in one block (design E4): every text field, every button's label and every image, inside
// objects and lists, where the content holds a value. Import-free apart from the block schema's types and the owner words, so the Worker,
// the content check and tests share it. Pointers are RFC 6901, relative to the block's `content`.
import type { Field, Fields, ImageShape } from "../blocks/schema.ts";
import { distinctNames, ownerNames, type OwnerNames } from "./owner-words.ts";

/** The formats the typing card may offer for a text (build 10, T6). The content check allows only **bold** in block text. */
export type Format = "bold";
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
} & Partial<OwnerNames>;
export type EditableImage = { pointer: string; kind: "image"; label: string; shape: ImageShape; required: boolean; altMax: number } & Partial<OwnerNames>;
/** A date (YYYY-MM-DD) or null for none, only in a document: the announcement's last day. No element on a page is marked with it. */
export type EditableDate = { pointer: string; kind: "date"; label: string; required: boolean } & Partial<OwnerNames>;
export type EditableField = EditableText | EditableImage;
/** A document's field (doc-fields.ts): a page's kinds, and a date. */
export type EditableDocField = EditableField | EditableDate;

/** The longest image description a page takes (validate.ts IMAGE_FIELDS). */
export const ALT_MAX = 200;

/** Block text goes through `Text`, which draws **bold**. A text drawn without it (a button's words) takes no format; the other editable texts (the page's search words, the menu name, the business details) never list one. */
export const FORMAT_ALLOWED: readonly Format[] = ["bold"];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const escape = (key: string): string => key.replace(/~/g, "~0").replace(/\//g, "~1");

function walk(field: Field, value: unknown, pointer: string, label: string, out: EditableField[]): void {
  const required = field.required !== false;
  switch (field.kind) {
    case "text":
      if (field.editInPlace === false) return;
      if (typeof value === "string") out.push({ pointer, kind: "text", label, max: field.max, min: field.min ?? 1, required, ...(/\/buttonLabel$/.test(pointer) ? {} : { format: FORMAT_ALLOWED }) });
      return;
    case "action":
      if (isRecord(value) && typeof value.label === "string") {
        out.push({ pointer: `${pointer}/label`, kind: "text", label: `${label}: button text`, max: field.labelMax, min: 1, required: true });
      }
      return;
    case "image":
      if (isRecord(value) && typeof value.src === "string" && typeof value.alt === "string") {
        out.push({ pointer, kind: "image", label, shape: field.shape, required, altMax: ALT_MAX });
      }
      return;
    case "object":
      if (isRecord(value)) walkFields(field.fields, value, pointer, `${label}: `, out);
      return;
    case "list":
      if (Array.isArray(value)) {
        value.forEach((entry, index) => walk(field.of, entry, `${pointer}/${index}`, `${label} ${index + 1}`, out));
      }
      return;
    default:
      return;
  }
}

function walkFields(fields: Fields, content: Record<string, unknown>, base: string, prefix: string, out: EditableField[]): void {
  for (const [name, field] of Object.entries(fields)) {
    if (content[name] === undefined) continue;
    walk(field, content[name], `${base}/${escape(name)}`, `${prefix}${field.label}`, out);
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
