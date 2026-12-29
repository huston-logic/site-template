// What a part of a page, or one entry of its lists, is called to the owner: by what a visitor reads on it, and by which one it is where two read
// the same. One rule for "Your changes", Undo and everything an ask says. Pure.
import { plainText } from "../lib/marks.ts";
import { cutAtWord } from "./owner-words.ts";

/** What an entry can be told by: the first words on it, and what its first photo shows, which only someone who can't see it is told. */
export interface OnIt {
  words: string;
  shows: string;
}

export function onIt(fields: readonly { kind: string; value: unknown }[]): OnIt {
  const first = (texts: unknown[]): string => plainText(texts.find((text): text is string => typeof text === "string" && text.trim() !== "") ?? "").trim();
  return {
    words: first(fields.flatMap(({ kind, value }) => (kind === "text" ? [value] : []))),
    shows: first(fields.flatMap(({ kind, value }) => (kind === "image" && typeof value === "object" && value !== null ? [(value as { alt?: unknown }).alt] : []))),
  };
}

const NTH = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const nth = (at: number): string => NTH[at] ?? `number ${at + 1}`;
const NAME_LETTERS = 60;
const SHOWS_LETTERS = 60;

/** Words as a name inside a sentence: in quotes, cut, and without the full stop a caption ends with. */
export function called(words: string): string {
  const said = plainText(words).replace(/\s+/g, " ").trim().replace(/(?<=[^.])\.$/, "");
  return `“${said.length > NAME_LETTERS ? `${said.slice(0, NAME_LETTERS - 1).trimEnd()}…` : said}”`;
}

/** An entry with nothing to read on it: its place and its part first, then, short, what its photo shows. */
export const byItsPlace = (word: string, place: number, part: string, shows: string): string =>
  `${word.toLowerCase()} ${place}${part === "" ? "" : ` in ${part}`}${shows === "" ? "" : ` (${called(cutAtWord(shows, SHOWS_LETTERS))})`}`;

/** One of several things in the order a visitor meets them. `copy`: it is a copy that is not published yet. */
export interface Named {
  words: string;
  copy: boolean;
}

const same = (a: string, b: string): boolean => called(a).toLowerCase() === called(b).toLowerCase();

/** Which one of several with the same words: "the second " goes before its name, " (the copy)" after it. */
export type Which = { before: string; after: string } | null;

/** For each, which one it is; null for one that stands alone. */
export function whichOf(all: readonly Named[]): Which[] {
  return all.map((one) => {
    const alike = all.filter((other) => other.words !== "" && same(other.words, one.words));
    if (alike.length < 2) return null;
    // One that only repeats another new one is no copy of something on the site: which of them it is says enough.
    return { before: `the ${nth(alike.indexOf(one))} `, after: !one.copy || alike.every((other) => other.copy) ? "" : alike.filter((other) => other.copy).length > 1 ? " (a copy)" : " (the copy)" };
  });
}

/** An entry by the words on it: "the photo “Almond slices”", "the second question “Is there parking?” (the copy)". */
export const entryCalled = (word: string, words: string, which: Which): string => `${which?.before ?? "the "}${word.toLowerCase()} ${called(words)}${which?.after ?? ""}`;

/** An item of a list inside a sentence, by the words on it: "your post “Fresh bread”", "the team member “Ann”"; with none known it is only what it is, never its file name. */
export const itemNamed = (kind: string, word: string, name: string | undefined): string => `${kind === "posts" ? "your" : "the"} ${word}${(name ?? "").trim() === "" ? "" : ` ${called(name ?? "")}`}`;

/** Each part of a page by its name where its words alone don't say which it is; undefined where they do. Only parts in the same state are mixed up: one that was taken out is spoken of only to put it back. */
export function partNames(parts: readonly { key: string; heading: string; title: string; removed: boolean; copyOf?: string }[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const removed of [false, true]) {
    const mine = parts.filter((part) => part.removed === removed).map((part) => ({ key: part.key, words: part.heading.trim() || part.title, copy: part.copyOf !== undefined }));
    whichOf(mine).forEach((which, at) => { if (which) out.set(mine[at].key, `${which.before}${called(mine[at].words)}${which.after}`); });
  }
  return out;
}
