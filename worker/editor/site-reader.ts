import { siteConfig } from "../../site.config.ts";
import { isOwnerWritable } from "../../src/settings/owner-writable.ts";
import { PAGE_FILE_RE, fileForPath, pathForFile, type AnyBlockDefinition } from "../../src/blocks/schema.ts";
import type { PageFile } from "../../src/blocks/validate.ts";
import type { Palette } from "../../src/brand/contrast-pairs.ts";
import { fontsModule, type FontRole } from "../../src/brand/fonts.ts";
import { FONTS_PATH, GENERATED_BRAND_FILES, PALETTE_PATH } from "../../src/brand/generated.ts";
import { paletteCss } from "../../src/brand/palette.ts";
import { QUICK_CHANGES_PATH } from "../../src/edit-mode/capabilities.ts";
import { COLLECTION_KINDS, ITEM_DIR, itemFilePath, SLUG_RE, type ItemFile } from "../../src/collections/schema.ts";
import { SETTINGS_NAMES, settingsPath, validateSite, type SettingsName } from "../../src/collections/site-validate.ts";
import { FORM_DIR, FORM_ID_RE, CONTACT_FORM_ID, DEFAULT_FORM_SETTINGS, formFilePath, type FormFile, type FormSettings } from "../../src/forms/schema.ts";
import { REGISTRY_PATH, registryIds, registrySource } from "../../src/forms/registry.ts";
import { createBlobCache, type BlobCache } from "./blob-cache.ts";
import type { GitHub, TreeEntry } from "./github.ts";
import { isObject } from "./json.ts";

/** Reads the site's page files, collection items and settings files from `main` and judges a changed set of them with the build's own validator. */

const PAGES_DIR = "src/content/pages";
const IMAGES_DIR = "public/images";
const FILES_DIR = "public/files";
const FILE_BLOB = /^public\/files\/[^/]+\.pdf$/;
const PAGE_FILE = PAGE_FILE_RE;
const ITEM_FILE = new RegExp(`^${ITEM_DIR}/(${COLLECTION_KINDS.join("|")})/([a-z0-9]+(?:-[a-z0-9]+)*)\\.json$`);
const FORM_FILE = new RegExp(`^${FORM_DIR}/([a-z0-9]+(?:-[a-z0-9]+)*)\\.json$`);
const UPLOAD_PHOTO = /^public\/images\/uploads\/[a-z0-9]{8}(?:-card|-small)?\.webp$/;
const UPLOAD_PDF = /^public\/files\/[a-z0-9]+(?:-[a-z0-9]+)*\.pdf$/;
/** The files a brand change regenerates from brand.json. */
export { FONTS_PATH, PALETTE_PATH };

export type ThanksLinks = readonly { where: string; href: string }[];

export interface Snapshot {
  /**
   * Set when only some parts of the site were read (see `SitePart`). What is left out is empty, so a partial snapshot may be
   * read from but never validated or committed from: `validateSet` refuses it.
   */
  partial?: true;
  commit: string;
  tree: string;
  /** Parsed pages by path. */
  pages: Map<string, unknown>;
  /** The page file name for each path. */
  fileOf: Map<string, string>;
  /** Files that would not parse, so the validator can name them. */
  broken: PageFile[];
  /** Image paths as pages write them: /images/... */
  images: Set<string>;
  /** PDF paths as pages write them: /files/x.pdf (top level of public/files only). */
  files: Set<string>;
  /** Collection items by "<collection>/<slug>". */
  items: Map<string, unknown>;
  /** Item files that would not parse. */
  itemBroken: ItemFile[];
  /** Form files by id, parsed (the contact form is one). */
  forms: Map<string, unknown>;
  /** Form files that would not parse. */
  formBroken: FormFile[];
  /** The form ids the committed registry lists, or null when the file is missing. */
  registryIds: string[] | null;
  /** The git tree of src/content/forms ("none" when the folder does not exist). */
  formsTree: string;
  /** The three settings files, parsed (a missing or unreadable file is absent). */
  settings: Map<string, unknown>;
  settingsErrors: Partial<Record<SettingsName, string>>;
  /** The optional order file of Quick changes, parsed; absent when there is none or it cannot be read. Read with the settings. */
  quickChanges?: unknown;
  pagesTree: string;
  imagesTree: string;
  filesTree: string;
  /** The git tree of src/content/collections ("none" when the folder does not exist). */
  collectionsTree: string;
  /** The blob sha of each settings file ("none" when missing). */
  settingsShas: Record<SettingsName, string>;
}

