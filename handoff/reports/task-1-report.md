# Task 1 report: the sample page

Status: DONE_WITH_CONCERNS. One brief check (tapping the hours) cannot pass without an editor change; see Concern 1.

Worktree: /home/user/site-template/.claude/worktrees/agent-aca6dcdd1b684b894
Branch: worktree-agent-aca6dcdd1b684b894 (from c6f565c)
Commits: 43fb628 (data and checks), 1a1df4b (page, renderer, frame, routes), 8b9fc3a (build file, demo layer, browser spec)

## What was built
- `src/content/sample-site.ts`: `SAMPLE_PATH`, `sampleSite`, `sampleEvents(today)`, `samplePosts(sitePosts)`. "Example Bakery", 12 sections in the brief's order.
- `/blocks/sample` in its own route group `src/app/(sample)/`. Noindex, in `noindexRoutes` (so the a11y scan covers it), not in the sitemap or Lighthouse.
- Optional `business`/`notice` props on SiteChrome, Header, Footer, Logo, Notice. `marked` on BlockView and BlockProps.
- `finish-build.mjs`: `trySamplePage` writes `_try-it/pages/blocks--sample.json` with `docs` and `site`, never in a production build. The page goes with the existing `blocks` folder removal (now tested).
- Demo layer: a page file's own `docs`/`site` win, and that page's draft is kept under `hl-try-draft:/blocks/sample`.

## Tests
- TDD red, then green: sample-site.test.ts failed (module not found), then 8/8. finish-build.test.mjs had 4 failing, then 56/56. sample-page.spec.ts was written after the code, not first.
- `npm run check:fast`: passes. (Its first run failed one guard in try-it.test.ts, "only ever fetches..."; I changed my code to keep literal fetch addresses, not the test.)
- `sample-page.spec.ts`: 10/10 (5 tests, desktop and mobile). Covers axe, console errors, 10 kinds of thing opening a sheet that can change them, hours, draft isolation both ways, Reset, Exit, one-page site.
- Whole Playwright suite, in two parts. Part 1 hit the config's 13 minute `globalTimeout` on this machine's two workers: 554 passed, 45 skipped, 279 did not run, no test failed, exit 1 because of the timeout. Part 2 ran the remaining phone files: 289 passed, 17 skipped, exit 0. There was no single uninterrupted green run.

## Production build comparison (WORKERS_CI=1 WORKERS_CI_BRANCH=main, against origin/main b20826d)
- Same 58 non-static files and same 46 files under `_next/static`; every static file identical by content.
- Every HTML and txt file byte-identical once the build id is masked (chunk names were NOT masked; they match).
- Only other difference: `site-version.json` (its build time). No mention of the sample anywhere in the output.
- The branch build was made before the last small edit to the demo script (literal fetch addresses). That script is not in this production build, as try-it is off.

## Decisions
1. `BlockRenderer` takes an optional `own` ({ business, items }) and the page uses it, rather than calling BlockView per block itself. This keeps the hidden-section stand-ins, the button look examples and the spacing the editor relies on.
2. The header/footer logo is still the site's brand logo when it has one; only the name comes from the sample. The Style screen edits the site's brand too.
3. Exit clears every `hl-try-draft*` key; Reset clears only the current page's.
4. A new page on the sample may use an address the template already has (e.g. /about), as the sample is a one-page site.
5. Voice in the sample's `docs` is empty.
6. The latest-posts section has no "all posts" link, as a site may have no /blog.
7. `sampleSite.items.events` holds placeholder 2099 dates; always use `sampleEvents(today)`.
8. Commits carry the Co-Authored-By line for Claude Opus 5.6, the model that did the work and the one the session's attribution rule gives, not the Fable 5.2 line in the task prompt.

## Concerns
1. Hours: a tap on them opens "These words are part of the section's design, so they can't be changed here." The editor has no slot for `/hours`; main has the same behaviour, and the plan says no editor screen changes in PR 1. The spec instead taps the hours, goes to Business, changes Saturday and sees it on the page. The brief's "hours sheet is not the can't-be-changed one" is NOT met. The tap harness should expect this.
2. The sample shows the template's yellow [[placeholders]] in the footer tagline, owner name and region, and in the post card (the template has a live placeholder post). The menu is the template's too. A first-time-owner session would see these. Fixing it needs more frame props, or the sample's own posts.
3. On a site with no posts, the two sample posts link to /blog/<slug> pages that do not exist.
4. docs/EDITING.md and AGENTS.md do not mention the page yet; not in this task's file list.
5. package.json changed (test:worker glob), for the "Needs your eyes" line.
6. `rm -r out` was blocked by the repo hook in this worktree; I did not work around it and used `npm run build`, which replaces `out/`.

