# Plan: build 13, pull request 1: an owner's change never fails a check

Design: `docs/superpowers/specs/2026-12-27-edit-mode-build-13-design.md`, sections 2 and 4 (it wins over this file).
Reading reports for this plan are in the run's scratchpad (`recon/sweep-template.md`, `recon/ux-words.md` "Part A",
`recon/ops-map.md` sections 1 and 2). Three builders, each in its own worktree of the session branch; the main session
merges, reviews and opens the pull request. Then the same change is ported to the three sites at once.

Rules for every builder: a failing test first; `npm run check:fast` before every commit; small commits; no new
dependency; no owner-only path (a workflow change is a `.proposed` file under `docs/proposals/build-13/`); no
threshold, required check or axe rule is loosened; never write a style class name in a doc, a comment or a test.

## Builder A1: the sweep and the rule

Owns: every `*.test.ts`, `*.test.mjs` and spec it fixes, `worker/editor/test-support.ts`, a new
`src/content/no-content-pins.test.ts`, `docs/CHANGE-SCOPE.md` (one paragraph).

1. Reproduce F1 as a test of the test: copy `origin/change/owner-pvhdck9k`'s `notice.json` and `business.json` (their
   text is in the prompt) over the template's and see `notice.test.ts` fail. Fix it as spec 4.1 says.
2. Fix every kind (a) finding of `recon/sweep-template.md`, sections 1A and 1B, in the order given: a fixture, or a
   consistency check in place of a value. A browser spec that needs a state the owner can change (no announcement, a
   visible first section) is not rewritten here: Builder A3's snapshot covers it; list those you leave, with why.
3. The rule's test (`src/content/no-content-pins.test.ts`, runs in `test:worker`): walk every test file under
   `worker/`, `src/`, `scripts/` and `tests/`; fail on an import or a read (`readFileSync`, `repoFile`, a JSON
   import) of an owner-writable path unless the file is in `ALLOWED`, a short list in the test, each entry
   `{ file, why }`. The owner-writable paths come from one exported list (`OWNER_WRITABLE` in
   `scripts/change-scope-rules.mjs` if its tier 1 list fits, else a new import-free module the editor's write list
   also reads). The failure says which file, which path, and "use a fixture".
4. Run the fixed unit tests against the owner's two files again, and against a made-up busy state (an announcement
   with a link, a hidden first section on Home, a retitled post, a font and a color changed, a form added): all pass.

## Builder A2: a stopped change

