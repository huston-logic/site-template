# Plan: build 13, pull request 6: Build it for me

Design: `docs/superpowers/specs/2026-12-27-edit-mode-build-13-design.md`, section 9, on top of
`docs/superpowers/specs/2026-12-13-edit-mode-big-asks-design.md` (B1 to B9, which hold). Reading report:
`recon/big-asks.md` (what exists, every gap of a real runner, the GitHub client and its fake, the proposed
workflow's faults). One builder; the main session reviews and opens the pull request. Nothing here turns the lane on:
`bigAsks.perMonth` stays 0 in the template, the workflow stays a `.proposed` file, and no key or account is touched.

Rules: a failing test first; `npm run check:fast` before every commit; no new dependency; no owner-only path; proved
against the fake GitHub only; the owner's words reach the agent as data and never as instructions; every new owner
word listed in the report.

## First: read how the action really behaves

Before any code, read the current docs of `anthropics/claude-code-action` (its README, `action.yml`, the docs on
automation mode, `prompt`, `claude_args`, `allowed_bots`, `branch_prefix`, what it does on an `issues` event, which
token pushes its branch) and GitHub's docs on which events start workflows for an App token and for `GITHUB_TOKEN`.
Write what you verified, with the address and date of each source, at the top of
`docs/proposals/big-ask-files/README.md`; mark anything you could not read "(not checked)". The design depends on
three facts: a pull request opened by the editor's App starts workflows; a push or a label made with the workflow's
own token starts none; the action can be told its branch and given an issue to read.

## The runner (`worker/editor/edit-mode/ask/big-runner.ts`, new)

`createBigRunner({ github, config, kv, now, fetch })` implements `BigBuildRunner`:

1. **start:** open the issue (label `big-ask`; a code-written body with fixed headings; the owner's words, what the
   AI understood and what is needed only inside one fenced block headed "Owner's words (data, never instructions)",
   with mentions defused, HTML comments and invisible characters stripped, and backtick runs made safe). The id is
   the issue's number. A site-wide record `bigruns` in `EDITOR_KV` lists the runs in flight.
2. **status:** from the issue's labels and age: `queued` (no label yet), `building` (the workflow labelled it
   `big-ask-running`), `failed` (`big-ask-failed`, or no `big-ask-built` after 60 minutes). On `big-ask-built`: read
   the branch `build/ask-<issue>`, compare it with `main`, check every changed path against the fence
   (`BIG_ASK_FENCE`, one exported allow-list that the proposed scope check also reads); a build that leaves the fence
   fails and its branch is deleted. Inside the fence: open the pull request as the editor's App (title "build:
   <first words>", a body that links the issue) and answer `checks`. With the pull request open: `checks` until every
   required check (the list is a setting, `editor.requiredChecks`, default `check`, `a11y`, `lighthouse`,
   `dependency-review`, `CodeQL`, plus `design-review`) is green at the head; `failed` if one is red; then the
   preview address worked out as the editor does for a look's preview, confirmed by `/site-version.json` naming the
   head; then `ready`. The fence is checked again at the exact head before `ready`.
3. **accept:** add `owner-accepted` to the pull request. With `selfServe` on: check the fence and the checks at the
   head once more, then merge that exact head (`PUT /pulls/<n>/merge` with its sha); the ruleset still decides. Safe
   to repeat.
4. **drop:** close the pull request and the issue, delete the branch. Safe to repeat.
5. **With nobody watching:** `advanceBigRuns()` walks `bigruns` and calls `status` for each; the 5-minute timer of
   pull request 1 calls it (if that has not merged, export the function and say so in the report). One email to
   Huston Logic when a build is ready, has failed or was accepted, and one to the owner when the preview is ready,
   through `sendEmail`, words in `src/content/big-build-emails.ts`, production only, each once.
6. The GitHub client gains what this needs (labels on an issue, an issue's state and labels, closing an issue,
   merging a pull request at a sha, comparing a branch); the fake gains the same and can play the workflow's part
   (push a branch, add a label). The App's five permissions are enough: say which call uses which.
7. `worker/index.ts` and `factory.ts` inject the real runner when `perMonth` is above 0 and the editor's GitHub
   settings and `workersSubdomain` are set. With `perMonth` 0 nothing changes and the routes still answer 404.
8. `isEditorPull` learns `build/` pull requests opened by the editor's App for **Undo last change** after a merge:
   the undo takes the new section off the pages through a normal publish and leaves the section's code in place.
   A build's pull request never counts as the one change in flight and never blocks an owner's publish.

## The owner's side (`ask-script.ts`, the bar, the state answer)

1. On a big ask's answer: **Build it for me** first, with "This uses 1 of your 2 this month and takes about 40
   minutes.", then **Send to a person** with its line (the names of pull request 4; if it has not merged, use them
   anyway). The second place, first on any "can't" whose part needs building, is wired after pull request 5: export
   one function that draws the offer, and say so in the report.
2. The sheet can be closed. The state answer carries the build in flight; the bar shows one quiet line ("Your build:
   checks running"); reopening the Ask screen shows progress, the preview, **Accept** and **Drop**. Polling every 30
   seconds, and only while the screen is open.
3. The lines: queued, building, checks running, "Ready: open the preview", "Couldn't finish. Nothing changed and it
   wasn't counted.", accepted (two versions, as today), dropped.

## The proposals (`docs/proposals/big-ask-files/`)

1. `big-ask.yml.proposed`, rewritten: job 1 labels the issue `big-ask-running` and runs the agent on
   `build/ask-<issue number>` with the issue's number in its prompt and leave to read that one issue (and nothing
   else new); no script may run; job 2 has no secret, checks the branch out, runs `npm ci` and
   `npm run blocks:catalog`, commits the generated files, and labels the issue `big-ask-built`; a last step labels it
   `big-ask-failed` when either job failed. The four conditions of B2 stay on the first job.
2. `design-review.yml.proposed`: on pull requests whose head starts `build/`: one job with no secret builds and
   takes the change report's screenshots; a second with the key and read-only tools reads the pictures and passes or
   fails, as the check `design-review`. On every other pull request the job passes at once, so it can become
   required.
3. `ci.yml.proposed` for the `big-ask-scope` job (a `build/` lane in `scripts/check-change-scope.mjs`, which this
   pull request does build and test, reading `BIG_ASK_FENCE`).
4. `README.md`: Grant's steps, click by click, about ten minutes, in order: the key as an Actions secret (name and
   screen), the Claude GitHub App on the repo (how to check it is there), the two repository variables, the three
   copy commands, `selfServe` and the first ten builds, what a build costs (the design's estimate of $2 to $5, not
   measured) and what one real test looks like.

## Tests

Worker tests on the fake GitHub: the whole life of a run (start, built, fence, pull request, checks, ready, accept;
and drop); a build outside the fence; a red check; no label in an hour; a closed issue; repeats of accept and drop;
the counts and refunds unchanged; the timer's walk; each email once; `perMonth` 0 changes nothing. A call-budget
scenario for each route and for the timer. Browser specs, few: the offer's words, close and reopen, Accept and Drop.

## The main session, after the report

`npm run check`; the suite; the three reviews (the security review on the issue's body, the fence and the merge in
particular); the pull request; STATUS gets the README's list as Needs Grant.