/** The items and settings a change would put in place of the snapshot's. */
export interface Documents {
  items: ReadonlyMap<string, unknown>;
  settings: ReadonlyMap<string, unknown>;
  forms?: ReadonlyMap<string, unknown>;
}

/** Files a change would add: image values and PDF values as pages write them, and each new photo's upload name. */
export interface Pending {
  images: ReadonlySet<string>;
  files: ReadonlySet<string>;
  names: ReadonlyMap<string, string>;
}

export const isPageFile = (path: string): boolean => PAGE_FILE.test(path);
export const pageFilePath = (file: string): string => `${PAGES_DIR}/${file}`;
export const serializePage = (page: unknown): string => JSON.stringify(page, null, 2) + "\n";

/** The kinds of file `readSite` can read. The tree's own facts (shas, folders, images, PDFs) are always filled. */
export type SitePart = "pages" | "items" | "forms" | "registry" | "settings";
const ALL_PARTS: readonly SitePart[] = ["pages", "items", "forms", "registry", "settings"];

export interface ReadOptions {
  /** Where file texts come from; default: straight from GitHub, remembered for this read only. */
  cache?: BlobCache;
  /** Which kinds of file to read; default all. Anything less makes the snapshot partial. */
  parts?: readonly SitePart[];
  /** Trees already read, by tree sha (a tree never changes): shared between reads of one editor. */
  trees?: Map<string, Promise<TreeEntry[]>>;
}

function readTree(github: GitHub, sha: string, memo?: Map<string, Promise<TreeEntry[]>>): Promise<TreeEntry[]> {
  if (!memo) return github.tree(sha);
  let held = memo.get(sha);
  if (!held) {
    held = github.tree(sha);
    memo.set(sha, held);
    // A read that failed is tried again next time, not remembered.
    held.catch(() => memo.delete(sha));
  }
  return held;
}

