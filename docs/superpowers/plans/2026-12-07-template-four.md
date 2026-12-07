# Four template improvements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement your one task. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deterministic screenshots, a configurable contact path, two-level page addresses and a fixed-brand option, one PR each.

**Architecture:** Each improvement is a setting in `site.config.ts` (judged by `scripts/config-rules.mjs`) read through one
import-free helper, so the build, the scripts and the Worker agree. Defaults leave every page pixel-identical.

**Tech Stack:** Next.js static export, TypeScript, Node's test runner, Playwright (screenshots only).

**Spec:** `docs/superpowers/specs/2026-12-07-template-four-design.md` (rulings S1-S4, C1-C4, P1-P6, B1-B7, G1-G4).

## Global Constraints

- Every default unchanged; prove with `npm run report:changes -- --all --base-out <main build>` then `npm run compare:screens` (exact).
- No new dependency. One plain command per Bash call (CLAUDE.md "Command style"). `npm run check:fast` before each commit,
  `npm run check` before the PR. Never edit `.github/workflows/**` or `.claude/**`.
- Copy: new owner-facing words are plain, first person where the editor speaks, and listed in the PR.
- Worker-shared modules stay import-free except `site.config.ts` and each other, with explicit `.ts` extensions.
- Each PR: "Needs your eyes" line first (AGENTS.md, CLAUDE.md, package.json, README changes or "none").

## Review Focus

- A site that sets `contact.pagePath: "/contact-us"`: the thanks page builds at `/contact-us/thanks`, `/contact/thanks` is not built, the form lands there.
- A two-level page whose first segment is the catalog page or `/blog`: refused with a plain message, not a build crash.
- A page file `services--a--b.json` or `Services--x.json`: refused (three deep, uppercase).
- `fixedBrand: true` with a `palette.css` missing `--hl-rust`: `check:config` names the missing variable.
- `photoFile` on a missing or non-image file: the build stops naming the file.

---

### Task 1: Deterministic screenshots (branch `feat/deterministic-screenshots`)

**Files:** Modify `scripts/change-report.mjs`, `scripts/change-report.test.mjs`, `docs/CHANGE-SCOPE.md` (report section), AGENTS.md
(`compare:screens`/`report:changes` lines). This spec and plan ship in this PR.

**Interfaces:** Produces `export const BROWSER_ARGS: string[]`; `extractOptions(argv)` returns `options.all: boolean`;
`--all` makes `main` photograph `readRoutes()` (every route) with reason `"every page (--all)"`.

- [ ] Test: `extractOptions(["--all"]).options.all === true`, default `false`; `--all` mixed with `--base-out x` keeps both.
- [ ] Test: `BROWSER_ARGS` deep-equals `["--disable-gpu", "--disable-gpu-rasterization", "--disable-partial-raster"]`.
- [ ] Test: exported pure `allPages(routes)` returns `[{ route, slug, before: true, after: true, reason: "every page (--all)" }]` sorted.
- [ ] Implement S1 (both launches take `args: BROWSER_ARGS`), S2 (eager + `decode()` every image after fonts), S3.
- [ ] Prove: `npm run build`, copy `out` to the scratchpad, `report:changes -- --all --base-out <copy>`, `compare:screens`: every page identical.
- [ ] `check:fast`, commit; `check`, PR.

### Task 2: Configurable contact path (branch `feat/contact-path`)

**Files:** `site.config.ts` (`contact.pagePath: "/contact"`), `scripts/config-rules.mjs` (+ test), `src/blocks/schema.ts`,
`src/blocks/validate.ts`, `src/lib/routes.ts`, `src/catalog/schema.ts`, `src/lib/booking.ts`, `src/content/site.ts`,
`src/components/hl/ContactForm.tsx`, every component and definition listed in C2, `src/content/collections/posts/example.json`
(stays `/contact`; the example definition reads `CONTACT_PATH`), delete `src/app/(site)/contact/thanks/page.tsx` and move its
body into `[...path]`, `tests/a11y/*.spec.ts`, `scripts/blocks-catalog.mjs`, docs (EDITING.md, TEMPLATE.md section C, AGENTS.md).

**Interfaces:** Produces `CONTACT_PATH: string`, `THANKS_PATH: string` from `src/blocks/schema.ts`; `contactPathProblems(c)` in config-rules.

- [ ] Test (config-rules): `pagePath` `"/contact-us"` passes; `"/"`, `"contact"`, `"/Contact"`, `"/a/b"`, `"/blocks"` each give one problem
  naming `contact.pagePath`; `bookingFallbackPath "/contact#book"` with `pagePath "/contact-us"` gives one problem.
- [ ] Test (schema/validate): `THANKS_PATH === CONTACT_PATH + "/thanks"`; `REQUIRED_LIVE` includes `CONTACT_PATH`; link check
  accepts `THANKS_PATH` and refuses an anchor on it; `RESERVED_PATHS` includes `THANKS_PATH`.
