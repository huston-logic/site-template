# Plan: Edit mode, build 1 (FR-26)

Spec: `docs/superpowers/specs/2026-12-10-edit-mode-build-1-design.md` (decisions E1 to E14). Process run, one PR on
`claude/clever-ramanujan-kyv4oq` (the cloud session's branch), Edit mode off by default. One PR because the markers
alone do nothing and a later PR may not depend on an unmerged one.

Model routing (PROCESS rule 8): Opus plans, writes the shared contract and does the final review; Sonnet implements in
two isolated worktrees; Haiku writes docs.

## Task 1. Shared contract (Opus) - done before the split

- `site.config.ts`: `editor.editMode: { enabled: false }`. `worker/config.ts`: `EditorConfig.editMode`.
- `scripts/config-rules.mjs`: `editModeProblems` (on needs `editor.enabled`).
- `src/edit-mode/build.ts` (`EDIT_MARKERS`), `markers.ts` (`field`, `pageMark`, `blockMark`), `fields.ts`
  (`editableFields`, `valueAt`) with `fields.test.ts`; `src/edit-mode/*.test.ts` added to `test:worker`.
- Commit after `npm run check:fast`.

## Task 2. Markers and loader (Sonnet, worktree A)

Files: `src/blocks/BlockRenderer.tsx`, every `src/blocks/library/*/*Block.tsx` (and the primitives they pass text
to: `src/components/hl/PageHero.tsx` `HeroContent`, `Button`, `Photo`, others as found), `src/app/(site)/page.tsx` and
`[...path]/page.tsx` (the page path), `src/app/(site)/blocks/page.tsx` (block index, no page path), `src/app/layout.tsx`,
`src/edit-mode/loader.ts`, `src/site-blocks/README.md`.

1. `BlockRenderer` takes `path?: string`; its root gets `pageMark(path)`. `BlockView` takes `fileIndex?: number`
   (the index in the page file, kept through the empty-list filter) and spreads `blockMark(fileIndex)` on its wrapper.
2. Every block marks every field `editableFields` lists for it: `field("/heading")` on the element holding exactly
   that text; list items with their index; button labels through `Button`'s new `mark` prop, which wraps the label in
   a `span` only when the mark is not empty; images through `Photo`'s `mark` prop on its box.
3. Primitives take optional mark props and add nothing when the mark is `{}`.
4. `src/edit-mode/loader.ts`: `EDIT_LOADER` (string, about 150 bytes): when `document.cookie` has `hl_edit=1`,
   append `<script src="/owner/edit/editor.js">`. `layout.tsx` adds `<script>{EDIT_LOADER}</script>` only when
   `EDIT_MARKERS`.
5. README for site blocks: a "Edit mode" section on `field()`.
6. Check: `npm run check:fast`; `npm run build`; grep `out/index.html` for `data-hl-page`, `data-hl-b`, `data-hl-f`.
   With `WORKERS_CI=1 WORKERS_CI_BRANCH=main` the build has none of them and no loader.

## Task 3. Worker (Sonnet, worktree B)

Files: `worker/editor/service.ts`, `types.ts`, new `worker/editor/edit-mode/` (`drafts.ts`, `routes.ts`,
`script.ts`), `owner-routes.ts`, `owner-page.ts`, tests.

1. Split `propose` into `build()` and `store()`; no behaviour change (existing tests stay green).
2. `Editor` gains `editState(owner, path)`, `editSave(owner, edit)`, `editDiscard(owner)`, `editReview(owner)`, and
   `editPublished(owner, proposalId, change)`; drafts in KV at `editdraft:<ownerKey>` (E5, E6). Each save re-lists
   the page's editable fields (`editableFields` with the registry) and refuses any other pointer or a value of the
   wrong shape; images: `{ src, alt, focus? }`, `src` the current one or `upload:<id>`.
3. Routes (spec table) in `handleOwner`, before the 404: JSON, `no-store`, `application/json` POST at most 16 KB,
   same Origin check, 404 while `config.editMode` is false. `GET /owner/edit` sets the cookie and 303s (`?to=` only a
   same-site path). Publish uses the fixed words in E7.
4. `script.ts`: the editor UI (E9 to E12), plain ES2020 in a `String.raw` string, no backticks or `${` inside. Boot
   values prepended as one JSON line.
5. `renderOwnerHome`: an "Edit this site" link to `/owner/edit` when Edit mode is on.
6. Tests: `worker/editor/edit-mode.test.ts` (unit) and `edit-mode-acceptance.test.ts` (through `handleOwner` with
   fake Access, GitHub, KV, uploads): headline + photo, reload, review, publish, live, undo; refusals listed in the
   spec. `npm run check:fast`.

## Task 4. Merge and browser proof (Opus + Sonnet)

1. Merge worktrees A and B into the branch; `npm run check`.
2. `tests/a11y/edit-mode.spec.ts` (Sonnet): Playwright over the built site with `/owner/**` routed to the real
   `handleOwner` and the fakes; home page headline flow and the photo flow on a page made of the showcase's hero,
   photo-with-text and closing blocks; axe at phone and desktop; keyboard only; every showcase marker maps to a
   listed field.
3. Proofs: `npm run report:changes -- --all` against `main` (pixel-identical); a production build's `out/*.html`
   byte-identical to `main`'s; local Lighthouse on the home page.

## Task 5. Docs (Haiku)

`docs/EDITING.md` ("Edit mode": what, setup, limits, known limits; the routes in "What is protected"),
`docs/EDITING-LANES.md` ("How a change works" gains the tap way), new `docs/CLOUD-RUNS.md` (from this run), AGENTS.md
lines (Architecture: `src/edit-mode/`; client components list unchanged), `docs/SECRETS.md` untouched (no secret).

## Task 6. Review, PR, CI, STATUS (Opus)

1. review-code, review-a11y, review-security on the whole branch; design critique from screenshots at 1440 and 390.
2. `npm run check`; push; open the PR with `gh api` (Needs your eyes: AGENTS.md, package.json, site.config.ts).
3. Watch required checks to green (rule 18). Queue auto-merge with the `ccr/auto_merge` call; if a hook blocks it,
   record "ready for auto-merge".
4. STATUS.md: current state, Needs Grant (turning Edit mode on for hustonlogic.com, listed not done), For the master,
   last run with the timing table.
