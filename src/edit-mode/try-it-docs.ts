// The documents try-it mode serves (docs/superpowers/specs/2026-12-10-edit-mode-build-1-design.md, E15): for the live posts and
// team members and the business details, each editable field and its value, in the shape of the state answer's `docs`. Only what a
// visitor can already see on the site: a live item, and a text the site shows (an empty line is not shown). Import-free apart from
// the field rules, so scripts/finish-build.mjs and the tests share it.
import type { TryItDoc } from "../../worker/editor/edit-mode/try-it/contract.ts";
import { BUSINESS_KEY, docEditableFields, itemKey } from "./doc-fields.ts";
import { valueAt } from "./fields.ts";

export type TryItItemFile = { kind: string; slug: string; data: unknown };

function docOf(key: string, doc: unknown): TryItDoc | null {
  const fields = docEditableFields(key, doc)
    .filter((field) => field.kind !== "text" || (typeof valueAt(doc, field.pointer) === "string" && String(valueAt(doc, field.pointer)).trim() !== ""))
    .map((field) => ({ ...field, value: valueAt(doc, field.pointer) }));
  return fields.length === 0 ? null : { key, fields };
}

/** The live items (in the order given) and then the business details, each with its editable fields; documents with nothing to edit are left out. */
export function tryItDocs(items: readonly TryItItemFile[], business: unknown): TryItDoc[] {
  const out: TryItDoc[] = [];
  for (const item of items) {
    const doc = docOf(itemKey(item.kind, item.slug), item.data);
    if (doc !== null) out.push(doc);
  }
  const details = docOf(BUSINESS_KEY, business);
  if (details !== null) out.push(details);
  return out;
}
