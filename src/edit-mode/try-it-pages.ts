// The page files try-it mode serves (docs/superpowers/specs/2026-12-10-edit-mode-build-3-design.md, T4): for one live page
// file, the editable blocks and each field's value, in the shape build 1's state answer gives (worker/editor/edit-mode/drafts.ts).
// Only what a visitor can already see on the page, plus the public limits. Import-free apart from the block schema and the
// field rules, so scripts/finish-build.mjs, the Worker and the tests share it.
import type { TryItPage } from "../../worker/editor/edit-mode/try-it/contract.ts";
import { fileForPath } from "../blocks/schema.ts";
import type { AnyBlockDefinition } from "../blocks/schema.ts";
import { editableFields, valueAt } from "./fields.ts";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** The page's editable blocks, or null unless the file is a live page with at least one editable block. A block with no editable field is left out. */
export function tryItPage(file: unknown, registry: readonly AnyBlockDefinition[]): TryItPage | null {
  if (!isRecord(file) || file["status"] !== "live" || typeof file["path"] !== "string" || !Array.isArray(file["blocks"])) return null;
  const blocks: TryItPage["blocks"] = [];
  file["blocks"].forEach((block: unknown, index) => {
    if (!isRecord(block) || typeof block["type"] !== "string") return;
    const type = block["type"];
    const definition = registry.find((entry) => entry.type === type);
    if (!definition) return;
    const fields = editableFields(definition.fields, block["content"]);
    if (fields.length === 0) return;
    blocks.push({ index, type, fields: fields.map((field) => ({ ...field, value: valueAt(block["content"], field.pointer) })) });
  });
  // A page with nothing to change gets no file, so the demo says the page can't be edited here.
  return blocks.length === 0 ? null : { path: file["path"], blocks };
}

/** The served file name for a page path: "/" is "home", "/a" is "a", "/a/b" is "a--b" (a page file's name without ".json"). */
export function tryItFileName(path: string): string {
  return fileForPath(path).replace(/\.json$/, "");
}
