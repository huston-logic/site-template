// `npm run report:buttons`: which of this site's own sections (src/site-blocks/) say neither that they take a row of buttons
// (`buttons: "row"`) nor why not (`buttons: { none: "..." }`). The library's sections must say one (the content check fails);
// a site's own is only listed here, so bringing in a template change never breaks a site. A report: it exits 0.
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const undeclared = (registry) => registry.filter((def) => def.source === "site" && def.buttons === undefined);

export function reportLines(registry) {
  const found = undeclared(registry);
  if (found.length === 0) return ["Every one of this site's own sections says whether it takes a row of buttons."];
  return [
    `${found.length} of this site's own sections say nothing about a row of buttons:`,
    ...found.map((def) => `  - ${def.type} (${def.title})`),
    'In each definition add buttons: "row" (and draw the row, see src/site-blocks/README.md), or buttons: { none: "why not" }.',
  ];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { registry } = await import(pathToFileURL(join(process.cwd(), "src/blocks/definitions.ts")).href);
  console.log(reportLines(registry).join("\n"));
}
