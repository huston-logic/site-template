// How many lines each kind of words may take before it reads badly, and the sentence for it (build 12, "Pristine by
// construction"). Data and wording only: nothing here measures a page. No imports.

export const LINES: Record<string, { phone: number; wide: number }> = {
  Headline: { phone: 4, wide: 3 },
  "Small heading": { phone: 2, wide: 1 },
  Button: { phone: 2, wide: 1 },
  Name: { phone: 2, wide: 2 },
  Role: { phone: 2, wide: 2 },
  Price: { phone: 2, wide: 2 },
  Date: { phone: 2, wide: 2 },
  Title: { phone: 2, wide: 2 },
};

/** The one line for words that run past their box or past their lines, or null. A kind not in LINES takes any number of lines. */
export function fitWarning(word: string, at: "phone" | "wide", m: { lines: number; overflow: boolean }): string | null {
  const kind = word.toLowerCase();
  const where = at === "phone" ? "on a phone" : "on a wide screen";
  if (m.overflow) return `This ${kind}'s words don't fit ${where}.`;
  if (!Object.hasOwn(LINES, word) || m.lines <= LINES[word][at]) return null;
  return `This ${kind} runs to ${m.lines} lines ${where}. Shorter reads better.`;
}
