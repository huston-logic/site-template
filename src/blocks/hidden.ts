// Hiding (Edit mode build 10, L3): a section, or one entry of a list of objects, can be kept in the file and left out of the page.
// Import-free, so the renderer, the editor's Worker and the checks share one reading of `hidden`.

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export const isHiddenEntry = (value: unknown): boolean => isRecord(value) && value["hidden"] === true;

const hasHidden = (value: unknown): boolean => {
  if (Array.isArray(value)) return value.some((entry) => isHiddenEntry(entry) || hasHidden(entry));
  if (isRecord(value)) return Object.values(value).some(hasHidden);
  return false;
};

/** The content a block gets: every hidden entry of every list left out. The same object when nothing is hidden, so a page with no hidden entry builds exactly as before. */
export function withoutHidden<T>(value: T): T {
  if (!hasHidden(value)) return value;
  const strip = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.filter((entry) => !isHiddenEntry(entry)).map(strip);
    if (isRecord(node)) return Object.fromEntries(Object.entries(node).map(([key, entry]) => [key, strip(entry)]));
    return node;
  };
  return strip(value) as T;
}

const NAME_LENGTH = 40;

/** The words that name an entry for the owner: its first line of text, cut. */
export function entryName(entry: unknown): string {
  const first = (node: unknown): string => {
    if (typeof node === "string") return node.trim();
    if (isRecord(node)) for (const value of Object.values(node)) { const found = first(value); if (found !== "") return found; }
    return "";
  };
  const text = isRecord(entry) ? first(Object.fromEntries(Object.entries(entry).filter(([key]) => key !== "hidden"))) : "";
  return text.length > NAME_LENGTH ? `${text.slice(0, NAME_LENGTH - 1).trimEnd()}…` : text;
}

export interface HiddenList {
  /** The list's pointer in the block's content ("/items"). */
  p: string;
  /** Each hidden entry: its index in the page file and its name. */
  h: { i: number; l: string }[];
}

/** The top-level lists of a block's content that hold hidden entries; what a build that carries Edit mode marks tells the editor, so it can map shown places back to the file. */
export function hiddenLists(content: unknown): HiddenList[] {
  if (!isRecord(content)) return [];
  const out: HiddenList[] = [];
  for (const [name, value] of Object.entries(content)) {
    if (!Array.isArray(value) || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(name)) continue;
    const h = value.flatMap((entry, i) => (isHiddenEntry(entry) ? [{ i, l: entryName(entry) }] : []));
    if (h.length > 0) out.push({ p: `/${name}`, h });
  }
  return out;
}