export async function readSite(github: GitHub, options: ReadOptions = {}): Promise<Snapshot> {
  const parts = new Set(options.parts ?? ALL_PARTS);
  const cache = options.cache ?? createBlobCache({ github });
  const head = await github.headOfMain();
  const entries = await readTree(github, head.tree, options.trees);
  const snapshot: Snapshot = {
    ...(ALL_PARTS.every((part) => parts.has(part)) ? {} : { partial: true as const }),
    commit: head.commit,
    tree: head.tree,
    pages: new Map(),
    fileOf: new Map(),
    broken: [],
    images: new Set(),
    files: new Set(),
    items: new Map(),
    itemBroken: [],
    forms: new Map(),
    formBroken: [],
    registryIds: null,
    formsTree: entries.find((e) => e.type === "tree" && e.path === FORM_DIR)?.sha ?? "none",
    settings: new Map(),
    settingsErrors: {},
    pagesTree: entries.find((e) => e.type === "tree" && e.path === PAGES_DIR)?.sha ?? "none",
    imagesTree: entries.find((e) => e.type === "tree" && e.path === IMAGES_DIR)?.sha ?? "none",
    filesTree: entries.find((e) => e.type === "tree" && e.path === FILES_DIR)?.sha ?? "none",
    collectionsTree: entries.find((e) => e.type === "tree" && e.path === ITEM_DIR)?.sha ?? "none",
    settingsShas: { business: "none", brand: "none", notice: "none", catalog: "none", pricing: "none", "gift-cards": "none", booking: "none", voice: "none" },
  };
  for (const entry of entries) {
    if (entry.type === "blob" && entry.path.startsWith(`${IMAGES_DIR}/`)) snapshot.images.add(entry.path.slice("public".length));
    if (entry.type === "blob" && FILE_BLOB.test(entry.path)) snapshot.files.add(entry.path.slice("public".length));
  }
  const blobs = entries.filter((e) => e.type === "blob");
  const files = parts.has("pages") ? blobs.filter((e) => PAGE_FILE.test(e.path)) : [];
  const itemFiles = parts.has("items") ? blobs.filter((e) => ITEM_FILE.test(e.path)) : [];
  const formFiles = parts.has("forms") ? blobs.filter((e) => FORM_FILE.test(e.path)) : [];
  const registryFile = parts.has("registry") ? blobs.find((e) => e.path === REGISTRY_PATH) : undefined;
  const settingFiles = SETTINGS_NAMES.flatMap((name) => {
    const found = blobs.find((e) => e.path === settingsPath(name));
    return found ? [{ name, sha: found.sha }] : [];
  });
  // The shas of every settings file are the tree's own facts; only their texts are optional.
  for (const { name, sha } of settingFiles) snapshot.settingsShas[name] = sha;
  const readSettings = parts.has("settings") ? settingFiles : [];
  const quickFile = parts.has("settings") ? blobs.find((e) => e.path === QUICK_CHANGES_PATH) : undefined;
  const texts = await cache.texts([...files, ...itemFiles, ...formFiles, ...(registryFile ? [registryFile] : []), ...(quickFile ? [quickFile] : []), ...readSettings].map((entry) => entry.sha));
  const textOf = (sha: string): string => texts.get(sha) ?? "";
  files.forEach((entry) => {
    const file = entry.path.slice(PAGES_DIR.length + 1);
    try {
      const data: unknown = JSON.parse(textOf(entry.sha));
      const own = typeof data === "object" && data !== null && "path" in data && typeof data.path === "string" ? data.path : pathForFile(file);
      snapshot.pages.set(own, data);
      snapshot.fileOf.set(own, file);
    } catch {
      snapshot.broken.push({ file, data: null, error: "this file is not valid JSON, so the site cannot read it." });
    }
  });
  itemFiles.forEach((entry) => {
    const [, kind, slug] = ITEM_FILE.exec(entry.path) ?? [];
    try {
      snapshot.items.set(`${kind}/${slug}`, JSON.parse(textOf(entry.sha)));
    } catch {
      snapshot.itemBroken.push({ kind, slug, data: null, error: "this file is not valid JSON, so the site cannot read it." });
    }
  });
  formFiles.forEach((entry) => {
    const id = FORM_FILE.exec(entry.path)?.[1] ?? "";
    try {
      snapshot.forms.set(id, JSON.parse(textOf(entry.sha)));
    } catch {
      snapshot.formBroken.push({ id, data: null, error: "this file is not valid JSON, so the site cannot read it." });
    }
  });
  if (registryFile) snapshot.registryIds = registryIds(textOf(registryFile.sha));
  if (quickFile) {
    try {
      snapshot.quickChanges = JSON.parse(textOf(quickFile.sha));
    } catch {
      // The content check refuses such a file before it reaches main; the list then keeps its own order.
    }
  }
  readSettings.forEach(({ name, sha }) => {
    try {
      snapshot.settings.set(name, JSON.parse(textOf(sha)));
    } catch {
      snapshot.settingsErrors[name] = "is not valid JSON, so the site cannot read it.";
    }
  });
  return snapshot;
}

/**
 * Reads for one editor (one request): the head of `main` is asked for each time, so a read after a commit sees the new site, but a
 * tree and a file are read once however often they are asked for, and file texts are kept in KV by their sha.
 */
export interface SiteReader {
  read(parts?: readonly SitePart[]): Promise<Snapshot>;
  /**
   * The text of files at several commits at once: the tree of each distinct commit, then every text in one read, however many files.
   * A path a commit does not hold (or a binary file) is null, as `fileAt` gave. `trees` may name a tree already known for a commit.
   */
  filesAt(wanted: readonly { commit: string; path: string; tree?: string }[]): Promise<(string | null)[]>;
}

