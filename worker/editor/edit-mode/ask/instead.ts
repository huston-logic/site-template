// A section made into another kind. An ask can only add a section and take one out, so "put this photo in it", said of a section with no room
// for one, comes as both: the new one beside the old, with its words. That is one change to the owner, and this file tells it from two: what
// the old section holds, what of it the new one keeps, and how the change is said. Pure.
import { looksOf, type AnyBlockDefinition, type Field } from "../../../../src/blocks/schema.ts";
import { ALL_MARKS, plainText, tokenize, type Token } from "../../../../src/lib/marks.ts";
import { isObject } from "../../json.ts";
import type { Resolved } from "./new-words.ts";

/** What a visitor sees in a section, as the draft has it. */
export interface Holds {
  texts: string[];
  photos: { src: string; alt: string }[];
  buttons: { label: string; href: string }[];
  /** What no words of a new section can carry, each as the owner reads it: "its form". */
  more: string[];
}

/** The section another one takes the place of. */
export interface Instead {
  key: string;
  says: string;
  /** Its whole name, where another part says the same. */
  called?: string;
  /** The new kind, by its own title; or the design, when the kind stays. */
  into: { kind: string } | { design: string };
  /** How many photos it did not have before. */
  photos: number;
  /** What the new one leaves out, and the words it brings, each as it is said. */
  lost: string[];
  fresh: string[];
}

const str = (value: unknown): string => (typeof value === "string" ? value : "");

/** The parts of a section that its words and photos do not carry. */
const MORE: Partial<Record<Field["kind"], string>> = { audio: "its recording", form: "its form", date: "its last day", datetime: "its day", "catalog-item": "the piece it shows" };

export function holdsOf(definition: AnyBlockDefinition | undefined, content: unknown): Holds {
  const out: Holds = { texts: [], photos: [], buttons: [], more: definition?.collection === undefined ? [] : [`the ${definition.collection} it shows`] };
  const walk = (field: Field, value: unknown): void => {
    if (value === undefined || value === null || value === "") return;
    const more = MORE[field.kind];
    if (more !== undefined) out.more.push(...(out.more.includes(more) ? [] : [more]));
    else if (field.kind === "video" || (field.kind === "text" && field.editInPlace !== false)) out.texts.push(str(value));
    else if (field.kind === "image" && isObject(value)) out.photos.push({ src: str(value.src), alt: str(value.alt) });
    else if (field.kind === "action" && isObject(value)) out.buttons.push({ label: str(value.label), href: str(value.href) });
    else if (field.kind === "list" && Array.isArray(value)) value.forEach((entry) => walk(field.of, entry));
    else if (field.kind === "object" && isObject(value)) for (const [name, inner] of Object.entries(field.fields)) walk(inner, value[name]);
  };
  if (isObject(content)) for (const [name, field] of Object.entries(definition?.fields ?? {})) walk(field, content[name]);
  return out;
}

const plain = (text: string): string => plainText(text).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").trim();
/** A text by its sentences, so that two paragraphs written as one, or one as two, still count as kept. */
const sentences = (text: string): string[] => plain(text).split(/(?<=[.!?])\s+/).filter((part) => /[\p{L}\p{N}]/u.test(part));

