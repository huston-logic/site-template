// Which of a page file's sections the page is built from, in order. Pure and import-free apart from ends.ts and the block types,
// so a plain test covers the choice BlockRenderer makes.
import { leftOutAs } from "./ends.ts";
import type { AnyBlockDefinition, BlockInstance } from "./schema.ts";

/** A section that shows: `fileIndex` is its place in the page file, `index` its place on the page, `previous` the one shown above it. `repeats`: a section above it shows the same heading. */
export type ShownSection<Item> = { block: BlockInstance; items: readonly Item[]; fileIndex: number; index: number; previous?: AnyBlockDefinition; repeats?: true };
/** The empty stand-in of a section left out (leftOutAs). */
export type GoneSection = { fileIndex: number; name: string; ended?: string };

type Options<Item> = {
  /** Today (YYYY-MM-DD) in the site's time zone. */
  today: string;
  /** True in a build that carries Edit mode marks: it keeps a stand-in for each section left out. */
  marks: boolean;
  endedWord: string;
  /** The visible items of a list section's collection. */
  itemsOf: (kind: NonNullable<AnyBlockDefinition["collection"]>) => readonly Item[];
  /** The words that name the section's region on the page (region-heading.ts), "" for none. */
  headingOf: (block: BlockInstance, def: AnyBlockDefinition | undefined) => string;
};

/**
 * A section is left out while the owner hides it, after its last day, and (with no stand-in) while its collection has nothing to
 * list, except the post index and a list that shows its own empty text.
 */
export function pageSequence<Item>(blocks: readonly BlockInstance[], definitions: ReadonlyMap<string, AnyBlockDefinition>, { today, marks, endedWord, itemsOf, headingOf }: Options<Item>): ({ shown: ShownSection<Item> } | { gone: GoneSection })[] {
  const out: ({ shown: ShownSection<Item> } | { gone: GoneSection })[] = [];
  let index = 0;
  let previous: AnyBlockDefinition | undefined;
  const headings = new Set<string>();
  blocks.forEach((block, fileIndex) => {
    const def = definitions.get(block.type);
    const left = leftOutAs(block, def, today, endedWord);
    if (left !== null) {
      if (marks) out.push({ gone: { fileIndex, ...left } });
      return;
    }
    const items = def?.collection === undefined ? [] : itemsOf(def.collection);
    if (def?.collection !== undefined && items.length === 0 && def.type !== "post-index" && def.showsWhenEmpty !== true) return;
    const heading = headingOf(block, def);
    const repeats = heading !== "" && headings.has(heading);
    headings.add(heading);
    out.push({ shown: { block, items, fileIndex, index, previous, ...(repeats ? { repeats } : {}) } });
    index += 1;
    previous = def;
  });
  return out;
}
