# PR 3 (Quick changes), Tasks 1 and 2: the data and Worker half

Status: done. Not pushed.
Worktree: /home/user/site-template/.claude/worktrees/agent-a06a8576a46f3420c
Branch: worktree-agent-a06a8576a46f3420c (on main 42397e9)
Commits:
- 4ba7adc feat(edit-mode): what a site can do, and where each job goes
- 16bbb28 feat(edit-mode): Quick changes in the state answer, the demo's files and the owner page

Neither editor script (script.ts, try-it/script.ts) was touched. The POST guard and `pageHeaders` in owner-routes.ts were not touched.

## Built

Task 1
- `src/edit-mode/capabilities.ts` (+ test): `siteViewOf`, `capabilities`, `jobsFor`, `quickJobs`, `quickOrder`, `quickOrderProblems`, `jobFragment`, `quickCardJobs`, `reviewsOn`, types `SiteView`, `SiteFlags`, `Where`, `QuickJob`. It imports only jobs.ts and site-view.ts.
- `src/edit-mode/jobs.ts`: type `Go` and `go` on all 33 jobs, one line per job.

Task 2
- State answer `jobs`; snapshot reads the optional `src/content/quick-changes.json` with the settings.
- `GET /owner/edit?job=&date=`.
- Owner home card (`quickCard(jobs)` in owner-page.ts, one insertion point in `renderOwnerHome`).
- `EditorConfig` gains `booking`, `giftCards`, `reviews`; new editor method `quickJobs()` returning `{ list, doable }`.
- `check:content` judges the order file; change scope labels it tier 3 (it already fell to tier 3 by the catch-all).
- finish-build: `jobs` in `out/_try-it/site.json` and in the sample page's own `site`.

## The shape of `jobs`

`{ id: string; words: string; go: Go; where?: { page: string; block: number } }[]`, already filtered to what the site can do and already in display order (first 8 first, the rest under "More things you can do").

`Go` is one of `{ screen, focus? }`, `{ add: Need }`, `{ point }`, `{ ask }`.

- State answer: `state.jobs`, only on `/owner/edit/state` (not `/status`).
- Demo: `/_try-it/site.json` is `{ pages, jobs }`; `/_try-it/pages/blocks--sample.json` has `site: { pages, jobs, can: { reviews: true } }`.

| job | go | where comes from |
| --- | --- | --- |
| closed-day, regular-hours | screen business, focus "/hours" | none |
| announcement | ask "Put an announcement at the top that says " | none |
| fix-words, about-story | point words | none |
| swap-photo | point photo | first photo |
| change-price | point price | first price |
| contact-details | screen business, focus "/phone" | none |
| social-links | screen business, focus "/social" | none |
| areas-served | screen business, focus "/serviceArea" | none |
| gallery-photos | add gallery | first gallery |
| add-review | add reviews | first testimonials |
| services | add services | first highlights or price-list |
| team-member | add team | first team |
| special-offer | point words | first offer |
| question-answer | add faq | first faq |
| write-post | screen post | first latest-posts or post-index |
| add-event | add events | first event-list |
| price-list-item | point price | first price-list |
| button-words, book-now | point button | first button |
| add-video | add video | first video, video-grid or video-list |
| replace-pdf | point button | first link to /files/ |
| hide-and-show | point section | none |
| menu-links | screen menu | none |
| new-page | screen new-page | none |
| hiring | point section | first hiring |
| before-and-after | add beforeAfter | first before-after |
| booking-days | ask "Stop bookings on these days: " | first booking |
| catalog-piece | point price | first catalog |
| gift-card-amounts | ask "Change the gift card amounts to " | first gift-card |
| logo-colors | screen style | none |
| search-text | screen search-text | none |

## GET /owner/edit (303, cookie set as before)

| request | Location |
| --- | --- |
| no job | `<to or />` |
| `job=<doable id>` | `<to or />#hl-job=<id>` |
| `job=list` or `job=changes` | `<to or />#hl-job=list` / `#hl-job=changes` |
| `job=closure` | `<to or />#hl-job=closure` |
| `job=closure&date=2026-12-24` | `<to or />#hl-job=closure&date=2026-12-24` |
| `job=closure&date=<not a real date>` | `<to or />#hl-job=closure` (only the date is dropped) |
| `date` with any other job | date dropped |
| unknown id, job the site cannot do, or site unreadable | `<to or />` |

