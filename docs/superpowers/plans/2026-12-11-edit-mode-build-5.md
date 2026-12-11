# Edit mode, build 5: the tap sheet and phone polish (plan)

Spec: docs/superpowers/specs/2026-12-11-edit-mode-build-5-design.md. Process run, one branch (`claude/epic-euler-m4yipz`),
one PR. Opus plans, integrates and reviews; Sonnet implements in worktrees; Haiku writes docs. `npm run check:fast` per
commit, `npm run check` before the PR.

## Facts found while planning

- The editor's browser code is three strings: `worker/editor/edit-mode/script.ts` (build 1 and 4, 72 KB),
  `ask-script.ts` (build 2, spliced at `/*HL_ASK*/` only while the ask box is on) and `try-it/script.ts` (build 3 and 4's
  demo layer, spliced after it). Tests pin the splice: with the ask box off, `editor.js` is the boot line plus
  `EDIT_SCRIPT` without the marker; the try-it file is `EDIT_SCRIPT` with the marker replaced.
- STATUS 42's cause: try-it's state lists only the page file's blocks, so a new section's `@id` fields have no field
  entry and `collect()` skips them; `tryField` only matches `/blocks/<digits>/`.
- WebKit cannot be downloaded in the cloud session (the proxy refuses Playwright's browser host), and CI's `a11y` job
  installs Chromium only (`.github/workflows/ci.yml`, owner-only). WebKit is proved where it is installed.

## Tasks

### A. The sheet (Sonnet, worktree A): `script.ts`, `ask-script.ts`, `try-it/script.ts`
1. Palette and look (P8); sheet `dialog` with handle, Close, Escape, Back, swipe, backdrop re-target, highlight (P1).
2. Tap routing: one capture listener names the target (field, photo, fixed image, fixed words, link, section, header or
   footer) and opens the sheet (P2, P3); Enter on fields, image fields and the quiet section marks (P4).
3. Remove build 4's bars and add buttons and build 1's photo buttons; overlay tags and the removed-section strip (P4).
4. Words: touch top card with `visualViewport` (P5); in-place typing kept for a fine pointer.
5. Photo rows as sheet views (swap, crop, description) over build 1's upload and draft calls.
6. Section and page rows: move, remove, add below (picker as a sheet view), add at end, new page form as a sheet view,
   your new pages.
7. Ask box moves into the sheet: suggestions chips and options (P6, route contract below), Something else, Change this
   section, Change this page; bar keeps Drop last ask.
8. Motion and feedback (P7), first hint (P9), reduced motion.
9. Try-it layer: new sections' fields from `sections.json` (P10), suggestions through `/api/try-it/ask`, demo words.
   Keep: no `/owner/` in the try-it file, no backticks or dollar-brace, `textContent` only, the splice shape.

### B. Suggestions in the Worker (Sonnet, worktree B)
1. `POST /owner/edit/ask/suggest` (P6) beside `/owner/edit/ask`: same guards, field resolution from the state's field
   list (existing and new sections), meter, refund, provider; new tools `offer_options` and `cannot_do_here`.
2. `/api/try-it/ask` accepts `suggest: { pointer, style }` (fields in the page file), same checks and meter.
3. Fake AI in `edit-mode-rig.ts` answers suggestions (two options; "typos" one), and the try-it fake likewise.
4. Tests: options, limits filter, credits taken once, refund on provider error, cannot, unusable, outside-text attack,
   off means 404, a new section's field, nothing saved.

### C. Build side and the image report (Sonnet, worktree C)
1. `writeSectionPieces`: try-it pieces gain `fields` (P10), with a test in `finish-build.test.ts`.
2. `scripts/fixed-images.mjs` + `npm run report:fixed-images` (P11) + `fixed-images.test.mjs`.
3. `src/site-blocks/README.md` paragraph; `scripts/blocks-catalog.mjs` intro line so `docs/BLOCKS.md` says it;
   `npm run blocks:catalog`.

### D. Browser proof (Sonnet, after A and B merge)
1. Update `tests/a11y/edit-mode*.spec.ts`, `edit-docs.spec.ts`, `try-it*.spec.ts` where the old controls were removed on
   purpose; nothing else weakened.
2. `edit-mode-sheet.spec.ts` and `try-it-sheet.spec.ts` at 390 wide: the proof list from the brief, axe on each sheet
   state, screenshots (light and dark page) to `test-results/sheet/`.
3. `playwright.sheet.config.ts` + `npm run test:sheet`: those specs in Chromium and WebKit (WebKit only if installed).

### E. Integration, proof and docs (Opus; Haiku for docs)
1. Merge A, B, C, D; `npm run check`; the a11y suite through the cloud config (docs/CLOUD-RUNS.md).
2. Edit mode off: production HTML byte-identical to `main` and `report:changes -- --all` identical; editor file weights.
3. Docs (Haiku): EDITING.md "How the owner uses it", sections, ask box, try-it, "Check it on a real phone"; EDITING-LANES
   "How a change works"; AGENTS.md edit mode line; STATUS.md.
4. Review: review-code, review-a11y, review-security, design critique from the screenshots; fix.
5. PR via `gh api`, auto-merge queued, watch required checks to green (rule 18).

## Contracts the tasks share

- Suggest route: `POST /owner/edit/ask/suggest` `{ page: <the page path>, pointer: "/blocks/<n|@id>/content<f>",
  style: "shorter" | "friendlier" | "punchier" | "typos" }` -> `{ ok: true, outcome: "options", options: string[],
  credits }` or `{ ok, outcome: "cannot", reason, credits }` / `unusable` / `refused` (`problems`) / `no-credits` /
  `too-fast` / `unavailable`, with `message` always set. 404 unless the ask box is on.
- Try-it: `POST /api/try-it/ask` `{ page, suggest: { pointer, style }, edits, token }` -> `{ ok, outcome: "options",
  options, status }` (or the demo's other outcomes).
- `out/_try-it/sections.json`: each section gains `fields: [{ ...EditableField, value }]` (`editableFields(def.fields,
  def.example)`).

## Risks

- `showModal()` makes the page inert: live painting still works (DOM writes are allowed), and the backdrop tap re-targets
  through `document.elementFromPoint` after the sheet closes.
- iOS keyboards: proven only by the hand checks (spec P12).
