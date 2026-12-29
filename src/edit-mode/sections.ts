// The rules for adding, moving and removing sections in Edit mode, and for naming a new page. Import-free apart from the
// block schema, so the Worker, the build and the browser share one copy.
import { MAX_BLOCKS, PAGE_PATH_RE, RESERVED_FIRST_SEGMENTS } from "../blocks/schema.ts";
import type { AnyBlockDefinition } from "../blocks/schema.ts";
import { ONE_CLOSING, ONE_TOP, mostHereLine, mostLine, nearestTo, pageFullLine, staysLine, type LimitName } from "./limits.ts";

/** The longest address a new page may get from its name. */
export const PATH_MAX = 40;

/** Whether the owner may pick this section from the list. `liveKinds` are the collection kinds with at least one live item. */
export function pickable(def: AnyBlockDefinition, liveKinds: ReadonlySet<string>): boolean {
  if (def.placement.position === "first") return false;
  if (def.placement.onlyOn !== undefined) return false;
  if (def.notInPicker !== undefined) return false;
  if (def.collection !== undefined && def.showsWhenEmpty !== true && !liveKinds.has(def.collection)) return false;
  return true;
}

type KeepInput = { page: string; type: string; index: number; contactPath: string; catalogPath: string | null };

/** The reason a section must stay on its page, in plain words, or null when the owner may remove it. */
export function mustKeep(input: KeepInput): string | null {
  if (input.index === 0) return staysLine("This is the top of the page. It holds the page's main heading, so it has to stay.");
  if (input.type === "contact-form" && input.page === input.contactPath) return staysLine("This is the contact form. The contact page needs it so people can reach you.");
  if (input.type === "catalog" && input.catalogPath !== null && input.page === input.catalogPath) return staysLine("This is your catalog. The catalog page needs it.");
  if (input.type === "post-index" && input.page === "/blog") return staysLine("This is the list of your posts. The blog page needs it.");
  return null;
}

const CLOSES = "This section closes the page, so it stays last.";

export type Limited = { problem: string; limit: LimitName };

/** The limit a section of this type meets on a page with these sections, or null when there is room. `here`: for one that is on the page, not one picked by its title. The page's own check refuses the same (src/blocks/validate.ts). */
export function roomLimit(types: readonly string[], type: string, registry: readonly AnyBlockDefinition[], liveKinds: ReadonlySet<string>, here = false): Limited | null {
  const def = registry.find((entry) => entry.type === type);
  const most = def?.placement.maxPerPage;
  if (types.length >= MAX_BLOCKS) return { problem: pageFullLine(MAX_BLOCKS), limit: "page" };
  const has = (name: string): number => types.filter((entry) => entry === name).length;
  if (!def || typeof most !== "number" || has(type) < most) return null;
  if (here) return { problem: mostHereLine(most), limit: "most" };
  const fitting = registry.filter((entry) => pickable(entry, liveKinds) && (entry.placement.maxPerPage === undefined || has(entry.type) < entry.placement.maxPerPage));
  return { problem: mostLine(most, def.title, nearestTo(type, fitting)), limit: "most" };
}

/** Where a section of this type goes in when it is asked to stand at `at`: below the top section, above the closing one, and a closing one last. */
export function placeFor(types: readonly string[], at: number, type: string, registry: readonly AnyBlockDefinition[]): number {
  const position = (name: string | undefined) => registry.find((def) => def.type === name)?.placement.position;
  const closing = types.length > 0 && position(types[types.length - 1]) === "last";
  if (position(type) === "last") return types.length;
  return Math.min(types.length === 0 ? 0 : Math.max(at, 1), closing ? types.length - 1 : types.length);
}

/** Why the section at `at` can't be duplicated, or null when a copy can stand right after it. */
export function copyLimit(types: readonly string[], at: number, registry: readonly AnyBlockDefinition[], liveKinds: ReadonlySet<string>): Limited | null {
  const placement = registry.find((def) => def.type === types[at])?.placement;
  if (at === 0 || placement?.position === "first") return { problem: ONE_TOP, limit: "most" };
  if (placement?.position === "last") return { problem: ONE_CLOSING, limit: "most" };
  return roomLimit(types, types[at], registry, liveKinds, true);
}

export type MoveLimit = { up: string | null; down: string | null };

/** For each position: why Move up / Move down is not allowed (plain words), or null when it is. */
export function moveLimits(types: readonly string[], registry: readonly AnyBlockDefinition[]): MoveLimit[] {
  const placement = (type: string | undefined) => registry.find((def) => def.type === type)?.placement.position;
  return types.map((type, i) => {
    const position = placement(type);
    let up: string | null = null;
    let down: string | null = null;
    if (i === 0 || position === "first") {
      const why = "The top section stays at the top of the page.";
      up = why;
      down = why;
    } else if (position === "last") {
      up = CLOSES;
      down = CLOSES;
    } else {
      if (i === 1) up = "Nothing can go above the top section.";
      if (i === types.length - 1) down = "It is already the last section.";
      else if (placement(types[i + 1]) === "last") down = "The closing section stays last.";
    }
    return { up, down };
  });
}

const WORD_RE = /[a-z0-9]+/g;

/** A new page's address from the name the owner typed: lowercase words joined by single hyphens, one segment. */
export function pathFromName(name: string, taken: ReadonlySet<string>): { ok: true; path: string } | { ok: false; problem: string } {
  const ascii = name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const words = ascii.match(WORD_RE) ?? [];
  if (words.length === 0) return { ok: false, problem: "Type a name for the page using letters or numbers." };
  const slug = words.join("-");
  if (slug.length + 1 > PATH_MAX) return { ok: false, problem: `That name is too long for a page address. Use a shorter name (the address can be at most ${PATH_MAX - 1} letters).` };
  const path = `/${slug}`;
  if (!PAGE_PATH_RE.test(path)) return { ok: false, problem: "That name cannot be made into a page address. Use plain words." };
  if (RESERVED_FIRST_SEGMENTS.includes(slug)) return { ok: false, problem: `"${slug}" is used by the site already. Pick another name.` };
  if (taken.has(path)) return { ok: false, problem: "You already have a page with that address. Pick another name." };
  return { ok: true, path };
}
