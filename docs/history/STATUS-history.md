# Status: site-template

Business priorities live in the Google Doc "00 Huston Logic: Source of Truth"; this file is the repo's status.
Rules for keeping it: CLAUDE.md, "Status and source of truth". Task list for the Nov 18 autonomous run: `docs/PLAN.md`.
Last verified with `gh` on 2026-11-22.


## Last run: owner home look and Edit mode on by default (2026-12-20)

Process run of Grant's brief of 20 December. Opus planned, wrote the design direction, critiqued screenshots and reviewed; Sonnet implemented;
Haiku wrote the Edit mode docs. Design: `docs/superpowers/specs/2026-12-20-owner-home-look-design.md`.
- **#118** (merged, every required check green): the owner home, sub-pages, guide (screen only) and notes restyled from `editor.pageColors`;
  critique at 390 and 1440 found 5 things, the reviews 4 (contrast fallback, 4-digit colors, the notes' hex guard, dead CSS); all fixed.
- **#119** (auto-merge queued): Edit mode on by default; editor-off builds pixel-identical (22 of 22), `_headers` and `wrangler.jsonc` unchanged; provision
  plan and "left for you" list match; reviews found 2 provision gaps and a stale docstring, fixed.

| Measure | Value |
|---|---|
| Wall-clock time | about 07:30 to 09:05 UTC, with a 30-minute pause for usage |
| Commits | 6: 3 in #118, 2 in #119, 1 here |
| Time in checks | about 25 minutes (`check:fast` 5 times, 3 full checks, owner a11y specs 3 times, the pixel-identical gate) |
| Time waiting on CI | about 25 minutes for #118, in parallel with #119's reviews |

## Last run: catalog editing in Edit mode (2026-12-20)

Process run of Grant's brief of 20 December. Opus planned, reviewed and wrote the design; Sonnet implemented (up to three in parallel
worktrees); Haiku wrote the docs. Spec and plan: `docs/superpowers/specs/2026-12-20-catalog-editing-design.md`, `plans/2026-12-20-catalog-editing.md`.
- **#110** (merged, every required check green): pieces by tapping, new draft pieces, hide, unavailable, the visitor price in one module, try-it.
- **#111** (merged, green): the Prices screen, a piece's prices and option groups, a check before saving. CI caught a test tapping too early: fixed.
- **#112** (merged, green): bulk price asks, the try-it sample, `docs/EDITING.md` (Edit mode catalog, port notes, the phone check), this file.
- Three reviews per PR and a screenshot critique; about 40 findings fixed. No dependency, threshold or money-path change. Needs Grant 0, 38, 51 corrected.

| Measure | Value |
|---|---|
| Wall-clock time | about 00:30 to 03:40 UTC (all three merged) |
| Commits | 22 across #110 to #112, plus this one |
| Time in checks | about 1 hour (`check:fast` per commit, 4 full checks, the catalog and ask browser specs) |
| Time waiting on CI | about 40 minutes, in parallel with the next PR's work |

## For the master (to 2026-12-20)

- A site with a catalog can let its owner add pieces and change prices by tapping in Edit mode, with no help from Huston Logic; it is off until Huston Logic turns it on.
- The owner can change a piece's name, description, photos, filters, option groups and prices, hide it, mark it unavailable, or add a new one as a draft; nothing is ever deleted.
- Every price change shows what visitors will pay before anything is published, refuses an impossible price in plain words, and warns before a change that moves 10 or more prices.
- Bulk price changes can be asked for in words ("raise every 14K gold price by 5%"); the editor says how many prices move before building it.
- A piece marked unavailable stays in the gallery with a tag and cannot be quoted.

## Last run: ask from anywhere, edited videos, hustonlogic.com showcase (2026-12-15)

Process run of Grant's brief of 15 December, three stages; Opus planned and reviewed, Sonnet implemented (two in parallel).
- **#104** (merged): the ask line atop every sheet, the tapped field as context, free commands, the microphone, the greyed demo
  line. A11y suite locally 756 passed, 0 failed; 14 review findings fixed.
- **#105** (merged): `showcase:record` from `src/content/showcase-script.json`: cards, arrows, a punch-in and cuts drawn by the
  recorder only; 9:16 and 16:9, about 37 s. CI caught the header chip's clear button below the tap size at 375 wide; fixed.
- **Stage 3:** ghuston/huston-tech-website#102 (open, stacked on its #101; details in its STATUS).

| Measure | Value |
|---|---|
| Wall-clock time | 03:04 to about 06:50 UTC |
| Commits | 16 across #104 and #105, plus this one |
| Time in checks | about 1.5 hours across both repos (full checks, the a11y suite four times, recordings, Lighthouse) |
| Time waiting on CI | about 25 minutes, in parallel with other work |

## For the master (to 2026-12-15)

- Owners have one home at /owner with four tiles: Edit this site, Your guide, Your notes and Connections (read-only).
- Every client gets a guide to their own site at handoff, as a page and a PDF, built from its settings, in the site's own voice and with examples only of what the site has; the plans (Standard $17, Plus $39 a month) are words in one file per site, and a free plan reads as included.
- Each owner gets one short monthly note (site health, people who reached out, what changed); Plus adds search and ad results read from Google Analytics and Search Console. Sending is not built yet.
- Edit mode's rule, decided 12 December: it empowers and warns, it does not restrict; a limit stays only where it costs AI money, protects visitors or protects security.
- Owners can add, take out, reorder and hide any repeated items (steps, cards, questions) and hide any section; hidden things are kept and never shown to visitors.
- Words that appear in several places can be changed in one place or everywhere, as one step; a medium ask says whether it reaches one page or the whole site.
- Events is a new building block (off by default); an events page can be asked for, and connecting a calendar goes to Huston Logic as a one-time setup.
- Owners type or speak what they want in one line at the top of every editing sheet; undo, hide, move and similar commands cost no credit, and every ask shows each thing it changed, with Undo.
- Every "Send this to Huston Logic" offers one optional box for anything else the owner wants Grant to know.
- The monthly note counts each booking and order exactly once, and lists changes in plain words from each PR's "Owner note:" line.
- A site can turn on gentle motion (hero entrance, arrive on scroll, press states); it is off unless Huston Logic turns it on.
- The showcase videos are now short edited videos (big words, arrows, zooms, cuts) made from one script file per site, vertical for phones and wide for computers.

## Last run: owner home, handoff guide and monthly note (2026-12-14)

Process run from Grant's brief of 13 December, stage 1 of 3 (then Structural Integrity Engineering, then hustonlogic.com). Opus
planned, reviewed and merged; three Sonnet implementers in parallel worktrees; PRs one at a time from the session branch.
- **#95** the owner home: four tiles, read-only Connections, `/owner/guide` and `/owner/notes` served from `out/_owner/` behind the
  sign-in (public `/_owner/` is a 404). **#96** the handoff guide (`handoff.json`, nine sections, cover, DRAFT marks, print and PDF,
  try-it stills). **#97** the monthly note (`npm run owner-note`, GitHub, counts, credits and Google readers with provenance;
  monthly counts in `EDITOR_KV`; review fixes to the guide).
