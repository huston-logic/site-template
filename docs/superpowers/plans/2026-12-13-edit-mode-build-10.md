# Plan: Edit mode, build 10

Spec: `docs/superpowers/specs/2026-12-13-edit-mode-build-10-design.md`. Autonomous process run, 2026-12-13. Opus plans,
merges and reviews; Sonnet implements in worktrees under the scratchpad (local branches, never pushed); Haiku writes docs.
One session branch (`claude/admiring-hawking-icu4ba`) carries one PR at a time: each PR is opened, auto-merge queued, and
the next PR's commits are merged in only after the last one merged.

## Wave 1 (three implementers at once)

1. PR A, tap what I meant and Format (T1 to T6):
   - `worker/editor/edit-mode/script.ts`: `ctxFor` candidate list and the innermost-own-words rule; "Something else
     here?" row on the first screen; Button screen style choice; typing card `contenteditable` with Format row and one
     serializer; desktop toolbar Bold the same.
   - `worker/editor/edit-mode/try-it/script.ts`: the same in the demo.
   - `src/blocks/schema.ts` (`ACTION_STYLES`, optional `style` on action content, validator), `actionLook` helper and the
     blocks that render actions; `src/edit-mode/fields.ts` (`FORMAT_ALLOWED`).
   - `scripts/marks-report.mjs` (`npm run report:marks`) with tests; docs/BLOCKS.md generator text and
     `src/site-blocks/README.md` rule.
   - Specs at 390 wide, owner and demo, for T2 to T6.
2. PR G, ready for any client site (R1 to R3):
   - `/blocks/dark` showcase route and fixture palette; any block colors not on checked pairs moved onto them.
   - `fixedMenu` in `site.config.ts`, `scripts/config-rules.mjs`, the editor refusal; test-support reads site settings;
     menu and brand tests and a11y specs choose refusal or success by setting; specs read the site's own words.
   - The unmarked-site-blocks part of `report:marks` (shared with PR A: PR G adds the site-block section after A merges).
   - Read the client failure logs in the scratchpad (`sie-a11y.log`, `jcs-a11y.log`) and fix every template-side cause.
3. PR B, lists and hiding (L1 to L4):
   - Schema and validator: optional `hidden` on block instances and list objects.
   - `src/blocks/BlockRenderer.tsx`: skip hidden sections, filter hidden items, `data-hl-hid` in marker builds.
   - `worker/editor/edit-mode/lists.ts`, `drafts.ts`: `move-item`; hide and show through `set`; history step and change rows.
   - `script.ts` and try-it: Move up and down, Hide and Show again, thin bars, index remap from `data-hl-hid`.
   - `scripts/lists-report.mjs` (`npm run report:lists`) with tests; fix every template block it lists, migrating page files.
   - Worker tests and specs at 390 wide, owner and demo.

Each implementer: `npm ci` in its worktree, `npm run check:fast` before each commit, specs run through the throwaway Chrome
config (docs/CLOUD-RUNS.md), never touch owner-only paths, never push.

## Merge and publish (Opus)

For each PR in order A, G, B (whichever is ready first after A): merge its branch into the session branch, `npm run check`,
the a11y suite locally, production `out/` byte-identical to `main` (docs/CLOUD-RUNS.md), editor weights, review-code,
review-a11y, review-security, design critique from 390-wide screenshots, docs (EDITING.md, BLOCKS.md, EDITING-LANES.md,
STATUS.md). Open the PR with `gh api`, queue auto-merge, watch the required checks to green (rule 18).

## Wave 2 (after PR A merged)

4. PR C (E1, E2, C1, B1): `POST /owner/edit/same`, the Just this one / Everywhere step, group save as one history step;
   `reach` on the first call and the say-back switch; the credits rule in `ask/service.ts` with tests; the note step before
   sending; worst-case dollars in EDITING.md.
5. PR D (V1 to V3, A1): `events` kind, `event-list` block, item form, tool-schema enums, try-it kinds; the fourth sample;
   `huston_part` and `add_doc` plan step; the show-what-changed tour in the owner and demo scripts.
6. PR E (add-on C): the side panel at 1024 and wider, hover outline, specs at 1280.
7. PR F (1.7, add-on D): the recorder's two films, pace, ring, outline, WebVTT, size budget, tests on a fake page.

## Then

STATUS.md: Current state, Needs Grant (copy to approve, decisions), For the master lines, last run with the timing table.
Then stage 2 to 4 ports (their own repos' STATUS.md).
