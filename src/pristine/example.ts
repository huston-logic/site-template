// The words a design comes with, still standing in something the owner added (build 12, "Pristine by construction"). Imports only words.ts, so the
// Worker, the browser (HLPristine) and the tests run one copy. Only ever asked about a part or an item added in the draft: words on the
// live site are the owner's, whatever they say.
import { isZeroPrice } from "./words.ts";

/** One text of the added part: its pointer in the part, what the owner calls it, and the words now. */
export type AddedLine = { pointer: string; word: string; text: string };
/** One field of the design's example, by its pointer. */
export type ExampleField = { pointer: string; value: unknown };
export type ExampleWarning = AddedLine & { id: "example"; line: string };

/** A place in a list, original or added, stands for every place in it: an item moved or added keeps its example's words. */
const shape = (pointer: string): string => pointer.replace(/\/@?\d+(?=\/|$)/g, "/#");

/** An example's price and a placeholder have a line of their own (words.ts). */
const saidElsewhere = (text: string): boolean => /\[\[[^[\]]*\]\]/.test(text) || isZeroPrice(text);

/** At most one warning for a part: the one line that still holds the example's words, or how many do, at the first of them. */
export function exampleWarnings(lines: readonly AddedLine[], example: readonly ExampleField[]): ExampleWarning[] {
  const known = new Set(example.flatMap((field) => (typeof field.value === "string" && field.value.trim() !== "" ? [`${shape(field.pointer)}\n${field.value.trim()}`] : [])));
  const left = lines.filter((entry) => !saidElsewhere(entry.text) && known.has(`${shape(entry.pointer)}\n${entry.text.trim()}`));
  if (left.length === 0) return [];
  const line = left.length === 1 ? "These are still the example's words. Type your own, or take the line out." : `This new part still has ${left.length} lines of example words.`;
  return [{ ...left[0], id: "example", line }];
}

/**
 * A page made in the draft that holds its name and nothing else: one line, or null. `parts` says how many lines and pictures each part
 * on it holds; the top part comes with one, the page's name.
 */
export function nameOnlyWarning(parts: readonly number[]): { id: "name-only"; line: string } | null {
  if (parts.length > 1 || (parts[0] ?? 0) > 1) return null;
  return { id: "name-only", line: "This new page has only its name so far. Add a part to it, or it will look empty." };
}