- **#98** words that read wrong on a real site, found by building Dylan's guide and note: "added to your site", not "went live"; no tapping tip while Edit mode is off; page names without the " | Business" ending; upkeep counted but not listed for the owner.
- **Caught and fixed:** CodeQL flagged a hand-escaped regex in a test (#95); the guide's bare file names would have resolved
  outside `/owner/guide/`; the guide promised credits and an Edit mode step while they were off.
- **Proof:** an editor-off production build of each PR is identical to `main` file for file (ids normalized). Visitors get nothing new.

| Measure | #95 | #96 | #97 |
|---|---|---|---|
| Wall-clock time | 01:18 to 01:54 UTC | 01:20 to 02:05 | 01:20 to see the PR |
| Commits | 5 | 4 plus the merge | 4 plus the merge |
| Time in checks | about 6 minutes | about 5 minutes | about 5 minutes |
| Time waiting on CI | 17 minutes (one CodeQL fix) | 9 minutes | see the PR |

For the master lines moved here on 2026-12-14 (unchanged):

- A tap now picks the most specific thing under the finger; when several things are there, the sheet lists them under "Something else here?".
- While typing, bold shows as bold (never symbols); only the formats a site allows are offered, and no per-word colors, sizes or fonts.
- An AI plan that answered but could not be used keeps its credits; credits come back only when the AI service itself failed.

## Current state

- **Repo:** `huston-logic/site-template`, a GitHub template (`is_template` is true). Default branch `main`, ruleset
  "Protect main" active, "Allow auto-merge" on.
- **Live:** not checked from the repo. Whether Cloudflare Workers Builds is connected to the template itself is not
  recorded here; client sites deploy from their own repos.
- **Merged:** PRs #1 to #21, all merged except #3 (Dependabot, closed unmerged). Includes the generic starter (#6), the
  generic contact Worker with Apps Script writer and `docs/SECRETS.md` (#10), Organization JSON-LD (#8), the redirect
  slot (#9), the pipeline docs, ruleset export and launch checklist stub (#11), the dependency bumps (#13, #15), the
  installed hook and settings changes that allow `gh pr merge --auto --squash` (#16), the CLAUDE.md cleanup (#17, #18), the STATUS.md format with the CLAUDE.md "Status and source of truth" rules (#19), the change scope check and change report, steps 1 and 2 of the client change requests plan (#20), and hidden camera and location data stripped from client images plus a blocking alt text check (#21).
- **Open:** #22, the `change-scope` and `change-report` CI jobs (proposed in #20, copied into
  `.github/workflows/ci.yml` by Grant). Until it merges, no scope, image-data or alt text check runs on pull requests.
  The jobs are not required checks. No other open PRs.
- **Still open per `docs/TEMPLATE.md`** (that file's PR table may lag the merged PRs): template README polish, and
  deciding which Huston content rules in AGENTS.md stay as template defaults.

## Changelog

- 2026-11-17: #1 generic template identity and `docs/TEMPLATE.md`; #2 remove `engine-strict` so Dependabot's npm 12 can
  update; #4 `site.config.ts` with `sync:config` and `check:config`; #5 CI runs `check:config`. #3 (Dependabot) closed.
- 2026-11-18, autonomous run, product code: #6 generic starter site; #8 Organization JSON-LD on the homepage only;
  #9 redirect slot and `check-redirects`; #10 generic Worker, Apps Script Sheet writer, `docs/SECRETS.md`.
- 2026-11-18, autonomous run, docs and tooling: #7 run rules, PLAN.md, STATUS.md; #11 ruleset export, pipeline docs,
  launch checklist stub; #12 and #14 STATUS updates; #13 `@lhci/cli` 0.16.1 and Playwright 1.65.0 (one-time 7-day
  exception, below); #15 Dependabot npm group bump.
- 2026-11-18, owner install and cleanup: #16 hook, settings, agent and workflow changes hand-copied by Grant; #17 generic
  package description and CLAUDE.md matches the installed hooks; #18 note that new repos need "Allow auto-merge".
- 2026-11-21: #19 STATUS.md rewritten into four sections, CLAUDE.md gets the "Status and source of truth" rules.
- 2026-11-22: #20 `scripts/change-scope-rules.mjs`, `check-change-scope.mjs` (`npm run check:scope`) and `change-report.mjs`
  (`npm run report:changes`) with tests (`npm run test:scripts`), `docs/CHANGE-SCOPE.md`. No new dependencies.
- 2026-11-22: #21 `npm run strip:images` (`scripts/strip-image-metadata.mjs`, `image-metadata.mjs`) removes EXIF,
  GPS, XMP, IPTC, comments and thumbnails from jpg, png and webp without re-encoding; `check:scope` fails a `change/` branch
  whose images still carry them or are not used with real alt text (`scripts/image-alt.mjs`); the change report lists each
  image with its alt text. Pure Node, no new dependencies; STATUS.md corrected for #20.
- 2026-11-22: #22 `change-scope` and `change-report` jobs added to `.github/workflows/ci.yml` (Grant hand-copied
  them; Claude cannot write workflows). Not required checks; strict only on `change/` branches.

## Needs Grant

In order:

1. Review and merge #22. It only adds the two CI jobs (`change-scope`, `change-report`) to `ci.yml`; the four
   required jobs are unchanged and the new jobs are not required checks. Watch its first run: both jobs run on this PR too.
2. Decide how strict mode is enforced. Today it applies only to branches named `change/...`, so it trusts the branch name
   (limit written up in `docs/CHANGE-SCOPE.md`). The ruleset or CODEOWNERS can close that; I did not touch the ruleset.
3. After 5 clean runs of `change-scope`, and a deliberate-failure proof PR on a `change/` branch, decide whether to make it
   a required check (change the ruleset first, then the workflow).
4. Check that the master doc "00 Huston Logic: Source of Truth" links to `docs/STATUS.md` in this repo (I cannot see the
   Google Doc).
5. Decide the AGENTS.md question from `docs/TEMPLATE.md` section E: which Huston content rules (voice, framework,
   testimonials, pricing) stay as template defaults.
6. For each new client repo made from this template, turn on "Allow auto-merge", apply the ruleset, and set the Worker
   secrets yourself. Steps: `docs/pipeline/client-onboarding-checklist.md`, `docs/SECRETS.md`,
   `docs/ruleset-protect-main.json`, `docs/LAUNCH-CHECKLIST.md` (still a stub headed "Filled in by Grant").

## For the master

- Template: the repo is now a GitHub template; client sites start from it. Auto-merge is on, behind the four required
  checks and CodeQL.
- Decision (Grant, Nov 18): the contact form's Sheet writer defaults to a Google Apps Script web app with a shared
  secret; the service-account writer stays as an option.
- Decision (Grant, Nov 18): the B7b automatic reply was made generic (no "demo" line, biography replaced by a
  placeholder, "Partner" label). `docs/website-plan.md` was not updated.
- Decision (Grant, Nov 18): CLAUDE.md, AGENTS.md, `package.json`, `wrangler.jsonc` and `.gitignore` no longer ask for
  approval; Claude may enable auto-merge only in autonomous runs and only with `--auto --squash` or `--auto --merge`.
- Decision (Grant, Nov 18): one-time waiver of the 7-day dependency rule for `@lhci/cli` 0.16.1 (below).

- Client change requests v1, steps 1 and 2 built and merged (scope check, change report), plus image privacy and alt text
  checks (#21, merged). Still to build: the agent, the Changes page, notifications, the rehearsal on Dylan's site
  and the after-live checks. The scope check is report-only in CI until it has earned "required" (item 3 above); its CI jobs are added by #22 (item 1).
- Decision (Claude, while Grant was away): the tier 1 list excludes `src/content/site.ts`, `providers.ts` and `auto-reply.ts`
  (wiring, not copy). Details and the other judgment calls: the PR description and `docs/CHANGE-SCOPE.md`.
- Decision (Claude, while Grant was away, #21): client photos must be clean of camera and location data and used
  with real alt text to pass on a `change/` branch. Calls made: a phone photo's rotation flag is kept (one EXIF block holding
  only that), because dropping it turns the picture sideways and fixing that needs re-encoding; an image used nowhere, or
  with empty ("decorative") or non-literal alt text, fails and stops for Grant rather than passing; alt text is checked for
  being real, not for being accurate (Grant reads it in the change report).

## Record: one-time exception to the 7-day dependency rule (owner-approved Nov 18)

`@lhci/cli` 0.16.1 (published 2026-11-11 23:40Z) was about 2 hours short of 7 days when PR #13 was made. Grant waived the
rule for that release only, once; its sibling `@lhci/utils` 0.16.1 came with it. Nothing else is waived:
`@playwright/test` and `overrides.playwright-core` 1.65.0 were 13 days old, and the lockfile was written with
`npx npm@12 install --package-lock-only --before=2026-11-11T23:41:00Z`, so no other package newer than the waived
release is in it. Without `--before`, npm picked about 20 transitive versions that were 1 to 6 days old.

## Record: judgment calls from the Nov 18 run

- T3b: `@type` is `Organization` (was `ProfessionalService`). Founder `jobTitle` is built but not emitted, because the
  site does not show `owner.role`. The optional `brand.logo` config key is not a launch blocker.
- T2: Wrangler allows 2,000 characters per redirect rule, so `public/_redirects` says 2,000. The checker's tests run with
  `node --test scripts/check-redirects.test.mjs` and are not wired into CI (workflows are owner-only).
- T4: `sheetTabs` stay "Submissions" / "Preview". `siteEmail` and `schedulerUrl` are `null` in the template, so the
  Worker answers 502 `config_incomplete` until they are set. CodeQL's `js/incomplete-url-substring-sanitization` alert in
  `worker/contact.test.ts` was fixed in the code, not dismissed.
- T1c: Playwright 1.65.0, not 1.65.1 (1.65.1 was 5 days old).
- Branches were made one at a time in the main checkout, not in worktrees. `gh pr merge --auto --squash` was blocked by
  the owner-only hook until #16, so the PRs before it were merged by hand.

## Record: Website process run (2026-11-24, moved from STATUS.md unchanged)

Process run, unattended, from Grant's approved brief. Plan: `docs/superpowers/plans/2026-11-24-website-process.md`.
Opus planned and reviewed; Sonnet wrote the scripts and the hook proposals; Haiku drafted the docs.

- #24: `npm run check:fast` (everything in `check` except the build); `npm run check` is now `check:fast` then
  `build`; `npm run check:process` with 11 tests; Lighthouse `numberOfRuns` 5 to 3 (no threshold touched); STATUS.md
  cut down, old file kept in `docs/history/`.
- #25: `docs/PROCESS.md` (Where facts live, 12 rules, what still stops for Grant, before and after timings);
  `docs/LAUNCH-CHECKLIST.md` moved from `incoming/` (formatting only) and linked from the README; CLAUDE.md "Autonomous
  runs" rewritten; one line at the top of `docs/pipeline/README.md`.
- Owner-only proposals in the scratchpad (Needs Grant, item 2). Hook selftest: 104 cases today, 132 with the
  proposals, none removed.
- Judgment calls: #25 is stacked on #24 because `check:process` needs `docs/PROCESS.md` and a short STATUS.md
  to pass, so #24 carries both. CLAUDE.md lines outside "Autonomous runs" that said "full check on every commit" or
  described the old STATUS changelog were updated to match. The README keeps its site-specific launch items under a
  pointer to the full checklist. No auto-merge was enabled: the brief did not call this an autonomous run.

| Measure | This run |
|---|---|
| Wall-clock time | 16 minutes (13:04 to 13:20, both PRs open) |
| Commits | 10 (5 in #24, 5 in #25) |
| Time in checks | about 5 minutes (the installed hook ran the full check on each commit, plus timing runs) |
| Time waiting on CI | 0: #24's CI ran while #25 was written; nothing waited on it. #24's slowest job, `lighthouse` (3 runs per page), took 3 min 35 s |

## Record: Managed hosting and form routing run (2026-11-24, moved from STATUS.md unchanged)

Process run, unattended, from Grant's approved brief (09 doc items H1 and H2). Plan:
`docs/superpowers/plans/2026-11-24-managed-hosting-and-form-routing.md`. Sonnet planned, built and reviewed; Haiku drafted
the docs; the review-code and review-security agents each read the code branch once.

- #27 (docs): PROCESS.md rules 13 (hosting), 14 (own rate-limit ids), 15 (form contacts); `docs/HOSTING.md` register;
  `docs/OFFBOARDING.md` (not yet rehearsed); managed-hosting changes to the launch checklist (section A, every proof
  kept) and the onboarding checklist; README link.
- #28 (code): `contact.destination`, `contact.pipelineUrl`, `contact.rateLimitIds`; `scripts/config-rules.mjs` (17
  tests); the Worker posts to `<pipelineUrl>/intake` with `INTAKE_SECRET` (16 new Worker tests, plus 1 added after
  review); `secrets.required` follows the destination; docs updated.
- Judgment calls: the hosting fee is not written in the repo (business facts live in the master). Rule 15 is in #27 so the
  two PRs do not both edit PROCESS.md. `contact.rateLimit.namespaceIds` was renamed `contact.rateLimitIds` and the
  template keeps 1001/1002; `check:config` rejects them only once the Worker name is real. Previews never post to the
  real app. The form's other answers are added to `message` (5,000 character cap, the email holds the whole note).
  Review fix: `redirect: "manual"` instead of `"error"`, because the Workers runtime may reject `"error"`; this has not
  been run in a real Worker. Not built: a third destination ("another tool the client names").

| Measure | This run |
|---|---|
| Wall-clock time | about 25 minutes (about 21:15 to 21:40, both PRs open and reviewed) |
| Commits | 7 (2 in #27, 5 in #28) |
| Time in checks | about 4 minutes (`check:fast` per commit, the full check on each push) |
| Time waiting on CI | 0: nothing waited on it. #27's slowest job, `lighthouse`, took 3 min 31 s |

## Record: Pages as blocks run (2026-11-25, moved from STATUS.md unchanged)

Process run, unattended, from Grant's brief. Design: `docs/superpowers/specs/2026-11-25-pages-as-blocks-design.md`
(its rulings are marked "Ruling"). Plan: `docs/superpowers/plans/2026-11-25-pages-as-blocks.md`. Opus designed,
coordinated and reviewed; Sonnet implemented Tasks 1 to 7a; Haiku drafted the client docs and the scope and process docs;
the review-code, review-a11y and review-security agents each read the branch once, and the design critique used
screenshots of `/blocks` at 1440 and 390 wide. One PR (one feature area).

- **No visible change:** the five pages and the thanks page, screenshotted against a build of `main` at 390 and 1440 wide
  (reduced motion), are pixel-identical apart from 1 to 2 levels of 255 inside the soft glows. `main`'s own pictures
  differ by the same amounts between two runs of the same build, so that is gradient rendering noise.
- **Checks:** full `npm run check` passes; the a11y scan passes (50 tests, `/blocks` included; run on Google Chrome);
  Lighthouse is 100 in every category on every page (`/blocks` SEO not asserted: noindex by design).
- **Judgment calls:** pages are JSON (no code in a page file); one-level paths; no colored bands (style guide v3 uses
  glows); the entrance is a 16px rise with no fade, by `IntersectionObserver` (a first scroll-driven version broke
  AGENTS.md's no-scroll-linked rule, and its fade made Lighthouse read faint text); YouTube and Vimeo frame and autoplay
  permissions are on for every site; Lighthouse checks `/blocks` without SEO through `assertMatrix` (existing pages keep
  all four thresholds); the contact-fields module and the route list moved to tier 3; deleting a page file is tier 3;
  the "Flagged for Grant" list and the new-page code grammar were removed (nothing else used it); a video grid always has
  a heading; three-column grids need three items to use three columns; no photo section yet (`docs/EDITING-LANES.md`
  says so).
- **Review fixes:** video play control named for what a press does; video words made plain data (a client may edit
  them); a removed picture now runs the content check; the change report photographs the before side of a new page file
  (needed for conversions); `/404` and `/index` reserved; per-page entrance reset.
- **Not done, noted:** the thanks page's own links (in `contact.ts`) are not checked against archived pages; the change
  report still photographs every page for most component changes (slow, not wrong); the header and footer nav labels
  are written in JSX (older than this run); the README's "Framework step names" row is stale (older than this run).
- **New dependencies:** none.

| Measure | This run |
|---|---|
| Wall-clock time | about 80 minutes (about 12:15 to 13:35, PR open and reviewed) |
| Commits | 13 |
| Time in checks | about 20 minutes (`check:fast` per commit, 4 cold builds, 3 a11y runs, 3 Lighthouse runs, 4 screenshot reports) |
| Time waiting on CI | 0: auto-merge is queued; nothing waited on CI |

## Record: Owner sign-in and chat tools (2026-11-25) run, moved from STATUS.md unchanged (2026-11-25)

Process run, unattended, from Grant's brief. Design: `docs/superpowers/specs/2026-11-25-owner-chat-tools-design.md`
(rulings marked "Ruling", builder-check answers included). Plan: `docs/superpowers/plans/2026-11-25-owner-chat-tools.md`.
Opus designed, coordinated and did the correctness review; Sonnet implemented (the two leftovers and the owner page in
their own git worktrees, in parallel with the editor work); Haiku read the Pipeline app's sign-in and wrote the docs.
Two PRs: #30 (leftovers, merged) and #31 (site editor, open, auto-merge queued).

- **Checks:** full `npm run check` passes (244 Worker tests, 432 script tests, content and design checks, build);
  `npm run test:a11y` passes locally (78, owner page at 390 and 1440 included); the Worker bundles (406 KB).
- **Reviews:** #30: review-code and review-security (1 medium, 4 low, all fixed). #31: review-security (nothing High or
  Critical), review-code, review-a11y, an Opus correctness review, and a design critique of the owner page; all
  findings fixed in two fix waves or recorded as rulings.
- **Judgment calls:** consent page inside the Access-protected `/owner/connect` (no Access for SaaS app); hand-written
  MCP, no SDK; drafts in KV for 3 days, history stays in git; one change in flight; the owner's yes is relayed by their
  AI app (the brief's direction; risk written down); a "clean" auto-merge answer never merges directly (fail closed);
  "Remove the second testimonial" is tested on a highlights list (no testimonial block exists).
- **Speed:** required CI takes about 4 minutes per PR (Lighthouse is the slowest job, 6 pages x 3 runs); yes-to-live is
  that plus the Workers Builds deploy, not yet measured live. The fast lane would cut Lighthouse to the changed pages.
- **New dependencies:** `@cloudflare/workers-oauth-provider` 1.2.4 (exact, 34 days old, Worker only).

| Measure | This run |
|---|---|
| Wall-clock time | about 95 minutes (about 16:20 to 17:55, both PRs open and reviewed) |
| Commits | 24 (6 in #30, 18 in #31) plus 2 merge commits |
| Time in checks | about 10 minutes (`check:fast` per commit, 3 full checks, one local a11y run) |
| Time waiting on CI | about 3 minutes (B5 waited for #30's last checks; other work filled the rest) |

## Record: For the master lines up to the owner sign-in run (moved from STATUS.md unchanged, 2026-11-25)

- Website build rules now live in docs/PROCESS.md in huston-logic/site-template; the master links to it.
- Website docs describe managed hosting and offboarding; template sites can send form contacts to a Pipeline app copy.
- Website pages are now data: each page is a list of designed sections, so most client changes are data a check can verify.
- Clients change their own words, prices, contact details, legal text, links and pages; these no longer wait for Huston Logic review.
- Pages are archived, never deleted, and can be restored.
- A new section design joins a site's library only after the block gate: example, showcase, token and motion checks, and a design review at desktop and phone width.
- Every site can show YouTube and Vimeo videos; nothing loads from those sites until a visitor presses play.
- Clients get a plain "what you can change" guide in three lanes: do it yourself, do it once it is built, Huston Logic builds it.
- Site owners can change their pages by chatting with their own AI app; the site checks each change, shows exactly what will change, and publishes only after the owner says yes.
- Only the owner emails Huston Logic lists for a site can sign in; each site can write only its own pages, in its own repo.
- Requests the site's sections cannot handle are recorded for Huston Logic automatically.
- The block showcase now appears on preview sites only, never on a live site.

## Record: Uploads and photos run (2026-11-25), moved from STATUS.md unchanged (2026-11-25)

Process run, unattended, from Grant's brief. Design: `docs/superpowers/specs/2026-11-25-uploads-and-photos-design.md`
(rulings marked "Ruling", costs, builder-check answers). Plan: `docs/superpowers/plans/2026-11-25-uploads-and-photos.md`.
Opus designed, coordinated, did the correctness review and the design critique; Sonnet implemented seven tasks (three
in parallel git worktrees, then two fix waves in parallel); a Sonnet builder check read the design; Haiku wrote the docs.
One PR: #32 (open, auto-merge queued).

- **Checks:** full `npm run check` passes (349 Worker tests, 478 script tests, content and design checks, build);
  `npm run test:a11y` passes locally (102 passed, 4 skipped; owner page upload states at 390 and 1440); the Worker
  bundles with esbuild (476 KB; the guard hook blocks `wrangler deploy --dry-run`, so esbuild was used instead).
- **Reviews:** review-security (nothing High or Critical; 1 Medium: a PDF name ended by a NUL byte slipped past the
  Worker's scan; fixed with one shared scanner and a parity test), review-code (PDF parity; module state in the change
  list; soft limits), review-a11y (2 High: focus lost during uploads, failures not announced; 5 Medium), and the design
  critique (upload cards too heavy on phones: redesigned). All fixed.
- **Judgment calls:** Cloudflare Images binding for conversion (no dependency, no paid service); one private R2 bucket
  per site; WebP at 1600 px and at most 450 KB, one size (no `srcset` yet); photos named by id in the repo, PDFs by a
  readable slug plus id; previews may show an upload before the yes (the preview link is unlisted); the hero stays
  photo-free (the approved first screen has none); example photos are abstract still lifes drawn locally (no stock
  downloads); daily cap and inbox total are soft limits under concurrent uploads; PDF document properties are kept.
- **New dependencies:** none.

| Measure | This run |
|---|---|
| Wall-clock time | about 55 minutes (about 17:40 to 18:35, PR open and reviewed) |
| Commits | 13 plus 3 merge commits |
| Time in checks | about 12 minutes (`check:fast` per commit and in each worktree, 2 full checks, 2 local a11y runs) |
| Time waiting on CI | 0: auto-merge is queued; nothing waited on CI |

## Record: For the master lines from the uploads and photos run (moved from STATUS.md unchanged, 2026-11-25)

- Site owners can upload photos and PDFs from their phone on their owner page, then ask their AI app to use them.
- Phone photos, iPhone ones included, are made web-ready automatically: right size, fast to load, location and camera data removed; owners never resize or convert.
- Uploads stay private until the owner says yes to a change that uses them; unused uploads are removed after 30 days.
- Every photo on a site needs a description for people who cannot see it; the owner sees it before saying yes.
- Sites gain two new section designs, a photo with text and a photo gallery, and photos on the highlights section.
- Owners can offer a PDF to download from any button or link; PDFs with scripts or attached files are refused.
- Video files are not uploaded; owners add videos as YouTube or Vimeo links.
- Uploads cost next to nothing per site: storage and photo conversion fit Cloudflare's free allowances at expected use.

## Record: For the master lines from the collections and brand settings run (moved from STATUS.md unchanged, 2026-11-25)

- Site owners can keep a blog by chatting: write a post in their voice, save it as a draft, preview it, then publish it.
- Owners can list their videos and podcast episodes (YouTube, Vimeo, Spotify, Apple Podcasts) and show testimonials and their team.
- A testimonial needs a quote and a named person the owner gives; the AI is told never to invent quotes, people or numbers.
- Owners can change their phone, email, address, opening hours and social links themselves; the whole site follows.
- Owners can change their brand color and accent, choose fonts from a short designed list, and swap in a new logo.
- A brand color that would make any text hard to read is refused, with the nearest color that works.
- A brand change is always previewed before the owner says yes, because it changes every page.
- Owners can put up a one-line notice on every page with an end date, and take it down by chatting.
- Spacing, shapes, motion, background colors, SVG logos and new fonts stay Huston Logic changes.
- Where form notes are sent, the booking link and the email settings stay with Huston Logic.

## Record: Collections and brand settings run (2026-11-25), moved from STATUS.md unchanged (2026-11-25)

Process run, unattended, from Grant's brief. Design: `docs/superpowers/specs/2026-11-25-collections-and-brand-design.md`
(30 rulings with costs, builder-check answers). Plan: `docs/superpowers/plans/2026-11-25-collections-and-brand.md`. Opus
designed, coordinated, did the design critique and the final rulings; Sonnet implemented nine tasks (in parallel git
worktrees, four at once) and two fix waves; a Sonnet builder check read the design; Haiku wrote the docs. One PR: #33.

- **Checks:** full `npm run check` passes (554 Worker and shared-module tests, 512 script tests, content and design
  checks, build); `npm run test:a11y` passes locally (110 passed, 4 skipped); `npm run test:lighthouse` passes locally (every page 100 for performance, accessibility, best practices and SEO; the showcase 98, its SEO 69 as a noindex page).
  All seven acceptance sayings are tests in `worker/editor/collections-acceptance.test.ts`. A trial brand change to a
  darker green was built and looked at; a pale mint was refused with the nearest passing color.
- **Reviews:** review-code (3 Medium: notice end date wording, brand changes on a site without previews, a drafts flag
  in the build stamp), review-security (4 Low: header comment, a commit-path allow-list, iframe sandbox parked, a
  comment), review-a11y (5 Medium copy-in-JSX, a link name that did not start with its visible words), the axe scan (2
  more), a local Lighthouse run (a post led by a photo scored 78; traced to the uncompressed test server and queued for Grant), and the design critique (post page without a hero, testimonial hierarchy, team grid, empty card panels on
  phones, thin showcase examples; glows and shadows that ignored the brand colors). All fixed except the parked sandbox.
- **Judgment calls:** one PR (the parts share the editor and the checks); brand values moved from `site.config.ts` to
  `src/content/brand.json`, with `palette.css` and `fonts.ts` generated from it; the owner changes two color roles,
  the rest derive; drafts build everywhere except a Workers Builds production build; one catch-all blog route (a static
  export cannot have an empty dynamic route); 10 posts per page; the auto-reply email and owner page keep their own
  colors; the OG image keeps Outfit; the notice is judged at build time in `business.timeZone`; the template's example post leads with text, not a photo, until the Lighthouse server question (Needs Grant 2) is decided.
- **New dependencies:** none.

| Measure | This run |
|---|---|
| Wall-clock time | about 1 hour 30 minutes (19:11 to about 20:40, PR open and reviewed) |
| Commits | 18 plus 10 merge commits |
| Time in checks | about 20 minutes (`check:fast` per commit and in each worktree, 3 full checks, 2 local a11y runs, 1 local Lighthouse run) |
| Time waiting on CI | 0: auto-merge is queued; nothing waited on CI |

## Record: For the master lines from the forms and downloads run (moved from STATUS.md unchanged, 2026-11-27)

- Site owners can add their own forms by chatting: quote requests, booking requests, sign-ups and "get the free guide".
- A form is built only from seven kinds of question; owners cannot add code, hidden fields or their own checks.
- A form can send the visitor a PDF by email; this collects an email address but does not lock the file.
- A form never asks for card numbers, ID numbers or passwords; health questions get a warning; consent boxes start empty.
- When a form collects a new kind of personal data, the owner is offered a matching privacy page change.
- The site's contact form stays Huston Logic's to change; owners add other forms beside it.
- Where form answers go and who is emailed stay Huston Logic settings; sites on the Sheet need one script update first.
- Phone screens no longer fail the speed check on pages led by a photo; the bar itself is unchanged.

## Record: Forms and downloads run (2026-11-25), moved from STATUS.md unchanged (2026-11-27)

Process run, unattended, from Grant's brief. Design: `docs/superpowers/specs/2026-11-25-forms-and-downloads-design.md`
(16 rulings with costs, builder-check answers). Plan: `docs/superpowers/plans/2026-11-25-forms-and-downloads.md`. Opus
designed, coordinated, did the design critique and the final rulings; Sonnet implemented five tasks (four in parallel
git worktrees) and one fix wave; a Sonnet builder check read the design; Haiku wrote the docs. Two PRs: #34 (the approved
Lighthouse compression, PROCESS.md rule 17, merged) and #35.

- **Checks:** full `npm run check` passes (725 Worker and shared-module tests, 531 script tests, content and design
  checks, build); `npm run test:a11y` passes locally (118 passed, 4 skipped); `npm run test:lighthouse` passes locally (every page 100 for performance, accessibility, best practices and SEO; the showcase 100 with SEO 69 as a noindex page). The contact page is
  pixel-identical to `main` at 390 and 1440 (`npm run report:changes`, `npm run compare:screens`); the partner and
  topic variants were checked by hand. The Worker bundles with the form files (esbuild). All six owner sayings, plus the
  refused card-number field, are tests in `worker/editor/forms-acceptance.test.ts`.
- **Reviews:** review-code (client JS carried the authoring checks, a field id that reads inherited properties, the
  showcase id could shadow a file, the change report missed the contact form, key order, duplicated registry parsing,
  dead test stubs), review-security (no high or medium; an answers cell that could reach 6001 characters, a contact
  defence-in-depth gap), review-a11y (the button-style question lacked `aria-invalid`, a weak test), and the design
  critique ("(optional)" after checkbox sentences; a showcase checkbox that promised an email). All fixed except two
  parked: a field error can be read twice (the contact form's unchanged pattern), and without JavaScript the send button
  still shows beside the note.
- **Judgment calls:** one file per form plus a generated registry the Worker bundles; the contact form's topic, partner
  variant and delivery stay code; owners cannot change the contact form in this run; every form has one required email
  field; "works without JavaScript" means it renders and says how else to reach the owner, since nothing can pass the
  human check without it; per-form rate limits on the existing ids; only download forms email the visitor; two new Sheet
  tabs with one fixed header; new forms get 32 KB, the contact form keeps 16 KB; TIN, PIN and passport narrowed so "tin
  roof", "bowling pins" and "terms and conditions" pass; `src/content/contact.ts` is now wiring (tier 3).
- **New dependencies:** none.

| Measure | This run |
|---|---|
| Wall-clock time | about 1 hour 15 minutes (21:30 to about 22:45, PR open and reviewed) |
| Commits | 19 (2 in #34, 17 in #35) plus 5 merge commits |
| Time in checks | about 25 minutes (`check:fast` per commit and in each worktree, 3 full checks, 2 change reports, 1 local a11y run, 1 local Lighthouse run) |
| Time waiting on CI | about 9 minutes for #34 (queued before the main work, merged while it ran); 0 for #35 (auto-merge queued) |

## Record: For the master lines from the ad tracking and lead source run (moved from STATUS.md unchanged, 2026-11-27)

Earlier lines were copied to the master and moved to `docs/history/STATUS-history.md`.

- Sites can carry Google Analytics, Google Ads and Meta Pixel tags; Huston Logic sets the IDs, owners cannot by chat.
- The tags load only on the live site, and never for a visitor whose browser sends Global Privacy Control; no banner.
- Every lead in the Sheet, the owner's email and the Pipeline app now shows which ad or site it came from.
- A visitor who clicks an ad and comes back within 90 days is still credited to that ad.
- Google Ads gets conversions only, with no remarketing lists, so no third-party cookies land on every page.
- No personal data goes to Google or Meta; their automatic matching settings must stay off in each ad account.
- A site with tracking on must say so on its privacy page; suggested wording is in the tracking guide.
- In the weekly ad report the Sheet is the lead count; spend comes from the ad accounts and the funnel from GA4.

## Record: Ad tracking and lead source (2026-11-27) run, moved from STATUS.md unchanged (2026-11-27)

Process run, unattended. Design (18 rulings with costs): `docs/superpowers/specs/2026-11-27-ad-tracking-design.md`; plan:
`docs/superpowers/plans/2026-11-27-ad-tracking.md`. Opus designed, integrated, tested and fixed; three Sonnet
implementers in parallel worktrees; Haiku drafted the docs; the three reviewers ran once. One PR: #36.

- **Checks:** full `npm run check` passes (832 Worker and shared-module tests, 543 script tests, content and design
  checks, build). With no IDs, `public/_headers` is byte-identical to `main`, all 9 pages are pixel-identical at
  desktop and phone (`npm run report:changes`, `npm run compare:screens`), no page asks a new host or `/api/visit`;
  each page makes one more same-origin request (a JS chunk Turbopack split in two after it grew about 460 bytes;
  ruling 4). With the fixture IDs: `npm run test:tracking` (new, 6 browser tests, outside hosts stubbed) passes,
  including a page and form made by the editor's own operations, and GPC loading nothing; Lighthouse with the tags on
  scores 100/100/100/100 on every page (the showcase SEO 69 as a noindex page, as on `main`).
- **Fixture Lighthouse found and fixed:** a missing Ads script host; Ads page views setting third-party cookies (73).
- **Reviews:** review-code (a throwing ad script could stop a form's success step; a stale page title; a bare visit could
  create an empty first touch; a utm tag without utm_source read "Direct"), review-security (no high; medium: the Meta
  Pixel's automatic configuration and advanced matching could read forms; low: the fixture on a preview build, the
  page address sent to GA4 kept every parameter, the GA4 wildcard origins undocumented), review-a11y (none; the same
  success-step point), a final pre-merge review (full URL on other GA4 events; the cookie missing from the privacy
  checklist; owner-added Sheet columns; mount-effect events); CodeQL (5 alerts in test regexes). All fixed. No design
  critique: nothing visible changed.
- **Judgment calls (all in the design):** the cookie comes from `POST /api/visit`, not a Worker before every page; capture
  only tagged or referred visits; a build-time alias keeps tag code out of builds without IDs; the capture script stays
  under 400 characters (Next's 2 KB prefetch-inlining limit); GA4 gets `generate_lead`; page views to GA4 only.
- **New dependencies:** none.

| Measure | This run |
|---|---|
| Wall-clock time | about 1 hour (12:22 to about 13:20, PR open, reviewed and fixed) |
| Commits | 14 plus 3 merge commits |
| Time in checks | about 25 minutes (`check:fast` per commit in four places, 4 full checks, 10 builds, 2 local Lighthouse runs, 5 browser test runs, 2 change reports) |
| Time waiting on CI | 0 (auto-merge queued; the next run does not depend on it) |

## Record: For the master lines from the catalog, price ranges and quotes run (moved from STATUS.md unchanged, 2026-11-27)

Earlier lines were copied to the master and moved to `docs/history/STATUS-history.md`.

- Sites can now sell from a portfolio: a filterable gallery, a page per piece and an instant price estimate.
- Every price shown is an estimate (a range or "About"), never a firm price, and comes only from the owner's table.
- A visitor can request a quote; it reaches the owner the usual way and emails the visitor their estimate.
- Owners add pieces, change filters and change prices by chat; a price change shows which pieces it moves.
- A first load of many pieces is Huston Logic's job: an import from a spreadsheet and a folder of photos.
- Catalog photos stay in each site's repo; past about 1,500 pieces a site would need photo storage (a later build).

## Record: Catalog, price ranges and quotes (2026-11-27) run, moved from STATUS.md unchanged (2026-11-27)

Process run, unattended. Design (23 rulings, measured numbers): `docs/superpowers/specs/2026-11-27-catalog-and-quotes-design.md`;
plan beside it in `plans/`. Opus designed, integrated and verified; Sonnet built the core, then four parts in parallel
worktrees, then two fix waves; Haiku drafted the docs; the three reviewers ran once. One PR: #37.

- **Checks:** full `npm run check` passes (1,027 Worker and shared-module tests, 580 script tests, content and design
  checks, build); `npm run test:a11y` 139 passed; `npm run test:tracking` 8 passed, including the acceptance walk (ad
  landing, two filters, a piece, options, a quote through the real Worker code: Sheet row, owner email and visitor
  email carry the page's estimate and the source); local Lighthouse 100 on every audited page (`/blocks` SEO 69 as a
  noindex page, as on `main`); the 500-piece fixture builds (578 pages in under 2 s of page generation).
- **Owner sayings** pass as editor tests (add a piece with a photo, raise 18k gold 5 percent, add a Style filter, hide
  a price, archive). A forged range is refused (400); a stale selection answers 409.
- **Reviews and critique, all fixed:** utm and click IDs stripped from the address on landing; every exact price sent
  to the browser and listed in `/catalog.json` for drafts; the catalog read before the cheap layers; focus, stepper,
  live-region and no-JS photo issues; a duplicate Estimate label, an empty people box and a letterboxed photo frame.
- **Judgment calls (all in the design):** exact prices in `pricing.json`; server-rendered cards with a small filter
  island; pieces at `<catalog page>/<slug>`; the Worker reads `/catalog.json` through ASSETS; photos in the repo.
- **New dependencies:** none.

| Measure | This run |
|---|---|
| Wall-clock time | about 1 hour 20 minutes (13:55 to about 15:15, PR open, reviewed and fixed) |
| Commits | 30 plus 5 merge commits |
| Time in checks | about 35 minutes (`check:fast` per commit and in 7 worktrees, 5 full checks, 6 builds, 3 a11y runs, 4 tracking runs, 1 Lighthouse CI run and 12 single Lighthouse runs, 3 fixture builds) |
| Time waiting on CI | 0 (auto-merge queued) |

## Record: For the master lines from the font loading, payments and gift cards run (moved from STATUS.md unchanged, 2026-11-27)

Earlier lines were copied to the master and moved to `docs/history/STATUS-history.md`.

- Sites can sell gift cards: the buyer pays on Stripe's own page and gets a printable certificate with a code by email.
- Money goes straight to the client's own Stripe account; the site never sees a card number and loads no Stripe script.
- Every sale lands in the owner's Sheet (or Pipeline app) and their inbox; the ledger is where balances are kept.
- Owners change amounts, the any-amount range, the certificate wording and selling on or off by chat.
- Payments are set up per site by Huston Logic (the client's Stripe account, keys, webhook); booking will reuse them.
- Not offered: online redeeming, balance checks, scheduled delivery, automatic refunds, tax, other payment providers.
- Pages led by a photo now load faster: fonts load only the styles the design uses.

## Record: Font loading, and payments base with gift cards (2026-11-27) run, moved from STATUS.md unchanged (2026-11-27)

Process run, unattended, two PRs. Design: `docs/superpowers/specs/2026-11-27-payments-and-gift-cards-design.md`. Opus
designed, built PR 1 and integrated; Sonnet built PR 2's parts in parallel worktrees and one fix wave; Haiku drafted docs.

- **#38, fonts (merged):** median of 5 Lighthouse runs on the 500-piece fixture: gallery 89 to 92, piece page 89 to 92;
  142 of 142 page screenshots identical, and every accent font checked; thresholds unchanged.
- **#39, payments and gift cards:** `npm run check` passes (1,217 Worker and shared-module tests, 614 script tests);
  `test:a11y` 183 passed; `test:tracking` 10 passed, including the walk against the real Worker code (begin_checkout and
  purchase once, a reload fires nothing, the webhook three times gives one email, one row and one owner email with the
  same code, amount and source); Lighthouse 100 on every audited page. Payments off: production pages pixel-identical,
  same `_headers` and sitemap, no gift card script (shared CSS 1.1 KB larger).
- **Reviews (all fixed):** a misreported Sheet row, checkout without the webhook secret, a silent paid mismatch, sales
  bound to their site, the session id kept out of the Meta Pixel.
- **New dependencies:** none (the certificate PDF is made without a library).

| Measure | This run |
|---|---|
| Wall-clock time | about 1 hour 55 minutes (16:23 to about 18:18, both PRs open, reviewed and fixed) |
| Commits | 5 on #38; 20 plus 4 merge commits on #39 |
| Time in checks | about 45 minutes (Lighthouse 4 x 10 fixture runs and 2 suites, 9 pixel comparisons, about 25 builds, a11y twice, tracking 3 times, `check:fast` per commit) |
| Time waiting on CI | 0 (auto-merge queued on both) |

## Record: Booking run (2026-11-27, moved from STATUS.md unchanged)

For the master:

- Sites can take bookings: visitors pick a service, party size and a time for each session, and pay a deposit, the full
  price or nothing, with no phone call. Multi-session services (sessions days apart) are supported.
- The owner's own Google Calendar is the one record: busy times there are never offered, bookings land there, and
  moving or deleting an event moves or frees the time. Refunds stay in Stripe.
- Owners change services, prices, deposits, hours, notice, closed dates and session rules by chat.
- Not offered: classes with seats, visitor rescheduling or cancelling, reminders, staff or rooms, calendars other than Google.

Last run:

Process run, unattended, one PR (#40). Design: `docs/superpowers/specs/2026-11-27-booking-design.md` (R1 to R19). Opus designed,
wrote the contracts and integrated; Sonnet built seven parts in parallel worktrees and two fix waves; Haiku wrote docs.
- `npm run check` passes (1,427 Worker and shared tests, 635 script tests); `test:a11y` 179 passed (incl. no-JavaScript), booking and gift card
  specs on a fixture build 70 passed; Lighthouse CI passes, unchanged thresholds. Booking off: 18 of 18 page
  screenshots identical to `main`, same `_headers` and sitemap, no booking script on any page (shared CSS 1.9 KB larger).
- Reviews (all fixed): a clash a retry could call booked, an insert retry that orphaned an event, the times route open to
  quota abuse, a missing time zone check, a paid booking ignored while booking is off, 38 px day buttons on phones.
- New dependencies: none. New binding: the `BookingLock` Durable Object and a cron, only while `booking` is set.

| Measure | This run |
|---|---|
| Wall-clock time | about 1 hour 10 minutes (19:21 to about 20:30, PR open, reviewed and fixed) |
| Commits | 26 plus 6 merge commits |
| Time in checks | about 30 minutes (`check:fast` per commit and in 9 worktrees, 3 full checks, 6 builds, 2 a11y runs, 2 fixture spec runs, 1 Lighthouse CI run, 2 pixel comparisons) |
| Time waiting on CI | 0 (auto-merge queued) |

## Record: Catalog photo views run (2026-11-27, moved from STATUS.md unchanged)

Process run, unattended, one PR (#41). Plan and rulings P1 to P10: `docs/superpowers/plans/2026-11-27-photo-views.md`
(amends catalog R8 and R12). Opus planned, reviewed and fixed; one Sonnet agent built it; Haiku wrote the docs.
- Rulings worth a look: P2 (a lazy image with no box is never fetched; pinned in Chromium), P4 (native scrolling, no
  touch handler), P7 (one photo: no larger view), P10 (phone thumbnails four across, for 44 px). No new dependency or CSP.
- `npm run check` passes; `test:a11y` 189 passed (7 new photo tests); Lighthouse CI passes (8 pages), unchanged thresholds. 500-piece fixture builds
  580 pages in 6.6 s; its gallery page is 50 KB gzipped (was 39 KB), and its second photos load nothing until used.
- Reviews fixed: arrow keys dead until a Tab, modifier arrows swallowed, clipped focus ring, stale aim after a touch,
  scrollbar shift, 37 px thumbnails at 320 px, larger-view controls off the page grid at 1440 (design critique).

| Measure | This run |
|---|---|
| Wall-clock time | about 45 minutes (21:00 to about 21:45, PR open, reviewed and fixed) |
| Commits | 10 |
| Time in checks | about 20 minutes (`check:fast` per commit, 2 full checks, 7 builds incl. the fixture, the catalog spec 4 times, `test:a11y` once, 1 Lighthouse CI run) |
| Time waiting on CI | 0 (auto-merge queued) |

## Last run (moved 2026-11-30): Per-piece amounts (2026-11-30)

Process run, unattended, one PR (#42). Plan and rulings A1 to A9: `docs/superpowers/plans/2026-11-30-piece-amounts.md`
(amends catalog R4 to R6, R13, R18, R20, R21). Opus planned, reviewed and fixed; one Sonnet agent built it; Haiku wrote docs.
- Rulings worth a look: A3 (exact price and amounts on one piece: allowed in different groups, refused in the same one),
  A5 (a piece with amounts for a group needs one for the group's first choice, or the content check refuses it), A6 (one
  figure with amounts and no spread rounds to the nearest step, because the old rule shows 2,527 as "$2,520 to $2,530").
- Not changed: a hidden-price ("ask") piece's amounts still reach `/catalog.json`, as its exact prices already did.
- No new dependency. `npm run check` passes.

| Measure | This run |
|---|---|
| Wall-clock time | about 23 minutes (12:14 to about 12:37, PR open, reviewed and fixed) |
| Commits | 9 |
| Time in checks | about 5 minutes (`check:fast` per commit, 2 full checks with builds; no local a11y or Lighthouse run) |
| Time waiting on CI | 0 (auto-merge queued) |

## Record: For the master lines from the photo views, per-piece amounts and certificates at booking runs (moved from STATUS.md unchanged, 2026-11-30)

- Catalog visitors see a piece's other photos with almost no effort: the gallery card shows the second photo when
  pointed at, and a piece's page swipes between photos and opens them larger. Photo order now matters to owners.
- Not offered: pinch zoom, video on pieces, autoplay or a carousel on cards.
- A customer can pay for a booking with a gift certificate code, in part or in full, and over several bookings. Off by default;
  one setting per site, plus two more permissions on the client's Stripe key and a one-time backfill of certificates already sold.
- A certificate's balance now lives in the client's own Stripe account. The Google Sheet becomes the readable copy.
- The owner can look up a code's balance and mark some used by chat, or in Stripe. Giving value back is by hand in Stripe.
- Not offered: paying for anything but a booking, or two certificates on one booking.
- A booking service can be priced per something else than a person ("per ring").
- A catalog piece's estimate can now be a sum: the base price plus this piece's own amount for each chosen option (a
  jeweler's fee + metal + stones). Before, only one option per piece could carry its own price, and it replaced the base.

## Record: Gift certificates redeemed at booking (2026-11-30) run, moved from STATUS.md unchanged (2026-11-30)

Process run, unattended, one PR (#44). Design and rulings G1 to G17: `docs/superpowers/specs/2026-11-30-gift-certificate-redemption-design.md`.
Opus designed, planned, reviewed and fixed; Sonnet built in five agents; Haiku wrote docs; three reviewers and a design critique at the end.
- Rulings worth a look: G4 (the certificate pays what is due now first, then what is due later), G5 (two takes that race without
  the lock may both be refused), G9 (any refund of the sale stops the code), G14 (no give-back by chat).
- The security review found two real faults, both fixed with tests: an old sale's repeated notice could have opened a used
  certificate at full value, and two owner calls at once could have undone each other.
- Not done: a real Stripe call (mocks only, as asked). No new dependency. `npm run check` passes.

| Measure | This run |
|---|---|
| Wall-clock time | about 1 hour (13:53 to about 14:55, PR open) |
| Commits | 9 |
| Time in checks | about 12 minutes (`check:fast` per commit, 1 full check, browser tests on two builds, Lighthouse once) |
| Time waiting on CI | 0 (auto-merge queued) |

## Last run: PayPal as a second payment provider (2026-11-30)

Design and rulings P1 to P14: `docs/superpowers/specs/2026-11-30-paypal-provider-design.md`. Opus designed and built inline; helpers read PayPal's
docs; three reviewers at the end; the new page state checked at 1440 and 390.
- Rulings worth a look: P2 (one more tab), P6 (no webhook; the timer is the safety net), P7 (a hold lasts 31 minutes), P10 (earlier certificates).
- The security review found two high faults, both fixed with tests: hand-written uses were swallowed next to a Balance cell, and an unclear
  capture answer could have been read as "not charged". Existing tests were only added to.
- Not done: a real PayPal call (mocks only). PayPal's help page on guest cards refused to open (403). No new dependency.

| Measure | This run |
|---|---|
| Wall-clock time | about 45 minutes (18:33 to about 19:20, PR open) |
| Commits | 3 |
| Time in checks | about 4 minutes (`check:fast` per commit, 1 full check, a few browser tests on a fixture build) |
| Time waiting on CI | 0 (not waited) |

## Record: For the master lines from the PayPal and required checks headroom runs (moved from STATUS.md unchanged, 2026-12-07)

- A site can take payment through the client's own PayPal account instead of Stripe. One provider per site; Stripe is unchanged.
- The buyer pays on PayPal's page, as a guest by card if PayPal offers it to them. If they do not come back, nothing is charged.
- On a PayPal site the client's Google Sheet is the only database: orders, gift card sales and gift card uses.
- A certificate sold earlier works at once on a PayPal site, whoever took the money, if it is a row on the Gift cards tab.
- Not for sites on the Pipeline app. Refunds, disputes and giving value back are done by hand: in PayPal, and in a Sheet cell that stops or tops up the code.
- A run is finished only when every required GitHub check on its PRs is green, not when the checks pass on the Mac.

## Last run (moved 2026-12-07): Required checks headroom, from Jewelry Creation Studios (2026-12-02)

Two required checks failed on huston-logic/jewelry-creation-studios; both causes are here too. No new dependency, `lighthouserc.cjs` unchanged.
- `lighthouse`: every block page downloaded every block's client code. It now loads with `next/dynamic` (`src/components/hl/on-demand.tsx`, the
  booking and gift card `-on` slots) only where rendered; item thumbnails wait for load (`usePageLoaded`). Client's photo pages: 0.89 to 0.93+.
- `a11y`: no axe failure; Playwright's 5 minute cap cut off a 316-test run (here 278 tests, 4.3 minutes). Now 10, inside the job's 15.
- `docs/PROCESS.md` rule 18: a run is finished only when every required GitHub check on its PRs is green.

| Measure | This run |
|---|---|
| Wall-clock time | about 25 minutes (15:40 to about 16:05, PR open) |
| Commits | 1 |
| Time in checks | about 6 minutes (`check:fast`, 1 full check) |
| Time waiting on CI | watched to green after the PR opened (rule 18) |

## Record: Current state lines condensed in STATUS.md (moved unchanged, 2026-12-07)

- **In `main`:** the site editor, uploads, collections, brand, forms and ad tracking (owners change pages, photos,
  PDFs, posts, videos, episodes, testimonials, team, business details, brand, a notice and forms by chatting; editor and
  uploads off by default, mocks only; tags off until IDs are set); catalog and quotes (#37; `/blocks` shows a 60-piece
  example); fonts loading only the faces the design uses (#38: photo-led pages 89 to 92, every page pixel-identical).
- **Payments and gift cards (#39, in `main`):** off by default (`payments: null`). Mocked Stripe only (`docs/PAYMENTS.md`).
- **Catalog photo views (#41, in `main`):** a gallery card shows its second photo on hover or keyboard focus, loaded only then;
  a piece's page swipes between photos and opens them larger. A one-photo piece is unchanged.
- **Per-piece amounts (#42, in `main`):** `pricing.json` `amounts` add to a piece's base price, for any number of option groups.
- **Booking (#40, in `main`):** off by default (`booking: null`). Mocked Google and Stripe only (`docs/BOOKING.md`).
- **Certificates at booking (#44, in `main`):** off by default (`giftCardRedemption: false`). Stripe holds the balance (one Customer per
  code), the Sheet is the copy. Mocked Stripe only. Also in #44: a booking service can name its unit ("per ring").

## Record: For the master lines from the four improvements run (moved from STATUS.md unchanged, 2026-12-07; copied to the master that day)

- Four things learned on Dylan's site are now in the template, so every new site gets them. A site that uses none looks exactly as before.
- Screenshots of a site's pages now come out the same every time, so "this change moves nothing on screen" can be proven, not eyeballed.
- A site's contact page can live at another address, such as /contact-us. Its thank-you page follows it.
- A site whose look does not fit the standard brand settings can keep its own colors, fonts and logo. Its owner then cannot change
  the brand by chat; everything else still works by chat.
- On such a site, photos the owner uploads can also be used in the sections built just for that site.
- Pages can sit one level under another, like /services/residential, never deeper. The menu stays one level.

## Last run (moved 2026-12-07): Four improvements from Dylan's site (2026-12-07)

Source: Dylan's `docs/STATUS.md`, read with `gh`. Rulings and plan: `docs/superpowers/specs/` and `plans/2026-12-07-template-four.md`. One PR
each, merged with every required check green: #51 screenshots, #52 contact path, #54 fixed brand, #55 two-level. No new dependency.
- Each PR: `report:changes -- --all` against a build of `main`, then `compare:screens`: all 20 screens identical, no tolerance.
- Judgment calls: `pagePath` one word, thanks always `<pagePath>/thanks`, read from a generated module (importing `site.config.ts` shipped
  the whole config to the browser); `fixedBrand` top-level, brand.json still checked; `<a>--<b>.json` (Dylan's names), no parent needed.
- Reviews fixed: `/brand/*.svg` sandboxed; no undo back to a fixed brand; parent menu link `aria-current="true"`, not "page"; `/files/x`
  and `/mcp`, `/owner`, `/oauth` refused as pages. HOSTING.md register corrected. Left as before: focus after the form sends.

| Measure | This run |
|---|---|
| Wall-clock time | about 1 hour 20 minutes (08:23 to about 09:45, the STATUS PR's checks green) |
| Commits | 17, plus 4 merges of `main` (5 PRs) |
| Time in checks | about 40 minutes (`check:fast` per commit, 5 full checks, 5 `--all` screenshot gates), partly in subagents |
| Time waiting on CI | about 30 minutes watched, mostly while the next PR was built |

## Record: For the master lines from the search basics run (moved from STATUS.md unchanged, 2026-12-10)

- A site build now waits for a search brief (each page's search phrase, customer questions, business facts, the build-time SEO rows). Claude never writes one.
- Every page's title and description are written from its main search phrase, which now has its own line in the copy deck.
- The site refuses two pages with the same title or description, and buttons or links that only say "Read more" or "Click here".
- Search data now lists the business's social and directory pages. Address and hours go in only for a staffed storefront.
- One command now checks a live site's search basics before launch. Search Console checks still need Grant.

## Last run (moved 2026-12-10): Search basics enforced by code (2026-12-07)

Process run, no new dependency. #50 (merged, green): PROCESS rule 19. PR 2 (`feat/search-checks`): the content check and
the editor refuse repeated live page or post titles and descriptions and vague link text; `business.json` gains `listings`
and `staffedLocation` (`sameAs`; a `LocalBusiness` address and hours); `npm run check:search -- <domain>` (D1 to D4); a
search phrase line per page in `docs/website-plan.md`. Sonnet built it; one code and one security review, findings fixed.
- Finishing pass (2026-12-07, a cloud session): `main` merged in after the four-improvements run, both runs' work kept. The CodeQL alert in
  `scripts/check-search.test.mjs` (a route looked up by the request's address and called) is fixed in code: routes are read from a Map. `docs/HOSTING.md`'s
  register corrected (item 28); Needs Grant 1, 7, 13, 18 and 28 brought up to date. Not run here: a11y and Lighthouse (CI runs them).

| Measure | This run |
|---|---|
| Wall-clock time | about 35 minutes (08:23 to about 09:00, both PRs open) |
| Commits | 1 (#50) and 7 (PR 2, with one merge of `main`); the finishing pass: 1 merge of `main` and 1 fix |
| Time in checks | about 8 minutes (`check:fast` per commit, 2 full checks) |
| Time waiting on CI | #50: about 10 minutes to green; PR 2: watched to green after it opened (rule 18) |

## Record: Needs Grant items done, moved from STATUS.md unchanged (2026-12-10)

13. Done in the Pipeline app (run 17): `/intake` stores `source` and `attribution` as outside text. Your call there: how long it is kept (its STATUS, 17a).
28. Done 2026-12-07: hustonlogic.com has its own rate-limit ids (2101 to 2103, its `site.config.ts`). The register in `docs/HOSTING.md` now lists it
   and Jewelry Creation Studios (2001 to 2003); the next free ids are 2004 to 2006.

## Last run (moved 2026-12-10): Edit mode, build 1 (2026-12-10)

Process run in a cloud session (`docs/CLOUD-RUNS.md`), no new dependency, one PR: #61, merged 21:42 UTC with every required check and CodeQL green. Opus: spec, plan,
contract, review; two Sonnet implementers in parallel worktrees; Haiku: owner docs. Code, a11y and security reviews fixed (marks
out of production data, GitHub calls per poll cut below the 5,000/hour cap, tags off while editing, focus and live regions).
Proof: 20 of 20 screens identical to `main`; production HTML identical and free of markers; `tests/a11y/edit-mode.spec.ts`.
Judgment calls: one PR; markers in every non-production build; drafts are edit lists; items and business details queued (34).

| Measure | This run |
|---|---|
| Wall-clock time | about 1 hour 15 minutes (20:29 to 21:42 UTC, #61 merged) |
| Commits | 13 on the branch, plus 5 worktree merges |
| Time in checks | about 15 minutes (`check:fast` per commit, 2 full checks, 2 `--all` screenshot gates, 2 production builds, a11y suite 2.8 min) |
| Time waiting on CI | about 9 minutes (21:32 push to 21:42 merge), watched to green (rule 18) |

## Record: For the master lines from Edit mode, build 1 (moved from STATUS.md unchanged, 2026-12-10)

- Edit mode, build 1 is built and off by default: an owner taps words or a photo on their own site and publishes with one button, no AI.
- Edit mode uses the same checks, change list, publish path, status and undo as a chat change; simple edits cost nothing.
- Edit mode covers words, button text and photos in a page's sections. Blog posts, team members and business details come later.
- A site with Edit mode off ships nothing new to visitors. With it on, each page carries a tiny loader; the editor loads only for the signed-in owner.
- While the owner is editing, no ad or analytics tag loads on their screen. Build 2 (an AI ask box) has a place in the bar, unbuilt.

## Last run (moved 2026-12-11): Edit mode, build 2, the ask box (2026-12-10)

Cloud process run, no new dependency; one PR, #63, merged 23:14 UTC with every required check and CodeQL green. Opus planned and reviewed,
two Sonnet implementers built it in worktrees, Haiku wrote owner docs; request shape checked against Anthropic's live docs. Reviews fixed
refunds, a lost question, focus and a fast Enter. Proof: 25 tests over a fake AI (attacks included), browser tests, 20/20 screens identical.

| Measure | This run |
|---|---|
| Wall-clock time | about 1 hour 5 minutes (22:09 to 23:14 UTC, #63 merged) |
| Commits | 11 on the branch, plus 2 worktree merges |
| Time in checks | about 20 minutes (`check:fast` per commit, 3 full checks, 3 builds, an `--all` screenshot gate, a11y suite twice at 2.9 min) |
| Time waiting on CI | about 8 minutes (23:06 PR to 23:14 merge), watched to green (rule 18) |

## Record: For the master lines from Edit mode, build 2 (moved from STATUS.md unchanged, 2026-12-11)

- Edit mode build 2, the ask box, is built and off by default: the owner types what they want and an AI makes unpublished edits.
- The ask box changes only words, button text and photo descriptions on the page shown; anything else it offers to send to Huston Logic.
- Huston Logic pays for the ask box's AI, so each site has a hard cap in code: 100 asks a month and 30 a day by default.
- Default model Claude Haiku 5.5 (about $0.001 an ask); Sonnet 5.5 (about $0.02) can be chosen per site. A spend limit is the backstop.
- An ask never publishes: the owner still presses Publish. Page text is information to the AI, never instructions.

## Record: Needs Grant item moved from STATUS.md unchanged (2026-12-11)

32. Optional, later: an expired site notice comes down only at the next publish; a daily scheduled rebuild would fix it (an account step, not
   built).

## Record: For the master lines from Edit mode, build 3 (moved from STATUS.md unchanged, 2026-12-11)

- Edit mode build 3, try-it mode, is built and off by default: anyone can try the real editor on a site by adding ?try-it to an address.
- Try-it mode saves nothing and cannot publish: changes live in that browser tab, photos never leave the phone, and Reset puts it back.
- It needs no accounts or setup on the site, so it fits a sample site, hustonlogic.com, or a prospect's preview before they pay.
- An optional demo ask box lets visitors ask the AI for a change: live site only, its own key and spend limit, 5 asks per visitor and 50 a day by default.
- While someone is trying it, no ad or analytics tag loads, and a signed-in owner always gets the real editor.

## Last run (moved 2026-12-11): Edit mode, build 3, try-it mode (2026-12-11)

Cloud process run, no new dependency; one PR, #65, merged 01:48 UTC with every required check and CodeQL green (rule 18). Opus planned and reviewed, two
Sonnet implementers in worktrees, Haiku docs. Reviews fixed timeout refunds, IPv6 /64, the earlier question, Turnstile, Exit. Proof:
production `out/` 66/66 and 20/20 screens identical to `main`, a11y 261 passed, try-it writes refused. Flaky PayPal test fixed.

| Measure | This run |
|---|---|
| Wall-clock time | about 1 hour 10 minutes (00:40 to 01:48 UTC, #65 merged) |
| Commits | 17 on the branch, plus 2 worktree merges |
| Time in checks | about 25 minutes (`check:fast` per commit, 3 full checks, 6 builds, an `--all` screenshot gate, a11y suite 3.6 min) |
| Time waiting on CI | about 11 minutes (01:37 PR to 01:48 merge; the STATUS push at 01:40 restarted it), watched to green |

## Record: Needs Grant items 34 and 40 (done in #67, moved from STATUS.md unchanged, 2026-12-11)

34. Edit mode, queued (not built in #61): a post's title, summary and photo, team photos and business details by tapping; emptying
   an optional line. The protocol already names its target; each needs its own markers and a Worker target.
40. Queued fix: all of `site.config.ts` reaches a browser chunk (Arrow, markers, `src/edit-mode/build.ts`) since #61; no secret, no effect.

## Record: For the master lines from Edit mode, build 4 (moved from STATUS.md unchanged, 2026-12-11)

- Edit mode build 4 is built and off by default: the owner adds, moves and removes sections and makes new pages by tapping, no AI needed.
- The owner picks only from the sections designed for their own site, each shown as a picture in the site's own style; nothing can look home-made.
- A new section shows with example words, marked as not published; sections a page needs cannot be removed, and the editor says why.
- The ask box can now add, move or remove a section when asked; anything else still goes to Huston Logic with one button.
- Edit mode can also change a blog post's title, summary and photo, team photos and the business details, and empty an optional line.
- Visitors get nothing new: with Edit mode on or off, their pages are unchanged; the new parts load only for the signed-in owner.

## Last run (moved 2026-12-11): Edit mode, build 4, sections and new pages (2026-12-11)

Cloud process run, no new dependency; two PRs: #67 (`site.config.ts` out of browser files, with a build check; tapping posts, team photos,
business details, emptying a line), merged 03:49 with every required check green; #68 (build 4), auto-merge queued. Spike: option A (ready-made pieces cut from a build-time page).
Opus planned, reviewed, integrated; five Sonnet implementers, Haiku docs. Proof: Edit mode off, production HTML 51/51 identical to `main`; on,
visitor pages 60/60 identical, 0 bytes added (owner-only: `editor.js` 44 to 73 KB, a 57 KB pieces file).

| Measure | This run |
|---|---|
| Wall-clock time | about 1 hour 30 minutes to #68 opening (02:55 to 04:17 UTC) |
| Commits | 5 on #67; 17 on #68 (plus worktree and `main` merges); 7 Sonnet and 1 Haiku agent runs, 6 review runs |
| Time in checks | about 30 minutes (`check:fast` per commit, 4 full checks, 9 builds incl. 4 production, 2 `--all` screenshot gates, a11y suite 3.5 min) |
| Time waiting on CI | #67: about 7 minutes (03:42 to 03:49 merge), watched to green while #68 was built; #68: auto-merge queued, see the PR |


## Record: Needs Grant item 42 (its try-it half done in build 5, moved from STATUS.md unchanged, 2026-12-11)

42. Queued from #68: in try-it the words of a newly added section cannot be tapped; list items still cannot be added or removed by tapping.

## Record: For the master, Edit mode build 5 (moved from STATUS.md unchanged, 2026-12-11)

- Edit mode build 5 is built and off by default: one tap anywhere opens one sheet from the bottom, named for what was tapped.
- On a phone the words are typed in a card at the top of the screen, so the keyboard and the browser bar never cover them.
- A tap on something that cannot change still answers, in one plain line; nothing on the page is a dead tap any more.
- With the ask box on, words get one-tap suggestions (Shorter, Friendlier, Punchier, Fix typos): a few choices for one credit, nothing published until Publish.
- The editor now has its own look (one violet accent), the same on every client site, and the page looks like the page while editing.
- Images a section draws itself cannot be changed by the owner; a site build now lists them, so we can make them changeable before handover.
- Visitors get nothing new: with Edit mode off, every page is byte-identical; the editor files load only for the signed-in owner or the demo tab.

## Record: Last run: Edit mode, build 5, the tap sheet and phone polish (2026-12-11)

One PR, #69 (merged 19:11 UTC; auto-merge queued 10:06), no new dependency; WebKit via a new personal cloud environment (`site-template`, adds `cdn.playwright.dev`). Opus planned and reviewed;
five Sonnet runs, Haiku docs, three reviews, 18 fixes. Proof: production `out/` 67/67 and all screens identical to `main`; a11y 316 passed; WebKit sheet specs 19/19.

| Measure | This run |
|---|---|
| Wall-clock time | about 2 hours to #69 opening (08:03 to 10:04 UTC) |
| Commits | 27 on the branch, plus 3 worktree merges |
| Time in checks | about 45 minutes (`check:fast` per commit, 3 full checks, 6 builds incl. 2 production, an `--all` screenshot gate, a11y suite 4 times at 3.7 min) |
| Time waiting on CI | auto-merge queued on #69 at 10:06 UTC; merged 19:11 UTC |

(moved from STATUS.md unchanged, 2026-12-11)

## Record: For the master, small fixes from client sites (moved from STATUS.md unchanged, 2026-12-13)

Earlier lines moved to `docs/history/STATUS-history.md` (Edit mode build 5: copy those seven first if not done yet).

- The launch check now ignores the words of a feature a site has switched off (booking, gift cards) and says so; switched on, they count again.
- Before any run calls a deploy safe, it runs the exact build command the live host runs; a site's deploys failed when a run tested a different one.
- Text that is not words on the page (link addresses, ids, screen-reader labels) is never offered for tapping in Edit mode.

## Record: Last run: small fixes from client sites (moved from STATUS.md unchanged, 2026-12-13)

One PR, #71 (auto-merge queued), no new dependency; Opus planned and reviewed, one Sonnet run, Haiku docs, three reviews (one finding fixed). Proof: production `out/` 10/10 html and every screen identical to `main`; a11y 316 passed twice.
- Launch gate: features that are off are skipped and listed; only `[[...]]` in a string counts; old against new, only 5 JSON-array false positives and 6 skipped items differ; 15 tests.
- Ported `editInPlace: false` (huston-tech-website#86). Its #88 race cannot happen in build 5's photo test (20/20), but it was in the sheet's Escape (failed `a11y` on #70, 1 in 15 here): fixed, 30/30. "Live!" dots crossed the sentence in 783 of 1101 frames, now 0 of 938.

| Measure | This run |
|---|---|
| Wall-clock time | about 35 minutes to #71 opening (20:14 to 20:47 UTC) |
| Commits | 8 on the branch |
| Time in checks | about 30 minutes (`check:fast` per commit, 1 full check, 6 builds incl. 3 production, an `--all` screenshot gate, a11y suite twice at 3.7 min, 65 repeat runs of two tests) |
| Time waiting on CI | auto-merge queued on #71; see the PR |

## Record: Needs Grant items 42 and 43 (replaced by build 6, moved from STATUS.md unchanged, 2026-12-13)

42. List items (a post, a team member) still cannot be added or removed by tapping (queued from #68; the try-it half of 42 is fixed in build 5).
43. Walk build 5 on your iPhone, then Android: `docs/EDITING.md`, "Check it on a real phone" (tests cannot show iOS keyboards); then `npm run test:sheet` on the Mac.

## Record: Needs Grant item 1, done parts (moved from STATUS.md unchanged, 2026-12-13)

   b, c, e. Done per the client repo's STATUS: the PayPal apps and secrets, `payments` and `giftCardRedemption` on. Five sandbox orders are on the Sheet's preview tab.

## Record: build 6's For the master and last run (moved from STATUS.md unchanged, 2026-12-13)

### For the master

- Edit mode's sheet now opens on big one-word tiles (the thing tapped, then Section, Page, New, Files, Style); each tile opens one screen.
- Owners can now change, by tapping: where a button goes, a page's menu name and search text, and the brand colors and fonts (a brand change shows a preview first).
- "Send this to Huston Logic" is on every screen of the sheet, with or without the AI ask box, up to 5 requests a day per owner; the demo never sends.
- Owners can upload photos and files ahead of time and pick from them, and add or take out items in a section's list; posts and team members are still by chat.
- A section's example words drawn inside its picture must be content fields, so an owner can tap and ask about them; the image report lists the ones that are not.

### Last run: Edit mode, build 6, the tile sheet (2026-12-13)

Two PRs, no new dependency; Opus planned and reviewed, four Sonnet implementers in worktrees, Haiku docs; three reviews per PR (no high findings, all fixed or noted).
- #72 (the tile sheet) merged 01:57 UTC, green on its first CI run. #73 (PR 2: files, list items, words in pictures) is on a new branch: the repo hook blocks the force-push a merged branch needs. Both: production `out/` 47/47 identical to `main`, every page identical in `report:changes -- --all`, a11y 344 and 354 passed.
- Found and fixed: a tapped brand change could never be published (review now makes the preview the editor requires); a screen's late first focus stole focus under load; an unreadable upload inbox would have blocked all of Edit mode. Screens: https://claude.ai/artifact/ED6D4UDTjeMKtZ2xA7Xmwq (private).

| Measure | This run |
|---|---|
| Wall-clock time | about 3 hours to PR 2 opening (00:06 to about 03:05 UTC) |
| Commits | 19 for PR 1 (squashed into #72), 9 for PR 2 |
| Time in checks | about 75 minutes (`check:fast` per commit, 3 full checks, 7 builds incl. 3 production, two `--all` screenshot gates, the a11y suite 7 times at about 4 minutes, repeat runs of the Edit mode specs) |
| Time waiting on CI | 13 minutes for #72 (01:44 to 01:57 UTC); PR 2: auto-merge queued, see the PR |

## Last run (moved 2026-12-13): Edit mode, build 7, empower and warn (2026-12-13)

Unstuck #70 first: merged `main` into its branch (no force-push), kept `main`'s STATUS facts; `a11y` went green and auto-merge took it at 06:10 UTC. Then one PR, #74, no new dependency; Opus planned and reviewed, three Sonnet implementers (Worker, fonts and judge, screens), a Haiku scout and docs writer; three reviews and a design critique, 12 fixes.
- Proof: production `out/` 50/50 identical to `main` and every `_next/static` file identical; `report:changes -- --all` 20/20 identical; a11y 380 passed, 0 failed (one keyboard test timed out once before the fixes, not reproduced since: Needs Grant 50). Screens (private): https://claude.ai/artifact/Ee4sqQpfikVkwKVV1uuWW6. `build:launch` stops at the template's placeholder gate as on `main`; Cloudflare's build setting was not readable here.

| Measure | This run |
|---|---|
| Wall-clock time | about 1 hour 25 minutes to #74 opening (05:57 to 07:22 UTC) |
| Commits | 15 on the branch, plus 4 merges (`main` once, three worktrees) |
| Time in checks | about 40 minutes (`check:fast` per commit, 3 full checks, 6 builds incl. 2 production, an `--all` screenshot gate, the a11y suite 3 times, repeat runs of the keyboard tests) |
| Time waiting on CI | about 11 minutes for #70 (05:59 to 06:10 UTC); 25 minutes for #74 (07:22 to 07:47 UTC), including one re-run of `a11y` (the suite cap, Needs Grant 51) and `lighthouse` (`/blocks` dipped to 0.86 on the runner; locally 0.98 to 1.0, the same as `main`) |

Needs Grant item moved 2026-12-13 (closed):

47. Closed (your answers of 12 December, built in #74): the logo is tapped; fonts show at once; approved colors first, then any color with a warning, contrast the one hard stop; previews have a safety stop of 50 a day, not the publish limit; search text 60 and 160 with the reason.

## Record: moved from STATUS.md on 2026-12-13 (unchanged)

- Previews of a brand change are no longer limited for owners; a safety stop of 50 a day is there only for faults.
- Owners can also tap to change the business name and the words of testimonials, videos, episodes and team members.

## Last run: Edit mode, build 8, looks, and voice and facts (2026-12-13)

Three PRs, no new dependency. #76 (Grant's answer to Needs Grant 51): the `a11y` suite on 2 CI workers, merged 09:08 UTC (the CI suite fell from about 9 to 6.6 minutes). #77 (PR 1, looks), merged 09:35 UTC, all required checks green. PR 2 (voice and facts, the Business tile) opened from the updated `main`, auto-merge queued. Opus planned, merged and reviewed; four Sonnet implementers (two per PR), Haiku for the docs; three reviews per PR and a design critique from 390-wide screenshots (PR 1: 6 fixes, 2 design changes; PR 2: 14 fixes).
- Proof: production `out/` byte-identical to `main` (66 page files, 45 `_next/static` files); `report:changes -- --all` 20/20 identical; the a11y suite with `CI=1` locally (PR 1: 389 passed, 1 load timeout that passed on re-run; a flaky looks step found by PR 2's implementer was fixed at its cause, 60/60 repeats). `build:launch` stops at the template's placeholder gate (153) as on `main`; Cloudflare's build setting was not readable here. PR 2: the a11y suite 400 passed, 0 failed (5.3 minutes); production `out/` again byte-identical. Screens (private): https://claude.ai/artifact/X1GtcYx2ZrDSAdBM1Wnch1

| Measure | This run |
|---|---|
| Wall-clock time | about 1 hour 40 minutes to PR 2 opening (08:39 to 10:18 UTC) |
| Commits | 1 for #76; 10 for #77 (squashed), plus 3 merges; 15 for PR 2, plus 3 merges |
| Time in checks | about 55 minutes (`check:fast` per commit, 6 full checks, 9 builds incl. 2 production, 4 full a11y runs (one spoiled by a removed config, re-run), the `--all` screenshot gate, repeat runs of the looks specs) |
| Time waiting on CI | 7 minutes for #76 (09:01 to 09:08 UTC); 7 minutes for #77 (09:28 to 09:35 UTC); PR 2: auto-merge queued, see the PR |

## Record: watch items moved from STATUS.md Needs Grant on 2026-12-13 (unchanged)

9. Watch item (design R7): about 1,600 pieces at 3 photos reaches Workers' default 20,000 asset files; each uploaded photo now takes 3 to 6
   Images transformations (5,000 free a month across all sites).
50. Watch item: one keyboard-only test (`try-it-style.spec.ts`, "one full flow by keyboard only") timed out once waiting for the file chooser; it then passed every run here (about 70 across the owner and demo versions). If `a11y` fails on it, re-run once and tell Huston Logic; do not skip it.

## Record: For the master line moved from STATUS.md on 2026-12-13 (unchanged)

- The Style screen shows the brand's approved colors first; any other color is allowed with a warning; only an unreadable color is refused, with the nearest readable shade offered.

## Record: For the master line moved from STATUS.md on 2026-12-13 (unchanged)

- A picked font shows on the page at once; the font files load only while editing, never for visitors.

## Record: moved from STATUS.md on 2026-12-13, build 10 (unchanged)

## Last run: Edit mode, build 9 (2026-12-13)

Process run from Grant's brief of 13 December (stage 1 of 6). Spec and plan: `docs/superpowers/specs/2026-12-13-edit-mode-build-9-design.md`, `docs/superpowers/plans/2026-12-13-edit-mode-build-9.md`. Opus planned and reviewed; Sonnet implementers in worktrees.
- **PR 1, fixes from the phone:** named Undo and Redo (history under its own KV key, one write per key per call, a stale step refused); the change list with Take back; Switch page; Style's peek and "Your style now"; Files with where each is used; a11y scans wait for the top. Review: 12 findings (two high: a double KV write Workers KV refuses, Undo from a second window), all fixed. Proof: production `out/` byte-identical to `main` (a leaked Tailwind class caught); a11y suite 444 passed, 0 failed; history specs 112/112 repeated. Weight: owner script 55.8 to 61.5 KB gzipped, demo 81.5 to 90.7 KB; visitors nothing.
- **PR 2, asks in three sizes:** one Haiku call does a small ask or sizes it; a medium ask is said back (5 credits, taken on Build, given back if the plan fails) and a Sonnet plan of existing operations lands as one Undo step, each step checked like a tap; big and Huston Logic asks go out with a write-up; outcome counts on `/owner`; the key read in one place (`ask/key.ts`); three labeled Sample asks in the demo. Review: 11 findings (two high: a 30-second limit too short for plans, and several same-key KV writes per request), all fixed; the ask tests now run on a strict fake KV. Worst case at the defaults: about $3 a site a month (20 medium asks); about $30 if every plan failed (2 tries per say-back).
- **PR 3, more by tapping:** Add a team member, post, video or episode (never a testimonial: those need the client's written OK) and Take out any of them (archived, nothing deleted), through the editor's existing `add_item` and `set_item_status`; a section's Design (its declared variants) and a video's or episode's address (the embed rules). A new page's lists before publishing stay queued (Needs Grant 48). Review: 12 findings, none high, all fixed. A padding class in a test helper that leaked into visitors' CSS was caught by the byte-compare and replaced with a style.
- **PR 4 (#82), easy sign-in and the recorder; PR 5 (#83), the two decisions** (details in their PRs and `docs/EDITING.md`).
- **Stage 6, big asks:** #84 the design (`docs/superpowers/specs/2026-12-13-edit-mode-big-asks-design.md`: an issue the editor's App can already open starts a pinned `claude-code-action` workflow; the fence is a required `big-ask-scope` check; Grant merges the first ten). 6.2 builds it thin and off (`bigAsks.perMonth` 0): the say-back, Build a preview, progress, Accept and Drop over a `BigBuildRunner` with a mock runner; the real runner is not built and its workflow is only a proposal (`docs/proposals/big-ask-files/`). Review: no blockers; the workflow proposal hardened (no stored token, no npm scripts beside the key, unrunnable pins).

| Measure | PR 1 (#79) | PR 2 (#80) | PR 3 (#81) | PR 4 (#82) | PR 5 (#83) | Stage 6 (#84, 6.2) |
|---|---|---|---|---|---|---|
| Wall-clock time | 10:30 to 12:20 UTC | 11:20 to 12:50 | 12:30 to 13:35 | 12:30 to 13:50 | 13:00 to 14:00 | 14:50 to 16:05 |
| Commits | 19 plus 6 merges | 9 plus 5 merges | 9 plus 4 merges | 8 plus 4 merges | 1 plus 3 merges | 9 plus 4 merges |
| Time in checks | about 45 minutes | about 35 minutes | about 30 minutes | about 25 minutes | about 2 minutes | about 20 minutes |
| Time waiting on CI | about 30 minutes (one a11y fix) | about 15 minutes | about 35 minutes (the suite hit its cap; a test fixed) | about 15 minutes | about 12 minutes | about 12 minutes (#84); 6.2 see the PR |

## Record: For the master lines moved from STATUS.md on 2026-12-13, build 10 (unchanged)

- The count of unpublished changes opens a list of every change, with a take back for each one.
- Owners have a sixth tile, Business: their facts (name, phone, email, address, service area, opening hours, social links) and their voice in one place; no AI cost.
- What the owner writes as their voice, and their facts, now go with every AI suggestion and rewrite, as information only; links never go.
- Owners can try a whole new look for their site in one tap: a set of their approved brand colors and a font pairing, shown on every page at once, published as one change; no AI.
- A look changes only colors and fonts; corner shape, button style and spacing stay part of the design (whether shape becomes a setting is open).
- The accessibility check in CI now runs two test workers side by side instead of raising its time limit.
- Owners can now change their logo by tapping, with plain instructions; SVG logos still go through Huston Logic, because an SVG can carry hidden code.

## Record: moved from STATUS.md on 2026-12-14 (unchanged)

## Last run: Edit mode, build 10 (2026-12-13)

Process run from Grant's brief of 13 December, stage 1 of 4 (then hustonlogic.com, Structural Integrity Engineering and Jewelry Creation Studios). Spec and plan: `docs/superpowers/specs/2026-12-13-edit-mode-build-10-design.md`, `docs/superpowers/plans/2026-12-13-edit-mode-build-10.md`. Opus planned, merged and reviewed; six Sonnet implementers in parallel worktrees; one session branch, one PR at a time; the brief's 1.1 to 1.8 and add-ons A to D grouped into seven PRs.
- **#86** (C) the editor on a computer: a side panel at 1024 px and wider with a mouse, hover outline, keyboard at 1280. **#87** (1.4, 1.5, B) Everywhere, reach, credits kept on unusable plans, the note box. **#88** (1.6, A) Events (off by default), the calendar sample and its real path, What changed. **#89** (1.3) reorder and hide, `report:lists`, the paragraphs migration. **#90** (1.1, 1.2) tap what I meant, Something else here?, button looks, Format, `report:marks`. **#91** (1.7, D) two films, 66 s each (2.0 and 2.8 MB), WebVTT captions. **#92** (1.8) `/blocks/dark` and a dark a11y project, the `ink` fix, `fixedMenu`, editor specs that read the site's own pages and settings; a client simulation (fixed brand and menu, a different Home) passed every editor spec.
- **Caught by CI and fixed at the cause:** a Send spec broken by the note box; an unmarked empty-list field; a regex filtering `<script>` in a test (CodeQL); a spec racing the editor's start; the a11y suite passing its 10 minute cap (now 3 workers).
- **Proof:** every production build byte-identical to `main` (#92: CSS ink only); `check:fast` on every merge; full a11y suite 673 passed, 0 failed locally on 3 workers. **Weight:** owner script 243 to 289 KB (63 to 75 KB gzipped), 313 KB (81) with the ask box; demo 389 to 458 KB (100 to 117 KB gzipped). Visitors get nothing new.

| Measure | #86 | #87 | #88 | #89 | #90 | #91 | #92 |
|---|---|---|---|---|---|---|---|
| Wall-clock time | 18:24 to 19:01 UTC | 18:35 to 19:36 | 18:35 to 20:01 | 18:30 to 20:28 | 18:30 to 20:56 | 20:05 to 21:06 | 18:30 to 21:30 |
| Commits | 1 | 3 plus 1 fix | 2 plus 1 fix | 2 plus 2 fixes | 3 plus 1 fix | 1 | 6 |
| Time in checks | about 6 minutes | about 8 minutes | about 8 minutes | about 8 minutes | about 10 minutes | about 3 minutes | about 15 minutes |
| Time waiting on CI | about 8 minutes | about 20 minutes | about 22 minutes (one a11y fix) | about 25 minutes (CodeQL and a11y fixes) | about 24 minutes (a11y cap) | about 8 minutes | see the PR |

## Record: For the master lines moved from STATUS.md on 2026-12-14 (unchanged)

- One ask box now sizes the ask: small changes happen at once; bigger ones are said back first, cost 5 credits and are built from existing parts only; anything new goes to Huston Logic with a write-up.
- Owners can add and take out team members, posts, videos and episodes by tapping, change a section's design and a video's link; new reviews still need the client's written OK through Huston Logic.
- Owners can undo and redo their unpublished changes one step at a time; each step is named, such as "Undo: headline on Home".

## Record: per-site setup items moved from STATUS.md Needs Grant on 2026-12-14 (unchanged; each is described in the doc it names)

6. For each site that sells gift cards on the Google Sheet: add the tabs "Gift cards" and "Gift cards preview" with the header row in
   `docs/PAYMENTS.md`, paste the new `docs/apps-script/contact-sheet.gs` and deploy a new version.
7. Pipeline app (separate repo): `/intake` now takes a payment id as a key, so a repeated webhook makes one record (run 17). This template does not send it
   yet: send `key`, `kind`, `value` and `details` from the payment and booking handlers and correct `docs/TRACKING.md` and `docs/PAYMENTS.md`. Its own run.
8. First catalog site: `docs/EDITING.md`, "Catalog" (settings, import dry run then `--write`, a page with the `catalog` block), then one real
   quote on the preview (Sheet row, both emails); delete the test row.
10. For each site that saves to the Google Sheet: add five header cells to row 1, `Came from | Campaign | Click ID | First seen (UTC) | Days to note`: columns L to P on "Submissions" and "Preview", G to K on "Forms" and "Forms preview". First check those columns are empty and move any column the owner added there to the right. Rows already save with the new cells (the Apps Script takes up to 20 columns); sites on the Pipeline app need nothing. Every site's privacy page should mention the source cookie, tags or not (`docs/TRACKING.md`, wording).
12. On the first live site with tracking, confirm what local tests could not: GA4 DebugView and Meta Test events show the events, the console has
   no CSP error, and a Safari visitor back after 7+ days still shows the ad (ruling 2).
15. For each site that saves to the Google Sheet, before its owner adds a form: open the Sheet, add two tabs named "Forms" and "Forms preview", each with the header row `Received (UTC) | Form | Name | Email | Answers | Mode`; for the Apps Script writer, paste the new `docs/apps-script/contact-sheet.gs` into the script, set Script Properties `TAB_FORMS` and `TAB_FORMS_PREVIEW` only if you named the tabs differently, then Deploy, Manage deployments, edit the web app, New version (same URL, so no Worker secret changes). Until then a new form's answers still reach the owner by email, which says "Sheet: NOT saved - add this one by hand". Sites on the Pipeline app need nothing.
16. On the first real site with a download form, send one test submission and look at the email the visitor gets (only mocked so far), then
   delete the test row or lead.
17. For each client site, set the per-client values from the last run: `business.timeZone` in `site.config.ts`, the palette, fonts and logo in
   `src/content/brand.json`, the business details in `src/content/business.json`, then `npm run sync:config`. Remove or archive the template's
   example posts, videos, episodes, testimonials and team member the site does not use (the launch gate fails on their placeholders).
18. `.github/workflows/ci.yml` in `main` has no content or design check steps, and the uncommitted steps from an earlier run are no longer in your
   working copy (read on the Mac, 2026-12-07). Item 19's proposed file includes them.
26. Connect a site to a Pipeline app copy (only mocked tests so far): set `INTAKE_SECRET` in the app copy and the site, set `contact.destination`
   to `"pipeline"`, `contact.pipelineUrl` and `contact.rateLimitIds`, `npm run sync:config`, merge, then send one test note and delete the test
   lead. Optional: teach the intake a form-name field (today the form's name is the first line of the message).

## Moved from STATUS.md on 2026-12-15: last run of 2026-12-14

## Last run: guide, monthly note, try-it links, motion options (2026-12-14)

Process run, stage 4 of Grant's brief of 14 December (stages 1 to 3 were on hustonlogic.com). Opus planned and reviewed; four
Sonnet implementers in parallel worktrees; paused once for usage and resumed (22:29 UTC). One PR per feature area.
- **#100** the handoff guide (merged): speaks as the site (`speakerFor` reads `voice.json`), examples only for what the site has
  (no booking for an engineering firm), a free plan reads as included, "editing not on" said once at the top.
- **#101** the monthly note: one booking or order is one count by construction (one opaque KV key per item, the month from the
  checkout's creation time; races, re-deliveries and retries count once); `Owner note:` lines read safely; the PR template and
  PROCESS.md rule 20.
- **#99** `?try-it=<step>` links ported (output unchanged); **#102** motion options, off by default (off = 22 screens identical).
- **This PR:** specs that rebuild the showcase wait for hydration (a race seen on hustonlogic.com: 4 in 10 failed; now 0).
- **Caught in review:** marks could double count (now per-item keys); "Free for 3 months, then $20" read as free; hidden arrivals.

| Measure | Value |
|---|---|
| Wall-clock time | about 1 hour of work across 08:00 to 08:31 and 22:29 to 23:30 UTC (paused between) |
| Commits | about 20 across five branches |
| Time in checks | about 25 minutes (full checks, two pixel-identical proofs, a11y specs) |
| Time waiting on CI | auto-merge queued; see each PR |


## For the master, run of 20 December (one-command setup)

- Setting up a new client site's accounts is now one command on Grant's Mac plus a few answers; it does what a script can and lists what is left.
- What stays by hand for each new site: the domain's zone and DNS, connecting Workers Builds, creating the site's GitHub App, and the outside accounts (Resend, Google, Anthropic, uptime).
- The command never spends money, touches DNS or merges; it never shows, saves or commits a secret.
- Each site keeps its own GitHub App and its own upload bucket: sharing them would let one leak reach every client (recommendation kept, nothing changed).

## Run: one-command site setup (2026-12-20)

Process run of Grant's brief of 20 December. Opus planned, wrote the design and reviewed; Sonnet implemented and fixed; Haiku
wrote `docs/PROVISION.md`. Spec and plan: `docs/superpowers/specs/2026-12-20-provision-design.md`, `docs/superpowers/plans/2026-12-20-provision.md`.
- **#114** (merged, green): editor-on builds list the owner's guide and notes pages (hustonlogic.com's 19 December a11y cause), with a test.
- **#115** (merged, green; one `lighthouse` NO_NAVSTART re-run): `npm run provision` (dry run, `--apply`, `--check`), mocks only, never a real account; code and security reviews, 27 findings fixed.
- First run (`docs/PROVISION.md` 5, 6, 10): set the two tokens and the account id, then `npm run provision -- --check ../huston-tech-website`.

| Measure | Value |
|---|---|
| Wall-clock time | about 04:30 to 06:00 UTC to open #115 |
| Commits | 12: 1 in #114, 11 in #115 |
| Time in checks | about 15 minutes (`check:fast` per commit, 2 full checks, the provision tests) |
| Time waiting on CI | about 25 minutes for #114, in parallel with #115's work |

## Open items moved out of STATUS.md on 2026-12-23 (still open, unchanged)

1. PayPal for Jewelry Creation Studios (`docs/PAYMENTS.md`, "PayPal"). The site went live with it on 2026-12-04 (huston-logic/jewelry-creation-studios#14).
   a. Done: #45 merged and ported. Copy still to approve: the "time no longer held" words in `src/content/booking.ts`, `stuck-payment-email.ts`, `src/payments/words.ts`.
   d. The tabs and the Apps Script version are done. Open: earlier certificates on the Gift cards tab, if he has any (Balance filled in; 12-character codes).
   f. Open: one real guest card purchase on the live site, refunded (the Sheet's live tabs were empty on 2026-12-07). Mocks could not prove: that a guest is
      offered the card form on his account and comes back, that a refund shows on the order (walk step 10), and that the other mode's keys are refused (step 11).
2. #44 (merged) "Needs your eyes": AGENTS.md, README, package.json (one script). Copy to approve: the certificate wording in `src/content/booking.ts` and
   `booking-emails.ts`, the chat tools' sentences in `worker/editor/certificates.ts`. Before the first site turns it on (accounts, so yours):
   `docs/PAYMENTS.md`, "Set up redemption on one site" and "Test walk: gift certificates at booking". The walk must prove what mocks could not:
   that Customers write covers balance entries, and that Stripe lists an entry right after writing it. From #41: AGENTS.md (one line), six words
   in `src/content/catalog.ts`, one swipe on a real phone. From #42 (per-piece amounts, merged): AGENTS.md (one phrase in the Catalog paragraph);
   confirm A3, A5 and A6 (`docs/history/STATUS-history.md`). From #40 (booking, merged): "Needs your eyes": AGENTS.md (Booking paragraph, Worker imports, secrets,
   `BOOKING_FIXTURE`), README, package.json (test globs; no dependency). Copy: `src/content/booking.ts`, `booking-emails.ts`, event text in
   `worker/booking/events.ts`, `src/content/forms/booking.json`, `booking.json`'s and (from #39) `gift-cards.json`'s placeholders,
   `gift-cards.ts`, `gift-card-emails.ts`, `gift-certificate.ts`.
3. First booking site (accounts, so yours): `docs/BOOKING.md` sections 3 and 4 (key, calendar sharing, test calendar, time zone,
   `checkout.session.expired`, Bookings tabs, test booking). Confirm what mocks could not: the two Google scopes on a shared calendar, the lock
   (a Durable Object) deploys, the 15-minute cron runs on the live Worker.
4. Decide whether booking's times route needs its own rate-limit binding (design R8's cost; one more namespace id per site).
5. Before the first site sells gift cards, with a real Stripe test-mode key (accounts, so yours; `docs/PAYMENTS.md`): confirm the restricted key works with Checkout Sessions write, PaymentIntents write and Charges read (the Worker expands the charge; a missing permission fails every confirm), that the pinned `Stripe-Version` (`2025-10-29.clover`) is accepted, that Resend accepts the PDF attachment, and walk one test purchase with card 4242 4242 4242 4242.
11. Before ads run on a site (accounts, so yours): `docs/TRACKING.md`, "Set up one site", steps 1 to 11: GA4 property and two
   enhanced-measurement switches off, Google Ads Lead and Purchase conversion actions and labels, auto-tagging on, enhanced conversions off, link
   Ads to GA4, key events, the Meta Pixel with Automatic advanced matching off. Put the IDs in `site.config.ts`, `npm run sync:config`, PR. Then
   test each tag on the live site and update the privacy page (`docs/LAUNCH-CHECKLIST.md` D12 to D15; the privacy wording is a copy decision for
   you and the client).
14. Decide whether Google Ads should build remarketing lists. Off now: page views go to GA4 only, because a page view to Ads sets third-party
   cookies on every page (best practices fell to 73). Ruling 17 in `docs/superpowers/specs/2026-11-27-ad-tracking-design.md`.
58. Owner home, guide and note (#95 to #97; spec `docs/superpowers/specs/2026-12-13-owner-home-guide-and-note-design.md`).
   a. Per site: fill in `src/content/handoff.json` (plan, fee), then `npm run build` and `npm run handoff:guide -- --shots`, and walk
      the PDF with the owner (`docs/LAUNCH-CHECKLIST.md`). Commit the stills with `--keep-shots` if the in-site guide should show them.
   b. Google reports (accounts, so yours; `docs/TRACKING.md`, "Reports for the monthly note"): one Google Cloud project with the
      Analytics Data API and Search Console API on, one service account, its key file on your Mac (`GOOGLE_REPORTS_KEY_FILE`). Per
      client: add the service account as Viewer in GA4 and as a Restricted user in Search Console, set `reports` in `site.config.ts`,
      and add the privacy sentence. Re-check the API facts listed there first: Google's docs could not be read from the cloud session.
   c. Counts and credits are read with your own Wrangler login: `npm run owner-note -- --month YYYY-MM --kv`. The Lighthouse artifact
      download was blocked in the cloud session (a storage host), so speed and accessibility scores were proved only with fakes.
   d. Not built, each needs an account of yours: Meta ad spend (a system user token), a direct Google Ads link (a developer token),
      uptime from an outside monitor (a service and its key). Sending the note: `docs/proposals/monthly-note-send.md`.
   e. Copy to approve: the tile lines, the Connections lines, the guide's words (`src/handoff/guide.ts`), the note's words and rules
      (`scripts/owner-note/render.mjs`, `rules.mjs`). Decide whether to adopt `docs/proposals/handoff-skill.md`.
19. Decide the content fast lane: `docs/proposals/content-fast-lane.md` (it names its rule 18, but 18 and 19 are now taken: use 20). To adopt it: first change the "Protect
   main" ruleset to add `change-scope` as a required check, then on a new branch run `cp docs/proposals/content-fast-lane-files/ci.yml.proposed
   .github/workflows/ci.yml`, `cp docs/proposals/content-fast-lane-files/lighthouserc.cjs.proposed lighthouserc.cjs` and `cp
   docs/proposals/content-fast-lane-files/site.a11y.spec.ts.proposed tests/a11y/site.a11y.spec.ts`, then PR. Per CLAUDE.md a new required check
   needs 5 clean runs and a deliberate-failure proof PR first. Then add it to PROCESS.md (text in the proposal). Forms add to the reasons:
   the scope check's form rules block an editor change only once `change-scope` is required.
33. New client sites: `npm run provision` (`docs/PROVISION.md`) now makes the repo, ruleset, auto-merge, label, Cloudflare pieces,
   Access app, register row and PR, and pipes each secret to Wrangler; it lists what is left for you. First: make its two tokens
   (section 3 and 4 there), then the dry run and `--check ../huston-tech-website` (commands in "Last run"); the Cloudflare endpoints and
   token permission names were written without a live account: send any `unknown` line to Claude. Still yours: rehearse `docs/OFFBOARDING.md`.
23. Decide the one-connector option for clients with a site and the Pipeline app: `docs/proposals/one-connector.md`.
29. Copy decision (yours): older client sites may still say "Websites are hosted on Cloudflare, in an account in your name". That is false under
   managed hosting.
31. Decide the AGENTS.md question from `docs/TEMPLATE.md` section E: which Huston content rules stay as template defaults. Same kind (was item 46): Decide: README and AGENTS.md say the launch gate fails on false `decisionsConfirmed` flags; the template has none (from hustonlogic.com). Drop or port.
59. Build 11 (#104, #105). Copy to approve: the words listed in #104 and the beats in `src/content/showcase-script.json`. Decide: the
   microphone header (`microphone=(self)` only while Edit mode is on), and whether "Stuck? Send it to Grant." should name Huston Logic (a fresh
   viewer could not link it to the button). Privacy wording for a site with Edit mode on: the browser recognises speech, on the device where it
   can, else through its maker (Google, Microsoft, Apple). On your iPhone: speak an ask, say "undo", watch the line step aside for typing.
60. Catalog editing (#110 to #112; spec `docs/superpowers/specs/2026-12-20-catalog-editing-design.md`). Copy to approve: the words listed in each PR
   and `src/catalog/plain-problems.ts`. Decide: the warning starts at 10 pieces; 10 pieces' own files per publish stays (base price bulk asks over
   10 go to Huston Logic). For Jewelry Creation Studios: port with `docs/EDITING.md`, "Port notes for a client site" (its `shown-price.ts` returns
   the fee plus materials plus tax; its cart skips unavailable pieces), turn the flag on, then the 5-step phone check there on a real phone (mocks could not prove a real AI's `price_change`, or iOS Safari).

## Items taken out of STATUS.md on 2026-12-24 (done, or replaced by a shorter line; unchanged)

0. Dylan's site (huston-logic/structural-integrity-engineering; its own STATUS wins, checked 2026-12-20): the four improvements, rule 19 and the
   search checks are ported (it caught up to #83). What is left is its own Needs Grant A; template work from #84 on is not ported there yet.
35. Edit mode on hustonlogic.com (accounts, so yours). Its code is there (ghuston/huston-tech-website#86); once #119 is ported, the editor (item 20)
   turns Edit mode on with it. Until uploads (item 22) work there, photo actions stay hidden. Walk it on a phone (`docs/EDITING.md`, "Edit mode").
36. Ask box on hustonlogic.com later (after 35; its code is there too; `docs/EDITING.md`, "The ask box"): an Anthropic workspace with a monthly spend
   limit and a key; `npx wrangler secret put ANTHROPIC_API_KEY`; `editor.editMode.ai.enabled: true`, `sync:config`, PR; one ask on a phone.
37. Run `npm run test:asks` once with the key set on your Mac (cents). Mocks could not prove the real API takes the request, how often each
   model's answers are valid, or the real cost; then pick the default model.
38. Try-it on hustonlogic.com (`docs/EDITING.md`, "Try-it mode"; that site's own STATUS wins, checked 2026-12-20): on in its code. The failed
   production deploy is off its list; its stack merged as one PR (ghuston/huston-tech-website#106) on 2026-12-20. Next: its Needs Grant 11, the
   phone and computer checks on the live site once that deploy is live. Previews of a prospect's repo: `tryIt.previews: true`.
45. Port #71 to each client site: the launch gate (`scripts/check-placeholders.mjs` and its test), the sheet's Escape fix and the burst
   (hustonlogic.com already has `editInPlace`). On each live site, read the Cloudflare build command and run exactly that before a deploy is called safe. Port build 6 to hustonlogic.com too (it has Edit mode and try-it): the editor scripts, `worker/editor/edit-mode/`, `src/edit-mode/`, `scripts/finish-build.mjs`, `scripts/fixed-images.mjs` and their tests, then item 43.
51. Done (#109): the `a11y` suite runs in three shards; `docs/proposals/a11y-shards/` can go, and the 13-minute cap can go back to 10.
53. Build 8 copy and ports. Copy to approve: the Business screen's words and the Voice form's labels and hints (`worker/editor/edit-mode/script.ts`, `src/settings/voice.ts`), and `src/content/voice.json`'s seed. Every site needs `src/content/voice.json` now (the content check fails without it): a client port copies it with the code. The build now also refuses a social link that is not https on its network's own site (the draft route already did): check each client's `business.json` before porting. Port builds 6 to 8 to hustonlogic.com with item 45.
61. From #118 and #119: port both to ghuston/huston-tech-website and Dylan's site in a session with those repos attached (not attached here; a site that
   set `editMode.enabled: false` keeps it). Decide (design): the filled accent tile and the desktop columns (spec, "AI-default flags"). Dependabot: 4 open
   alerts on dev-only `minimatch` and `glob` (1 high); an upgrade, so yours to approve. Then the 5-step phone check on the first editor site.
62. From the editor call budget run (#122 to #124): port #123 and #124 (and #122's HOSTING.md section) to ghuston/huston-tech-website in a session with it attached (not attached here; its own #123 already has the ask's reason words), then one ask on the live site and its log; confirm hustonlogic.com's account is on Workers Paid with `npm run provision -- --check ../huston-tech-website` (the plan line needs Account > Billing > Read; if a paid account reads as Free, send the line to Claude: the subscription's name was guessed without a live account). Then Dylan's and Jewelry Creation Studios' sites.
   g. Dependencies (yours): GitHub shows 2 Dependabot alerts on `main` (1 high, 1 moderate); not touched in this run.
   i. Port build 12 to ghuston/huston-tech-website and the client sites in a session with those repos attached; the list is in #139's description.

# Moved out of STATUS.md on 2026-12-29

0. Client sites: the four-repo cloud run of 2026-12-24 brings hustonlogic.com and Dylan's site to this template's newest commit, and Jewelry Creation Studios by four open pull requests that wait
   for you. Each site's own STATUS says what is live and what is yours; it wins over this file.

## For the master

- Every client site runs on the Workers Paid plan: on the Free plan one Edit mode ask could pass the 50-call limit per request and fail at random.
- Editing a site now makes far fewer calls (one ask: 620 to 16 on a large test site), and every failure says why in the log.
- A new client with the editor on can edit by tapping at once: Edit mode is now on by default; the ask box and uploads still wait for their set-up.
- The owner home has a finished look in each client's own colors, with Edit this site first.
- An owner who has never seen the editor can now make the common changes on a phone: three simulated first-time owners did 29 jobs, all 87 tries finished, and none made a wrong tap on the eighteen most common jobs.
- A tap changes the thing tapped at once; "Quick changes" lists what the site can do, in the owner's words.
- Owners can now change their hours, add a day off, and put up an announcement with a last day.
- Lists (questions, prices, team, photos, posts, events) are added to and reordered on the page; many photos go up at once.
- The site asks the owner one quick question at a time (a holiday, old hours), with no AI and no email.
- Before a publish the editor checks how the changes look and warns; it never blocks.
- To make a day off or an offer come down on its own, each site needs one deploy hook and one secret (yours to set).
- Reviews from customers stay off until Grant turns them on per site.

## Last run: Edit mode build 12, "zero learning curve" (2026-12-22 and 23)

- A process run of Grant's brief of 22 December in a cloud session. The main session designed, planned, reviewed and judged; every implementer and simulated owner was a subagent on Opus or Sonnet.
- After it, from the four-repo port run (2026-12-24): #141 to #148, small fixes found by the ports (#143: test traces without the film strip; #144: the business name beside a logo picture is typed, the picture opens the logo; #145: the editor's rings show on a dark page; #146, #147: tests that failed on a site with the quick questions off, or on a busy machine; #148: the demo's new page opens at its top).
- Twelve pull requests: #126 (measure first), #127 (four sections), #130 (owner page forms), #131 (tap it, change it), #132 and #133 (hours, closures, announcements), #134 (lists on the page), #135 (Quick changes), #136 (pristine by construction), #137 (the site asks), #138 (photos and a post), and #139 (the final round).
- Each merged with every required check green; three CI failures on the way (#132 CodeQL on a test, #136 a frame test that heard Playwright's own trace script, #138 a test that raced an answer) were each fixed at the cause.
- The six faults of 21 December (nothing says the page can be tapped; a headline took four taps; the first tap opened too much; a photo offered "Make this headline shorter"; the card said "Headline, line 1 (first voice)"; "That's the most this text can hold" with no count) are each fixed and pinned by a test.
- **First-time owners, before and after** (three simulated owners: hurried, cautious, not technical; taps and wrong taps in that order; a session's taps count every tap it made, also looking around; the budgets, 2, 3 and 4, are measured by script with `npm run report:taps`; "Now" is the last full round, 87 sessions on the final code).

| Job | Before: done, taps, wrong taps | Now: done, taps, wrong taps |
| --- | --- | --- |
| 1 Closed this Friday | 3 of 3, but as words in another place; 6, 7, 9; 2, 3, 4 | 3 of 3, a real day off; 4, 5, 6; 0, 0, 0 |
| 2 Saturday closes at 4 | 0 of 3; 10, 8, 11; 6, 4, 7 | 3 of 3; 4, 4, 4; 0, 0, 0 |
| 4 Change the headline | 3 of 3; 4, 4, 4; 0, 0, 0 | 3 of 3; 2, 2, 2; 0, 0, 0 |
| 5 Swap a photo | 3 of 3; 9, 9, 10; 2, 2, 3 | 3 of 3; 4, 5, 5; 0, 0, 0 |
| 7 New phone number | 3 of 3; 3, 3, 5; 0, 0, 0 | 3 of 3; 4, 4, 4; 0, 0, 0 (it now also changes the other two places) |
| 11 Add a team member | 3 of 3; 17, 13, 18; 9, 4, 6 | 3 of 3; 5, 5, 5; 0, 0, 0 |
| 13 Add a question | 2 of 3; 8, 20, 21; 6, 4, 5 | 3 of 3; 6, 5, 6; 0, 0, 0 |
| 17 Change a button's words | 3 of 3; 4, 4, 4; 0, 0, 0 | 3 of 3; 2, 2, 2; 0, 0, 0 |
| All 29 jobs on the sample page | 8 were tried; the rest had no way by tapping | 87 of 87 done; jobs 1 to 7: no wrong tap; jobs 8 to 18: no wrong tap; jobs 19 to 33: 5 wrong taps (the first round on `main`: 86 of 87, with 0, 5 and 16) |

The full table for all 29 jobs is in `docs/EDITING.md`, "Tap budgets and first-time owners". Jobs 21, 29, 30 and 31 are not on the sample page and were not tried.
One design critique from screenshots at 390 and 1440 (light and dark), one accessibility review of the whole build (15 findings, 3 important) and a keyboard-only walk (18 notes): fixed in #139, but for the few it lists as left by ruling.

| Measure | Value |
|---|---|
| Wall-clock time | 07:39 UTC 22 December to 21:44 UTC 23 December (the last merge), with two stops for usage (12:00 to 16:38 and 01:35 to 02:40); the weekly limit also refused 17 owner sessions at 20:10, re-run at once |
| Commits | 237 in the eleven merged pull requests, plus 60 in #139 |
| Time in checks | roughly 8 hours of machine time, run by the builders in parallel (an estimate: about a minute of `check:fast` before each commit, and about 20 minutes of full `check` and browser suite before each pull request) |
| Time waiting on CI | about 4 hours 40 minutes from open to merge across the eleven merged pull requests (6 to 84 minutes each; the three with a CI failure took 43, 67 and 84), with reviews and owner rounds running meanwhile |
