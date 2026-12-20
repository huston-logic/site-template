// Walks a build folder (`out/`) and returns the route of every built page. Only node:fs and node:path, so Playwright,
// Node's test runner and src/lib/routes.ts can all load it (type stripping: relative imports with .ts, no enums).
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

/** The route of each .html file under `outDir`, skipping the `_next` folder, 404.html and _not-found.html. */
export function builtRoutes(outDir: string): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "_next") continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".html")) found.push(full);
    }
  };
  walk(outDir);
  return found
    .map((file) => relative(outDir, file).split(sep).join("/"))
    .filter((file) => file !== "404.html" && file !== "_not-found.html")
    .map((file) => "/" + file.replace(/(^|\/)index\.html$/, "").replace(/\.html$/, ""))
    .map((route) => (route === "/" ? route : route.replace(/\/$/, "")));
}
