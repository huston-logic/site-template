// The monthly note's "Worth a look" line: the first question of src/nudges/ that the site's files alone can give. No network, no
// KV and no draft, so it cannot know what the live build still shows: the announcement and events are left out, and a coming
// holiday will have passed by the time the note is read.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { leftOutAs } from "../../src/blocks/ends.ts";
import { registry } from "../../src/blocks/definitions.ts";
import { editableFields, valueAt } from "../../src/edit-mode/fields.ts";
import { listPages } from "../../src/edit-mode/site-view.ts";
import { nudgesFor } from "../../src/nudges/rules.ts";
import { monthBounds } from "./sources.mjs";

const CONTENT_DIR = fileURLToPath(new URL("../../src/content/", import.meta.url));

const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null);

/** The words a visitor sees on the live pages on `today`, as the Worker reads them for the site's questions (drafts.ts, nudgeSite). */
function pageTexts(pages, today) {
  const byPath = new Map(pages.map((page) => [page?.path, page]));
  return listPages(pages).flatMap(({ path, name }) =>
    (byPath.get(path).blocks ?? []).flatMap((block, index) => {
      const definition = registry.find((entry) => entry.type === block?.type);
      // A policy's dates are meant to be in the past.
      if (!definition || block.type === "legal-sections" || leftOutAs(block, definition, today, "") !== null) return [];
      return editableFields(definition.fields, block.content).flatMap((field) => {
        if (field.kind !== "text") return [];
        const entry = /^(\/[A-Za-z][A-Za-z0-9_-]*\/\d+)\//.exec(field.pointer);
        if (entry && valueAt(block.content, `${entry[1]}/hidden`) === true) return [];
        return [{ page: path, pageName: name, pointer: `/blocks/${index}/content${field.pointer}`, text: valueAt(block.content, field.pointer) }];
      });
    }),
  );
}

/** The line for the note of `month`, with its last day as today, or undefined when there is nothing to say. */
export function worthALook({ month, siteConfig, contentDir = CONTENT_DIR }) {
  const settings = siteConfig?.editor?.editMode?.nudges;
  if (settings?.enabled === false) return undefined;
  const dir = join(contentDir, "pages");
  const pages = existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith(".json")).sort().map((file) => readJson(join(dir, file))) : [];
  const today = monthBounds(month).lastDay;
  const all = nudgesFor({ today, country: settings?.country ?? "US", business: readJson(join(contentDir, "business.json")), notice: null, events: [], texts: pageTexts(pages, today), gallery: null });
  return all.find((nudge) => !nudge.id.startsWith("holiday:"))?.note;
}