# Fix round 1 (commit ce02d8c, on top of 1b7664b)

This replaces decisions 2 (in part) and 6's posts context, and closes concerns 2 and 3 above.

## Changes
- Frame: one optional prop, `own` (type `OwnFrame`, `src/components/layout/own-frame.ts`), replaces the separate `business` prop on SiteChrome, Header, Footer and Logo (Notice keeps `notice`). It carries business, notice, tagline, owner and region line, menu, and the logo's link. Absent means the site's own, as before.
- The sample has its tagline, "A. Baker · Sample City", one menu entry "Home" to /blocks/sample (header and footer), no legal links (the privacy link is gone), and its logo links to /blocks/sample instead of the template's "/". A site's logo image, if it has one, still shows.
- The demo's page list names the page "Home" too.
- Posts: always the sample's own two, `sample-holiday-orders` and `sample-new-rye`. `samplePosts` had nothing left to choose, so it was removed rather than kept. Their cards lead to missing pages (noted in the code; docs still to do).
- Hours test unchanged.

## Tests
- sample-site and finish-build unit tests: 64/64. `check:fast` passes on the commit.
- sample-page.spec.ts and site.a11y.spec.ts: all pass on both projects, including the new test (no "[[" in any text, hidden text included; no header or footer link except /blocks/sample, tel:, mailto: and the sample's social links; two posts). It checks 1280 and 375 wide, the projects' widths.
- The hero and closing buttons, in the page body, still link to the contact page.
- I also ran tap-budgets.spec.ts (not asked): 2 failures, jobs 4 (fix-words) and 5 (swap-photo), "can be done now, in 4 taps: lower the ceiling from null". That is the harness noticing the page now exists; tests/a11y/taps/ceilings.ts is another task's file, so I left it.

## Production build: NOT fully unchanged, and not because of this task
- Baseline: the round 1 branch production build, already shown identical to origin/main (still b20826d); main itself was not rebuilt.
- Same 58 files; every HTML and txt file identical once the build id and the stylesheet's file name are masked. 45 of 46 static files identical.
- The stylesheet has one new rule, `.whitespace-nowrap{white-space:nowrap}` (38 bytes). Tailwind scans docs/, and the only place that word appears in the repo is docs/superpowers/plans/2026-12-22-edit-mode-build-12-pr4b.md line 54, which came in with the merge.
- Fix: reword that line (for example "a class that keeps the price on one line"). I did not edit the plan, as it is yours. Specs and plans should avoid naming Tailwind classes that the site does not use yet.

# Fix round 2 (commit f253c70, on top of the merge at 3a7cdd4)

1. Frame: `sampleSite.frame` holds the whole frame object (type OwnFrame); the layout only passes it on. The separate tagline, owner, region and menuLabel fields are gone; finish-build reads the page's menu name from the frame.
2. Logo: with an own frame the text name is always used, never the site's logo image. Checked by type and by reading; the template has no logo, so no test shows a site with one. This reverses round 1's "a site's logo still shows".
3. Spec: one h1; first Tab stop is the skip link; at phone width, one open answer and then the open menu, each scanned with axe.
4. Alt text: the blue pot now reads "A blue pot with three sticks in it, beside two stacked stones on a sunny table". I looked at all six pictures; the other five were right.
5. Demo: on a page that stands for its own site, a "Your changes" row on a new page carries no link (the "no link" option). New browser assertions cover it; with the fix removed they fail at both widths (2 links instead of 1).
6. `can.reviews` comment names PR 5's reviews switch as its reader and says what it means.

## Tests
- `check:fast` passes on the commit.
- sample-page, site.a11y, try-it and try-it-sections specs, PW_NO_CAP=1: 85 passed, 5 skipped, 0 failed.

## Production build: unchanged
- The stylesheet is identical again, now the plan is reworded. All 46 scripts, styles and other static files are identical by content, the 58 other files have the same names, and every HTML and txt file is identical once the build id is masked. Only site-version.json (build time) differs.
- Baseline as in round 1: the build already shown identical to origin/main (b20826d, still main's head); main was not rebuilt.

## Seen, not changed
- In the ordinary demo (not the sample), a row for a change on a new page is still a link, and its address has no page on the site, so following it from another page should lead to the 404. This is from reading the code, not run. It is on main too and I kept the fix to pages with their own `site`, as asked. Dropping the `T.own` condition would cover it.
