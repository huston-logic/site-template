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
