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

## State at 16:55 UTC, 29 December (the newest; it replaces what stands above)

**Grant's decisions of 29 December (16:49 UTC):** the last cut of the film is fine and goes on the site as it is, with no new shoot; the
ports to the jewelry site and to Dylan's site wait ("maybe we do those later"). Do not start them unasked.

**The ask box as one conversation** (his eight points of 28 December, `docs/superpowers/specs/2026-12-29-ask-conversation-design.md` in the
template; section 10 wins) is built. The final round of three first-time owners had no hard dead end; the nine faults it found are fixed.

| What | Branch | State |
| --- | --- | --- |
| The chat in the template | pull request 167, `claude/b13-chat` (92d426c) | queued to merge behind its checks |
| The chat on hustonlogic.com | `claude/b13-chat-port` (`wt/hl-chat`) | two ranges in; the last (b2fb7dd..92d426c), the heavy checks and the pull request are under way; then queue, and look at the deploy ("Workers Builds: huston-site") |
| The film | hustonlogic.com `claude/b13-film` (`wt/hl-film`) | the cut of 28 December, 17:28 UTC; merge main, prove, open the pull request; then queue, and look at the deploy |
| One real "Build it for me" | hustonlogic.com | waits for Grant's tap; watch the `big-ask` workflow (0 runs so far) |
| Dylan's site | nothing open | held by Grant; it has the template through pull request 162; the next port is 163, 164, 166 and 167 |
| The jewelry site | nothing open but Dependabot's | held by Grant; payment, booking and price files stay unchanged when it comes; never queued |

**Small things for the template's next change:** `src/blocks/looks.test.ts` should cover a site's own sections; the design picker does not
say that two designs look the same on a phone; ask case T22 (the small model hides the newer of two galleries and does not ask). Needs Grant:
`docs/proposals/a11y-shards/ci.yml.proposed` (five browser shards; three are tight on a slow GitHub machine).

Then the end of the run: `docs/STATUS.md` in all four repos and one summary for Grant.
