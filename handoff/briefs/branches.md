# Build 12: where each piece of finished work lives (local branches; none pushed unless noted)

Written 18:50 UTC on 22 December from `git log`. All are local branches in /home/user/site-template. Their worktrees were
removed (a build in the main checkout reads into every worktree under .claude/worktrees). To use one: a fresh builder in
a new worktree replays the branch's OWN commits onto the newest `main` with `git cherry-pick <first>^..<last>` or the
list below, in order. Do NOT `git merge` these branches into main-based work: several were cut before earlier pull
requests were squashed into main, so a merge conflicts widely. A merge commit's conflict resolutions are not in the
lists: where two back ends meet again, `git show <merge>` shows how it was resolved the first time.

| For | Branch | Own commits, in order | Notes |
| --- | --- | --- | --- |
| PR 2 (tap it, change it) | worktree-agent-a3a11bbb640c38638 (live worktree, agent a3a11bbb640c38638) | whole branch | becomes feat/tap-it-change-it |
| PR 3 back end (Quick changes data) | worktree-agent-a06a8576a46f3420c | 4ba7adc 16bbb28 | based on main 42397e9 |
| PR 4 back end (hours, timed) | worktree-agent-a5021aa1adc461d61 | 8c849bd 9e2fa23 efeb839 cd01492 5346ad0 c00f0af 1dda70a 91a2141 30e2c01 | report pr4-backend-report.md |
| PR 5 back end (lists, dates, reviews, price) | worktree-agent-ab6ebcd94cb145cf5 | a1b6c7b 8d41686 db496b4 3f9d821 03588df c1ae029 c49129d | sits on PR 2's Task 1 commits; report pr5-backend-report.md |
| PR 6 back end (photos, post body, AI routes, batch add, files cap) | worktree-agent-a874cab920e72b9dc | 5b18b45 9701792 1836122 e6ffa52 debf1ec 1e4c84f b23ec8a f0a040b 589a470 | holds PR 5's back end too (merge f39a014 shows the six conflict resolutions); reports pr6-backend-report.md, pr6-batch-report.md, pr6-files-cap-report.md |
| PR 7 back end (nudges, note line, demo rules, docs) | worktree-agent-ad86c40fa1b87aaf6 | 2bb9043 1b04ff8 c34314a 1151d5c d5e3c60 979ba7a d0d571f 443441e | holds PR 4's back end too (it calls saveClosure); reports pr7-backend-report.md, pr7-note-report.md |
| PR 8 back end (pristine: words, fit, links, looks) | worktree-agent-a76f19b61a99f819a | 6f69c64 fb73f8a 15224d6 d654170 b972086 cf3f4c8 284d2c8 2054b80 b881ade | based on main 42397e9; report pr8-backend-report.md |
| Carry into PR 2 | worktree-agent-ad324a3aeafca307e | 3ad7bcf | the test server's error text (missed #130's merge) |

Merged already: #126 (PR 1), #127 (PR 4b), #130 (owner page forms). main = 46a2bcf.

Order of the remaining pull requests: 2, then 3, 4, 5, 6, 7, 8, then 9 (the final round, from the session branch
claude/eloquent-gauss-4hb3bn). PR 6 needs PR 5 on main first; PR 7 needs PR 4 on main first.