export function createSiteReader(github: GitHub, kv?: KVNamespace): SiteReader {
  const cache = createBlobCache({ github, ...(kv ? { kv } : {}) });
  const trees = new Map<string, Promise<TreeEntry[]>>();
  return {
    read: (parts) => readSite(github, { cache, trees, ...(parts ? { parts } : {}) }),
    async filesAt(wanted) {
      const treeOfCommit = new Map<string, Promise<string>>();
      for (const { commit, tree } of wanted) if (!treeOfCommit.has(commit)) treeOfCommit.set(commit, tree ? Promise.resolve(tree) : github.treeOf(commit));
      const shaAt = new Map<string, Promise<Map<string, string>>>();
      for (const [commit, tree] of treeOfCommit) {
        shaAt.set(
          commit,
          tree.then((sha) => readTree(github, sha, trees)).then((entries) => new Map(entries.filter((e) => e.type === "blob").map((e) => [e.path, e.sha]))),
        );
      }
      const shas = await Promise.all(wanted.map(async ({ commit, path }) => (await shaAt.get(commit))?.get(path) ?? null));
      const texts = await cache.texts(shas.filter((sha): sha is string => sha !== null));
      return shas.map((sha) => (sha === null ? null : (texts.get(sha) ?? null)));
    },
  };
}

/** Plain-words problems with the whole site as it would be after a change: pages, items and settings, judged by the build's own validator. */
export function validateSet(
  snapshot: Snapshot,
  after: ReadonlyMap<string, unknown>,
  registry: readonly AnyBlockDefinition[],
  links: ThanksLinks,
  pending?: Pending,
  documents: Documents = snapshot,
  formSettings: FormSettings = DEFAULT_FORM_SETTINGS,
  paymentsOn: boolean = siteConfig.payments !== null,
  calendarOn: boolean = siteConfig.booking !== null,
  fixedBrand = false,
): string[] {
  // What a partial read left out would look like a site with no pages, items or forms: never judge that.
  if (snapshot.partial) throw new Error("validateSet was given a partial snapshot of the site.");
  const files: PageFile[] = [...snapshot.broken];
  for (const [path, data] of after) files.push({ file: snapshot.fileOf.get(path) ?? fileForPath(path), data });
  const items: ItemFile[] = [...snapshot.itemBroken];
  for (const [key, data] of documents.items) {
    const at = key.indexOf("/");
    items.push({ kind: key.slice(0, at), slug: key.slice(at + 1), data });
  }
  const forms: FormFile[] = [...snapshot.formBroken];
  const formDocs = documents.forms ?? snapshot.forms;
  for (const [id, data] of formDocs) forms.push({ id, data });
  // A form added by this change is listed by the registry the editor writes with it; otherwise the committed registry stands.
  const added = [...formDocs.keys()].some((id) => !snapshot.forms.has(id));
  const listedIds = added || snapshot.registryIds === null ? forms.map((form) => form.id) : snapshot.registryIds;
  return validateSite(
    {
      pages: files,
      items,
      forms,
      business: documents.settings.get("business"),
      brand: documents.settings.get("brand"),
      notice: documents.settings.get("notice"),
      catalog: documents.settings.get("catalog"),
      pricing: documents.settings.get("pricing"),
      "gift-cards": documents.settings.get("gift-cards"),
      booking: documents.settings.get("booking"),
      voice: documents.settings.get("voice"),
      settingsErrors: snapshot.settingsErrors,
    },
    registry,
    {
      // The editor reads only public/images. A fixed brand's own logo file is under /brand/, which no editor change can touch, and the build's own content check has already found it.
      imageExists: (src) => snapshot.images.has(src) || (pending?.images.has(src) ?? false) || (fixedBrand && src.startsWith("/brand/")),
      fileExists: (href) => snapshot.files.has(href) || (pending?.files.has(href) ?? false),
    },
    { links, formSettings, paymentsOn, calendarOn, fixedBrand, registryIds: listedIds,...(pending && pending.names.size > 0 ? { uploadNames: pending.names } : {}) },
  );
}

/** The files to commit for the pages a change touched. */
export function filesFor(snapshot: Snapshot, after: ReadonlyMap<string, unknown>, touched: readonly string[]): { path: string; content: string }[] {
  return touched.flatMap((path) => {
    const page = after.get(path);
    return page === undefined ? [] : [{ path: pageFilePath(snapshot.fileOf.get(path) ?? fileForPath(path)), content: serializePage(page) }];
  });
}

