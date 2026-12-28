# Where the run stands (build 13, four repos, started 27 December 2026, 07:22 UTC)

A working note for the run itself, so a stop for usage loses nothing. `docs/STATUS.md` is written once, at the end.
Brief: Grant's message of 27 December. Design: `docs/superpowers/specs/2026-12-27-edit-mode-build-13-design.md`.

## Done

- Read each repo's rules, status and cloud notes; nine reading reports (scratchpad `recon/`, not kept in the repo).
- F1 reproduced: the owner's change fails `notice.test.ts`, and also `edit-mode-hours.spec.ts` in two browser groups.
  F2 to F6 traced to their lines (design, section 2).
- hustonlogic.com: pull request 137 (the owner's test change) closed without merging; requests 135 and 136 closed.
- Design written, checked by a fresh reader, pushed. Found on the way: the plan tool declares 21 may-be-empty values
  and the two models allow 16 a request, so **Build** may be refused on a live site today (untested: no key).
- The questionnaire (hustonlogic.com, step 2B): design, plan and shared shapes pushed on
  `claude/start-questionnaire-1`.

## Three changes from Grant (27 December, about 20:10 UTC)

1. "Build it for me" is on by default: `bigAsks.perMonth` is 2 in the template and on hustonlogic.com. A site whose
   GitHub setup is not done hides the offer and never shows a button that fails; it appears on its own once the setup
   is there. No other new feature of this run ships switched off without a reason written in STATUS.
2. The setup list for hustonlogic.com goes to Grant as soon as the pull request that holds the runner merges, not
   after the port: click by click, every exact value filled in. Then the one real build as soon as he says it is done.
3. When a usage limit is hit, a check-in is scheduled for when it resets, so the run wakes itself.

What that became:
- The proof of a site's GitHub setup is a small workflow of its own, `big-ask-ready` (it checks the two variables and
  that the key is set and works), whose check run on the head of `main` the editor's App can read. Builder on
  `claude/b13-big-on` (brief: scratchpad `briefs/big-on.md`); it joins the taps pull request before the full check.
- Looked up for the workflow files (both older than 7 days): `anthropics/claude-code-action` v1.0.298 is
  `bbf0250c9672175517039bce8e01e0ec1dfc7b23`; `actions/download-artifact` v8.0.2 is
  `9000827ccba6bdab643e8b6fd33ac0654aef8333`. hustonlogic.com's `EDITOR_BOT_LOGIN` is `huston-logic-editor[bot]`.
- Only the signed-in owner's editor can start a build (the fence checks that the editor's App opened the request), so
  the one real build is Grant's tap, watched from GitHub by the run.
- Check-ins are kept scheduled for each of the next five hours at all times.

## In flight (01:10 UTC, 28 December)

Two usage limits so far: 12:40 to 19:54 UTC (nothing woke the run) and 21:55 to 00:50 UTC (the run woke itself at 00:53, as Grant
asked). Every builder was resumed from its saved work each time.

**Merged in the template:** pull requests 152 (an owner's change can never fail a check; a stopped change loses nothing), 153 (the
busy owner's scans shared between two shards) and 154 (a stale content snapshot fails the check; two small fixes from the ports).

| What | Branch | State |
| --- | --- | --- |
| The taps: buttons and links, Format, a request reaches a person, Build it for me (on by default, hidden until proven) | `claude/b13-taps` | joined, with `claude/b13-big-on`; the joiner is adding three small fixes from the port reviews, then the full check and the browser suite |
| Ask for anything, the Worker | `claude/b13-pr5a` | built; real asks, round 2: Sonnet 5 of 5 plans, Haiku 57 of 58; one fault being fixed (a new section kept sample words) |
| Ask for anything, the screens | `claude/b13-pr5b` | a builder, on top of the Worker side |
| The full check on a Mac | `claude/b13-mac-chrome` | a builder: the page scans find Google Chrome where a Mac keeps it; CLAUDE.md says what the full check runs |
| The proof round (pull request 7) | not started | tap budgets, three first-time owners, the critique, the accessibility review |
| Jewelry Creation Studios, port of 152 to 154 | pull request 30, on top of 29 | reviewed, four findings fixed; first run red only because a scan ran out of time; moved to the shard with room; checks re-running. Never queued to merge |
| Dylan's site, port of 152 to 154 | `claude/sharp-ramanujan-45ld2c` | reviewed; five fixes in progress (my layout fix was wrong and is out; the builder's rule is back as a stopgap) |
| hustonlogic.com, port of 152 to 154 | `claude/b13-part-a` | reviewed; three small fixes in progress; then a pull request, queued |
| The questionnaire (hustonlogic.com) | pull request 140 | green, open. After the port merges it needs `main` merged in (three conflicts) and its tests moved off the live public email; then queued |

