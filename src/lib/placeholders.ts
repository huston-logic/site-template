import { tokenize as readMarks } from "./marks.ts";

export type TextToken =
  | { kind: "text"; value: string }
  | { kind: "bold"; value: string }
  | { kind: "placeholder"; value: string };

/**
 * Splits content strings into plain text, **bold** runs and [[placeholder]] markers; the other marks stay as typed (src/lib/marks.ts
 * reads them all). Output is rendered as React text nodes only; never as HTML.
 */
export function tokenize(input: string): TextToken[] {
  return readMarks(input, ["bold"]) as TextToken[];
}