Owns: `worker/editor/status.ts`, `views.ts`, `watch.ts` (new), `stopped-email.ts` (new), `service.ts` (the in-flight
wording only), `owner-page.ts` (the stuck rows), `edit-mode/drafts.ts` (the published copy and the `PUBLISHING` line),
`edit-mode/script.ts` (the bar's line; `STATUS`), `try-it/script.ts` if a string is shared, `worker/index.ts`,
`worker/config.ts`, `site.config.ts` (`editor.agencyEmail`), `scripts/config-rules.mjs` (the setting's rule and the
timer line), `src/content/stopped-change-email.ts` (new, the email's words), their tests, `docs/EDITING.md` ("How a
change goes live"), `docs/SECRETS.md` (no new secret; say so).

1. `status.ts`: the five meanings of stopped in spec 4.4, each with a plain name for the email ("a check failed:
   a11y", "no check started", "a check never finished: lighthouse", "passed but not merged", "closed by someone").
   Keep the state name `stuck` in code; tests for each, on the fake GitHub with a fake clock.
2. Nothing is lost (spec 4.4): at publish the whole draft as it was is written to `editpending:<ownerKey>` (one
   write, the draft's 30 days, inside the request's single-write rule); it is dropped when the change is live. A stuck
   change keeps `published`, so the page looks as it does while going live and is never rolled back. Withdrawing, or
   a pull request closed by someone else, puts every pending change back into the draft under any newer edit of the
   same thing, and frees publishing; "closed by someone else" has its own words and its own email reason.
   Structural actions answer the new plain line; words and photos still save. A second publish answers the waiting
   line. Tests for each path, with the strict KV fake.
3. The owner's words, exactly: "Saved. It isn't live yet. Something on our side stopped it, Huston Logic has been
   told, and you don't need to do anything." in the bar (script.ts) and on `/owner` (owner-page.ts), where the chat's
   "ask me to undo" wording is replaced by the page's own button. The MCP tool's sentence may differ but must not
   tell an owner to do anything.
4. `editor.agencyEmail` (`null` by default: the site's own email), with its rule in `config-rules.mjs` (a warning,
   not a failure, while the editor is on and it is `null`) and `worker/config.ts`. When no email could be sent the
   owner's line drops "Huston Logic has been told". `stopped-email.ts`: one plain-text email through `sendEmail` (worker/email.ts), words in
   `src/content/stopped-change-email.ts`, the check names and two links (the pull request, the first stopped check).
   Sent once per change: a mark `told:<pull>` in `EDITOR_KV` written before the send, with the idempotency key
   `change-<pull>-stopped`. Production only. The edit routes get a `notify` function; they never see the Resend key.
5. `watch.ts`: `watchChanges(env, config)` reads the editor's open pull requests (one call; check runs only for one
   in flight) and tells. Called from the owner's status poll and from `scheduled`. `config-rules.mjs` writes a
   5-minute timer when `editor.enabled`, merged with the booking and PayPal timer where they exist (one `triggers`
   key); `scheduled` tells the two apart by the timer's own expression (`controller.cron`), so the 15-minute jobs,
   the timed rebuild among them, run exactly as often as before; the watch never runs on a preview. A call-budget
   scenario for the watch.
6. Tests in the browser suite: one spec, the bar's line for a stuck change and that the changed words still show.

## Builder A3: copies, the snapshot and the busy owner

Owns: `scripts/site-copy.mjs`, `scripts/test-a11y.mjs`, `scripts/busy-owner.mjs`, `scripts/busy-owner/*.mjs`, their
tests, `package.json` (scripts only), `playwright.config.ts`, `lighthouserc.cjs` (no threshold changes),
`src/edit-mode/abilities.ts` (first version: `id`, `does`, `tap`, `busy`), `worker/editor/busy-owner.test.ts`,
exports the script needs from `worker/editor/edit-mode/` (`LAYOUT_ACTIONS`, the pointer families, the route list;
exports only, no behaviour), `docs/proposals/build-13/*.proposed` with a README, `docs/CLOUD-RUNS.md`,
`docs/PROCESS.md` (a new rule 21 with its Why), AGENTS.md "Checks".

1. `site-copy.mjs`: `makeCopy({ from, to, overlay? })` copies the tracked and untracked-unignored files, hard-links
   `node_modules` (copy when a link fails), lays an overlay folder over it. Tested on a tiny made-up repo.
2. `test-a11y.mjs` (spec 4.2): site specs on the real build; with `tests/site-snapshot/` present, every other spec
   inside a snapshot copy that it builds first; without one, as today in one run. `--shard`, extra arguments,
   `PW_PORT`, `PW_CHROME`, exit codes and the failure report folder all pass through. `npm run snapshot:site` writes
   the snapshot from the owner-writable list. The template itself ships no snapshot; a script test makes one in a
   made-up repo and proves the overlay and the split. A unit test: every spec is a site spec or an editor spec.
3. `abilities.ts`, first version: one entry per tap operation of `recon/ops-map.md` section 1 with its busy recipe
   or reason; the unit test of spec 4.3 (every exported tap key is on an entry; every entry has a recipe or a reason).
4. `busy-owner.mjs`: stage 1 in memory (both sessions through the rig seeded from the repo's real files, the
   whole-site validator on each result); stage 2 writes each copy and runs the unit checks and the build there, then
   the site specs with `PW_CHROME`; stage `lighthouse` on the busy copy's four heaviest pages. A failure names the
   copy, the check and the last change applied. Photo bytes come from a fixture picture, not the fake converter.
5. Measure stage 2 first, on this repo and on a copy of hustonlogic.com (`/home/user/huston-tech-website`, read
   only): it may add at most 6 minutes to `check` (spec 4.3, the time budget); report the numbers. A copy's own
   `test:worker` never starts the busy owner again (an environment mark).
   Wiring: `worker/editor/busy-owner.test.ts` runs stage 1 always and stage 2 when `GITHUB_ACTIONS` is set and the
   head branch does not start `change/` (`GITHUB_HEAD_REF`); `npm run test:lighthouse` runs the busy stage after the
   normal one under the same condition; `npm run check:busy` runs everything; `npm run check` gains stage 2.
6. Fix what the busy owner finds in the template at its cause (a section that breaks when hidden, a page with no
   heading). What cannot be fixed inside this pull request is listed for the main session, never hidden.
7. Proposals: the all-pages Lighthouse job, and the content lane that skips editor specs on an owner's publish.

## The main session, after the three report

Merge; `npm run check` and `npm run check:busy`; the whole browser suite once with `PW_TRACE=1` and once under load;
review-code, review-a11y and review-security; a production build compared with `main`'s (nothing new for visitors);
the pull request; then the port to the three sites (a snapshot for each, their own sweeps' findings, their own
sections' recipes), each its own pull request.
