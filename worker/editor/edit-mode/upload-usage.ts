// Where each upload is used, for the Files screen (build 9, F5): the live pages and the owner's unpublished edits and new pages,
// matched on the upload's served path (a photo's `/images/uploads/<id>.webp`, a PDF's `/files/<name>-<id>.pdf`) or its draft
// value `upload:<id>`. Pure: the caller hands over the parsed pages and the draft's edits.

import { linksInWords } from "../../../src/lib/marks.ts";

export interface UsageUpload {
  id: string;
  kind: "photo" | "pdf";
}

export interface UsagePage {
  path: string;
  name: string;
  json: unknown;
  /** Indexes of the sections the draft removes: what they hold is not shown, so it is not counted. */
  skip?: readonly number[];
  /** Content the draft adds to the page: new sections and added list items (not removed ones). */
  extra?: readonly unknown[];
}

export interface UsageEdit {
  page: string;
  value: unknown;
  before: unknown;
}

export interface UploadUse {
  /** The names of the pages that show it, in the order the pages were given (live pages, then new pages). */
  usedOn: string[];
  /** A photo's description (its alt text) where it is used, the draft's words first; null for a PDF or an unused photo. */
  description: string | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function matches(upload: UsageUpload, text: string): boolean {
  if (text === `upload:${upload.id}`) return true;
  // A PDF that a link inside words goes to.
  if (upload.kind === "pdf" && text.includes("](")) return linksInWords(text).some((href) => !href.includes("](") && matches(upload, href));
  return upload.kind === "photo" ? text === `/images/uploads/${upload.id}.webp` : text.startsWith("/files/") && text.endsWith(`-${upload.id}.pdf`);
}

/** How many times the upload is named in a value, and the first description found beside it. */
function scan(upload: UsageUpload, value: unknown, depth = 0): { count: number; alt: string | null } {
  let count = 0;
  let alt: string | null = null;
  if (depth > 40) return { count, alt };
  if (typeof value === "string") return { count: matches(upload, value) ? 1 : 0, alt };
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = scan(upload, item, depth + 1);
      count += found.count;
      alt = alt ?? found.alt;
    }
    return { count, alt };
  }
  if (!isRecord(value)) return { count, alt };
  for (const child of Object.values(value)) {
    const found = scan(upload, child, depth + 1);
    count += found.count;
    alt = alt ?? found.alt;
  }
  if (typeof value.src === "string" && matches(upload, value.src) && typeof value.alt === "string" && value.alt.trim() !== "") alt = alt ?? value.alt.trim();
  return { count, alt };
}

/** The page's JSON without the sections the draft removes, then what the draft adds. */
function shown(page: { json?: unknown; skip?: readonly number[]; extra?: readonly unknown[] }): unknown[] {
  const json = page.json;
  const skip = page.skip ?? [];
  const body = skip.length > 0 && isRecord(json) && Array.isArray(json.blocks) ? { ...json, blocks: json.blocks.filter((_, index) => !skip.includes(index)) } : json;
  return [body, ...(page.extra ?? [])];
}

/** `docs` are the live collection items (key `item:<kind>/<slug>`): a photo on a team member or a testimonial is used too. */
export function uploadUsage(uploads: UsageUpload[], live: UsagePage[], draftEdits: UsageEdit[], newPages: { path: string; name: string; extra?: readonly unknown[] }[], docs: UsagePage[] = []): Map<string, UploadUse> {
  const names = new Map<string, string>();
  for (const page of [...live, ...docs, ...newPages]) names.set(page.path, page.name);
  const out = new Map<string, UploadUse>();
  for (const upload of uploads) {
    const counts = new Map<string, number>();
    let publishedAlt: string | null = null;
    let draftAlt: string | null = null;
    for (const page of [...live, ...docs]) {
      const found = scan(upload, shown(page));
      if (found.count > 0) counts.set(page.path, found.count);
      publishedAlt = publishedAlt ?? found.alt;
    }
    for (const page of newPages) {
      const found = scan(upload, page.extra ?? []);
      if (found.count > 0) counts.set(page.path, (counts.get(page.path) ?? 0) + found.count);
      draftAlt = draftAlt ?? found.alt;
    }
    for (const edit of draftEdits) {
      if (!names.has(edit.page)) continue;
      const added = scan(upload, edit.value);
      const removed = scan(upload, edit.before);
      if (added.count === 0 && removed.count === 0) continue;
      counts.set(edit.page, (counts.get(edit.page) ?? 0) + added.count - removed.count);
      draftAlt = draftAlt ?? added.alt;
    }
    const usedOn = [...names.keys()].filter((path) => (counts.get(path) ?? 0) > 0).map((path) => names.get(path) ?? path);
    out.set(upload.id, { usedOn: [...new Set(usedOn)], description: upload.kind === "photo" ? (draftAlt ?? publishedAlt) : null });
  }
  return out;
}
