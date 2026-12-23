You are building the "Quick changes" screen of the in-page owner editor ("Edit mode") in the repo huston-logic/site-template: Tasks 3 and 4 of one plan. The data half (Tasks 1 and 2) is finished on a local branch; you replay it and build the screen on top.

## Read first, in this order

1. /tmp/claude-0/s/141306131677/scratchpad/briefs/screens-common.md: the rules every screen builder follows here (how the editor is put together, owner words, how to run things on this machine, the report). It binds you.
2. `docs/superpowers/plans/2026-12-22-edit-mode-build-12-pr3.md`: the header (Global constraints, Review focus) and Tasks 3 and 4. The exact owner words are there; use them verbatim.
3. `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md`, sections 8.1 and 11.
4. /tmp/claude-0/s/141306131677/scratchpad/reports/pr3-backend-report.md: what Tasks 1 and 2 built (the shape of `jobs` in the state answer and the demo's files, `capabilities`, `go`, the owner home card, the Location the GET produces).

## Set up

You are in a fresh git worktree at the newest `main` (run `git fetch origin main` and `git merge --ff-only FETCH_HEAD` to be sure). Then replay the data half: `git cherry-pick 4ba7adc 16bbb28` (from the local branch worktree-agent-a06a8576a46f3420c). Resolve conflicts keeping both sides' intent (main has moved: the tap flow landed, `owner-routes.ts` and `owner-page.ts` changed, AGENTS.md changed); then `npm ci`, `npm run sync:config`, `npm run check:fast`, and commit. List each conflict and its resolution in your report. Your port is 4841. Screenshots go to /tmp/claude-0/s/141306131677/scratchpad/pr3/shots/.

## What to build (the plan's Tasks 3 and 4, with these decisions)

- Your layer is `worker/editor/edit-mode/layers/quick.ts` with its demo twin `try-it/layers/quick.ts` (both exist, empty; the marker `/*HL_QUICK*/` is already in the script).
- **The bar's "More" button becomes "Quick changes"**, first in the bar whether or not there are changes. It opens the sheet titled "What do you want to do?": the ask line first (placeholder "Say it in a sentence…", the microphone; not focused on touch), then the doable jobs as buttons in the owner's words (at most eight), then "More things you can do" (the rest, in the same screen), then one last plain row "Everything else" that opens today's More (the tiles), so nothing that was one tap from the bar gets further away. The bar is never more than two rows at 390 and at 320 wide; Publish stays last and is the one filled button. More (from a thing) gains "Quick changes" as its first row.
- **Choosing a job** does what its `go` says (the plan's Task 3 has each kind). A job whose thing is on another page goes there, keeps the job for one page load only, scrolls the thing into view and opens it; it is dropped, never replayed, on any later page.
- **The job arrives from the owner home as a URL fragment**: `#hl-job=<id>` and optionally `&date=YYYY-MM-DD` (Task 2 made `GET /owner/edit?to=&job=&date=` produce it). The editor reads it once when it starts, removes it from the address (`history.replaceState`), and opens the job. Ids it must understand: every job id in the state's `jobs`, `list` (opens the Quick changes screen), and two reserved ids that another pull request's question card emits: `changes` (open Your changes) and `closure` (until the hours pull request lands: open the Business screen at the hours, as a tap on the hours does today; keep the date on the context for the later screen to use). An unknown id, or a job this site cannot do, opens Edit mode plainly.
- **A fix in Task 2's work**: the cross-site "Open Edit mode" page keeps only `to`. It must also carry a checked `job` and `date` through to the same Location.
- **The demo**: `trySite()` drops `jobs`; read them from the demo's site file (and the sample page's own `site`). In the demo every job goes somewhere on the sample page or says in one line what it does on a real site; nothing is a dead end.
- **The owner home card** (built in Task 2) pushes "Edit this site" down on a phone. Make the layout at 390 wide: the "Edit this site" tile first and full width, then the card "What do you want to do?" with four jobs and "More", then the other three tiles. At 1280 keep whatever reads best; show me both in pictures.
- **Jobs with no Add of their own yet** (a review, a single video): keep the fallback the report describes; a later pull request gives lists their Add.
- AGENTS.md: add `edit-mode/jobs.ts` and `edit-mode/capabilities.ts` to the list of `src/` modules the Worker may import, and two sentences on Quick changes in the Edit mode paragraph. Docs as the plan's Task 4 says.
- **Do not** run first-time-owner sessions and **do not** open the pull request or push: I do those. Stop after the plan's Task 4 checks (job scripts and ceilings for the jobs whose shortest way is now Quick changes, `npm run report:taps`, the new numbers in the spec's section 11 in a column "After PR 3", docs, `npm run check`, the whole browser suite, the production comparison, your own look at the pictures).

Report: /tmp/claude-0/s/141306131677/scratchpad/reports/pr3-screens-report.md.