Things the main session must not lose are in the scratchpad file `followups.md` (the latest section is last).

## Next, in order

1. The taps as one pull request once the join passes `npm run check` and the whole browser suite; reviews first. The moment it
   merges: the setup list for hustonlogic.com to Grant (the three workflow files are ready on its branch `claude/big-ask-setup`).
2. hustonlogic.com: the port of 152 to 154, then pull request 140, then the port of the taps at once, so the one real build can run as
   soon as Grant's setup is done (he taps; the run watches from GitHub).
3. Ask for anything on top of the taps; every ask twice on the final files; then the proof round; then their ports.
4. Dylan's site and Jewelry Creation Studios: their ports of 152 to 154, then build 13.
5. The film, last. Then STATUS in all four repos: every switch a feature of this run ships off with, and why.

## For whoever picks this up

- Builders' reports land in the scratchpad `reports/` folder; branches named above hold their commits. Unpushed work
  is pushed as `claude/<name>` before any stop.
- A builder a usage limit stopped is resumed with a message, not replaced: its worktree holds its work.
- Usage is the limit, not the machine: five or six builders at once ran the 5-hour window dry at midday.

## Paused at 01:58 UTC, 28 December (Grant asked: pause until 9:51 pm Pacific, 05:51 UTC, when the usage limit resets)

A wake-up is scheduled for 05:51 UTC (and the older one at 05:57). The hourly check-ins before that are turned off. On waking:
check each pull request below, resume each builder from its report, then schedule check-ins for the next five hours again.

**Pull requests**
- Template: #152, #153, #154, #155 (Mac Chrome) merged. Open: none. Branches waiting: `claude/b13-taps` (the tap features with Build it
  for me; integrator), `claude/b13-pr5a` at 4754405 (ask for anything, the Worker; done), `claude/b13-pr5b` (its screens; in progress),
  `claude/b13-phone-copy` (new, below).
- hustonlogic.com: **#141** (part A port) open, queued to merge itself; first GitHub run in progress when paused; Lighthouse and job
  times never run before. It deploys the live site when it merges. **#140** (questionnaire) green on the old main, not queued; after
  141 merges it needs the work in the brief below.
- Dylan's site: **#46** open, queued; all green except `lighthouse` (busy copy 0.75 to 0.87 on three service pages). Cause confirmed:
  an owner's hero photo has no phone-sized copy. Needs the phone copy from the template, then the port (flag the hero image fields;
  also the home hero stretches a landscape upload: its picture has no object-fit).
- Jewelry site: **#30** fully green at ec356845 (the busy owner's scans now run in the `check` job: 8 min 40 s on GitHub). Never queue
  it. Its builder was porting template #154 and the Mac fix on top; if unfinished, the work is on `claude/port-154-wip`, not on the
  pull request's branch. Then update the pull request's text (preview link, what changed) and tell Grant the order: #29 first.