/** The sentences of `these` that are not among `those`. Each place is used once, the longest first, so a small "Cakes" is not found inside "Our wedding cakes". */
function notIn(these: readonly string[], those: readonly string[]): string[] {
  let pool = those.map((text) => plain(text).toLowerCase()).join("\n");
  const missing = new Set<string>();
  const all = these.flatMap(sentences);
  for (const part of [...all].sort((a, b) => b.length - a.length)) {
    const letters = part.toLowerCase().replace(/[.!?,;:]+$/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const found = new RegExp(`(?<![\\p{L}\\p{N}])${letters}(?![\\p{L}\\p{N}])`, "u").exec(pool);
    if (found) pool = `${pool.slice(0, found.index)}\n${pool.slice(found.index + found[0].length)}`;
    else missing.add(part);
  }
  return all.filter((part) => missing.has(part));
}

/** A photo by the owner's file it is, whether that is on the site yet or not; else by its own address. */
const photoId = (src: string): string => /^(?:upload:|\/images\/uploads\/)([a-z0-9]+)/.exec(src)?.[1] ?? src;

function linksOf(text: string): { href: string; words: string }[] {
  const find = (token: Token): { href: string; words: string }[] => {
    if (token.kind === "list") return token.items.flatMap((item) => item.flatMap(find));
    return token.kind === "link" ? [{ href: token.href, words: token.children.map((child) => ("value" in child ? child.value : "")).join("") }] : [];
  };
  return tokenize(text, ALL_MARKS).flatMap(find);
}

const quoted = (text: string): string => { const said = plain(text); return `\u201c${said.length > 60 ? `${said.slice(0, 59).trimEnd()}\u2026` : said}\u201d`; };

/** What a new section with these words keeps, loses and adds; null when it keeps none of the old one's words or photos: then they are two changes. */
export function insteadOf(old: { key: string; says: string; called?: string; type: string; holds: Holds }, made: { type: string; title: string; variant: string; looks?: string; words: readonly Resolved[] }): Instead | null {
  const { holds } = old;
  const texts = made.words.filter((word) => word.src === undefined && word.href === undefined).map((word) => word.text);
  const photos = made.words.flatMap((word) => (word.src === undefined ? [] : [photoId(word.src)]));
  const gone = notIn(holds.texts, texts);
  const without = holds.photos.filter((photo) => !photos.includes(photoId(photo.src)));
  if (gone.length === holds.texts.flatMap(sentences).length && without.length === holds.photos.length) return null;
  const goes = new Set([...made.words.flatMap((word) => word.href ?? []), ...texts.flatMap(linksOf).map((link) => link.href)]);
  return {
    key: old.key,
    says: old.says,
    ...(old.called === undefined ? {} : { called: old.called }),
    into: made.type === old.type ? { design: looksOf({ name: made.variant, looks: made.looks }) } : { kind: made.title.charAt(0).toLowerCase() + made.title.slice(1) },
    photos: photos.filter((id) => !holds.photos.some((photo) => photoId(photo.src) === id)).length,
    lost: [
      ...gone.map(quoted),
      ...holds.texts.flatMap(linksOf).filter((link) => !goes.has(link.href)).map((link) => `the link on ${quoted(link.words)}`),
      ...without.map((photo) => (photo.alt.trim() === "" ? "its photo" : `the photo ${quoted(photo.alt)}`)),
      ...holds.buttons.filter((button) => !made.words.some((word) => word.href === button.href && plain(word.text) === plain(button.label))).map((button) => `the button ${quoted(button.label)}`),
      ...holds.more,
    ],
    fresh: notIn(texts, holds.texts).map(quoted),
  };
}

const several = (parts: readonly string[]): string => {
  const said = parts.length > 4 ? [...parts.slice(0, 3), `${parts.length - 3} more`] : [...parts];
  return said.length === 1 ? said[0] : `${said.slice(0, -1).join(", ")} and ${said[said.length - 1]}`;
};

/** The change in one line: as it will be, or as it is once made. What is lost is always named. */
export function insteadLine({ says, called, into, photos, lost, fresh }: Instead, made: boolean): string {
  const it = called ?? quoted(says);
  const first = it.charAt(0).toUpperCase() + it.slice(1);
  const mine = photos === 1 ? "your photo" : `your ${photos} photos`;
  const taken = lost.length === 0 ? "" : `. This ${made ? "was" : "is"} taken out: ${several(lost)}`;
  if (photos > 0 && fresh.length === 0) return `${made ? `${mine.charAt(0).toUpperCase()}${mine.slice(1)} ${photos === 1 ? "is" : "are"} in ${it} now` : `Put ${mine} in ${it}`}${taken}`;
  const what =
    "design" in into ? (made ? `${first} has ${into.design} now` : `Give ${it} ${into.design}`)
    : made ? `${first} is another kind of part now: ${into.kind}` : `Turn ${it} into another kind of part: ${into.kind}`;
  const brought = [...(photos > 0 ? [mine] : []), ...(fresh.length > 0 ? [`these new words: ${several(fresh)}`] : [])];
  return `${what}${brought.length === 0 ? "" : `, with ${brought.join(" and ")}`}${taken}`;
}
