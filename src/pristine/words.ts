// How an owner's words are kept tidy and what is worth a warning about them (build 12, "Pristine by construction"). Imports only
// price.ts, so the Worker, the browser (HLPristine) and the tests run one copy.
import { plainText } from "../lib/marks.ts";
import { parsePrice } from "./price.ts";

/** Everything that breaks a line, a tab included. A non-breaking space is not here: someone put it there to hold two words together. */
const BREAKS = /[\t\n\v\f\r\u0085\u2028\u2029]+/g;
const CLOSERS: Record<string, string> = { ")": "(", "]": "[", "}": "{" };

/** The spaces straight inside each matched pair of brackets come off. A lone bracket (a ":(") is left alone, so no words are joined. */
function closeUp(text: string): string {
  const open: { char: string; at: number }[] = [];
  const drop = new Set<number>();
  for (let at = 0; at < text.length; at += 1) {
    const char = text[at];
    if (char === "(" || char === "[" || char === "{") open.push({ char, at });
    const opener = CLOSERS[char];
    if (opener === undefined) continue;
    const match = open.map((entry) => entry.char).lastIndexOf(opener);
    if (match === -1) continue;
    for (let i = open[match].at + 1; text[i] === " "; i += 1) drop.add(i);
    for (let i = at - 1; text[i] === " "; i -= 1) drop.add(i);
    open.length = match;
  }
  return drop.size === 0 ? text : text.split("").filter((_, at) => !drop.has(at)).join("");
}

const tidyLine = (text: string): string => closeUp(text.replace(BREAKS, " ").replace(/ {2,}/g, " ").trim());

/**
 * Line breaks and tabs to one space, runs of spaces to one, none at the ends or just inside brackets. Marks stay. A long text
 * (`lines`) keeps its new lines, each tidied on its own, with at most one empty line between two and none at the ends.
 */
export function tidyWords(text: string, lines = false): string {
  if (!lines) return tidyLine(text);
  return text
    .split(/\r\n|[\n\r\u2028\u2029]/)
    .map(tidyLine)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+|\n+$/g, "");
}

export type WordsWarning = { id: "caps" | "placeholder" | "zero-price"; line: string; fix?: { label: string; value: string } };

const PLACEHOLDER = /\[\[[^[\]]*\]\]/g;
/** A link's address in words, which is left as written when the words are recased. */
const ADDRESS = /(?<=\]\()[^\s()]+(?=\))/g;
/** A private-use character that stands for a placeholder or an address while the words around it are recased. */
const HELD = "\uE000";

function allCapitals(text: string): boolean {
  const words = text.replace(PLACEHOLDER, " ").split(/\s+/).filter((word) => /\p{L}/u.test(word));
  const all = words.join("");
  return words.length >= 2 && (all.match(/\p{L}/gu)?.length ?? 0) >= 8 && /\p{Lu}/u.test(all) && !/\p{Ll}/u.test(all);
}

/** A lone "i", which English writes "I" ("I'm" too). Not the one in "i.e.", or a letter after a dot or an apostrophe. */
const LONE_I = /(?<![\p{L}\p{N}.'’])i(?![\p{L}\p{N}]|\.\p{L})/gu;

/** `text` with each of `names` written as given, wherever it stands as whole words in any case. Longer names go first. */
function asWritten(text: string, names: readonly string[]): string {
  let out = text;
  for (const name of [...names].sort((a, b) => b.length - a.length)) {
    if (name.trim() === "" || name.includes("[[")) continue;
    const escaped = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "giu"), () => name.trim());
  }
  return out;
}

/** Lower case, then a capital on the first letter of the text, of each line and of each sentence, "I" and the names in `keep`. Placeholders keep their own letters. */
function sentenceCase(text: string, keep: readonly string[]): string {
  const kept = new RegExp(`${PLACEHOLDER.source}|${ADDRESS.source}`, "g");
  const held = text.match(kept) ?? [];
  let next = 0;
  const cased = text
    .replace(kept, HELD)
    .toLowerCase()
    // A letter after a digit belongs to the number ("1st", "24 hour"). The dot that ends "i.e." or "a.m." does not end a sentence.
    .replace(/(^|(?<!\.\p{L})[.!?](?:\*\*|\*|==)? )([^\p{L}\p{N}\uE000]*)(\p{L})/gmu, (_, start: string, between: string, letter: string) => start + between + letter.toUpperCase())
    .replace(LONE_I, "I");
  return asWritten(cased, keep).replace(/\uE000/g, () => held[next++] ?? "");
}

/** A price of nothing, read as the price card reads it (price.ts): an example left as it came. A sentence with a "$0" in it is the owner's. */
export function isZeroPrice(text: string): boolean {
  const price = parsePrice(plainText(text).trim());
  if (price === null || price.number !== 0 || !/[$\u00a3\u20ac]/.test(price.before + price.after)) return false;
  const [before, after] = [price.before, price.after].map((side) => side.replace(/[$\u00a3\u20ac]/g, "").trim());
  return /^(?:from)?$/i.test(before) && /^(?:each|per \S+|\/ ?\S+)?$/i.test(after);
}

/**
 * What is worth one line about these words, never a refusal. `word` is what the thing is called ("Headline"); `keep` holds the
 * names the capitals fix writes as the site does (the business's own name).
 */
export function wordsWarnings(text: string, word: string, keep: readonly string[] = []): WordsWarning[] {
  void word; // No line names the thing yet: the screen that lists warnings puts its word beside each one.
  const found: WordsWarning[] = [];
  const placeholder = text.match(PLACEHOLDER)?.[0];
  if (placeholder !== undefined) found.push({ id: "placeholder", line: `This still says ${placeholder}.` });
  if (isZeroPrice(text)) found.push({ id: "zero-price", line: "This price is still the example's. Type the real one." });
  const calm = allCapitals(text) ? sentenceCase(text, keep) : text;
  // Nothing to change (a name the site itself writes in capitals) is nothing to say.
  if (calm !== text) found.push({ id: "caps", line: "This is all capitals. It reads as shouting.", fix: { label: "Use normal capitals", value: calm } });
  return found;
}
