import { INLINE_MARKS, tokenize } from "@/lib/marks";
import { Marks } from "./Marks";

/** Renders a content string as React text: **bold**, *italic*, links, ==accent== and visible [[placeholders]] (src/lib/marks.ts). */
export function Text({ children }: { children: string }) {
  return <Marks tokens={tokenize(children, INLINE_MARKS)} />;
}