/** The files to commit for the items a change touched: status first, then the fields as written. */
export function itemFilesFor(after: ReadonlyMap<string, unknown>, touched: readonly string[]): { path: string; content: string }[] {
  return touched.flatMap((key) => {
    const item = after.get(key);
    if (!isObject(item)) return [];
    const at = key.indexOf("/");
    const { status, ...fields } = item;
    return [{ path: itemFilePath(key.slice(0, at), key.slice(at + 1)), content: serializePage({ status, ...fields }) }];
  });
}

/** The files to commit for the forms a change touched: name, then status, then the fields as written (the format of a form file). A form added by the change also writes the regenerated registry. */
export function formFilesFor(snapshot: Snapshot, after: ReadonlyMap<string, unknown>, touched: readonly string[]): { path: string; content: string }[] {
  const out = touched.flatMap((id) => {
    const form = after.get(id);
    if (!isObject(form) || id === CONTACT_FORM_ID) return [];
    const { name, status, ...fields } = form;
    return [{ path: formFilePath(id), content: serializePage({ name, status, ...fields }) }];
  });
  const added = touched.some((id) => !snapshot.forms.has(id) && isObject(after.get(id)));
  if (added) out.push({ path: REGISTRY_PATH, content: registrySource([...new Set([...snapshot.forms.keys(), ...snapshot.formBroken.map((f) => f.id), ...after.keys()])]) });
  return out;
}

/**
 * The files to commit for the settings a change touched; a brand change also regenerates the palette and the fonts module.
 * On a fixed-brand site the brand is never written: not brand.json, and not the site's own palette.css or fonts.ts.
 */
export function settingsFilesFor(after: ReadonlyMap<string, unknown>, touched: readonly string[], fixedBrand = false): { path: string; content: string }[] {
  const out: { path: string; content: string }[] = [];
  for (const name of SETTINGS_NAMES) {
    const data = after.get(name);
    if (!touched.includes(name) || data === undefined) continue;
    if (fixedBrand && name === "brand") continue;
    out.push({ path: settingsPath(name), content: serializePage(data) });
    if (name === "brand" && isObject(data)) {
      out.push({ path: PALETTE_PATH, content: paletteCss(data.colors as Palette) }, { path: FONTS_PATH, content: fontsModule(data.fonts as Record<FontRole, string>) });
    }
  }
  return out;
}

/**
 * The only paths an editor commit may write: a page file, an item file (known kind, real slug), a settings file, a generated
 * brand file, or an uploaded photo or PDF. A defence in depth: the operations already build these paths, and anything else is refused.
 */
export function isCommittablePath(path: string, fixedBrand = false): boolean {
  if (fixedBrand && (path === settingsPath("brand") || GENERATED_BRAND_FILES.includes(path))) return false;
  if (!isOwnerWritable(path)) return false;
  const item = ITEM_FILE.exec(path);
  if (item !== null) return SLUG_RE.test(item[2] ?? "");
  const form = FORM_FILE.exec(path);
  if (form !== null) return FORM_ID_RE.test(form[1] ?? "") && form[1] !== CONTACT_FORM_ID;
  if (path === REGISTRY_PATH) return true;
  return PAGE_FILE.test(path) || settingNameOf(path) !== null || GENERATED_BRAND_FILES.includes(path) || UPLOAD_PHOTO.test(path) || UPLOAD_PDF.test(path);
}

/** The form id for a form file's repo path, or null. */
export const formKeyOf = (path: string): string | null => FORM_FILE.exec(path)?.[1] ?? null;

/** "<collection>/<slug>" for an item file's repo path, or null. */
export function itemKeyOf(path: string): string | null {
  const found = ITEM_FILE.exec(path);
  return found ? `${found[1]}/${found[2]}` : null;
}

/** The settings name for a settings file's repo path, or null. */
export const settingNameOf = (path: string): SettingsName | null => SETTINGS_NAMES.find((name) => settingsPath(name) === path) ?? null;
