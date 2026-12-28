// The busy owner (build 13; docs/superpowers/specs/2026-12-27-edit-mode-build-13-design.md, 4.3): two owners' sessions on this site's real
// files, played through the editor's own draft methods. Busy adds and fills in everything the editor offers; Spare takes away everything
// it can. What each publishes is what the site's checks must accept. scripts/busy-owner.mjs writes the result into a copy of the site and
// runs those checks there; busy-owner.test.ts plays both in memory on every run of the tests.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { siteConfig } from "../../../site.config.ts";
import { exampleCatalog } from "../../../src/catalog/example.ts";
import { CATALOG_BLOCK } from "../../../src/catalog/schema.ts";
import { collections } from "../../../src/collections/definitions.ts";
import { ABILITIES } from "../../../src/edit-mode/abilities.ts";
import { GENERATED_BRAND_FILES } from "../../../src/brand/generated.ts";
import { REGISTRY_PATH } from "../../../src/forms/registry.ts";
import { ITEM_ADD } from "../../../src/edit-mode/item-forms.ts";
import { Player, SessionFault, type PlayerOptions } from "./player.ts";
import { SESSIONS } from "./recipes.ts";

export { SessionFault };
export type SessionName = keyof typeof SESSIONS;
export const SESSION_NAMES = Object.keys(SESSIONS) as SessionName[];

/** The template itself: an empty site, so its busy owner starts from its own examples and plays with every switch on. */
export const IS_TEMPLATE = String(siteConfig.domain.url) === "https://example.com";

const TEXT = /\.(?:json|ts|css|md)$/;

/** Every file the editor reads of a site: its content, the generated files, the guides, and the names of its pictures and PDFs. */
export function siteFiles(root: string): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (dir: string, take: (path: string) => string | null): void => {
    if (!existsSync(join(root, dir))) return;
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(path, take);
      else {
        const text = take(path);
        if (text !== null) files[path] = text;
      }
    }
  };
  const read = (path: string): string => readFileSync(join(root, path), "utf8");
  walk("src/content", (path) => (path.endsWith(".json") ? read(path) : null));
  walk("public", (path) => (TEXT.test(path) ? null : "a file"));
  for (const path of [...GENERATED_BRAND_FILES, REGISTRY_PATH, "docs/EDITING-LANES.md", "docs/VOICE-GUIDE.md"]) if (existsSync(join(root, path))) files[path] = read(path);
  return files;
}

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

/**
 * What the template's sessions start from: the template with its own example items live and its example catalog on a page. An empty site
 * offers no section that lists people, videos or pieces, so without these most of the library would never be tried.
 */
export function templateStart(files: Record<string, string>): Record<string, string> {
  const out = { ...files };
  for (const { kind, example } of collections) {
    if (kind === "catalog" || ITEM_ADD[kind] === undefined) continue;
    // The examples of a post share one summary; two pages of a site never may.
    for (const [at, item] of example.entries()) out[`src/content/collections/${kind}/${item.slug}.json`] = json({ status: "live", ...item.data, ...(kind === "posts" ? { description: `What post number ${at + 1} is about, in a sentence.` } : {}) });
  }
  out["src/content/catalog.json"] = json(exampleCatalog.settings);
  out["src/content/pricing.json"] = json({ ...exampleCatalog.pricing, exact: {} });
  for (const item of exampleCatalog.items) out[`src/content/collections/catalog/${item.slug}.json`] = json({ status: "live", ...item.data });
  out["src/content/pages/catalog.json"] = json({
    path: "/catalog",
    title: "The catalog",
    description: "Every piece made here, with what each costs and how to ask for one.",
    status: "live",
    menu: { label: "Catalog", order: 15, places: ["header"] },
    blocks: [{ type: "hero", content: { title: "The catalog" } }, { type: CATALOG_BLOCK, content: { heading: "Pieces" } }],
  });
  return out;
}

export interface Played {
  session: SessionName;
  player: Player;
  /** The recipes in order, with the publishes each ended at. */
  recipes: { name: string; publishes: number }[];
  /** The abilities this session should have used and did not, each with the tap that never landed. */
  unused: { id: string; tap: string }[];
}

/** What this site's editor lets an owner do, from its site.config.ts; the template tries everything. */
export function allowed(): PlayerOptions["allow"] {
  const editMode = siteConfig.editor.editMode;
  return {
    catalog: IS_TEMPLATE || editMode.catalog.enabled,
    reviews: IS_TEMPLATE || editMode.reviews,
    fixedBrand: siteConfig.fixedBrand === true,
    fixedMenu: siteConfig.fixedMenu === true,
    bookingLink: IS_TEMPLATE || (Boolean(siteConfig.contact.schedulerUrl) && String(siteConfig.contact.schedulerUrl) !== "none"),
    tryIt: IS_TEMPLATE || editMode.tryIt.enabled,
  };
}

/** Plays one session on `files`. Throws a SessionFault when the editor refuses a publish whose every tap it took. */
export async function play(session: SessionName, files: Record<string, string>, options: { today: Date; sample?: boolean }): Promise<Played> {
  const player = new Player(files, { ...options, allow: allowed() });
  const recipes: Played["recipes"] = [];
  for (const [name, recipe] of SESSIONS[session]) {
    player.begin();
    await recipe(player);
    await player.publish();
    recipes.push({ name, publishes: player.publishes.length });
  }
  const mine = ABILITIES.filter((ability) => "copy" in ability.busy && (ability.busy.copy === session || ability.busy.copy === "both"));
  return { session, player, recipes, unused: mine.flatMap((ability) => ability.tap.filter((tap) => !player.landed.has(tap)).map((tap) => ({ id: ability.id, tap }))) };
}

/** The recipe names the abilities ask for in one copy. */
export const recipesAsked = (session: SessionName): string[] => [...new Set(ABILITIES.flatMap((ability) => ("recipe" in ability.busy && (ability.busy.copy === session || ability.busy.copy === "both") ? [ability.busy.recipe] : [])))];
export { SESSIONS };
