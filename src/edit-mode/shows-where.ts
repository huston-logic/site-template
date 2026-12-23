// Where a change shows, for the rows of Your changes (Edit mode build 12): the page to open, what to outline when the thing itself is not
// marked there, or one line that says it shows nowhere. Import-free, so the Worker and the demo (HLShows, scripts/shared-rules.mjs) share it.

/** The first live page, in menu order, that shows a section of each type, and that section's key on it. */
export type ShownAt = Record<string, { page: string; key: string }>;
/** `href`: the page to open, "/" for what stands on every page, null for a row that leads nowhere. `near`: "section:<key>", "footer", "logo", "menu", "catalog" or "page". */
export type ShowsWhere = { href: string | null; near?: string; note?: string };

export const NO_PAGE = "Shown on no page.";
export const AI_READS = "Shown on no page. The AI reads it.";
export const GOOGLE_READS = "Shown on no page. The AI and Google read it.";
export const EVERY_PAGE_NOTE = "Shows on every page.";

/** The sections that list a kind of item, the one that shows the most of them first. */
const LISTED_IN: Record<string, readonly string[]> = {
  posts: ["post-index", "latest-posts"],
  team: ["team"],
  testimonials: ["testimonials"],
  videos: ["video-list"],
  episodes: ["episode-list"],
  events: ["event-list"],
  catalog: ["catalog"],
};

/** The place in the map of a site's own section that draws the opening hours; no block type can hold an "@". */
const OWN_HOURS = "@hours";

/** The map from each page's sections that show, pages in menu order. `registry` is the block registry: a site's own section that serves "hours" is also noted under OWN_HOURS. */
export function shownAt(pages: readonly { path: string; sections: readonly { type: string; key: string }[] }[], registry: readonly { type: string; serves?: readonly string[] }[] = []): ShownAt {
  const out: ShownAt = {};
  const hours = registry.filter((section) => section.serves?.includes("hours") === true).map((section) => section.type);
  for (const { path, sections } of pages) for (const { type, key } of sections) for (const name of hours.includes(type) ? [type, OWN_HOURS] : [type]) if (!Object.prototype.hasOwnProperty.call(out, name)) out[name] = { page: path, key };
  return out;
}

/** Where the change at `pointer` of `target` (a page path or a document key) shows. `hours`: a live page shows the opening hours. */
export function showsWhere(target: string, pointer: string, at: ShownAt, hours: boolean): ShowsWhere {
  const inSection = (types: readonly string[], none: string): ShowsWhere => {
    for (const type of types) if (Object.prototype.hasOwnProperty.call(at, type)) return { href: at[type].page, near: `section:${at[type].key}` };
    return { href: null, note: none };
  };
  if (target.charAt(0) === "/") {
    if (pointer === "/title" || pointer === "/description") return { href: null, note: GOOGLE_READS };
    if (pointer === "/menu/label") return { href: target, near: "menu" };
    // A design, a button's address, a hidden part: nothing on the page carries their mark, so their part of the page stands for them.
    const part = /^\/blocks\/([^/]+)\//.exec(pointer);
    return { href: target, ...(part ? { near: `section:${part[1]}` } : {}) };
  }
  if (target === "settings:notice") return { href: "/" };
  if (target === "settings:business") {
    if (pointer === "/phone" || pointer === "/email" || pointer === "/name" || pointer.indexOf("/social") === 0) return { href: "/", near: "footer" };
    if (pointer.indexOf("/address") === 0) return inSection(["business-details"], AI_READS);
    if (pointer === "/hours" || pointer === "/hoursNote") return inSection(["business-details", OWN_HOURS], AI_READS);
    if (pointer === "/specialHours") return hours ? inSection(["business-details", OWN_HOURS], AI_READS) : { href: null, note: AI_READS };
    return { href: null, note: AI_READS };
  }
  if (target === "settings:voice") return { href: null, note: AI_READS };
  if (target === "settings:brand") return pointer === "/logo" ? { href: "/", near: "logo" } : { href: null, note: EVERY_PAGE_NOTE };
  if (target === "settings:pricing") return inSection(["catalog"], NO_PAGE);
  const kind = /^item:([a-z]+)\//.exec(target)?.[1] ?? "";
  return inSection(LISTED_IN[kind] ?? [], NO_PAGE);
}
