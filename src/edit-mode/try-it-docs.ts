// The documents try-it mode serves (docs/superpowers/specs/2026-12-10-edit-mode-build-1-design.md, E15): for the live posts and
// team members and the business details, each editable field and its value, in the shape of the state answer's `docs`. Only what a
// visitor can already see on the site: a live item, and a text the site shows (an empty line is not shown). Import-free apart from
// the field rules, so scripts/finish-build.mjs and the tests share it.
import type { TryItDoc } from "../../worker/editor/edit-mode/try-it/contract.ts";
import { businessState } from "./business-state.ts";
import { BUSINESS_KEY, VOICE_KEY, docFieldsAndBody, itemKey } from "./doc-fields.ts";
import { valueAt } from "./fields.ts";
import { ITEM_LINK } from "./item-forms.ts";

export type TryItItemFile = { kind: string; slug: string; data: unknown };

/** What the live pages show: the block types on live pages. Posts have their own pages; team members, testimonials, videos and episodes show only in their own block; the header and footer show the name, phone and email, and only a business details block shows the address and the hours note. */
export type TryItShown = { blockTypes: ReadonlySet<string> };

/** The entry that carries the business facts and voice for the Business screen. */
export const FACTS_KEY = "facts:business";

const FOOTER_FIELDS = ["/name", "/phone", "/email"];

/** The block type that shows each kind of item; posts have pages of their own. */
const SHOWN_BY: Record<string, string> = { team: "team", testimonials: "testimonials", videos: "video-list", episodes: "episode-list", events: "event-list" };

function docOf(key: string, doc: unknown, keep: (pointer: string) => boolean = () => true): TryItDoc | null {
  const offered = docFieldsAndBody(key, doc);
  const fields = offered.fields
    .filter((field) => keep(field.pointer))
    .filter((field) => field.kind !== "text" || (typeof valueAt(doc, field.pointer) === "string" && String(valueAt(doc, field.pointer)).trim() !== ""))
    .map((field) => ({ ...field, value: valueAt(doc, field.pointer) }));
  const kind = /^item:([a-z]+)\//.exec(key)?.[1] ?? "";
  const rule = ITEM_LINK[kind];
  const url = isRecord(doc) && doc["status"] === "live" ? doc["url"] : undefined;
  const link = rule && typeof url === "string" ? { pointer: "/url", label: rule.label, kind: rule.kind, value: url, max: rule.max } : undefined;
  const body = offered.body ? { ...offered.body, value: valueAt(doc, offered.body.pointer) } : undefined;
  const order = isRecord(doc) && kind === "team" && typeof doc["order"] === "number" ? doc["order"] : undefined;
  return fields.length === 0 && !link ? null : { key, fields, ...(link ? { link } : {}), ...(body ? { body } : {}), ...(order !== undefined ? { order } : {}) };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** The live items (in the order given) and then the business details, each with its editable fields, only where a live page shows them (`shown`); documents with nothing to edit are left out. */
export function tryItDocs(items: readonly TryItItemFile[], business: unknown, shown: TryItShown, voice?: unknown): TryItDoc[] {
  const out: TryItDoc[] = [];
  for (const item of items) {
    // Catalog pieces are edited in try-it mode from the example catalog's own file, never from the site's pieces.
    if (item.kind === "catalog") continue;
    const block = SHOWN_BY[item.kind];
    if (block !== undefined && !shown.blockTypes.has(block)) continue;
    const doc = docOf(itemKey(item.kind, item.slug), item.data);
    if (doc !== null) out.push(doc);
  }
  const detailsBlock = shown.blockTypes.has("business-details");
  const details = docOf(BUSINESS_KEY, business, (pointer) => detailsBlock || FOOTER_FIELDS.includes(pointer));
  if (details !== null) out.push(details);
  // The Business screen reads the voice and the facts from here (build 8): the voice is a document of its own, the facts ride on one entry that has no fields.
  if (voice !== undefined) {
    const doc = docFieldsAndBody(VOICE_KEY, voice).fields;
    out.push({ key: VOICE_KEY, fields: doc.map((field) => ({ ...field, value: valueAt(voice, field.pointer) ?? "" })) });
    out.push({ key: FACTS_KEY, fields: [], business: businessState(business, voice) });
  }
  return out;
}
