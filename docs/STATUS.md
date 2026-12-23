# Status: site-template

Business priorities live in the Google Doc "00 Huston Logic: Source of Truth"; this file is the repo's status.
How sites are built: `docs/PROCESS.md`. Rules for keeping this file: CLAUDE.md, "Status and source of truth", and the
caps in `docs/PROCESS.md` (max 150 lines; current state, Needs Grant, For the master and the last run only). Older
history, unchanged: `docs/history/STATUS-history.md`. Last verified with `gh` on 2026-12-23.

## Current state

- **Repo:** `huston-logic/site-template`, a GitHub template; default branch `main`, ruleset "Protect main", "Allow auto-merge" on.
- **Live:** not checked from the repo; client sites deploy from their own repos.
- **Merged:** PRs #1 to #84 except #3 (Dependabot, closed unmerged) and #43 (a closed proof PR); build 9: #79 (fixes from the phone), #80 (asks in three sizes), #81 (more by tapping), #82 (easy sign-in, the showcase recorder), #83 (two decisions), 2026-12-13, all required checks green. #84 and #85 (big asks, thin and off). Build 10: #86 to #92 merged 2026-12-13. Owner home, guide and note: #95, #96 merged 2026-12-14; #97 merged; #98 merged. Run of 14 December, stage 4: #99 to #103 merged. Run of 15 December: #104 (ask from anywhere) and #105 (the showcase videos) merged with every required check green; stage 3 landed as ghuston/huston-tech-website#106. #107 and #108 (Dependabot) and #109 (the a11y suite in three shards) merged. Run of 20 December: catalog editing, #110 to #112 merged with every required check green; one-command setup: #114 and #115 merged with every required check green. Owner home look: #118 and Edit mode on by default: #119 merged with every required check green. Editor call budget: #122 to #124 merged with every required check green. Merges run to #138.
- **Edit mode (#61 to #104; on by default with the editor since #119):** every sheet starts with the ask line (type or speak; free commands cost no credit, #104); one tap opens a sheet of one-word tiles (Text, Image, Button; Section, Switch page, New, Files, Style, Business); words, photos, links, page names and search text,
  the logo, brand colors (approved first) and fonts (shown at once), sections, pages, files and list items; Send this to Huston Logic; the ask box and try-it mode (saves nothing). Mocks and a fake AI only. Build 8: Looks (a whole-site set of colors and fonts, tried at once, one change) and the Business tile (facts, hours, social links and the voice the AI writes in).
- **Edit mode build 12, "zero learning curve" (#126, #127, #130 to #138, and this pull request):** a tap acts at once (words are typed where they are; a photo, a price, a day, the hours, the announcement and a button each open their own short screen);
  **Quick changes** ("What do you want to do?") lists the jobs a site can do; hours, days off and an announcement with a last day (shown under the weekly hours and in the search data); lists are added to, moved, hidden and removed on the page, many photos at once,
  a whole post with **Tidy it up**, events, prices that warn at 50%; four new sections (price list, special offer, before and after, hiring); the site asks one quick question at a time (rules and holiday lists, no AI, no email);
  words are tidied as they are saved and **Publish** first checks how the changes look. Off by default: reviews (`editor.editMode.reviews`), the timed rebuild (`timed.rebuild`), big builds. On by default with Edit mode: the questions (`editor.editMode.nudges`, country US).
  Mocks and the fake AI only. Tap budgets: 28 of 33 jobs within budget (7 before); adding a review takes 4 taps against 3, and four jobs are not on the sample page.
- **Catalog editing in Edit mode (#110 to #112), off by default** (`editor.editMode.catalog.enabled`): tap a piece to change its words, photos,
  filters, option groups and prices, hide it or mark it unavailable, add one as a draft; a Prices screen that checks every change first and warns at 10
  or more prices; bulk price asks the Worker counts and applies. Mocks and the fake AI only; try-it on the `/blocks` example.
- **Also in `main`:** Dylan's four improvements (#51 to #55), search basics (#50, #53); the editor, uploads, collections, brand, forms,
  tracking, catalog (#37, #41, #42), fonts (#38); off by default, mocks only: payments (#39, #45), booking (#40), certificates (#44).
- **Editor call budget (#122 to #124):** no editor request passes 25 outgoing calls on a 40-page, 60-item, 10-form test site (an ask: 620 to 16); file texts are read in batches and cached by sha in `EDITOR_KV`; failures log one fixed reason word.
- **Still open per `docs/TEMPLATE.md`:** README polish; which Huston content rules in AGENTS.md stay as defaults (item 31).

## Needs Grant

In order. First: read "Needs your eyes" on #74 (AGENTS.md), #70 (CLAUDE.md: auto-merge for every PR), #71 (AGENTS.md, README), #68 (AGENTS.md) and #67 (AGENTS.md), then on #63 (AGENTS.md, package.json, site.config.ts), then on #61 (the same three), then on #53 (AGENTS.md, CLAUDE.md, README, package.json) and on #51, #52, #54, #55, and the owner words listed in #55.

0. Dylan's site (huston-logic/structural-integrity-engineering; its own STATUS wins, checked 2026-12-20): the four improvements, rule 19 and the
   search checks are ported (it caught up to #83). What is left is its own Needs Grant A; template work from #84 on is not ported there yet.

Older open items (1 to 5, 11, 14, 19, 23, 29, 31, 33, 58, 59 and 60) are kept, unchanged, in `docs/history/STATUS-history.md`, "Open items moved out of STATUS.md on 2026-12-23".

20. Turn the editor on for the first site (accounts and secrets, so yours): `docs/EDITING.md`, "Set up the editor on one site", steps a to g.
   Brand changes by chat also need `editor.workersSubdomain` set.
21. On that first site, confirm what mocks could not: a real AI app connects; `/site-version.json` shows the deployed commit and `drafts: false`;
   `/blocks` is the 404 page; a preview link opens; the yes-to-live minutes; a draft post shows on its preview and not on the live site; a
   Spotify and an Apple Podcasts episode play; a form added by chat sends, lands in the Sheet's Forms tab (after item 15) and emails the owner.
22. Turn uploads on for that site: `docs/EDITING.md`, "Set up uploads on one site", steps h to l. Then confirm a portrait iPhone HEIC photo shows
   upright, a PDF downloads with the sandbox header, a phone video is refused, and a transparent PNG logo stays transparent.
35. Edit mode on hustonlogic.com (accounts, so yours). Its code is there (ghuston/huston-tech-website#86); once #119 is ported, the editor (item 20)
   turns Edit mode on with it. Until uploads (item 22) work there, photo actions stay hidden. Walk it on a phone (`docs/EDITING.md`, "Edit mode").
36. Ask box on hustonlogic.com later (after 35; its code is there too; `docs/EDITING.md`, "The ask box"): an Anthropic workspace with a monthly spend
   limit and a key; `npx wrangler secret put ANTHROPIC_API_KEY`; `editor.editMode.ai.enabled: true`, `sync:config`, PR; one ask on a phone.
37. Run `npm run test:asks` once with the key set on your Mac (cents). Mocks could not prove the real API takes the request, how often each
   model's answers are valid, or the real cost; then pick the default model.
38. Try-it on hustonlogic.com (`docs/EDITING.md`, "Try-it mode"; that site's own STATUS wins, checked 2026-12-20): on in its code. The failed
   production deploy is off its list; its stack merged as one PR (ghuston/huston-tech-website#106) on 2026-12-20. Next: its Needs Grant 11, the
   phone and computer checks on the live site once that deploy is live. Previews of a prospect's repo: `tryIt.previews: true`.
39. Its demo ask, optional: a demo-only Anthropic workspace with a spend limit and key; `npx wrangler secret put TRY_IT_ANTHROPIC_API_KEY`;
   `contact.turnstileSiteKey` set; `tryIt.ai.enabled: true`; sync:config; PR; one ask on a phone. Privacy page wording (copy decision).
   Mocks could not prove the real Durable Object counts, Turnstile in the ask box on Safari, or the real API.
42. Collection items can now be added (posts, team members, videos, episodes) and taken out (also testimonials) by tapping (build 9, PR 3). Still open: new testimonials (they need the client's written approval, so only "Send this to Huston Logic"), a post's date and body past its first paragraph, and lists of plain paragraphs or lists nested in a field.
43. Walk builds 6 to 8 on your iPhone, then Android: `docs/EDITING.md`, "Check it on a real phone" (30 steps; 14 to 19 are build 7, 27 to 30 build 8's looks; tests cannot show iOS keyboards, the bottom address bar or VoiceOver); then `npm run test:sheet` on the Mac (WebKit could not be installed in the cloud). Also (was item 41): Walk build 4 on the first real site with Edit mode on (after 35), on a phone: add, edit, move, remove, take back, new page, publish; the live page matches the draft. And (was item 24): Update Playwright's Chromium on your Mac (installing a browser needs your OK): `npx playwright install chromium`.
44. Decide whether CI's `a11y` job should also run the sheet specs in WebKit (owner-only `ci.yml` edit: install webkit, run `npm run test:sheet`; about 1 minute more). Same kind of decision (was item 30): whether CI's `check` job should also run `npm run check:process`.
45. Port #71 to each client site: the launch gate (`scripts/check-placeholders.mjs` and its test), the sheet's Escape fix and the burst
   (hustonlogic.com already has `editInPlace`). On each live site, read the Cloudflare build command and run exactly that before a deploy is called safe. Port build 6 to hustonlogic.com too (it has Edit mode and try-it): the editor scripts, `worker/editor/edit-mode/`, `src/edit-mode/`, `scripts/finish-build.mjs`, `scripts/fixed-images.mjs` and their tests, then item 43.
48. Build 7 queue, mostly done (build 9, PR 3): a section's design (Section, Design) and a video's or episode's address are now screens. Still open: lists inside the sections of a new page before it is published (the operations exist; the draft keeps a new section's words apart from its list, so this needs the draft model to carry list items for new sections, a separate change). Opening hours and social links have the Business screen (build 8).
49. Set `approved` in `src/content/brand.json` on each client site from its style guide (Huston Logic's choice; the template's are examples). Copy to approve: the logo tips and refusals in `src/edit-mode/logo-rules.ts`, the outside-color warning.
51. Done (#109): the `a11y` suite runs in three shards; `docs/proposals/a11y-shards/` can go, and the 13-minute cap can go back to 10.
52. Decide (design, so yours): whether corner shape becomes a setting a look can change. Today the radii are fixed tokens in `src/app/hl.css`; they could move into `brand.json` with every page pixel-identical, but that reverses "Spacing, shape and motion are not settings" and needs designed alternatives (spec 2026-12-13 build 8, L0 and L7). Button style and spacing stay code either way.
53. Build 8 copy and ports. Copy to approve: the Business screen's words and the Voice form's labels and hints (`worker/editor/edit-mode/script.ts`, `src/settings/voice.ts`), and `src/content/voice.json`'s seed. Every site needs `src/content/voice.json` now (the content check fails without it): a client port copies it with the code. The build now also refuses a social link that is not https on its network's own site (the draft route already did): check each client's `business.json` before porting. Port builds 6 to 8 to hustonlogic.com with item 45.
54. Build 9 copy and decisions. Copy to approve: the Undo and Redo labels, "Your changes", "Your style now" lines, the Files lines, the say-back ("Here is what I think you want:", "This uses 5 of your credits. Build it?"), the partial and Huston Logic lines, and the three demo samples' words (`worker/editor/edit-mode/script.ts`, `ask-script.ts`, `try-it/script.ts`). Decided by you on 13 December and built in build 10 (#87): a plan the AI answered but could not use keeps its credits. Follow-up, not urgent: `editReview` writes the draft twice in one request (from before build 9; Workers KV allows one write per key per second).
55. Two decisions from build 9 (details in `docs/EDITING.md`, "Two decisions for Grant (build 9)"). Sign-in: recommended passkeys beside the emailed code and one-month sessions (Zero Trust settings only, no code; steps there; test one passkey on two sites). AI key: recommended Huston Logic's key, one Anthropic workspace per site with a monthly spending limit of about $10, credits bundled in the monthly fee; an owner's own key only as a custom job.
56. Big asks (Stage 6; design `docs/superpowers/specs/2026-12-13-edit-mode-big-asks-design.md`): when you want them, follow its B8 (the key answer, the org secret, the Claude GitHub App per repo, two repo variables, the proposed workflow, then `big-ask-scope` as a required check after 5 clean runs and a proof PR). Off by default (`bigAsks.perMonth` 0); a build costs about $2 to $5.
57. Build 10 (`docs/superpowers/specs/2026-12-13-edit-mode-build-10-design.md`). Copy to approve: the new words listed in #86 to #92 (Something else here?, Format, button looks, Everywhere, reach, the note box, hide and move, Events and its sample events, the fourth sample, What changed, the video words). Decide or check: (a) the a11y suite's time, see item 51; (b) `ink` no longer ignores the brand (a leftover `#29332d` in `globals.css`), so template text is the brand ink `#1c1917`; client ports keep their ink where a page would change; (c) `prose` and `photo-text` `paragraphs` are lists of `{ text }`: each port runs `node scripts/migrate-paragraphs.mjs`; (d) `/blocks` sits near Lighthouse's 0.9 performance bar (one #88 run 0.87); (e) on your iPhone: the `contenteditable` typing card (Chromium-checked only), Format, Something else here?, hide and Show again, the videos; (f) worst case at the defaults: $3.08 a site a month; about $30 only if the AI service billed every plan call yet timed out.
61. From #118 and #119: port both to ghuston/huston-tech-website and Dylan's site in a session with those repos attached (not attached here; a site that
   set `editMode.enabled: false` keeps it). Decide (design): the filled accent tile and the desktop columns (spec, "AI-default flags"). Dependabot: 4 open
   alerts on dev-only `minimatch` and `glob` (1 high); an upgrade, so yours to approve. Then the 5-step phone check on the first editor site.
62. From the editor call budget run (#122 to #124): port #123 and #124 (and #122's HOSTING.md section) to ghuston/huston-tech-website in a session with it attached (not attached here; its own #123 already has the ask's reason words), then one ask on the live site and its log; confirm hustonlogic.com's account is on Workers Paid with `npm run provision -- --check ../huston-tech-website` (the plan line needs Account > Billing > Read; if a paid account reads as Free, send the line to Claude: the subscription's name was guessed without a live account). Then Dylan's and Jewelry Creation Studios' sites.
63. Build 12 (#126, #127, #130 to #138 and this pull request; `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md`). In order:
   a. Read "Needs your eyes" on each of those pull requests: AGENTS.md, CLAUDE.md where named, package.json (scripts `report:taps`, `sim:owner`), `site.config.ts`
      (new settings `timed`, `editor.editMode.reviews`, `editor.editMode.nudges`), and every new owner word, listed word for word in each. Check the 11 calls in the spec's section 13.
   b. Walk it on your iPhone (below). Only a real phone can prove: Safari's date and time wheels, the keyboard over the typing card, the photo chooser with many photos and
      HEIC photos, the check before publishing in Safari ("Looks good" measures the page in two hidden frames), the post's text box, and (on https only) the microphone.
   c. Per site, so a day off, an announcement's last day or an offer's last day comes down on its own (accounts and a secret, so yours; `docs/EDITING.md`, "Hours, closures and
      announcements"): a Cloudflare deploy hook for the site's build, `npx wrangler secret put REBUILD_HOOK_URL`, the business's time zone, then `timed.rebuild: true`.
      Until then it comes down at the next publish, and the editor says so. Mocks could not prove that the hook starts a build.
   d. Decide: the questions ("The site asks") are on wherever Edit mode is on, country US. Reviews stay off until you turn them on per site (`editor.editMode.reviews.enabled`); a review needs the owner's tick each time and is never sent to the AI.
   e. With the ask box on one site (cents): try **Shorten it for me** (1 credit), **Describe them for me** (1 credit for up to 6 photos; the photos go to the AI) and **Tidy it up** (2 credits). Only the fake AI ran here.
   f. Confirm on a live site that the owner home's question forms work from a real browser (#130).
   g. Dependencies (yours): GitHub shows 2 Dependabot alerts on `main` (1 high, 1 moderate); not touched in this run.
   h. Delete the run's backup branches: `feat/b12-pr3-backend` to `feat/b12-pr8-backend`, `feat/b12-pr3-screens`, `feat/b12-pr5-screens`, `feat/b12-pr8-screens`, `backup/b12-pr5-unfinished`, `backup/b12-pr8-unfinished`, `backup/b12-handoff-notes`, and the merged branches `feat/hours-and-closures`, `fix/hours-follow-up`, `feat/lists-on-the-page`, `feat/quick-changes`, `feat/pristine-publish`, `feat/nudges`, `feat/photos-and-posts` if GitHub kept them.
   i. Port build 12 to ghuston/huston-tech-website and the client sites in a session with those repos attached; the list is in this pull request's description.
   j. Known limits, for a next build: a new page's empty optional lines cannot be added by tapping; a publish with 12 new photos uses all 25 calls; the Hours screen is many Tab stops by keyboard; two moves of one item count as two changes; to hide a whole part an owner may first tap its heading (Hide is under More); the top-line box on Closed or different hours shows no letters count (the server refuses over 120); a short add form (a team member, an event, a post, a video) closed before Save drops what was typed without asking.

   **The iPhone walk (under ten minutes, in order).** Start: on the Mac `npm run build`, then `npm run preview`; on the iPhone, on the same Wi-Fi, in Safari, open the address it prints with the Mac's name in place of `localhost`, then `/blocks/sample?try-it`.
   1. The page says "Tap to change" on the headline and asks "Friday is Christmas Day. Are you closed?" (the day depends on the date). Press **Yes, closed**, then **Show me**: the day shows under the hours.
   2. Tap the headline, type, **Done**: the keyboard never covers the words, and the bar says 1 more change.
   3. Tap a price, type 9, **Done**.
   4. Tap the hours, change Saturday's closing time with the wheel, **Save**.
   5. Tap the announcement at the top, type a line, pick a last day with the wheel, **Done**.
   6. Tap the photo beside "A small bakery with a big oven", **Choose a photo**, pick one from the phone (try a HEIC one): it shows at once.
   7. Under the shop's photos press **Add photos**, pick five at once, type a few words for each, **Save**.
   8. Under Common questions press **Add a question**, answer the two boxes; then its three dots, **Move up**.
   9. **Quick changes**, **Write a post**: a title, two lines, **Heading** on one, **Save**.
   10. Make the headline very long, press **Publish**: "Before you publish" names it; **Show me**, then **Publish anyway**.
   11. Turn the phone on its side and back: the bar and any open card stay in place.
   12. On an https site only (after the port): the microphone in the ask line fills the box and sends nothing by itself.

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
- Twelve pull requests: #126 (measure first), #127 (four sections), #130 (owner page forms), #131 (tap it, change it), #132 and #133 (hours, closures, announcements), #134 (lists on the page), #135 (Quick changes), #136 (pristine by construction), #137 (the site asks), #138 (photos and a post), and this one (the final round).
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
One design critique from screenshots at 390 and 1440 (light and dark), one accessibility review of the whole build (15 findings, 3 important) and a keyboard-only walk (18 notes): fixed in this pull request, but for the few it lists as left by ruling.

| Measure | Value |
|---|---|
| Wall-clock time | 07:39 UTC 22 December to about 21:30 UTC 23 December, with two stops for usage (12:00 to 16:38 and 01:35 to 02:40); the weekly limit also refused 17 owner sessions at 20:10, re-run at once |
| Commits | 237 in the eleven merged pull requests, plus 60 in this one |
| Time in checks | roughly 8 hours of machine time, run by the builders in parallel (an estimate: about a minute of `check:fast` before each commit, and about 20 minutes of full `check` and browser suite before each pull request) |
| Time waiting on CI | about 4 hours 40 minutes from open to merge across the eleven merged pull requests (6 to 84 minutes each; the three with a CI failure took 43, 67 and 84), with reviews and owner rounds running meanwhile |
