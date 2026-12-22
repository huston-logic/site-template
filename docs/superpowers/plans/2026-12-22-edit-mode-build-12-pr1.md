# Edit mode build 12, PR 1: measure first

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]` boxes.

**Goal:** A sample business page the demo can edit, a harness that counts taps for the 33 owner jobs, `npm run
report:taps`, budget tests, the first-time-owner rig, and today's numbers written into the spec.

**Architecture:** `/blocks/sample` is drawn by the real renderer and chrome from one data file, with Edit mode marks, and
is built and removed with `/blocks`. The build writes its demo page file with its own `docs`. The harness is Playwright
at 390 by 844 with touch on `/blocks/sample?try-it`; job scripts go through one counting driver; the spec writes the
numbers and `report:taps` prints them. No editor screen changes. No new dependency (Next.js static export, TypeScript,
`@playwright/test`, Node's test runner).

**Spec:** `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md` (sections 4 and 11) and its code map.

## Global constraints

- A production build is unchanged: every page and every script and style file is byte for byte the same as `main`
  (docs/CLOUD-RUNS.md, "Proving pixel-identical"). `/blocks/sample` is never in a production build.
- Sample values are obviously examples (example.com, 555 numbers), as `exampleBusiness` in `src/content/showcase.ts` is.
- No copy in route files; no hex colors; tokens only; `npm run check:design` and `check:content` pass.
- One plain command per Bash call; `npm run check:fast` before each commit; never `--no-verify`; no owner-only path.
- `playwright.config.ts` already reads `PW_CHROME` (an installed Chrome) and `PW_PORT` (the preview port).

## Review focus

- A site whose `business.json` hours are null: the sample page must still show hours (they come from the sample data).
- The demo on a real page must be unchanged when a page file has no `docs` (every existing try-it spec passes).
- A job the editor cannot do today is "cannot be done", never a failing test.
- The driver must not count typing, a file pick, a date pick or a scroll as a tap.
- `report:taps` without a build says so in one line and exits 1.

---

### Task 1: The sample page

**Files:** Create `src/content/sample-site.ts`, `src/content/sample-site.test.ts`,
`src/app/(sample)/layout.tsx`, `src/app/(sample)/blocks/sample/page.tsx`, `tests/a11y/sample-page.spec.ts`. Modify
`src/components/layout/SiteChrome.tsx`, `Header.tsx`, `Footer.tsx`, `Notice.tsx`, `Logo.tsx` (optional `business` and
`notice` props; absent means the site's own files, so real pages are unchanged), `src/blocks/BlockRenderer.tsx` and
`src/blocks/types.ts` (`marked?: boolean` beside `business`), `src/blocks/library/business-details/BusinessDetailsBlock.tsx`
(marks when `business === undefined || marked`), `src/lib/routes.ts` (the sample route beside the showcase's, for the a11y
scan, not for Lighthouse or the sitemap), `scripts/finish-build.mjs` and its test, `worker/editor/edit-mode/try-it/contract.ts`,
`worker/editor/edit-mode/try-it/script.ts` (a page file's `docs` win over `/_try-it/docs.json`).

**Interfaces (produces):**
- `sampleSite: { path: "/blocks/sample"; title; description; business: BusinessData; notice: NoticeData; blocks:
  BlockInstance[]; items: Record<"team" | "testimonials" | "events" | "videos" | "posts", LoadedItem[]> }` and
  `sampleEvents(today: string)`. Blocks, in order: hero (with a button), photo-text, highlights (three services, no
  photos), gallery (six photos), testimonials, team, faq, event-list, video-list, latest-posts (the site's own posts when
  it has any, else the sample's), business-details, closing-cta. Photos reuse `public/images/examples/`.
- `TryItPage.docs?: TryItDoc[]`, `TryItPage.site?` (the sample's own page list and `can: { reviews: true }`);
  `out/_try-it/pages/blocks--sample.json`; a page with `docs` keeps its tab draft under `hl-try-draft:<path>`.
- `SAMPLE_PATH = "/blocks/sample"` exported from `src/content/sample-site.ts`.

- [ ] Test first (`sample-site.test.ts`, run by `test:worker`'s `src/**` glob or add its folder): every block passes
  `validateBlock` for its definition; `business` passes the business validator; each item passes its collection's
  validator; `sampleEvents("2026-12-22")` returns three events that start after that day.
- [ ] Write `sample-site.ts`. Hours: Monday to Friday 08:00 to 17:00, Saturday 09:00 to 13:00, Sunday closed. The
  announcement: text "Now taking holiday orders", `endsOn: null`.
- [ ] Chrome props and the route group. The sample layout renders `SiteChrome` with the sample business and notice; the
  page renders `BlockView` per block with `fileIndex`, `items`, `business`, `marked`, inside a wrapper with
  `pageMark(SAMPLE_PATH)`, and is `noindex`.
- [ ] `finish-build.mjs`: `writeTryItFiles` also writes `pages/blocks--sample.json` (`tryItPage` of the sample file plus
  `docs: tryItDocs(sample items, sample business, shown)` and the notice as it stands today, unmarked); the production
  step that removes `/blocks` also removes `blocks/sample*`. Tests in `finish-build.test.mjs` for both.
- [ ] Demo layer: when the page file has `docs` or `site`, use them for that page, and keep its draft under its own
  key. Tests: on `/?try-it` nothing changes (existing specs); on `/blocks/sample?try-it` the phone number in the business
  details opens the sheet as "Phone number", and a change there does not show on `/?try-it`.
- [ ] `sample-page.spec.ts`: axe clean at both projects; no console error; the demo starts ("No changes yet"); a tap on
  the hero headline, the photo, a gallery photo, a question, the phone number and the hours each opens a sheet that is
  not the "can't be changed here" one.
- [ ] Prove the production build is unchanged (CLOUD-RUNS steps 1 to 3). Commit.

### Task 2: The jobs file

**Files:** Create `src/edit-mode/jobs.ts`, `src/edit-mode/jobs.test.ts`.

**Interfaces (produces):** `type Job = { id: string; n: number; tier: 1 | 2 | 3; budget: 2 | 3 | 4; words: string;
needs: readonly Need[] }`, `type Need = "hours" | "announcement" | "photo" | "price" | "contact" | "gallery" | "reviews"
| "services" | "team" | "offer" | "faq" | "blog" | "events" | "priceList" | "button" | "booking" | "social" | "video" |
"pdf" | "menu" | "pages" | "hiring" | "beforeAfter" | "catalog" | "giftCards" | "brand" | "uploads"`, `JOBS: readonly
Job[]` (33 entries, `n` 1 to 33 as in spec section 11; ids in kebab case such as `closed-day`, `regular-hours`,
`announcement`, `fix-words`, `swap-photo`, `change-price`, `contact-details`), import-free.

- [ ] Test: 33 jobs; ids unique; `n` is 1 to 33 in order; budget is 2, 3, 4 for tiers 1, 2, 3; `words` has no word from
  a deny list ("section", "block", "field", "sheet", "tile").
- [ ] Write the file with the owner's words for each job ("We're closed or have different hours for a day", "Change
  our regular hours", "Put an announcement at the top of the site", "Fix or change some words", "Swap a photo" ...).
  Commit.

### Task 3: The harness, the report and the budget tests

**Files:** Create `tests/a11y/taps/driver.ts`, `tests/a11y/taps/scripts.ts`, `tests/a11y/taps/ceilings.ts`,
`tests/a11y/tap-budgets.spec.ts`, `scripts/tap-report.mjs`, `scripts/tap-report.test.mjs`. Modify `package.json`
(`"report:taps"`), `.gitignore` (`out-taps/`).

**Interfaces (produces):**
- `class TapDriver { constructor(page: Page); tap(target: Locator): Promise<void>; type(text: string, opts?: { replace?:
  boolean }): Promise<void>; pickFile(trigger: Locator, file: FilePayload): Promise<void>; setDate(input: Locator, value:
  string): Promise<void>; saved(): Promise<boolean>; result(): TapResult }`. `tap` counts one tap, then records the open
  editor surface (the sheet's title, the card, or a dialog) as a screen when it is new, with its count of visible
  enabled controls. `pickFile` counts the tap on its trigger and not the choice. `saved()` is true when the demo's bar
  counts one more change than at the start.
- `type TapResult = { taps: number; screens: string[]; choices: number[]; done: boolean; why?: string; sentence?:
  boolean }` (`sentence`: for a tier 1 job, whether one sentence typed into the ask line saved the change).
- `SCRIPTS: Record<string, (d: TapDriver, page: Page) => Promise<void>>` keyed by job id; a job with no way today
  throws `new CannotDo("reason")`.
- `CEILINGS: Record<string, { ceiling: number | null; reason?: string }>` (`null` = cannot be done today).
- `tap-budgets.spec.ts`: phone project only, `test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })`; one
  test per job: runs the script on `/blocks/sample?try-it`, expects `taps <= ceiling` (or `CannotDo` where the ceiling
  is `null`; a job that now can be done while its ceiling is `null` fails with "lower the ceiling"). One more test: every
  ceiling above its job's budget, and every `null`, has a `reason`. With `TAP_REPORT` set, each test appends its
  `TapResult` as a JSON line to that file.
- `scripts/tap-report.mjs`: exports `formatTable(jobs, results): string` and `parseLines(text)`; run, it needs
  `out/index.html` (else one line and exit 1), runs the spec with `TAP_REPORT=out-taps/results.jsonl`, prints the table
  (job, tier, budget, taps, screens, most choices, result) and exits 0; `--json` prints the data.

- [ ] Tests first: `tap-report.test.mjs` (table from fixture lines; a missing job shows "not run"; no build exits 1).
- [ ] Driver, with a spec-level test of its own in `tap-budgets.spec.ts`: typing and a file pick do not change `taps`.
- [ ] One script per job for **today's** editor (the tile sheet): the shortest way an owner has today. Where today has
  no way (special hours, an announcement, a price, a review, many photos, a whole post, an offer, a before-and-after
  pair, hiring), throw `CannotDo` with the reason.
- [ ] Run `PW_CHROME=/usr/bin/google-chrome npm run report:taps`; set each ceiling to the measured number; write the
  table into spec section 11 ("Today" column) and the choices-per-screen numbers under it. Commit.

### Task 4: The first-time-owner rig

**Files:** Create `scripts/owner-sim.mjs`, `scripts/owner-sim.test.mjs`. Modify `package.json` (`"sim:owner"`).

**Interfaces (produces):** `npm run sim:owner -- --port 4830 [--out out-sim]` starts the preview server
(`startPreviewServer` from `scripts/preview.mjs`) and an HTTP server on 127.0.0.1 with JSON answers:
`POST /start {name, page?}` gives `{id, shot}`; `POST /tap {id, x, y}`; `POST /type {id, text, replace?}`;
`POST /scroll {id, dy}`; `POST /back {id}`; `POST /end {id, outcome: "done" | "gave-up", note}`; each gives `{shot}`, the
path of a PNG at 390 by 844 (device scale 1). A file chooser is answered with `public/images/examples/` first photo.
Each session writes `out-sim/<name>/log.jsonl`: per action the time, the action, what was under a tap (tag, role, text
cut to 60, whether inside the editor), the open surface after it, the demo's change count; and at the end
`draft.json` (the tab's `hl-try-draft`). Exports for the test: `describeHit(info)`, `parseBody(text)`.

- [ ] Test the pure exports and that a no-build run says so and exits 1; then write it with `chromium` from `@playwright/test` and `executablePath: process.env.PW_CHROME ||
  process.env.SHOWCASE_CHROME || "/usr/bin/google-chrome"`. Add `out-sim/` to `.gitignore`. Commit.

### Task 5: Docs and the pull request

- [ ] `docs/EDITING.md` ("Try-it mode": the sample page; a new part "Tap budgets" with `report:taps`, the ceilings rule
  and the rig), `docs/CLOUD-RUNS.md` (`PW_CHROME` replaces the throwaway config), `AGENTS.md` (the sample page beside
  `/blocks`; the two scripts), the code map committed.
- [ ] `npm run check`; the whole a11y suite locally with `PW_CHROME`; one review pass (review-code, review-a11y,
  review-security) and a design critique of `/blocks/sample` at 1440 and 390; fix; push; open the PR ("Needs your eyes":
  AGENTS.md, package.json, playwright.config.ts; `Owner note: none`); queue auto-merge; watch the required checks.