**Added after the builders stopped (02:00 UTC):**
- Jewelry site: the port of template #154 and #155 is done and checked as commit 9d5df2f, pushed to `claude/port-154-wip`, NOT to pull
  request 30's branch (which stays green at ec356845). Reason: at ec356845 the first accessibility shard took 14 min 17 s of its 15
  with no scan in it, so a new run may go red. Before pushing 9d5df2f to the pull request: relieve the first shard within the rules if
  possible (how the specs are grouped), else write a fourth shard as `ci.yml.proposed` for Grant. The three CLAUDE.md Commands lines
  for this site are at the end of the builder's report (`port-a-jcs.md`); the main session puts them in.
- Ask screens: `claude/b13-pr5b` pushed at de8182f (not checked; 86e2d70 is the last checked commit); 5a's 4754405 not merged in yet.
- Phone copy: `claude/b13-phone-copy` pushed at 1fcf476 (not checked). R1 written; R2 written, never run; R3 to R7 not started. The
  builder found: the count (R4) needs the section type, which `newFiles()` does not get today; R6 must also cover three places that
  clone or draw items, which hustonlogic.com's version does not handle.

- hustonlogic.com #141 MERGED at 02:03 UTC (all required checks green, Lighthouse on the busy copy too). Deploy not checked from here.
  Next there: pull request 140 (brief at the end of this note).
- Taps (integrator, stopped): `claude/b13-taps` clean and pushed at 961680b, with big-on 9cf4e25, main through #154 and the three
  template faults joined. `npm run check` exit 0 there (3,450 Worker and 1,171 script tests; both busy copies pass). NOT yet: a clean
  pass of the browser suite (shard 1: 8 failures, all the 30 s limit in the catalog spec under load 25 to 33; shard 2: 13, 9 of them
  from a second Playwright in the same folder; shard 3 stopped at 267 passed), `report:taps`, the production build comparison, main's
  #155. Next, with no other Playwright in that folder and a quiet machine: `bash /tmp/claude-0/s/762986086811/scratchpad/taps/final.sh`
  (if the scratchpad is gone: the browser suite shard by shard, then `npm run report:taps`, then the build comparison with main).
  To weigh: shard 1 took 1,161 s here under load, and the job's limit is 15 minutes; a site that hides a section a link goes to
  now fails its content check (none of the three sites does today).

**The phone copy (new template work)**: design at `docs/superpowers/specs/2026-12-28-phone-copy-for-uploads-design.md` on
`claude/b13-phone-copy` (built on taps 961680b). An image field may say `phoneCopy: true`; an upload published there also gets
`<id>-small.webp` (800 wide), made at upload; `photoFile()` returns it as `small`. Builder a01616e4d11128745 (Opus) had just started.
After it: a review workflow, a pull request once taps has merged (merge main in first), then ports to the three sites.

**Asks**: on 5a's c3f5c07 files two fresh rounds gave plans 5/5 twice, small asks 58/58 and 57/58 (case 46 once answered with a value a
strict tool cannot return; the judge now calls that `redo`, and the words for size and reach are clearer, 4754405). The two rounds
that count run after 5a + 5b + taps are merged together (Haiku for the 58 small asks, Sonnet for the 5 plans, each ask twice).

**Builders to resume** (SendMessage): integrator a68992c045640ae6d (report `b13-taps.md`), B5b ad82bce173d537da7 (`b13-pr5b.md`),
jewelry a7e58017042b2fb40 (`port-a-jcs.md`), phone copy a01616e4d11128745 (`b13-phone-copy.md`). Done: B5a a0c79f40cd3be5b5b,
hustonlogic port a7ba9055f284ca1e4, Dylan's port ade7023b24e8ea56b. Reports are in the scratchpad `reports/` folder if it survived;
each builder was told to write "Where I stopped" at the top of its report and to push.

**Order from here**: taps pull request (review workflow, full check, open, queue) and send Grant the setup list below the moment it
merges; hustonlogic: 141 merges, then 140 (brief below), then the taps port so the one real build can run when Grant says his setup is
done; phone copy pull request and its ports (unblocks Dylan's 46); PR 5 (5a + 5b on taps, two clean rounds of asks), PR 7 (proof
round); build 13 ports to Dylan's and the jewelry site, everything off; the film; STATUS in all four repos; the final summary.

