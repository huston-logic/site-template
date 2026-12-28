// What an ask writes into something new (build 13, 5.3): the words a new section or a new list item takes, as the AI is told them, and the
// content they make. A new section keeps nothing of its design's example that may be left out, so nobody's site says what its owner never
// did; what a design cannot do without keeps the example, which Publish warns about. Pure: the site's own build judges what comes out.
import { textPreset, presetMarks, type AnyBlockDefinition, type Field, type Fields } from "../../../../src/blocks/schema.ts";
import { isObject } from "../../json.ts";

/** One line of a new thing: `name` is what the AI calls it ("heading", "items/2/question"). */
export interface Take {
  name: string;
  kind: "text" | "photo" | "button" | "day";
  max?: number;
  required?: true;
  marks?: readonly string[];
}

/** One line the AI wrote: the words (a photo's description, a button's words), and for a photo its file, for a button where it goes. */
export interface NewWord {
  name: string;
  text: string;
  target: string;
}

/** What a target came to: a photo's src, with its file's name, or a button's link. */
export type Resolved = NewWord & { href?: string; src?: string; file?: string };

const RE_LISTED = /^([A-Za-z][A-Za-z0-9_-]*)\/([1-9][0-9]?)\/([A-Za-z][A-Za-z0-9_-]*)$/;

function takeOf(name: string, key: string, field: Field): Take | null {
  const required = field.required !== false ? { required: true as const } : {};
  if (field.kind === "text") {
    if (field.editInPlace === false) return null;
    const marks = presetMarks(textPreset(key, field));
    return { name, kind: "text", max: field.max, ...required, ...(marks.length > 0 ? { marks } : {}) };
  }
  if (field.kind === "image") return { name, kind: "photo", ...required };
  if (field.kind === "action") return { name, kind: "button", max: field.labelMax, ...required };
  return field.kind === "date" ? { name, kind: "day", ...required } : null;
}

/** The lines a new section of this design takes; a list's are named once, with "n" for the item's number. The row of buttons is left out: a new section has room for its own. */
export function sectionTakes(definition: AnyBlockDefinition): Take[] {
  const one = (name: string, key: string, field: Field): Take[] => {
    const take = takeOf(name, key, field);
    return take === null ? [] : [take];
  };
  return Object.entries(definition.fields).flatMap(([name, field]): Take[] => {
    if (field.kind !== "list" || name === "buttons") return one(name, name, field);
    const of = field.of;
    return of.kind === "object" ? Object.entries(of.fields).flatMap(([key, inner]) => one(`${name}/n/${key}`, key, inner)) : [];
  });
}

function valueOf(field: Field, word: Resolved): unknown {
  if (field.kind === "text" || field.kind === "date") return word.text.trim();
  if (field.kind === "image") return word.src === undefined ? undefined : { src: word.src, alt: word.text.trim() };
  if (field.kind === "action") return word.href === undefined ? undefined : { label: word.text.trim(), href: word.href };
  return undefined;
}

type Made = { ok: true; content: Record<string, unknown> } | { ok: false; problem: string };
const no = (problem: string): Made => ({ ok: false, problem });

function fill(fields: Fields, example: unknown, words: readonly Resolved[], what: string, nested: Record<string, unknown> = {}): Made {
  const from = isObject(example) ? example : {};
  const content: Record<string, unknown> = {};
  for (const [name, field] of Object.entries(fields)) {
    if (name in nested) { content[name] = nested[name]; continue; }
    const word = words.find((entry) => entry.name === name);
    const given = word ? valueOf(field, word) : undefined;
    if (word && given === undefined) return no(`the ${field.label.toLowerCase()} of ${what} did not say which file or place it means`);
    if (given !== undefined && given !== "") content[name] = given;
    // Settings that are not words (how many posts to show) and what the design cannot do without stay as the example has them.
    else if (from[name] !== undefined && (field.required !== false || takeOf(name, name, field) === null) && field.kind !== "list") content[name] = structuredClone(from[name]);
    else if (field.kind === "list" && field.required !== false && from[name] !== undefined) content[name] = structuredClone(from[name]);
  }
  const strange = words.find((entry) => !(entry.name in fields));
  return strange ? no(`${what} has no "${strange.name.slice(0, 40)}"`) : { ok: true, content };
}

/** A new section's content from the AI's words; with none, its design's example, as a tap adds it. */
export function sectionContent(definition: AnyBlockDefinition, words: readonly Resolved[]): Made {
  if (words.length === 0) return { ok: true, content: structuredClone(definition.example) as Record<string, unknown> };
  const lists: Record<string, unknown> = {};
  const listed = words.flatMap((word) => { const match = RE_LISTED.exec(word.name); return match ? [{ list: match[1], at: Number(match[2]), word: { ...word, name: match[3] } }] : []; });
  for (const name of new Set(listed.map((entry) => entry.list))) {
    const field = definition.fields[name];
    if (field?.kind !== "list" || field.of.kind !== "object" || name === "buttons") return no(`this kind of part has no "${name}"`);
    const sample: unknown = isObject(definition.example) && Array.isArray(definition.example[name]) ? definition.example[name][0] : undefined;
    const items: unknown[] = [];
    for (const at of [...new Set(listed.filter((entry) => entry.list === name).map((entry) => entry.at))].sort((a, b) => a - b)) {
      const made = fill(field.of.fields, sample, listed.filter((entry) => entry.list === name && entry.at === at).map((entry) => entry.word), field.of.label.toLowerCase());
      if (!made.ok) return made;
      items.push(made.content);
    }
    lists[name] = items;
  }
  return fill(definition.fields, definition.example, words.filter((word) => !RE_LISTED.test(word.name)), "the new part", lists);
}

/** A new list item as `add-item` takes it, or a new button. */
export function itemContent(words: readonly Resolved[]): Record<string, unknown> {
  return Object.fromEntries(words.map((word) => [word.name, word.src !== undefined ? { src: word.src, alt: word.text.trim() } : word.href !== undefined ? { label: word.text.trim(), href: word.href } : word.text.trim()]));
}
