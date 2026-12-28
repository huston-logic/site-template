// What an ask writes into something new (build 13, 5.3): the words a new section or a new list item takes, as the AI is told them, the
// content they make, and what is still missing. A new section never holds a word of its design's example: what may be left out is, and what a
// design cannot do without is asked of the owner. Pure: the site's own build judges what comes out.
import { CONTACT_PATH, textPreset, presetMarks, type AnyBlockDefinition, type Field, type Fields } from "../../../../src/blocks/schema.ts";
import { plainText } from "../../../../src/lib/marks.ts";
import { isObject } from "../../json.ts";

/** One line of a new thing: `name` is what the AI calls it ("heading", "items/2/question"). */
export interface Take {
  name: string;
  kind: "text" | "photo" | "button" | "day" | "video";
  max?: number;
  required?: true;
  /** In a list: the fewest items it holds, when that is more than one. */
  at_least?: number;
  marks?: readonly string[];
}

/** One line the AI wrote: the words (a photo's description, a button's words), and for a photo its file, for a button where it goes. */
export interface NewWord {
  name: string;
  text: string;
  target: string;
}

/** What a target came to: a photo's src, with its file's name, or a button's link. */
export type Resolved = NewWord & { href?: string; src?: string; file?: string; /** A link inside the words goes to this section, and waits for its address (spots.ts NEW_SPOT). */ spot?: { page: string; block: number } };

const RE_LISTED = /^([A-Za-z][A-Za-z0-9_-]*)\/([1-9][0-9]?)\/([A-Za-z][A-Za-z0-9_-]*)$/;

function takeOf(name: string, key: string, field: Field): Take | null {
  const required = field.required !== false ? { required: true as const } : {};
  if (field.kind === "text") {
    if (field.editInPlace === false) return null;
    const marks = presetMarks(textPreset(key, field));
    return { name, kind: "text", max: field.max, ...required, ...(marks.length > 0 ? { marks } : {}) };
  }
  if (field.kind === "image") return { name, kind: "photo", ...required };
  if (field.kind === "video") return { name, kind: "video", ...required };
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
    const least = field.required !== false && field.min > 1 ? { at_least: field.min } : {};
    return of.kind === "object" ? Object.entries(of.fields).flatMap(([key, inner]) => one(`${name}/n/${key}`, key, inner).map((take) => ({ ...take, ...least }))) : [];
  });
}

/** One line a new thing cannot do without. */
export interface Need {
  /** The line's own name; `list` says which list it is in, and how many items that needs. */
  name: string;
  label: string;
  kind: Take["kind"];
  max?: number;
  marks?: readonly string[];
  list?: { name: string; min: number };
}

export function sectionNeeds(definition: AnyBlockDefinition): Need[] {
  const one = (key: string, field: Field, list?: Need["list"]): Need[] => {
    const take = takeOf(key, key, field);
    return take === null || take.required !== true ? [] : [{ name: key, label: field.label, kind: take.kind, ...(take.max === undefined ? {} : { max: take.max }), ...(take.marks === undefined ? {} : { marks: take.marks }), ...(list ? { list } : {}) }];
  };
  return Object.entries(definition.fields).flatMap(([name, field]): Need[] => {
    if (field.kind !== "list" || name === "buttons") return one(name, field);
    const min = field.required === false ? 0 : field.min;
    return field.of.kind === "object" ? Object.entries(field.of.fields).flatMap(([key, inner]) => one(key, inner, { name, min })) : [];
  });
}

/** The sentences of a design's example. A label of one or two words ("Before") is anyone's, so it is not one of them. */
export function exampleSentences(value: unknown): string[] {
  if (typeof value === "string") return /\S\s+\S+\s+\S/.test(value) ? [value.trim()] : [];
  if (Array.isArray(value)) return value.flatMap(exampleSentences);
  return isObject(value) ? Object.values(value).flatMap(exampleSentences) : [];
}

