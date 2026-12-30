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

The sections of 28 December are in `docs/history/2026-12-27-where-the-run-stood.md`.

## The run is finished (22:12 UTC, 29 December)

- **Live on hustonlogic.com:** everything of build 13, through its #153 (merge d83c3f3; Cloudflare built it at 22:11 UTC). The template has everything through #169; #170 is its status page only.
- **Held by Grant (29 December):** the ports to Dylan's site and to the jewelry site (its #32, docs only, is open for Grant to merge). Do not start them unasked; next for Dylan's: the template's #163, #164 and #166 to #169.
- **Left for Grant:** the iPhone walk and one real **Build it for me** (0 runs so far). Both are in hustonlogic.com's `docs/STATUS.md`, "Needs Grant".

### Before that, at 21:06 UTC


- **Live on hustonlogic.com:** the film (its #151) and the ask box as a conversation (its #152, merge b023b77; Cloudflare built it at 19:45). The template has everything through #168.
- **In work:** the last small faults a pretend owner found in the demo. Template pull request 169 (`claude/b13-last`, fe67bf8) is reviewed and queued. Its port to hustonlogic.com is being built on `claude/b13-last-port` (worktree `wt/hl-chat`, range 75c9fb5..fe67bf8); then its pull request, queued while its checks run, and a look at the deploy ("Workers Builds: huston-site").
- **Held by Grant (29 December):** the ports to Dylan's site (its #48 says so) and to the jewelry site (its #32 says so; open, for Grant to merge, never queued).
- **After that:** both STATUS pages, this note, and the final summary with the iPhone walk. Build it for me has had no real run yet.


## Added after the run (Grant's message of 29 December; finished 30 December, 02:33 UTC)

- **See it as visitors will**: the template's 171, and 172 (a site's own spacing drawn right in the editor); live on
  hustonlogic.com in its 155 (Workers Build success 02:32 UTC). 155 also shares the six browser shards evenly again.
- The jewelry site's stuck-payment alert is sent from its own address: its 33, merged by Grant and live.
- The film's music stays. Nothing is open from this run. Still on hold, at Grant's word: build 13's later parts for the
  jewelry site and Structural Integrity Engineering.
