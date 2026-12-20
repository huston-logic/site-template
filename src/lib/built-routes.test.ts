// An editor-on build writes the owner's guide and notes into out/_owner/. Every page the build writes must be in a route
// list, or the a11y job's "every built page is in src/lib/routes.ts" test fails the first time a site turns the editor on.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { siteConfig } from "../../site.config.ts";
import { finishBuild as finishBuildScript } from "../../scripts/finish-build.mjs";
import { ownerCopyOf } from "../../scripts/owner-note.mjs";
import { fullData } from "../../scripts/owner-note/fixture.mjs";
import { writeOwnerNotes } from "../../scripts/owner-note/site-notes.mjs";
import { builtRoutes } from "./built-routes.ts";
import { ownerRoutes } from "./routes.ts";

// finish-build.mjs has no type declarations (its options are all optional); this says so.
const finishBuild = finishBuildScript as unknown as (options: Record<string, unknown>) => unknown;

// A hero and a plain section, as the pieces page builds them (same shape as scripts/finish-build.test.mjs).
const FAKE_SECTIONS =
  '<html><body><div><template data-hl-section="hero" data-hl-variant="default"><div data-block="hero"><h1>Hi</h1></div></template><template data-hl-section="faq" data-hl-variant="default"><div data-block="faq"><template id="B:0"></template>FAQ</div></template></div></body></html>';

function fakeOut(): string {
  const outDir = mkdtempSync(join(tmpdir(), "built-routes-"));
  writeFileSync(join(outDir, "index.html"), "home");
  writeFileSync(join(outDir, "404.html"), "missing");
  mkdirSync(join(outDir, "blocks", "sections"), { recursive: true });
  writeFileSync(join(outDir, "blocks", "sections.html"), FAKE_SECTIONS);
  writeFileSync(join(outDir, "blocks", "sections.txt"), "x");
  mkdirSync(join(outDir, "_next"));
  writeFileSync(join(outDir, "_next", "x.html"), "skipped");
  return outDir;
}

function notesDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "built-routes-notes-"));
  writeFileSync(join(dir, "2026-11.json"), JSON.stringify(ownerCopyOf(fullData())));
  writeFileSync(join(dir, "2026-10.json"), JSON.stringify(ownerCopyOf(fullData({ month: "2026-10" }))));
  return dir;
}

test("builtRoutes maps files to routes and skips _next and the error pages", () => {
  assert.deepEqual(builtRoutes(fakeOut()).sort(), ["/", "/blocks/sections"]);
});

test("every owner page an editor-on build writes is listed by ownerRoutes", () => {
  const outDir = fakeOut();
  const config = { ...siteConfig, editor: { ...siteConfig.editor, enabled: true } };
  finishBuild({ outDir, env: {}, productionBranch: "main", siteConfig: config });
  writeOwnerNotes(outDir, config, notesDir());
  const built = builtRoutes(outDir).filter((route) => route.startsWith("/_owner"));
  assert.deepEqual(built.sort(), ["/_owner/guide", "/_owner/notes", "/_owner/notes/2026-10", "/_owner/notes/2026-11"]);
  const listed = ownerRoutes(outDir);
  assert.deepEqual(built.filter((route) => !listed.includes(route)), []);
  assert.deepEqual(listed, ["/_owner/guide", "/_owner/notes", "/_owner/notes/2026-11", "/_owner/notes/2026-10"]);
});

test("with the editor off the build has no owner pages and ownerRoutes is empty", () => {
  const outDir = fakeOut();
  finishBuild({ outDir, env: {}, productionBranch: "main", siteConfig });
  writeOwnerNotes(outDir, siteConfig, notesDir());
  assert.deepEqual(ownerRoutes(outDir), []);
  assert.deepEqual(builtRoutes(outDir).filter((route) => route.startsWith("/_owner")), []);
});
