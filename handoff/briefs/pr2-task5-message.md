Tasks 3 and 4 are accepted (see my notes at the end). Now two things, in this order: "Task 4b", a small piece of scaffolding the next six pull requests all plug into, then Task 5 of the plan (the sweep, the ceilings, the docs). One report: /tmp/claude-0/s/141306131677/scratchpad/reports/pr2-task-5-report.md.

## First: bring the branch up to date

- `git fetch origin main`, then `git merge --no-edit FETCH_HEAD` (main is 46a2bcf: it changed the POST guard in `worker/editor/owner-routes.ts`, `routeOwner` in `tests/a11y/edit-sheet-support.ts`, `tests/a11y/owner-page.spec.ts` and one sentence of `docs/EDITING.md`). In `routeOwner` keep main's new handling of `origin` and `sec-fetch-site` together with your changes.
- Then `git cherry-pick 3ad7bcf` (a two-line change to the test server in `tests/a11y/owner-page.spec.ts` that missed that merge by seconds; it answers the code scanner's note). If it does not apply cleanly, make the same change by hand: in `serveOwner`'s catch, log the error with `console.error("serveOwner:", error)` and answer the fixed sentence "The test server failed. The cause is in the test log." instead of the error's text.

## Task 4b: the layer markers and the shared rules

Six pull requests after yours each add an editor layer and bring import-free rules into the browser. Give them one place each, so they do not all edit the same lines of `script.ts`.

1. **Markers.** In `RAW_SCRIPT`, right where `/*HL_ASK*/` is spliced, add one marker per layer, in this order: `/*HL_SHARED*/` (first, before `/*HL_FREE*/`), then after `/*HL_ASK*/`: `/*HL_QUICK*/`, `/*HL_HOURS*/`, `/*HL_LISTS*/`, `/*HL_PHOTOS*/`, `/*HL_POST*/`, `/*HL_NUDGES*/`, `/*HL_LOOKS*/`. Create `worker/editor/edit-mode/layers/` with one file per layer (`quick.ts`, `hours.ts`, `lists.ts`, `photos.ts`, `post.ts`, `nudges.ts`, `looks.ts`), each exporting one string constant that is empty for now, and `layers/index.ts` that exports the ordered list of `[marker, code]`. The place that builds `EDIT_SCRIPT` splices them all from that list. The demo gets twins under `worker/editor/edit-mode/try-it/layers/` (same names, empty), spliced after the owner's layer of the same name in the demo's bundle so the demo's version of a function wins. Tests: every marker is in `RAW_SCRIPT` exactly once; no marker text is left in `EDIT_SCRIPT` or in the demo's `editor.js`; with every layer empty the two scripts are what they were before this change.
2. **Shared rules, one mechanism.** Rules that need no browser live in import-free modules under `src/` and must reach the owner's editor and the demo without being copied by hand and without `Function.prototype.toString` (the Worker bundle is minified, so an embedded function can lose its helpers). Build it the way the repo already handles generated code:
   - `scripts/shared-rules.mjs`: a list `SHARED_RULES` of `{ global, entry, exports }` (for example `{ global: "HLWords", entry: "src/edit-mode/owner-words.ts", exports: ["whyShort", ...] }`) and a function that flattens each entry and the import-free modules it imports into plain JavaScript (type-stripped, no `import` or `export` left) wrapped as `var <global> = (function () { ...; return { <exports> }; })();`. Reuse the flattener `scripts/brand-judge.mjs` already has for `window.HLJudge`; do not write a second one.
   - `npm run sync:config` writes `worker/editor/edit-mode/shared.generated.ts` (`export const SHARED_SCRIPT = "..."`, a header saying it is generated and from what), committed; `npm run check:config` fails when it is out of date, like the other generated files. `SHARED_SCRIPT` is spliced at `/*HL_SHARED*/`, so the globals are plain variables inside the editor's own closure, in the owner's editor and (because the demo's script is built from the same text) in the demo. Nothing reaches a visitor's page.
   - Give it its first real use: whatever your Task 3 needed from `src/edit-mode/owner-words.ts` in the browser (the "why is this short" line by kind, the plural helpers) comes through `HLWords` instead of a hand-written copy or extra state. If Task 3 already sends those sentences from the Worker in the state answer and the demo's files, keep that and still register `owner-words.ts` with one export the script uses, so the mechanism is exercised by a test in both worlds.
   - Tests in `scripts/` beside the flattener: the generated text runs in a bare `vm` context with no imports and gives the same answers as the module; a module that imports something that is not import-free is refused with a plain message; `sync:config --check` catches a stale file.
   - Docs: a short part in `docs/EDITING.md` under Edit mode, "Layers and shared rules" (where a layer goes, how a rule module is registered, the two commands), and the same in two sentences in AGENTS.md's Edit mode paragraph. Put AGENTS.md on your "Needs your eyes" list.

## Then Task 5 of the plan

As written in the plan (the words sweep, the job scripts and ceilings, `report:taps`, the docs), with these changes:
- Do NOT run the first-time-owner sessions and do NOT open the pull request: I do both. Stop after `npm run check`, the whole browser suite, the production comparison and your own look at fresh screenshots of every screen at 390 by 844 and of the side panel at 1280 by 800 (prefix `t5-`).
- The sweep also fails on a block title shown to an owner ("Hero", "Highlights") and on a wrapped button label at 390 wide.
- In the design spec's section 11 table add a column with the new numbers beside "Today".
- Leave `out-handoff/` and `out-showcase/` alone (they are git-ignored).

Rules as before: `npm run check:fast` before each commit; one heavy thing at a time; port 4828; never a `:visible` suffix or a Tailwind class name in tests or docs; end commit messages with the attribution lines your own session's instructions give. Usage is limited: as few turns as the work allows.

Reply as before: status, commits, a one-line test summary, concerns, the report path.

## My notes on Tasks 3 and 4

(to be filled in from the report and the screenshots)
