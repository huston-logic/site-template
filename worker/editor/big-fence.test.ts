// The fence of a big build (ask/big-fence.ts; design B3): what passes, and that every path the design forbids is refused.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fenceProblems, type FenceFile } from "./edit-mode/ask/big-fence.ts";

const added = (path: string): FenceFile => ({ path, status: "added" });
const modified = (path: string): FenceFile => ({ path, status: "modified" });
const GOOD: FenceFile[] = [
  added("src/site-blocks/price-cards/definition.ts"),
  added("src/site-blocks/price-cards/PriceCardsBlock.tsx"),
  modified("src/site-blocks/definitions.ts"),
  modified("src/site-blocks/components.tsx"),
  modified("src/content/pages/home.json"),
  added("src/content/pages/services--pricing.json"),
  added("public/images/price-cards/desk.webp"),
  modified("docs/BLOCKS.md"),
  modified("docs/blocks.json"),
  modified("docs/EDITING-LANES.md"),
];

test("a new section, its registration, the pages that place it, its pictures and the generated files pass", () => {
  assert.deepEqual(fenceProblems(GOOD), []);
});

const FORBIDDEN = [
  ".github/workflows/ci.yml", ".github/dependabot.yml", ".claude/settings.json", ".claude/hooks/guard-bash.mjs", ".claude/agents/x.md", "CLAUDE.md", "AGENTS.md",
  "worker/index.ts", "worker/editor/edit-mode/ask/big-fence.ts", "worker/tsconfig.json", "scripts/check-change-scope.mjs", "scripts/big-ask-scope.mjs", "scripts/new.mjs",
  "site.config.ts", "package.json", "package-lock.json", "wrangler.jsonc", "public/_headers", "public/_redirects", "next.config.ts", "tsconfig.json", "eslint.config.mjs", "lighthouserc.cjs", "playwright.config.ts",
  "src/app/hl.css", "src/app/palette.css", "src/app/layout.tsx", "src/lib/routes.ts", "src/blocks/definitions.ts", "src/blocks/library/hero/definition.ts", "src/components/hl/Button.tsx",
  "src/content/business.json", "src/content/brand.json", "src/content/forms/contact.json", "src/content/collections/posts/x.json", "src/content/site.ts", "tests/a11y/routes.spec.ts",
  ".env", ".env.local", ".dev.vars", ".npmrc", ".gitattributes", "docs/PROCESS.md", "public/files/x.pdf", "public/brand/logo.svg",
];
test("every path a build may never touch is refused, added or edited", () => {
  for (const path of FORBIDDEN) for (const status of ["added", "modified", "removed"]) assert.deepEqual(fenceProblems([...GOOD, { path, status }]).map((p) => p.path), [path], `${status} ${path}`);
});

test("names made to slip through are refused", () => {
  for (const path of [
    "src/site-blocks/price-cards/../../../worker/index.ts", "src/site-blocks/README.md", "src/site-blocks/photos.ts", "src/site-blocks/price-cards/x.test.ts", "src/site-blocks/price-cards/types.d.ts",
    "src/site-blocks/price-cards/style.css", "src/site-blocks/price-cards/deep/x.ts", "src/site-blocks/price-cards/run.mjs", "src/site-blocks/price-cards/.env", "src/site-blocks/Price/definition.ts",
    "src/content/pages/../business.json", "src/content/pages/deep/home.json", "src/content/pages/home.json\n", "x/src/content/pages/home.json", "src/content/pages/home.ts",
    "public/images/x.svg", "public/images/uploads/abcd1234.webp", "public/images/../_headers", "public/images/x.webp.html", "Src/content/pages/home.json", " worker/index.ts", "",
  ]) assert.ok(fenceProblems([...GOOD, added(path)]).length > 0, JSON.stringify(path));
});

test("nothing is removed, moved or changed in kind, and an old section or picture is not edited", () => {
  const bad: FenceFile[] = [
    { path: "src/content/pages/about.json", status: "removed" },
    { path: "src/site-blocks/definitions.ts", status: "removed" },
    { path: "src/content/pages/about.json", status: "changed" },
    { path: "src/content/pages/about.json", status: "" },
    { path: "src/site-blocks/price-cards/Extra.tsx", status: "modified" },
    { path: "public/images/hero.webp", status: "modified" },
    { path: "src/site-blocks/components.tsx", status: "added" },
  ];
  for (const file of bad) assert.equal(fenceProblems([...GOOD.filter((g) => g.path !== file.path), file]).length, 1, JSON.stringify(file));
  // Where a renamed file was is a file taken away: the new name alone would pass.
  assert.match(fenceProblems([...GOOD, { path: "src/site-blocks/price-cards/Tools.ts", status: "added", previous: "worker/contact.ts" }])[0].reason, /move or rename/);
});

test("one new section: none, two, a folder with no definition of its own, too many files and a cut list are refused", () => {
  assert.ok(fenceProblems([]).length > 0);
  assert.ok(fenceProblems([modified("src/content/pages/home.json")]).length > 0);
  assert.ok(fenceProblems([...GOOD, added("src/site-blocks/other/definition.ts")]).length > 0);
  assert.ok(fenceProblems(GOOD.filter((file) => !file.path.endsWith("definition.ts"))).length > 0);
  assert.ok(fenceProblems([...GOOD, ...Array.from({ length: 60 }, (_, i) => added(`public/images/p${i}.webp`))]).length > 0);
  assert.ok(fenceProblems(GOOD, false).length > 0);
});
