# Edit mode, build 3 (try-it mode): plan

Spec: `docs/superpowers/specs/2026-12-10-edit-mode-build-3-design.md`. Process run in a cloud session, one branch
(`claude/bold-feynman-tafkab`), one PR. Opus: spec, plan, contract, review. Sonnet: two implementers in worktrees.
Haiku: owner docs. `npm run check:fast` before each commit, `npm run check` once before the PR.

## Task 0 (Opus): contract and settings

- Spec and this plan.
- `worker/editor/edit-mode/try-it/contract.ts`: paths, the flag and parameter names, the settings type and defaults,
  the page file shape, the ask route's bodies and answers, the caps. Both implementers build against it.
- `site.config.ts`: `editor.editMode.tryIt` (T1), all off.
- The flaky PayPal test: rename the test buyer so no random hex id can contain the name.
- Commit on the session branch before the implementers start.

## Task A (Sonnet, worktree A): the browser side

Files it owns: `src/edit-mode/build.ts`, `src/edit-mode/loader.ts`, `src/app/layout.tsx`, `scripts/finish-build.mjs` and
its test, `src/edit-mode/try-it-pages.ts` (new) and its test, `worker/editor/edit-mode/try-it/script.ts` (new),
`worker/editor/edit-mode/try-it/editor-js.ts` (new), `src/blocks/validate.ts` (the `?try-it` link) and its tests,
`src/components/tracking/TrackingTags.tsx`, `tests/a11y/try-it.spec.ts` (new), `worker/editor/try-it.test.ts` (new).

1. `tryItFor(config, env)` and `TRY_IT` in `build.ts` (T2); `editMarkersFor` gains "or `tryIt.enabled`" in production.
   Unit tests for the three build kinds.
2. `TRY_IT_LOADER` in `loader.ts` (T3), used by `layout.tsx` only when `TRY_IT`; `EDIT_LOADER` unchanged. Plain ES5,
   `try` around `sessionStorage`. Same-site `?try-it` link clicks: capture on `document`, full navigation.
3. `tryItPages(pageFiles, registry)`: the page JSON files (T4), the same block and field shape as build 1's state answer.
4. `finish-build.mjs`: in a try-it build, write `out/_try-it/editor.js` and `out/_try-it/pages/*.json`; none otherwise.
   Tests: written in a try-it build, absent in a production build with it off.
5. `try-it/script.ts` (T5, T6): the layer spliced at `ASK_MARKER`; local `api`, `upload`, `previewUrl`, `exitEdit`,
   `askDiscard` (Reset), `update` and `buildUi` wraps; with the ask box, the ask transport with Turnstile (T9) and the
   "used up" button. `editor-js.ts`: `tryItEditorJs({ colors, photoBytes, ai, turnstileSiteKey })`.
6. `TrackingTags`: no tag while the flag is set (T8).
7. `validate.ts`: `<page path>?try-it` is an allowed link; tests.
8. `worker/editor/try-it.test.ts`: the served script equals `EDIT_SCRIPT` with the marker replaced; it contains no
   `/owner/` and no write route; the owner's `editor.js` is unchanged; the local save rules (run the layer's pure parts).
9. `tests/a11y/try-it.spec.ts` (T12), both projects; the ask box case with a stubbed Turnstile and `/api/try-it/ask`
   answered by the Worker code over fakes (Task B's rig), or by a fixed reply until B lands.

## Task B (Sonnet, worktree B): the Worker side

Files it owns: `worker/config.ts`, `worker/env.ts`, `scripts/config-rules.mjs` and its tests, `wrangler.jsonc` (only
if `sync:config` changes it; it should not), `worker/try-it/*` (new: `ask.ts`, `meter-core.ts`, `meter-object.ts`,
`rig.ts`), `worker/contact.ts` (one dispatch line), `worker/index.ts` (export the class), new tests in `worker/`.

1. Settings (T1): `WorkerConfig.tryIt` resolved from `editor.editMode.tryIt`; `check:config` rules and tests;
   `wranglerText`: with `tryIt.enabled && tryIt.ai.enabled`, the secret `TRY_IT_ANTHROPIC_API_KEY`, the binding
   `TRY_IT_METER` (class `TryItMeter`) and the migrations `booking-lock-v1`, `try-it-meter-v1` (T10); booking alone
   unchanged.
2. `meter-core.ts` (T10): pure, a fake storage and clock; per-minute, per-visitor, site caps in one step; day roll
   drops salt and counts; refund to the day it was taken from; `peek`. Unit tests.
3. `meter-object.ts`: `TryItMeter extends DurableObject`, storage through `ctx.storage`, RPC `take`, `give`, `peek`.
4. `ask.ts` (T9): `handleTryItAsk(request, env, deps)`; the check order; page JSON through `ASSETS`; build 2's
   `buildPrompt` and `callAsk`; change checks; answers in the contract. Logs: fixed names and numbers only.
5. `contact.ts`: `/api/try-it/ask` dispatch; production only; 404 while off, without the key or the binding.
6. `worker/try-it-ask.test.ts`: every case in T12 for the route, attacks in page text and in a fake reply.
7. `worker/editor/try-it-writes.test.ts`: try-it-shaped requests to every owner write route and `/owner/uploads` are
   refused, editor on and off.
8. `worker/try-it/rig.ts`: a handler over fakes (ASSETS from `out/_try-it/pages`, Turnstile, meter, scripted AI) for
   Task A's browser test.

## Task C (Opus): merge, prove, review

1. Merge A and B into the session branch; `npm run check`.
2. Proof: a worktree of `origin/main`, production builds of both (`WORKERS_CI=1 WORKERS_CI_BRANCH=main`), every HTML
   byte-identical after build ids are normalised; `report:changes -- --all` against main's `out/`, `compare:screens`.
3. The a11y suite through a throwaway config (docs/CLOUD-RUNS.md).
4. review-code, review-a11y, review-security on the whole branch; design critique from 390 and 1440 screenshots.

## Task D (Haiku): docs

- `docs/EDITING.md`: "Try-it mode" under "Edit mode" (what it is, what it never does, setup for a sample site and for
  previews, the demo ask box and its caps); `docs/SECRETS.md`: `TRY_IT_ANTHROPIC_API_KEY`; AGENTS.md: one sentence in
  the Edit mode paragraph; README only if it lists secrets.

## Task E (Opus): PR

- PR body starts with "Needs your eyes"; queue auto-merge (docs/CLOUD-RUNS.md); watch every required check to green
  (rule 18); STATUS.md with "For the master" lines and the timing table.