- [ ] Implement C1-C4. The catch-all's `generateStaticParams` adds `THANKS_PATH` split into segments; `targetFor` returns
  `{ kind: "thanks" }` for it; metadata and body are the old thanks page's, unchanged.
- [ ] Prove with a temporary `pagePath: "/contact-us"` and `contact-us.json` (not committed): build has `out/contact-us/thanks.html`
  and no `out/contact/`. Then the default: `--all` gate identical.
- [ ] `check:fast`, commit; merge `main`; `check`, PR.

### Task 3: Fixed brand (branch `feat/fixed-brand`)

**Files:** `site.config.ts` (`fixedBrand: false as boolean`), `scripts/config-rules.mjs`, `scripts/sync-config.mjs` (+ tests),
`src/brand/generated.ts` (or a sibling import-free helper), `src/settings/brand.ts` (logo from `/brand/` when fixed),
`worker/config.ts`, `worker/editor/operations.ts`, `read-tools.ts`, `instructions.ts`, `site-reader.ts` (+ tests),
`scripts/change-scope-rules.mjs` (+ test), `src/lib/photo-files.ts` (new, + test), `src/site-blocks/photos.ts` (new, empty),
`src/site-blocks/README.md`, docs (EDITING.md, EDITING-LANES.md, TEMPLATE.md, AGENTS.md).

**Interfaces:** Produces `BRAND_FIXED_MESSAGE` (exact B4 words) in an import-free module; `paletteProblems(cssText): string[]`
(missing `--hl-*` names) in config-rules; `photoFile(src: string): { width: number; height: number; small?: Copy; phone?: Copy }`
and `imageSize(bytes: Uint8Array): { width: number; height: number } | null` (JPEG, PNG, WebP VP8/VP8L/VP8X).

- [ ] Test: `configProblems` with `fixedBrand: "yes"` gives one problem; `fixedBrand: true` skips palette/fonts drift.
- [ ] Test: `paletteProblems` of the current `palette.css` is `[]`; without `--hl-rust` it names `--hl-rust`.
- [ ] Test (editor, fixed fixture): `set_brand_color`, `set_font`, `set` on brand `/logo` each refused with `BRAND_FIXED_MESSAGE`;
  `get_settings` brand text contains it; nothing proposed. Default fixture: brand tools work as before.
- [ ] Test (scope): with fixed brand, `src/content/brand.json`, `src/app/palette.css`, `src/lib/fonts.ts` are tier 3.
- [ ] Test (brand validate): logo `/brand/logo.svg` passes when fixed, fails when not; an upload logo passes both.
- [ ] Test: `imageSize` on a PNG, a JPEG and the three WebP forms (fixtures from `scripts/image-fixtures.mjs` or bytes);
  `photoFile` of an uploads path reads its size; unknown file throws naming it; a site-block image field with an upload passes check:content.
- [ ] Implement B1-B6; `--all` gate identical with the default.
- [ ] `check:fast`, commit; merge `main`; `check`, PR.

### Task 4: Two-level page addresses (branch `feat/two-level-pages`, from `main` after Task 2 merges)

**Files:** `src/blocks/schema.ts` (`pathForFile`, `fileForPath`), `src/blocks/validate.ts` (`PATH_RE`, messages, P4 checks),
`src/app/(site)/[...path]/page.tsx`, `src/collections/site-validate.ts` (catalog page one segment), `scripts/change-scope-rules.mjs`
(`pageFile`), `scripts/blocks-catalog.mjs` (page rules text), `scripts/content-lane.mjs`, editor tests, docs.

**Interfaces:** Consumes `THANKS_PATH`. Produces `PAGE_PATH_RE` exported from validate (or schema) for scripts.

- [ ] Test: `pathForFile("services--residential.json") === "/services/residential"`; `fileForPath` inverse; round trip on `/`, `/about`.
- [ ] Test (check-content): `/services/residential` in `services--residential.json` passes; wrong file name names the right one;
  `/a/b/c`, `/blog/x`, `/blocks/x`, `/<catalog page>/x` refused; catalog block on `/shop/all` refused; link to a live two-level page passes.
- [ ] Test (scope): `src/content/pages/services--residential.json` is a page file (tier 1).
- [ ] Test (editor): a proposal adding `/services/residential` writes `services--residential.json`.
- [ ] Implement P1-P6; route builds two-segment pages. Prove with a temporary two-level page (not committed), then the `--all` gate.
- [ ] `check:fast`, commit; merge `main`; `check`, PR.

### Task 5: Reviews and STATUS (branch `docs/status-template-four`)

- [ ] review-code, review-a11y, review-security on each PR's diff before it opens; fix findings.
- [ ] STATUS.md: current state, Needs Grant (port to Dylan's site and hustonlogic.com), For the master, last run with timing
  table; add Dylan's editor id 2203 to the `docs/HOSTING.md` register. Merge `main` first.