- When a job is carried, a `#...` already in `to` is cut off. `to` is judged exactly as before.
- A job the order file leaves out is still accepted (the file arranges the list; it does not switch jobs off).
- Cross-site requests behave as before: the "Open Edit mode" link keeps `to` only, so `job` and `date` are lost there. If the monthly note or an email is ever meant to link to a job, that link needs adding.

## Owner-facing words added

- Owner page card heading: "What do you want to do?"
- Owner page card last link: "More"
- The card's job links use the jobs file's words, unchanged.
- Ask line fill-ins (note the trailing space): "Put an announcement at the top that says ", "Stop bookings on these days: ", "Change the gift card amounts to "

Builder-facing only:
- `src/content/quick-changes.json holds one list of job ids and nothing else: { "jobs": ["closed-day"] }.`
- `src/content/quick-changes.json: there is no job "<id>". The ids are in src/edit-mode/jobs.ts.`
- `src/content/quick-changes.json: it names "<id>" twice.`
- Change scope label: "the order of the Quick changes list"

## Decisions, and what Task 3 must know

1. **The demo's `trySite()` drops `jobs`.** It turns site.json (or `page.site`) into a list of pages only. Task 3 must read `jobs` from the raw file (through `tryOwnOr("site", ...)`, so the sample page's own `site` wins) or carry it into the demo's state answer.
2. `where.block` is the index in the page file (the `data-hl-b` number). `where` is from published pages, never the draft. Hidden sections and archived pages do not count.
3. `add` jobs with no Add today: the New screen never offers a testimonial (`reviews`), and a single `video` or `video-grid` section has no Add (only `video-list` is a collection). Fall back to scrolling to the section and opening it.
4. "post", "menu", "new-page", "style", "search-text" are screen names, not existing view ids; Task 3 maps them to today's screens. "hours", "closure" and "announcement" are in the type for later PRs and used by no job yet.
5. A thing is found by shape in a live section's content: photo = `src` + `alt`; price = a non-empty `price` field; button = `label` + `href`; PDF = `href`/`url` starting `/files/`. Photos that live only in items (team, posts) do not count. Task 3's rings for "price" should use the same rule.
6. Booking, gift cards and catalog need the setting AND that section on a live page. Gift cards means `payments` is set; catalog means catalog editing is on. `blog` means a live page shows posts.
7. Reviews: `reviewsOn()` in capabilities.ts returns `false`; the branch that adds `editor.editMode.reviews` changes that one line (it is already passed `editor.editMode`, under an eslint-disable comment to remove then). The sample page has reviews on.
8. The plan says `?job=` is passed on as `sessionStorage`; per the task message it is the URL fragment instead. Task 3 reads `location.hash` and removes it.
9. No docs changed. Task 4 should also add `src/edit-mode/jobs.ts` and `capabilities.ts` to AGENTS.md's list of `src/` modules the Worker may import (the Worker now imports both).
10. A card test on the template uses fixtures shaped like the starter pages, not the real page files, so a client site's own pages cannot fail it.

## Tests

- `npm run check` (before this: `check:fast` before each commit): worker 2632 pass, 0 fail; scripts 1059 pass, 0 fail; content, design, config, process and typecheck pass; lint 0 errors, 2 warnings in files this work did not touch (owner-note-sources.test.mjs, showcase-record.mjs); production build succeeded.
- `PW_PORT=4836 PW_CHROME=/usr/bin/google-chrome PW_NO_CAP=1 npx playwright test tests/a11y/owner-page.spec.ts --trace off`: 72 passed.
- Call budget (limit 25): `GET /owner` 10 calls (GitHub 9, was 6); `GET /owner/edit?job=` 5; the state answer 9 calls (10 with a change in flight).
- Card screenshot at 390: /tmp/claude-0/s/141306131677/scratchpad/pr3be-card-390.png

## Production comparison (`prodcmp.sh ... pr3be`)

```
{ "files": { "base": 104, "head": 104 }, "onlyBase": [], "onlyHead": [], "differ": [], "staticDiff": {} }
```

## Concerns

- The owner page now reads the site's pages and settings from GitHub on each load (cached by file sha in KV). If that fails, the page renders without the card.
- On a 390 by 844 screen "Edit this site" now starts near the bottom of the first screen (seven full-width links come first), because the plan places the card above the tiles. Worth a look in the Task 4 design critique.
- Not run: the rest of the a11y suite (no editor script changed).
