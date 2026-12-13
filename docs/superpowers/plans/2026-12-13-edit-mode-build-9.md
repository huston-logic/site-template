# Plan: Edit mode, build 9

Spec: `docs/superpowers/specs/2026-12-13-edit-mode-build-9-design.md`. Autonomous process run, 2026-12-13. Opus plans,
merges and reviews; Sonnet implements; Haiku writes docs. One session branch (`claude/amazing-archimedes-ggrfez`), one PR at
a time: each PR merges (auto-merge) before the branch restarts from `main` for the next.

## PR 1: fixes from the phone (F1 to F6)

Two implementers in parallel worktrees, merged into the session branch, then one review.

1. Implementer A (F1, F2):
   - `worker/editor/edit-mode/drafts.ts`: `history` on the draft (undo, redo, steps with label, page, at, snapshot);
     one `pushStep` used by every draft-changing function; `undoStep` and `redoStep`; caps 40; cleared on publish and
     Discard; the "can't be undone now" refusal.
   - `worker/editor/edit-mode/routes.ts`: `POST /owner/edit/history`; state answer `history`.
   - `worker/editor/edit-mode/script.ts`: Undo and Redo on the bar with labels; the count as a button opening the change
     list (shared builder with Review), rows link to their page and outline the thing, per-row Take back.
   - `worker/editor/edit-mode/try-it/script.ts`: the same history and list in the tab.
   - Tests: worker tests for history (every draft-changing route pushes one step, ask group = one step, caps, refusal,
     publish clears); a11y specs at 390 wide for owner and demo (`tests/a11y/edit-mode-history.spec.ts`).
2. Implementer B (F3 to F6):
   - Rename Page tile to Switch page (script.ts, try-it, specs that name it, docs).
   - Style and Looks audit; the peek after a pick; Your style now block (owner and demo).
   - Files screen: thumbnail, name, description, where used; the top line (owner) and the demo line.
   - F6: the shared scroll-to-top helper in `tests/a11y/` waits for the top with instant scroll.
   - Tests: a11y specs at 390 wide, owner and demo.
3. Merge both, `npm run check`, a11y suite locally (Chrome config, CLOUD-RUNS.md), production `out/` byte-identical to
   `main`, `report:changes -- --all` identical, editor file weights.
4. Reviews: review-code, review-a11y, review-security on the branch; design critique from 390-wide screenshots.
5. Docs: EDITING.md (Undo and Redo, the three ways back, Changes, Switch page, Your style now, Files), EDITING-LANES.md,
   STATUS.md. PR, auto-merge, watch checks to green.

## PR 2: asks in three sizes (A1 to A10)

1. Contract first (`ask/contract.ts`): `size_up` tool, `ASK_COSTS`, `planModel`, `make_plan` steps, caps
   (`maxPlanSteps` 40, `maxPlanOutputTokens` 8000, `maxOutlineChars`, `maxPlanPhotos` 6, photo size 768), outcomes.
2. Worker: triage in `ask/service.ts` (small path unchanged), say-back hold, `POST /owner/edit/ask/build`, plan provider
   call, step checker reusing the draft functions, one history step and one ask record, credit take and give back,
   outcome counts, `ask/key.ts`, write-up on `request.ts`, photos through the Images binding (mocked in tests).
3. Browser: ask-script.ts say-back (Build, Change my ask, Cancel), partial message, write-up send.
4. Demo: three samples (prepared answers in the build), greyed typing line.
5. Tests: mock provider for every path (small, medium build, medium partial, plan failure gives credits back, big,
   huston, photos capped, write-up cap), a11y specs at 390 wide owner and demo.
6. Docs: EDITING.md "The ask box" (three sizes, say-back, plan, photos, credits, worst case, outcomes, samples),
   EDITING-LANES.md, STATUS.md. Review, PR, auto-merge.

## PR 3: more by tapping (T1, T2)

Collection items add and take out (`add_item`, `set_item_status`), section design screen, video and episode link screen,
new page's lists. Tests owner and demo; docs; queue what has no operation.

## PR 4: easy sign-in and the recorder (S1 to S3)

`editor.signInLink` and its config check; footer link only with the editor on in production; `/owner` Edit this site and
home-screen tip; run-out sign-in message; `scripts/showcase-record.mjs` (`npm run showcase:record`) using Playwright video
and ffmpeg, stills and captions JSON; its test on a fake page.

## PR 5: two decisions (docs only)

Research from current Cloudflare docs (rule 19); write both into EDITING.md and STATUS.md Needs Grant. Nothing built.

## Then

STATUS.md for-the-master lines and the timing table after each PR. Stage 6 (big asks) only if PRs 1 to 5 merged green.
