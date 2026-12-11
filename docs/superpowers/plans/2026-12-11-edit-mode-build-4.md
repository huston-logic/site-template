# Plan: Edit mode, build 4 (sections and new pages)

Spec: docs/superpowers/specs/2026-12-10-edit-mode-build-4-design.md. Process run, cloud session, two PRs.

## PR 1: two leftovers (branch `claude/jolly-brown-17bdiu`)

1. a. Item 40: `src/edit-mode/marker-flag.ts` (false) and `marker-flag-on.ts` (true), picked by `next.config.ts` from
   `editMarkersFor`; `markers.ts` and the layout read the flag. `finish-build.mjs` fails the build when a file under
   `out/_next/static` names a setting only `site.config.ts` holds (`CONFIG_ONLY_KEYS`), with tests. Done (273f133).
2. b. Item 34 (Sonnet, worktree `wip/edit-docs`): `docMark(key)` markers (`item:<kind>/<slug>`, `settings:business`),
   `src/edit-mode/doc-fields.ts`, draft targets for items and business, emptying an optional line (`set` null), the
   state's `docs`, the script's document slots, try-it's `docs.json`; tests; EDITING.md and the build 1 spec's E15.
3. Opus review of 2; merge into the branch; `npm run check`.
4. Proof: production build (`WORKERS_CI=1 WORKERS_CI_BRANCH=main`) HTML byte-identical to `main` after the usual
   normalising; `report:changes -- --all --base-out <main out>` and `compare:screens`: every screen identical.
5. a11y suite locally (Chrome), review agents (code, a11y, security), fix, `npm run check`, push, PR (body starts with
   "Needs your eyes"), queue auto-merge (`gh api ... /ccr/auto_merge`), watch the required checks to green.

## PR 2: build 4 (branch `claude/edit-mode-sections-<stamp>`, from PR 1's branch, `main` merged in once PR 1 lands)

6. Spike (done, about 20 minutes): option A holds; the spec records what was learned.
7. Pieces (Sonnet, worktree `wip/pieces`, from PR 1's branch):
   - `notInPicker?: string` on `BlockDefinition` (registry check: a non-empty reason); set on contact-form, form,
     catalog, quote-builder, gift-card, booking; `npm run blocks:catalog`.
   - `src/edit-mode/sections.ts` (import-free): `pickable(def, liveKinds)`, `mustKeep(page, blockType, index, paths)`,
     `pathFromName(name)`, `moveLimits`. Tests.
   - `src/app/hl-sections/page.tsx`: every pickable section and variant in a `<template>`, live items and real business.
   - `finish-build.mjs`: cut the pieces into `out/_sections/pieces.json` (owner) and `out/_try-it/sections.json` (try-it,
     no site data), remove `out/hl-sections*` always. Tests with a fake out dir.
   - `scripts/config-rules.mjs`: `/_sections/*` in `run_worker_first` with the editor on; the Worker answers it 404;
     `GET /owner/edit/sections` serves the file through `ASSETS`. Tests.
8. Worker (Sonnet, worktree `wip/layout`, after 3): the draft's `layouts`, `base` and `pages` (spec S3, S4), the
   operations order (S5), `mustKeep` and the move limits, counting (S7), routes `layout` and `page` (S8), the state's
   `layout` and `newPage`, the ask box's three tools (S10) and their fake-AI tests, acceptance tests through
   `handleOwner` (spec "Tests").
9. Browser (Sonnet, worktree `wip/sections-ui`, after 3, against the API in the brief): the plus control, the picker with
   pictures, the section bar, take back, the new page dialog and the in-place new page, announcements; the try-it layer's
   local layout and new page (S11); `tests/a11y/edit-mode-sections.spec.ts` and `try-it-sections.spec.ts` at 390 wide.
10. Merge 7 to 9 into the PR 2 branch; `npm run check`; the a11y suite; one Opus review (code, a11y, security agents)
    and a design critique from screenshots at 1440 and 390; fix.
11. Proof: Edit mode off: production HTML byte-identical and every screen identical to `main`. Edit mode on: the
    page weight added for visitors (expected: none) measured and written in the PR.
12. Docs: docs/EDITING.md ("Sections and new pages" under Edit mode), docs/EDITING-LANES.md (self-serve in owner words),
    src/site-blocks/README.md (what a site section needs for the picker), STATUS.md at the end with the timing table.
13. PR, queue auto-merge, watch the required checks to green; final summary.

## Stop list

Secrets, accounts, DNS, real email, money, thresholds, owner-only paths (`.claude/**`, `.github/workflows/**`): queue in
STATUS.md and write `<file>.proposed` to the scratchpad. No new dependency is planned.
