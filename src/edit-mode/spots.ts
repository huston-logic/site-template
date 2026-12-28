// The sections of a page a button can go to, and the address a section gets when it has none (build 13, pull request 2). The Worker's
// draft and the demo build share it. It imports only the marks' reader (lib/marks.ts), which imports nothing, and the block schema's types.
import type { AnyBlockDefinition } from "../blocks/schema.ts";
import { plainText } from "../lib/marks.ts";

/** The pieces of a draft edit this file reads. */
export interface SpotChange {
  page: string;
  pointer: string;
  value: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** A page's file and its sections, as far as this file needs them. */
export interface PageLike {
  path: string;
  blocks: readonly unknown[];
  /** The sections the draft takes out or hides, by their place in the file. */
  gone?: ReadonlySet<number>;
}

export interface Spot {
  page: string;
  block: number;
  heading: string;
  /** The section's address, when it has one. */
  anchor: string | null;
}

const editAt = (edits: readonly SpotChange[], page: string, pointer: string): SpotChange | undefined => [...edits].reverse().find((edit) => edit.page === page && edit.pointer === pointer);

function anchorOf(page: string, index: number, block: Record<string, unknown>, definition: AnyBlockDefinition, edits: readonly SpotChange[]): string | null {
  if (definition.fixedAnchor !== undefined) return definition.fixedAnchor;
  if (typeof block.anchor === "string") return block.anchor;
  const made = editAt(edits, page, `/blocks/${index}/anchor`)?.value;
  return typeof made === "string" ? made : null;
}

/** The sections of a page a button can go to: each by the words at its top, never the top of the page and never one that is hidden. */
export function spotsOf(page: PageLike, registry: readonly AnyBlockDefinition[], edits: readonly SpotChange[]): Spot[] {
  return page.blocks.flatMap((block, index): Spot[] => {
    if (!isRecord(block) || !isRecord(block.content) || page.gone?.has(index) === true) return [];
    const definition = registry.find((entry) => entry.type === block.type);
    if (!definition || definition.placement.position === "first") return [];
    const name = "heading" in block.content ? "heading" : "title";
    const typed = editAt(edits, page.path, `/blocks/${index}/content/${name}`)?.value;
    const heading = plainText(typeof typed === "string" ? typed : typeof block.content[name] === "string" ? block.content[name] : "").replace(/\s+/g, " ").trim();
    return heading === "" ? [] : [{ page: page.path, block: index, heading, anchor: anchorOf(page.path, index, block, definition, edits) }];
  });
}

/** Every address a page's sections have, taken out ones too: a new one must be none of these. */
export function anchorsOn(page: PageLike, registry: readonly AnyBlockDefinition[], edits: readonly SpotChange[]): Set<string> {
  return new Set(
    page.blocks.flatMap((block, index) => {
      if (!isRecord(block)) return [];
      const definition = registry.find((entry) => entry.type === block.type);
      const found = definition ? anchorOf(page.path, index, block, definition, edits) : null;
      return found === null ? [] : [found];
    }),
  );
}

/** The addresses every page's frame has: `main` (SiteChrome.tsx) and the phone menu (HeaderNav.tsx). A link goes to the first of a name. */
const FRAME_IDS: ReadonlySet<string> = new Set(["main", "mobile-menu"]);

/** An address made from a section's heading: letters, digits and hyphens, starting with a letter, at most 40, not one already taken or the frame's own. */
export function newAnchor(heading: string, taken: ReadonlySet<string>): string {
  const plain = heading.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^[^a-z]+/, "");
  const base = plain.slice(0, 40).replace(/-+$/, "") || "part";
  for (let n = 1; ; n++) {
    const tail = n === 1 ? "" : `-${n}`;
    const name = `${base.slice(0, 40 - tail.length).replace(/-+$/, "")}${tail}`;
    if (!taken.has(name) && !FRAME_IDS.has(name)) return name;
  }
}


/**
 * What a link inside words says in place of a section's address while the words are being saved: `/services#new--spot`. The Worker (and
 * the demo) writes the section's own address there. No heading makes an address with two hyphens in a row, so it is never a real one.
 */
export const NEW_SPOT = "new--spot";

/** The words with the section's address in every link that waits for one. */
export const withSpot = (words: string, page: string, href: string): string => words.replaceAll(`](${page}#${NEW_SPOT})`, `](${href})`);
