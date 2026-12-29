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

## State at 22:35 UTC, 28 December (older)

The weekly limit stopped the run from about 17:50 to 22:00 UTC; nothing was lost.

Grant's order: the proof round, the film, then Dylan's site and the jewelry site last. No pauses.

- **Live on hustonlogic.com:** the tap features and ask for anything (pull request 144, deploy checked). Grant has the Build it for me
  setup list; he has not yet said "pushed", so the one real build waits for him.
- **jewelry-creation-studios:** Grant merged 29 and 30 himself (live, deploy checked). Its `check` and `lighthouse` on main were red only
  for time and for Lighthouse's own recording fault; re-run once.
- **Proof round (template, `claude/b13-proof`):** every fault of round 1 is fixed, the full check passed at 3422f6c, the code is read. One
  owner is doing the failed jobs again; then its pull request, then its port to hustonlogic.com.
- **Phone copy (template, `claude/b13-phone-copy-main`, replaces `claude/b13-phone-copy`):** on today's main, with the lasting fix for the
  page scans that run out of time (each page is loaded once for all its scans). Its full check is running; then a pull request after the
  proof one.
- **The film (huston-tech-website, `claude/b13-film`):** three rounds of critique done; the player on Home is built and checked. Left: the
  port of the proof fixes, then the final shoot (`npm run film -- --place`, before 2 January), one commit of the films, the three
  reviews, the pull request. The film files are not in git yet, so that branch must not be merged before.
- **After those:** structural-integrity-engineering 46 (one port with everything above, everything off), then jewelry-creation-studios
  (a new pull request, never queued), then STATUS in all four repos and the summary.

## State at 00:30 UTC, 29 December (the newest; it replaces what stands above)

**Ask AI on hustonlogic.com is down, and its fix comes before everything else.**
- Seen in the live log for Grant's two asks (28 December, 22:45 and 22:53 UTC): `ask_no_answer`, status 400,
  `invalid_request_error`. Not the spend limit (Grant says so), the key or a timeout.
- Very likely cause, not proven: the first call sent 18 strict tools with 79 keys, more than the API will compile.
  Certain second fault: Build of a medium ask forced a tool on a model that never takes that.
- Fix: template branch `claude/b13-ask-reach`; on hustonlogic.com pull request 146 (queued). Proof is Grant's first ask
  after the deploy; the log is read right after it (Cloudflare, reading only).

**Done since the last note:** the template's 159 (the proof round) and 160 (a phone copy of an owner's photo; page scans that load
each page once) are merged. hustonlogic.com's 145 (the three workflow files) is merged and `big-ask-ready` is green.

| What | Branch | State |
| --- | --- | --- |
| Ask AI fix, template | `claude/b13-ask-reach` | merged with main; its full check is running; then a pull request, queued |
| Ask AI fix, hustonlogic.com | pull request 146 | queued; then look at the deploy, not only the merge |
| A long answer has room on a phone | template `claude/b13-answer-room` | a builder; the fault was found by the port below |
| Port of the proof round and the phone copy | hustonlogic.com `claude/b13-proof` | built (ed65549); one browser test waits for the fix above; then merge main in, a pull request |
| One real "Build it for me" | hustonlogic.com | Grant's tap, only after an ask has worked |
| The film | hustonlogic.com `claude/b13-film` | made; before the final shoot its kept answers are checked against the new request; then a pull request. Shoot before 2 January |
| Dylan's site | pull request 46 | one port of everything, off, pixel-identical; red on `lighthouse` until the phone copy is in |
| The jewelry site | a new pull request | last; everything off; never queued; payment, booking and price files unchanged |

Then the end of the run: `docs/STATUS.md` in all four repos and one summary for Grant.
