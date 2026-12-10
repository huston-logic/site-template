# Edit mode, build 2 (the ask box): plan

Spec: `docs/superpowers/specs/2026-12-10-edit-mode-build-2-design.md`. Process run in a cloud session, one branch
(`claude/festive-rubin-27jqiu`), one PR. Opus: spec, plan, contract, review. Sonnet: two implementers in worktrees.
Haiku: owner docs. `npm run check:fast` before each commit, `npm run check` once before the PR.

## Task 0 (Opus): contract

- Spec and this plan.
- `worker/editor/edit-mode/ask/contract.ts`: the route bodies and answers, `AskCredits`, `AskOutcome`, the tool names,
  the caps (A10) and the price table (A11). Both implementers build against it and do not change it without saying so.
- Commit on the session branch before the implementers start.

## Task A (Sonnet, worktree A): the Worker

Files it owns: `site.config.ts` (`editor.editMode.ai`), `worker/config.ts`, `worker/env.ts`, `scripts/config-rules.mjs`
and its tests, `wrangler.jsonc` (only if `sync:config` changes it; it should not, AI is off), `worker/editor/edit-mode/ask/*`
(not `ask-script.ts`), `worker/editor/edit-mode/drafts.ts`, `worker/editor/edit-mode/routes.ts`,
`worker/editor/owner-routes.ts`, `worker/editor/owner-page.ts`, `worker/editor/factory.ts`, `worker/index.ts`,
`worker/editor/edit-mode-rig.ts`, new tests in `worker/editor/`, `package.json` (`test:asks` only).

1. Settings (A1): type, defaults, `check:config` rules and tests, the secret name in `wranglerText` while AI is on.
2. `ask/meter.ts` (A9, A11): month and day keys in the site's time zone, the per-minute key, check-then-take, refund,
   usage add, `renews` wording, the cost estimate. Unit tests with a fake KV and a fixed clock.
3. `ask/provider.ts` (A3): the request body and headers, the 30 s timeout, parsing a reply into
   `{ kind: "tool", name, input } | { kind: "unusable" }` plus usage; a non-200 or a thrown fetch is "no answer".
   Unit tests on the body (model, `tool_choice`, `effort`, no sampling fields, `strict` tools, the field `enum`).
4. `ask/prompt.ts` (A4, A5): the system text, the voice guide, the user message with `<page_data>` and the `<`
   escape, the field list in scope with ids. Unit tests: page text only in the user message, `<` escaped, no file names.
5. `drafts.ts`: `editApplyAsk(owner, page, items)` (one build for all items, `lastAsk`) and `editDropAsk(owner)`;
   tap edit, revert, discard and publish keep `lastAsk` honest; `editState` adds `draft.lastAsk`.
6. `ask/service.ts`: `createAsk(deps)` with `ask`, `drop`, `send`, `status`, `usage`; the outcomes in the contract.
7. Routes: `/owner/edit/ask`, `/ask/drop`, `/ask/send`; `ask` in the state answer and the boot line only while `askOn`;
   `editor.js` splices `ASK_SCRIPT` at the marker only while `askOn` (an empty stub file `ask-script.ts` exports
   `ASK_SCRIPT = ""` until Task B lands; Task B owns its contents).
8. `/owner` shows the month's usage while `askOn`.
9. The rig: `makeOwnerRig(pages, { ai })` with a scripted fake Anthropic `fetch` (keywords in the ask pick the reply) and
   small credits, for the browser test.
10. `worker/editor/ask-acceptance.test.ts`: every proof case in A15 through `handleOwner`.
11. `npm run test:asks`: `worker/editor/edit-mode/ask/sample-asks.ts` (30 asks with expected outcomes, over the template's
    own pages and the fake GitHub, real provider) and a test of its pure parts; prints "No ANTHROPIC_API_KEY set" and
    exits 0 without a key.

## Task B (Sonnet, worktree B): the ask box in the browser

Files it owns: `worker/editor/edit-mode/ask-script.ts`, `worker/editor/edit-mode/script.ts` (only the marker and the few
hooks the ask box needs: aiming on a block tap, a repaint after the draft changes, the bar's live region), and
`tests/a11y/edit-mode-ask.spec.ts`.

1. The marker `/*HL_ASK*/` inside build 1's IIFE, after the bar is built; with it replaced by `""` the script is
   byte-identical to build 1's apart from the marker comment, which the route removes.
2. The ask box (A12): button and credits line in `ui.slot`, the dialog, the four outcomes, unusable and refused, Drop
   last ask, aiming and the outline, the counter. Text only through `textContent`.
3. `tests/a11y/edit-mode-ask.spec.ts` on the rig (Task A, step 9): axe on the closed bar, the open dialog, each outcome,
   at 390 and 1280; keyboard only; Drop last ask puts the words back.

## Task C (Opus): merge and prove

1. Merge A then B into the session branch; `npm run check`.
2. The a11y suite through the throwaway Chrome config (docs/CLOUD-RUNS.md); fix at the cause.
3. "Nothing new for visitors": production and preview builds' HTML byte-identical to `main` (after build ids), and
   `npm run report:changes -- --all` against `main`'s `out/`.
4. One review pass: review-code, review-a11y, review-security on the whole branch; design critique of the ask box from
   screenshots at 1440 and 390. Fix what they find.

## Task D (Haiku): docs

`docs/EDITING.md` ("The ask box" under "Edit mode"), `docs/EDITING-LANES.md` (by asking), `docs/SECRETS.md`
(`ANTHROPIC_API_KEY`, the spending limit), AGENTS.md (one sentence in the Edit mode paragraph, the secret in the Worker
secrets list). Opus checks them against the code.

## Task E (Opus): PR and status

`npm run check`, push, PR via `gh api` ("Needs your eyes": AGENTS.md, package.json, site.config.ts), queue auto-merge,
watch every required check to green (rule 18), then `docs/STATUS.md` with the timing table on the same branch.