**Unanswered question to Grant**: should the jewelry site's "payment stuck" alert be sent from the site's sending address
(`contact.sendFromEmail`) instead of `siteEmail`? It is one line in `worker/payments/finish.ts` on its live main; it needs its own
pull request and his yes.

## Resumed 05:47 UTC, 28 December; state at 06:55 UTC

- **hustonlogic.com: #141 and #140 (the questionnaire) both MERGED** (02:03 and 06:46 UTC). Next there: the port of the taps, once the
  template's #156 merges.
- **Jewelry site #30: fully green at 1159a1ac**, not queued (Grant merges 29, then 30). The busy owner's scans run in its `check` job. It
  holds the template through #155, and `docs/proposals/ci.yml.proposed` (five accessibility jobs: the first of three took 13 min 42 s to
  14 min 27 s of 15). The side branch `claude/port-154-wip` could not be deleted from here; harmless.
- **Template #156 (the taps): open, not queued.** Reviewed (scratchpad `reports/taps-review.md`, 43 findings, all accepted). Five fix
  branches from a5d0a48: `claude/b13-taps-fx-a` d62eef4 (Build it for me, proposals, the two CodeQL alerts), `-fx-b` c938d44 (Send to a
  person, Quick changes), `-fx-c` 60b1732 (buttons, menu, drafts), `-fx-d1` a465457 (marks, Format), `-fx-d2` (showcase page, specs,
  abilities, docs: still running at 06:55). The integrator merged a, c, d1, b into `claude/b13-taps` (1cc54e6, pushed): CodeQL green
  there; two tests red on GitHub (build10-tap-cases:165 expects stars in Your changes; try-it-tiles:106, one sentence twice in the
  demo's Send screen), both with the integrator. Then: merge d2, full check, the named specs, push, replace the pull request's text
  (words list in scratchpad `briefs/tpl-pr-taps-words.md` plus each fix builder's new words), queue, and on merge refresh
  hustonlogic's `claude/big-ask-setup` from fx-a's proposal files and send Grant the setup list below.
- **Phone copy: `claude/b13-phone-copy` at 6855a7a**, built on taps 961680b, reviewed (8 findings fixed). After #156 merges: merge main,
  full check, pull request. Then it is ported with the rest to the three sites (it unblocks Dylan's #46, which stays red on Lighthouse).
- **Still to do after that:** PR 5 (5a 4754405 + 5b de8182f on the merged taps; two clean rounds of asks), PR 7 (proof round), the
  ports of build 13 to the three sites, the one real build with Grant, the film, STATUS in all four repos, the final summary.
- The machine has 4 cores: at most two heavy jobs at once, or browser tests hit their 30-second limits.

## State at 14:30 UTC, 28 December (the newest)

- **hustonlogic.com is live at be91da21**: the deploy after #143 (the launch gate fix) succeeded, so #140, #141 and #142 are live too. Grant was told it is ready to test, with the Build it for me setup list.
- **Waiting for Grant:** he pushes `chore/big-ask-workflows` and says "pushed"; then open that pull request and queue it, and he taps the one real build.
- **Ask for anything on hustonlogic.com:** `claude/b13-asks` 4e48c3e, full check running, then its pull request.
- Then: the proof round, the film, the phone copy, Dylan's site, the jewelry site.

## State at 13:55 UTC, 28 December

- **hustonlogic.com has not deployed since 27 December, 09:55 UTC.** #141, #140 and #142 merged, but each production deploy failed at the launch gate (`build:launch`), which read `[["x", ...]]` in a test file as a placeholder. Fix: `claude/launch-gate` in both repos (worktrees `wt/hl-prod`, `wt/tpl-gate`).
- **After every merge to a live site, look at the "Workers Builds" check on the merge commit.** Merged is not live. Grant's "it is live" message and the setup list wait for a green one.
- **Template #157 (ask for anything) merged.** The gate fix is template #158 and hustonlogic.com #143, both queued to merge.

## State at 13:40 UTC, 28 December

- **hustonlogic.com #142 (the taps): open, queued to merge.** When it is live: tell Grant, with the setup list (`briefs/grant-setup-list.md`; also that site's `docs/STATUS.md`, Needs Grant F).
- **Template #157 (ask for anything): open, queued to merge**, `claude/b13-pr5` ddf1c576. Reviewed, fixed, 62 of 63 real-model asks right.
- **The port of #157 to hustonlogic.com:** `claude/b13-asks` there, worktree `wt/hl-taps`, Sonnet af57b0b556c07af18.
- Then: the proof round (tap budgets, three personas, one design critique, one accessibility review), the film, the phone copy, Dylan's site, the jewelry site.

## State at 12:25 UTC, 28 December (older; the parts below are history where they differ)

- **Template #156 MERGED 12:07 UTC.** Main is exactly the checked commit 6d1e029.
- **hustonlogic.com port** (`claude/b13-taps` there, worktree `wt/hl-taps`, Sonnet af57b0b556c07af18): merged through 6d1e029; full check passed but for one page scan (a 20 px
  phone link in a sample's footer), being fixed. Then the browser specs, the page comparison, the pull request, "it is live" with the setup list (`briefs/grant-setup-list.md`).
- **Ask for anything** (`claude/b13-pr5`, `wt/tpl-5`, Opus a76152d5c56c29b46): both halves joined. The real models answered 63 asks, 62 right (one slip, right in 4 of 4 repeats).
  Its one review found 23 defects (scratchpad `reports/pr5-review.md`, 4 high, about hours and closures); all are with the builder. Left: `npm run check`, the ask specs, only the
  asks whose prompt changed (a full round is dear), the pull request, the port.
- Next check-ins: 15:58 and 22:15 UTC.

## Resumed 10:55 UTC, 28 December; state at 11:10 UTC

- **Template #156:** all five round 2 branches are merged into `claude/b13-taps` at a42a6b6 (no conflicts, pushed). One new builder (Opus,
  a58d71ddc2ec0c4b9) finishes it from scratchpad `briefs/taps-finish.md`: the lost press on Drop (cause: `bigLook` redraws the panel and moves the focus off Drop),
  two browser tests, four doc sentences, then `taps/join.sh` (the full check). The final pull request text is `briefs/tpl-pr-taps-body-final.md`; only its
  "What was run" is to be filled in. Then queue it.
- **The port to hustonlogic.com:** started beside it (Sonnet, af57b0b556c07af18), worktree `wt/hl-taps`, branch `claude/b13-taps` there, brief
  `briefs/hl-port-taps.md`. It merges from a42a6b6 and waits for #156's final commit and a go-ahead before its heavy checks.
- **Grant's setup list** (`briefs/grant-setup-list.md`) is final: the three files come with the port, so he copies them from his own `main`. It replaces the
  older list below, and the branch `claude/big-ask-setup` is not needed. Send it with "it is live".
- Next check-in: 15:58 UTC, then 22:15 UTC.

## Grant's order from 07:15 UTC, 28 December (this replaces every earlier order in this note)

About 12% of the weekly usage was left; the weekly limit resets Monday 28 December, 2 PM Pacific (22:00 UTC).

1. Paused at each task's next clean point until 10:55 UTC (2:55 AM Pacific), when a check-in wakes the run. After that: no more pauses,
   work until a limit stops it. A second check-in is set for 22:15 UTC (Monday 2:15 PM Pacific), after the weekly reset.
2. **Finish #156, port only that to hustonlogic.com, tell Grant when it is live, and give him the Build it for me setup list in the same
   message** (this replaces "send the list the moment #156 merges").
3. Then, in this order: ask for anything (PR 5); its port to hustonlogic.com; the proof round (PR 7); the film; Dylan's site and the
   jewelry site last. The phone copy (`claude/b13-phone-copy` 6855a7a) is not named in his order: its pull request goes just before the
   client sites, because Dylan's #46 needs it.
4. Push after every finished task, and keep this note current.
5. Saving usage: one builder at a time unless two jobs share no files; Sonnet for ports and docs; one first-time-owner persona a round
   (three only in the final proof round); no second review of work that has passed one.

**#156 at the pause.** Joined head 63bdc5c, pushed. On GitHub there: CodeQL, `check`, Lighthouse and accessibility job 2 green; jobs 1 and 3 red
on `format-row.spec.ts:102` (opens /blocks, the rows moved to /blocks/rows) and, desktop only, `edit-mode-big-asks.spec.ts:120` (after Drop,
the question did not appear within 5 s: find out whether a redraw can swallow the press). Verification of the 43 fixes: scratchpad
`reports/taps-verify.md` (40 hold, 8 partly, 21 new small items N1 to N21). Round 2 is `briefs/taps-fixes-round2.md`, on the same five
branches `claude/b13-taps-fx-{a,b,c,d1,d2}`; each builder was told to finish its current item, push, and write "Where I stopped" in its report:
- A a46076d789082f507: N5 to N8, the rest of F12, a test for F21's wiring, and the Drop failure above
- B a8eceed63cbb306b4: N1, N2, N3, N17. C abf25a6b3836c34fe: N9 to N12
- D1 a88dddf61a447d3d4: DONE at 5d8c3ea, pushed (N13, N14, F43's test); `check:fast` not run there, the join's full check covers it. D2 af367fdd6765e9ccf: N15, N16, N18 to N21
- Integrator a68992c045640ae6d: when all five have pushed, merge a, c, d1, b, d2, `sync:config`, `blocks:catalog`, full check once, the named
  specs, push. Then rewrite the pull request's text (owner words: scratchpad `briefs/tpl-pr-taps-words.md` plus each fix report), queue it.

**Where all six stopped (07:25 UTC; everything pushed, `check:fast` not run on any round 2 branch).** Round 2 heads: a 8289c28, b 3ffc54d, c 4224038,
d1 5d8c3ea, d2 (all items done; see its report). `npm run check` passed on the joined head 63bdc5c (3,482 Worker and 1,181 script tests, both copies).
Left to do, in this order:
- A: the browser cases for N6 and N7, then the Drop failure (`edit-mode-big-asks.spec.ts:120`; read `layers/big-build.ts`).
- B: build, `edit-mode-build10-same.spec.ts`, a browser test for two fixed images in one section, N3 and N17 (AGENTS.md), EDITING.md.
- C: N11's browser test, then the `edit-mode-buttons` spec.
- Then the integrator: merge the five, `sync:config`, `blocks:catalog`, commit, `bash <scratchpad>/taps/join.sh`, push.
Builders keep scratch scripts in a folder of their own (two of them once shared a file name and one ran the other's script; put right).
In the port, space hustonlogic.com's menu numbers 10 apart, so a menu move always changes one page (at 1 apart it changes up to 4).

**The port of #156 to hustonlogic.com** (Sonnet): from its main (part A and the questionnaire are in). Set `bigAsks.perMonth` to 2; take the
template's specs named in `reports/taps-fx-d2.md` and keep that site's two-line headline edits; bring #155 (Mac Chrome) with it. Refresh
`claude/big-ask-setup` from the merged proposal files before sending Grant the list below, and re-check its SHAs and values.

### Kept here in case the scratchpad is lost: Grant's setup list (send when the taps pull request merges)

# Build it for me: your setup for hustonlogic.com (about 10 minutes)

DRAFT. Send when the template's taps pull request merges. Before sending: re-copy the three files to `claude/big-ask-setup` if the review
changed any workflow file, and re-check every SHA below against them.

Nothing here costs money until a build runs (about $2 to $5 a build, an estimate nobody has measured yet), apart from a test message of a
fraction of a cent on each change to `main`.

## 1. Make a key just for this (Anthropic, 2 minutes)

A key is a password a program uses to call the AI. Its own workspace keeps its bill apart and gives it its own limit.

1. Open https://platform.claude.com and sign in.
2. **Settings**, **Workspaces**, **Create workspace**. Name: `Site builds`.
3. In that workspace: **Limits**, set a monthly spend limit. Suggested: `$50`.
4. **API keys**, **Create key**. Name: `site-builds`. Workspace: `Site builds`. Copy the key; it is shown once.

(The menu names on that site can change; I could not check them from here.)

## 2. Give the key to GitHub (1 minute)

1. Open https://github.com/ghuston/huston-tech-website/settings/secrets/actions
2. **New repository secret**.
3. Name: `ANTHROPIC_API_KEY`
4. Secret: paste the key. **Add secret**.

The key goes nowhere else: not in the site, not in Cloudflare, not in this chat.

## 3. Set two variables (1 minute)

1. Open https://github.com/ghuston/huston-tech-website/settings/variables/actions
2. **New repository variable**, twice:

| Name | Value |
|---|---|
| `EDITOR_BOT_LOGIN` | `huston-logic-editor[bot]` |
| `BIG_ASKS` | `on` |

## 4. Copy three files in (3 minutes, your Mac's terminal, in the site's folder)

The files are ready on the branch `claude/big-ask-setup`, with nothing to fill in. Each command, one at a time:

git switch main
git pull --ff-only
git switch -c chore/big-ask-workflows
git fetch origin claude/big-ask-setup
git show origin/claude/big-ask-setup:docs/proposals/big-ask-files/big-ask.yml.proposed > .github/workflows/big-ask.yml
git show origin/claude/big-ask-setup:docs/proposals/big-ask-files/big-ask-ready.yml.proposed > .github/workflows/big-ask-ready.yml
git show origin/claude/big-ask-setup:docs/proposals/big-ask-files/design-review.yml.proposed > .github/workflows/design-review.yml
node .claude/hooks/selftest.mjs      (last line must say "All N passed")
git add .github/workflows/big-ask.yml .github/workflows/big-ask-ready.yml .github/workflows/design-review.yml
git commit -m "Build it for me: the three workflow files"
git push -u origin chore/big-ask-workflows

Then tell me "pushed". I open the pull request and queue it to merge when green.

The tools those files use, each pinned to one exact version by its commit SHA:

| Tool | SHA | Version |
|---|---|---|
| `anthropics/claude-code-action` | `bbf0250c9672175517039bce8e01e0ec1dfc7b23` | v1.0.298 |
| `actions/checkout` | `3d3c42e5aac5ba805825da76410c181273ba90b1` | v7.0.1 |
| `actions/setup-node` | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` | v7.2.0 |
| `actions/upload-artifact` | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` | v7.0.2 |
| `actions/download-artifact` | `9000827ccba6bdab643e8b6fd33ac0654aef8333` | v8.0.2 |

## 5. After it merges

- Under **Actions** on GitHub, a run named **big-ask-ready** should go green. If it is red, open it: one line says what is wrong (it never
  prints a value). Fix that, then **Actions**, **big-ask-ready**, **Run workflow**.
- The offer appears in your editor by itself, within about ten minutes of that green run, once the editor update is live on
  hustonlogic.com (I will tell you when).

## 6. The one real build (you tap, I watch)

Only your signed-in editor can start a build, so this part is yours:

1. Open https://hustonlogic.com/owner, **Edit this site**, **Quick changes**.
2. Type: `a section that shows three prices as cards`
3. Under the answer, press **Build it for me** (it says "1 of your 2 this month").
4. Tell me you pressed it. I watch GitHub from there and report each step. Expect 10 to 40 minutes.


### Kept here in case the scratchpad is lost: the brief for hustonlogic.com pull request 140

# Brief: bring pull request 140 (the questionnaire at /start) onto the new main of hustonlogic.com

You are an Opus subagent. End commit messages with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>` and
`Claude-Session: https://claude.ai/code/session_01AZUwJzHWW499KfkDGrcumi`.

## Where
- Worktree `/home/user/wt/hl-start`, branch `claude/start-questionnaire-1` (pull request 140 on `ghuston/huston-tech-website`, green
  and unmerged on the old main). `node_modules` is in place: never `npm install` or `npm ci`.
- This site is LIVE and takes real contact messages. Work only in that folder; never `cd` elsewhere (absolute paths, `git -C`). Never
  touch `.github/workflows` or `.claude/`. Never push to `main`. No new dependency. No change to the questionnaire's words or to what a
  visitor sees: this task is plumbing only.
- The machine is shared and slow. Never judge by time.

## What happened
Pull request 141 (the template's 152 to 154: no test may depend on the site's own content; the busy owner; a stopped change) merged
into `main`. Pull request 140 was written before it and now has two problems a reviewer measured:

1. **Three conflicts with `main`.** `scripts/config-rules.mjs` in two places (keep both sides: the port's `agencyEmailProblems` and
   `configWarnings`, and this branch's `startProblems`), the imports of `worker/index.ts`, and `docs/HOSTING.md` (the row for rate
   limiter 2103 must not say the editor is off: it is on).
2. **Its tests read the site's own content**, which the port now forbids and the busy owner changes: `worker/site-start-files.test.ts`
   (lines 26, 27 and 114 at the time of review) expect the public email from `src/content/business.json`, and `worker/site-start-http.ts`
   reads `PUBLIC_EMAIL`. After the merge, `src/content/no-content-pins.test.ts` and the busy owner (`scripts/owner-edits.test.mjs`, and
   the slow stage on GitHub) will fail on them.

## Do
1. `git fetch origin main`, then `git merge --no-edit origin/main` in the worktree (a merge, never a rebase: the branch is public).
   Resolve the three conflicts as above. Read each resolved file whole afterwards.
2. Move the questionnaire's tests off the live content: a test uses its own fixture value (an obviously fake address) passed in the way
   the ported tests do it (read how `worker/site-contact.test.ts` and `worker/site-forms.test.ts` on the new main get their settings, and
   `src/settings/owner-writable.ts` with `src/content/no-content-pins.test.ts` for the rule). The code keeps reading the real setting at
   run time; only the tests stop expecting its value. If a test must still ask that the site's content is valid, it may, without naming
   a value.
3. Run, and fix at the cause until each passes: `npm run check:fast`; then `npm run check:busy -- --stage checks` (the busy owner makes
   every owner edit in two copies and runs the checks on each: it will change the public email, the business name, hours and the
   announcement, add pages and archive pages; the questionnaire's page, route and Worker handler must survive all of it). If the busy
   owner can archive, rename or break `/start` in a way that stops the questionnaire, say so plainly: that is a finding, not something
   to hide from the check.
4. Anything the port added that the questionnaire must now follow: the snapshot (`npm run check:snapshot` says the editor is on, so it
   compares nothing here), `AGENTS.md` (this branch adds its own paragraph: keep both), the rate limiter ids and `wrangler.jsonc`
   (run `npm run sync:config` and confirm it changes nothing unexpected; say exactly what it changed).
5. A production build compared with `origin/main`'s: only the questionnaire's own pages and scripts may differ.
6. Commit (small, clear messages), push the branch. Do not queue the merge and do not edit the pull request's text: hand me what to add
   to it.

## Hand back
Write `/tmp/claude-0/s/762986086811/scratchpad/reports/hl-140-after-port.md`: the conflicts and how each was resolved; every test that
changed and why; the results with counts; what the busy owner did to the questionnaire; what was not run. Then six lines.

