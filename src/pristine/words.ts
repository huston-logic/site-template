// How an owner's words are kept tidy and what is worth a warning about them (build 12, "Pristine by construction"). No imports,
// so the Worker, the demo bundle (window.HLPristine) and the tests run one copy.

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

/** Line breaks and tabs to one space, runs of spaces to one, none at the ends or just inside brackets. `**` marks stay. */
export function tidyWords(text: string): string {
  return closeUp(text.replace(BREAKS, " ").replace(/ {2,}/g, " ").trim());
}

export type WordsWarning = { id: "caps" | "placeholder" | "zero-price"; line: string; fix?: { label: string; value: string } };

const PLACEHOLDER = /\[\[[^[\]]*\]\]/g;
/** A private-use character that stands for a placeholder while the words around it are recased. */
const HELD = "\uE000";

function allCapitals(text: string): boolean {
  const words = text.replace(PLACEHOLDER, " ").split(/\s+/).filter((word) => /\p{L}/u.test(word));
  const all = words.join("");
  return words.length >= 2 && (all.match(/\p{L}/gu)?.length ?? 0) >= 8 && /\p{Lu}/u.test(all) && !/\p{Ll}/u.test(all);
}

/** Lower case, then a capital on the first letter of the text and of each sentence. Placeholders keep their own letters. */
function sentenceCase(text: string): string {
  const held = text.match(PLACEHOLDER) ?? [];
  let next = 0;
  return text
    .replace(PLACEHOLDER, HELD)
    .toLowerCase()
    .replace(/(^|[.!?](?:\*\*)? )([^\p{L}\uE000]*)(\p{L})/gu, (_, start: string, between: string, letter: string) => start + between + letter.toUpperCase())
    .replace(/\uE000/g, () => held[next++] ?? "");
}

/** A price of nothing: an example left as it came. */
const ZERO_PRICE = /^(?:from\s+)?\$\s*0+(?:\.0+)?$/i;

/** What is worth one line about these words, never a refusal. `word` is what the thing is called ("Headline"). */
export function wordsWarnings(text: string, word: string): WordsWarning[] {
  void word; // No line names the thing yet: the screen that lists warnings puts its word beside each one.
  const found: WordsWarning[] = [];
  const placeholder = text.match(PLACEHOLDER)?.[0];
  if (placeholder !== undefined) found.push({ id: "placeholder", line: `This still says ${placeholder}.` });
  if (ZERO_PRICE.test(text.replace(/\*\*/g, "").trim())) found.push({ id: "zero-price", line: "This price still says $00." });
  if (allCapitals(text)) found.push({ id: "caps", line: "This is all capitals. It reads as shouting.", fix: { label: "Use normal capitals", value: sentenceCase(text) } });
  return found;
}
