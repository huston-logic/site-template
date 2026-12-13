# Edit mode, build 6: the tile sheet (plan)

Spec: docs/superpowers/specs/2026-12-12-edit-mode-build-6-design.md. Process run in a cloud session, branch
`claude/adoring-gates-1hxcaf`, two PRs in order (PR 2 restarts the branch from the updated `main`). Opus plans,
integrates and reviews; Sonnet implements in worktrees; Haiku writes docs. `npm run check:fast` per commit, `npm run
check` before each PR. Auto-merge queued with `gh api ... /ccr/auto_merge` (docs/CLOUD-RUNS.md).

## Facts found while planning

- The editor's browser code is three raw strings: `worker/editor/edit-mode/script.ts` (2,609 lines), `ask-script.ts`
  (spliced at the ask marker only while the ask box is on) and `try-it/script.ts` (the demo layer). No backticks or
  dollar-brace in them; nodes only through `createElement`/`textContent`; the try-it file never names the owner routes.
- Build 5 already has the view model D2 needs: `renderMain` (first screen) and `showView` (a view in place, Back to
  main). The disclosure rows (`disc`, `sectionRows`, `pageRows`) are what goes.
- Every draft save goes `locate` → `withEdit` → `problemsWith` (the editor's own build), so D7's targets need only
  `locate`, `setOperation`, `staleProblems`, the state answer and counting to know them; the operations are untouched.
- `request_feature` is `editor.requestFeature({ request, laneReason }, owner)` (issue with label, mentions defused).
- Brand changes are refused without `workersSubdomain` (service.ts); the rig must set it for the Style proof.
- `finish-build.mjs` imports `.ts` directly, so `brand.json` is computed with `src/brand/derive.ts` itself.
- Browser specs go through `tests/a11y/edit-sheet-support.ts` helpers (`openSheet`, `startWords`, `changeWords`), so most
  spec changes are in the helpers. WebKit cannot be downloaded here (proxy); CI's `a11y` runs Chromium.
- PR #70 (docs) is open and touches `docs/STATUS.md`; STATUS is written last, after merging `main`.

## PR 1: the sheet, redesigned

### B. Worker and build (Sonnet, worktree B)
1. `POST /owner/edit/request` (D5): new `worker/editor/edit-mode/request.ts`, wired in `routes.ts` POSTS; cap 5 a day per
   `ownerKey`, key `editrequest:<ownerKey>:<YYYY-MM-DD>`, counted before, given back on GitHub failure; words 1 to 1,000,
   `what` up to 120, `page` a same-site path; text sent: words, then `Page: <page>`, `Tapped: <what>`; lane reason
   "Sent from Edit mode's sheet."
2. D7 in `drafts.ts`: page meta pointers on a live page; `<action>/href` where `<action>/label` is an editable button
   label (live or new section; a new section's href folds into its content like its words); `settings:brand` pointers
   mapped to `set_brand_color`/`set_font` in `setOperation`. `staleProblems`, `countChanges`/`editIsLive` and the summary
   handle them. Ask service and AI tools unchanged.
3. State answer: `pages: {path,name}[]` (live page files; name = menu label, else title; menu order then path);
   `meta: { fields }` for a live page (draft values applied); `brand: { fixed, colors: {brand, accent}, palette, fonts,
   fontOptions: {display|body|accent: {id,name}[]}, logo: {src,alt}|null, swatches: {brand: string[], accent: string[]} }`
   with the draft applied (`deriveFromBrand`). Swatches in new import-free `src/edit-mode/brand-swatches.ts`.
4. Build: `out/_try-it/site.json` (pages with name, title, description, menu label) and `out/_try-it/brand.json` (D8),
   from `writeTryItFiles`; `src/edit-mode/try-it-*.ts` helpers with tests.
5. Rig (`edit-mode-rig.ts`): `workersSubdomain` set so brand saves pass; nothing real.
6. Tests: `edit-request.test.ts`; draft tests (meta, href, brand accept and refuse, fixed brand, unreadable color with
   the operation's words, operations produced, stale); `finish-build.test.mjs` for the two files.

### A. The sheet (Sonnet, worktree A, after B's contract is on the branch)
1. Tile screen (D1): heading word, hero tile, grid, ask row; icons; palette; Files hidden in PR 1.
2. Screens (D2, D3): Back to tiles and Close in a header; slide; `max-height`; Text-at-once rule; remove `disc`,
   `sectionRows`, `pageRows` panels; keep every build 4/5 action reachable (picker, new page, your new pages, move,
   remove, photo views, suggestions, ask).
3. Button link screen, Page screen (pages list, meta form), New screen, Style screen (swatches, Other color, fonts list,
   logo, fixed brand), every-page line (D4) and the review dialog's line, palette painting and Show before.
4. Send this to Huston Logic screen (D5) on every screen's ask row and for fixed things.
5. Try-it layer (D8): `site.json`, `brand.json`, meta and link edits in the tab, request says it sends nothing,
   draft in `sessionStorage` across pages, Reset and Exit clear it.
6. Ask box (`ask-script.ts`): its view opens from the new rows; Send to Huston Logic beside it.
7. Specs: helpers first; update build 1 to 5 specs only where a control was replaced on purpose; new
   `edit-mode-tiles.spec.ts` and `try-it-tiles.spec.ts` (proof list below), axe on every screen;
   `sheet-screens.spec.ts` saves every screen at 390 wide on a light and a dark page.

### Proof list (PR 1, owner and demo, 390 wide, Chromium; WebKit if installed)
Tap a headline and see the tiles; Text opens the top card; a button's words change; Section moves a section from its own
screen and Back works; Page goes to another page and the draft survives; a footer change shows the every-page line;
Style changes a color and refuses an unreadable one; a fixed image offers Send this to Huston Logic (owner: the rig
records one issue; demo: nothing sent); New adds a section.

### E. Integration (Opus)
1. Merge B, then A; `npm run check`; the a11y suite through the throwaway Chrome config (docs/CLOUD-RUNS.md).
2. Edit mode off: production `out/**/*.html` identical to `main`; `report:changes -- --all` identical; editor weights.
3. Reviews: review-code, review-a11y, review-security on the branch; design critique from the screenshots.
4. The host's build command (docs/CLOUD-RUNS.md "End of a run"): `npm run build` and `npm run build:launch` both run;
   the template has no Workers Builds setting to read, so the summary says which was run.
5. Docs (Haiku): EDITING.md Edit mode sections for the tiles, "Check it on a real phone"; EDITING-LANES.md.
6. PR (body starts "Needs your eyes"), queue auto-merge, watch the required checks to green (rule 18).

## PR 2: files, list items, data inside pictures

Branch restarted from the updated `main` after PR 1 merges.
1. Files screen: list the upload inbox (existing upload routes; a read-only list route only if none exists) and upload
   ahead of time; Pick from your files on the Image screen sets `upload:<id>`. Demo: files stay in the tab.
2. List items: New > Item in this list and remove an item on in-block lists, as `set` of the list (existing operation),
   take back before publish; collection items (posts, team) only if `add_item`/`set_item_status` fit, else queued.
3. Rule for example words inside a section's picture: docs/BLOCKS.md (generator intro), src/site-blocks/README.md,
   `scripts/fixed-images.mjs` lists unmarked words in such pictures; apply to template blocks that have them.
4. Proof: upload a file and pick it for a photo; add and remove a list item; same in the demo.
5. If PR 2 cannot finish: PR 1 stays with Files hidden, and PR 2 is queued in STATUS.md.

## End

STATUS.md (four parts, "For the master" lines, timing table) on the last PR's branch; the final summary lists PRs and
their checks, screenshots, judgment calls, the queue, owner-only proposals and the iPhone checks.
