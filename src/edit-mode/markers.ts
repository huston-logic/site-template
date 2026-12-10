// The one helper blocks use to mark an editable field for Edit mode (design E2). A block spreads `field(pointer)` on the
// element that holds exactly that field's text, or passes it to a primitive (HeroContent, Button, Photo) that does. The
// pointer is relative to the block's `content`, written as RFC 6901: "/heading", "/items/0/title", "/action/label",
// "/image". A build without markers (production with Edit mode off) gets `{}`, so its HTML is unchanged. Server only.
import { EDIT_MARKERS } from "./build.ts";

export type FieldMark = { "data-hl-f"?: string };

const NONE: FieldMark = Object.freeze({});

export function field(pointer: string): FieldMark {
  return EDIT_MARKERS ? { "data-hl-f": pointer } : NONE;
}

/** The pointer of item `index` of a list field, for building item pointers: `item("/items", 2)` is "/items/2". */
export function item(listPointer: string, index: number): string {
  return `${listPointer}/${index}`;
}

/** The wrapper attributes: the page path on the renderer's root, the block's index in the page file on each block. */
export function pageMark(path: string): { "data-hl-page"?: string } {
  return EDIT_MARKERS ? { "data-hl-page": path } : {};
}

export function blockMark(index: number | undefined): { "data-hl-b"?: string } {
  return EDIT_MARKERS && index !== undefined ? { "data-hl-b": String(index) } : {};
}
