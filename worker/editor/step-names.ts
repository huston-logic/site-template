// What the words of an Undo or Redo step may never hold: the name of a file, an address or a key of ours. Test support only.

/** The owner's own words are theirs, whatever they hold: what stands in quotes is left out, and so is what "everywhere" changed. */
const said = (label: string): string => (label.startsWith("everywhere: ") ? "" : label.replace(/“[^”]*(?:”|$)/g, "“”"));

/** Hyphenated words that are plain English in a label. */
const ENGLISH = new Set(["per-person"]);

/** What in a step's label is not an owner's word, or null when all of it is. */
export function notAnOwnersWord(label: string): string | null {
  const words = said(label);
  const coded = /(?:item|settings):|\b[a-z]+\/[a-z0-9-]+|(?:^|\s)\/\S*|@\w+|\b[a-z]+[A-Z]\w*|_|\bundefined\b|\bnull\b|\[object/.exec(words);
  if (coded) return coded[0];
  return (words.match(/\b[a-z0-9]+(?:-[a-z0-9]+)+\b/g) ?? []).find((word) => !ENGLISH.has(word)) ?? null;
}