/** A line that is missing: the word to fill in, and the question that asks for it; a photo cannot be asked for in words. */
export interface MissingLine {
  name: string;
  kind: Take["kind"];
  question: string;
  max?: number;
  marks?: readonly string[];
}

const quoted = (text: string): string => `\u201c${plainText(text).trim()}\u201d`;

/** Every line `words` still leaves out, in the order they stand on the page. `thing` is what the new thing is called. */
export function missingLines(needs: readonly Need[], words: readonly Resolved[], thing: string): MissingLine[] {
  const saying = (name: string): Resolved | undefined => words.find((word) => word.name === name && (word.src !== undefined || word.text.trim() !== ""));
  const heading = (saying("heading") ?? saying("title"))?.text ?? "";
  const line = (need: Need, name: string, anchor: string, next: boolean): MissingLine => {
    const under = anchor === "" ? ` of the new ${thing}` : ` under ${quoted(anchor)}`;
    const question =
      need.kind === "button" ? `What should the button${under} say? It will go to your contact page.`
      : need.kind === "video" ? `What is the YouTube or Vimeo address of the video${under}?`
      : anchor !== "" && !next && (need.name === "text" || need.name === "body") ? `What should it say${under}?`
      : anchor === "" && need.label.toLowerCase() === thing.toLowerCase() ? `What should the new ${thing} say?`
      : `What should the ${next ? "next " : ""}${need.label.toLowerCase()}${under} say?`;
    return { name, kind: need.kind, question, ...(need.max === undefined ? {} : { max: need.max }), ...(need.marks === undefined ? {} : { marks: need.marks }) };
  };
  const seen = new Set<string>();
  return needs.flatMap((need): MissingLine[] => {
    if (need.list === undefined) return saying(need.name) ? [] : [line(need, need.name, need.name === "heading" || need.name === "title" ? "" : (heading === "" ? (words.find((word) => word.src === undefined && word.href === undefined && word.text.trim() !== "")?.text ?? "") : heading), false)];
    const { name, min } = need.list;
    if (seen.has(name)) return [];
    seen.add(name);
    const inside = needs.filter((entry) => entry.list?.name === name);
    const there = [...new Set(words.flatMap((word) => { const match = RE_LISTED.exec(word.name); return match?.[1] === name ? [Number(match[2])] : []; }))].sort((a, b) => a - b);
    while (there.length < min) there.push((there.at(-1) ?? 0) + 1);
    return there.flatMap((at, place) => inside.flatMap((entry) => {
      const full = `${name}/${at}/${entry.name}`;
      if (saying(full)) return [];
      const own = inside.map((other) => (other === entry ? undefined : saying(`${name}/${at}/${other.name}`))).find((word) => word !== undefined && word.src === undefined)?.text;
      return [line(entry, full, own ?? heading, own === undefined && place > 0)];
    }));
  });
}

/** `words` with the owner's own for a missing line. */
export function withLine(words: readonly Resolved[], missing: Pick<MissingLine, "name" | "kind">, said: string): Resolved[] {
  const word: Resolved = { ...(words.find((entry) => entry.name === missing.name) ?? { name: missing.name, target: "" }), text: said };
  return [...words.filter((entry) => entry.name !== missing.name), missing.kind === "button" && word.href === undefined ? { ...word, href: CONTACT_PATH } : word];
}

function valueOf(field: Field, word: Resolved): unknown {
  if (field.kind === "text" || field.kind === "date" || field.kind === "video") return word.text.trim();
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
    // Settings that are not words (how many posts to show) stay as the design has them; its example's words never do.
    else if (field.kind !== "list" && takeOf(name, name, field) === null && from[name] !== undefined) content[name] = structuredClone(from[name]);
    else if (field.required !== false) return no(`${what} has no ${field.label.toLowerCase()} yet`);
  }
  const strange = words.find((entry) => !(entry.name in fields));
  return strange ? no(`${what} has no "${strange.name.slice(0, 40)}"`) : { ok: true, content };
}

/** A new section's content from an ask's words. */
export function sectionContent(definition: AnyBlockDefinition, words: readonly Resolved[]): Made {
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
