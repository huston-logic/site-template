# Status: site-template

Business priorities live in the Google Doc "00 Huston Logic: Source of Truth"; this file is the repo's status.
How sites are built: `docs/PROCESS.md`. Rules for keeping this file: CLAUDE.md, "Status and source of truth", and the
caps in `docs/PROCESS.md` (max 150 lines; current state, Needs Grant, For the master and the last run only). Older
history, unchanged: `docs/history/STATUS-history.md`. Last verified with `gh` on 2026-12-29.

## Current state

- **Repo:** `huston-logic/site-template`, a GitHub template; default branch `main`, ruleset "Protect main", "Allow auto-merge" on.
- **Live:** not checked from the repo; client sites deploy from their own repos.
- **Merged:** everything through #169 (open: #165, Dependabot). PRs #1 to #84 except #3 (Dependabot, closed unmerged) and #43 (a closed proof PR); build 9: #79 (fixes from the phone), #80 (asks in three sizes), #81 (more by tapping), #82 (easy sign-in, the showcase recorder), #83 (two decisions), 2026-12-13, all required checks green. #84 and #85 (big asks, thin and off). Build 10: #86 to #92 merged 2026-12-13. Owner home, guide and note: #95, #96 merged 2026-12-14; #97 merged; #98 merged. Run of 14 December, stage 4: #99 to #103 merged. Run of 15 December: #104 (ask from anywhere) and #105 (the showcase videos) merged with every required check green; stage 3 landed as ghuston/huston-tech-website#106. #107 and #108 (Dependabot) and #109 (the a11y suite in three shards) merged. Run of 20 December: catalog editing, #110 to #112 merged with every required check green; one-command setup: #114 and #115 merged with every required check green. Owner home look: #118 and Edit mode on by default: #119 merged with every required check green. Editor call budget: #122 to #124 merged with every required check green. Merges run to #139.
- **Edit mode (#61 to #104; on by default with the editor since #119):** every sheet starts with the ask line (type or speak; free commands cost no credit, #104); one tap opens a sheet of one-word tiles (Text, Image, Button; Section, Switch page, New, Files, Style, Business); words, photos, links, page names and search text,
  the logo, brand colors (approved first) and fonts (shown at once), sections, pages, files and list items; Send this to Huston Logic; the ask box and try-it mode (saves nothing). Mocks and a fake AI only. Build 8: Looks (a whole-site set of colors and fonts, tried at once, one change) and the Business tile (facts, hours, social links and the voice the AI writes in).
- **Edit mode build 12, "zero learning curve" (#126, #127, #130 to #139):** a tap acts at once (words are typed where they are; a photo, a price, a day, the hours, the announcement and a button each open their own short screen);
  **Quick changes** ("What do you want to do?") lists the jobs a site can do; hours, days off and an announcement with a last day (shown under the weekly hours and in the search data); lists are added to, moved, hidden and removed on the page, many photos at once,
  a whole post with **Tidy it up**, events, prices that warn at 50%; four new sections (price list, special offer, before and after, hiring); the site asks one quick question at a time (rules and holiday lists, no AI, no email);
  words are tidied as they are saved and **Publish** first checks how the changes look. Off by default: reviews (`editor.editMode.reviews`), the timed rebuild (`timed.rebuild`), big builds. On by default with Edit mode: the questions (`editor.editMode.nudges`, country US).
  Mocks and the fake AI only. Tap budgets: 28 of 33 jobs within budget (7 before); adding a review takes 4 taps against 3, and four jobs are not on the sample page.
- **After build 12 (#140 to #148):** a site's own sections say which jobs they answer; a made-up business's page (`data-hl-own`) keeps to itself, in the demo and in a signed-in owner's editor; "Tap to change" finds a headline with room; the two Dependabot alerts closed. Then (#149): an owner's own edit (an announcement, hours, the name, colors, a font, a post) can no longer fail a site's checks because a test expected the old words; found when Grant's first closure on hustonlogic.com could not publish. And (#150, corrected in #151): the editor names the page to change first when a change would leave a link leading nowhere; a link on a page or item that is not live no longer counts.
- **Edit mode build 13, "ask for anything" (#152 to #164, #166 to #169; merged 27 to 29 December, every required check green):** the ask box is a chat that is always there (messages and answers in order, photos in a message, Try again, Start over; it survives closing, switching pages and a failed answer); whatever an owner can tap, the AI can do when asked, but for 8 things with a written reason (#157);
  limits bend (a section takes the design that holds more, or a second section takes the rest) and what cannot be done is answered with what can; Duplicate; no save or press is lost; buttons, where a link goes, your menu and Format by tapping; Send to a person emails Huston Logic; a stopped change loses nothing and is reported (#152); every check runs on what two busy owners publish, so an owner's change cannot fail one (#152 to #155);
  **See it as visitors will** (#171), before Publish and in Your changes, shows the page with the changes and nothing of the editor's;
  **Build it for me** is on (`bigAsks.perMonth` 2) and shows itself only once a site's GitHub setup is there. Tested with a small real model answering written cases (`tests/asks/`), never with the real AI service from here; the service itself answers on hustonlogic.com.
- **Catalog editing in Edit mode (#110 to #112), off by default** (`editor.editMode.catalog.enabled`): tap a piece to change its words, photos,
  filters, option groups and prices, hide it or mark it unavailable, add one as a draft; a Prices screen that checks every change first and warns at 10
  or more prices; bulk price asks the Worker counts and applies. Mocks and the fake AI only; try-it on the `/blocks` example.
- **Also in `main`:** Dylan's four improvements (#51 to #55), search basics (#50, #53); the editor, uploads, collections, brand, forms,
  tracking, catalog (#37, #41, #42), fonts (#38); off by default, mocks only: payments (#39, #45), booking (#40), certificates (#44).
- **Editor call budget (#122 to #124):** no editor request passes 25 outgoing calls on a 40-page, 60-item, 10-form test site (an ask: 620 to 16); file texts are read in batches and cached by sha in `EDITOR_KV`; failures log one fixed reason word.
- **Still open per `docs/TEMPLATE.md`:** README polish; which Huston content rules in AGENTS.md stay as defaults (item 31).

## Needs Grant

In order. First: read "Needs your eyes" on #74 (AGENTS.md), #70 (CLAUDE.md: auto-merge for every PR), #71 (AGENTS.md, README), #68 (AGENTS.md) and #67 (AGENTS.md), then on #63 (AGENTS.md, package.json, site.config.ts), then on #61 (the same three), then on #53 (AGENTS.md, CLAUDE.md, README, package.json) and on #51, #52, #54, #55, and the owner words listed in #55.

0. Client sites: hustonlogic.com has all of build 13. Dylan's site has it through #162 and takes #163, #164 and #166 to #169 next; the jewelry site has it through #153. Both wait for your word (29 December). Each site's own STATUS wins over this file.

00. Build 13, in order:
   a. Copy `docs/proposals/a11y-shards/ci.yml.proposed` over `.github/workflows/ci.yml` in this repo (five browser test groups for three; the only difference is that number). On a slow GitHub machine three are tight: twice a group ran out of time with every test passed.
   b. Read "Needs your eyes" on #152, #154 to #157, #159, #160, #162, #163, #166 and #167 (AGENTS.md, CLAUDE.md, package.json).
   c. For each new site with the ask box: Workers Paid first (the Free plan stops a save at 10 ms), then deploy once more; the Anthropic workspace's monthly limit above the site's 300 or so asks (about $2.40).
   d. The three proposals in `docs/proposals/big-ask-files/` for each site that should have Build it for me (hustonlogic.com has them).
   e. Optional, a workflow edit (yours): a time limit and one retry on `Install Chromium` in `ci.yml`. GitHub's download hung twice on 29 December for over 15 minutes and had to be stopped by hand.
   f. Decide: whether an owner may ask for the 8 things the AI never does (#157's text).
   g. #165 (Dependabot: Next 16.5.3 and five more) is green and every version in it is over 7 days old. It brings a new Next.js, so compare the pages first (AGENTS.md, "Maintenance").

Older open items (1 to 5, 11, 14, 19, 23, 29, 31, 33, 58, 59 and 60) are kept, unchanged, in `docs/history/STATUS-history.md`, "Open items moved out of STATUS.md on 2026-12-23".

20. Turn the editor on for the first site (accounts and secrets, so yours): `docs/EDITING.md`, "Set up the editor on one site", steps a to g.
   Brand changes by chat also need `editor.workersSubdomain` set.
21. On that first site, confirm what mocks could not: a real AI app connects; `/site-version.json` shows the deployed commit and `drafts: false`;
   `/blocks` is the 404 page; a preview link opens; the yes-to-live minutes; a draft post shows on its preview and not on the live site; a
   Spotify and an Apple Podcasts episode play; a form added by chat sends, lands in the Sheet's Forms tab (after item 15) and emails the owner.
22. Turn uploads on for that site: `docs/EDITING.md`, "Set up uploads on one site", steps h to l. Then confirm a portrait iPhone HEIC photo shows
   upright, a PDF downloads with the sandbox header, a phone video is refused, and a transparent PNG logo stays transparent.
35 to 38. Done or moved: the editor, uploads, Edit mode, the ask box and try-it are on at hustonlogic.com since 2026-12-19; its own STATUS lists the phone walk.
   Still yours: `npm run test:asks` once with a key set on your Mac (cents), then pick the default model.
39. Its demo ask, optional: a demo-only Anthropic workspace with a spend limit and key; `npx wrangler secret put TRY_IT_ANTHROPIC_API_KEY`;
   `contact.turnstileSiteKey` set; `tryIt.ai.enabled: true`; sync:config; PR; one ask on a phone. Privacy page wording (copy decision).
   Mocks could not prove the real Durable Object counts, Turnstile in the ask box on Safari, or the real API.
42. Collection items can now be added (posts, team members, videos, episodes) and taken out (also testimonials) by tapping (build 9, PR 3). Still open: new testimonials (they need the client's written approval, so only "Send this to Huston Logic"), a post's date and body past its first paragraph, and lists of plain paragraphs or lists nested in a field.
43. Walk builds 6 to 8 on your iPhone, then Android: `docs/EDITING.md`, "Check it on a real phone" (30 steps; 14 to 19 are build 7, 27 to 30 build 8's looks; tests cannot show iOS keyboards, the bottom address bar or VoiceOver); then `npm run test:sheet` on the Mac (WebKit could not be installed in the cloud). Also (was item 41): Walk build 4 on the first real site with Edit mode on (after 35), on a phone: add, edit, move, remove, take back, new page, publish; the live page matches the draft. And (was item 24): Update Playwright's Chromium on your Mac (installing a browser needs your OK): `npx playwright install chromium`.
44. Decide whether CI's `a11y` job should also run the sheet specs in WebKit (owner-only `ci.yml` edit: install webkit, run `npm run test:sheet`; about 1 minute more). Same kind of decision (was item 30): whether CI's `check` job should also run `npm run check:process`.
45. On each live site, read the Cloudflare build command and run exactly that before a deploy is called safe. (The ports of #71 and build 6 are done or under way: item 0.)
48. Build 7 queue, mostly done (build 9, PR 3): a section's design (Section, Design) and a video's or episode's address are now screens. Still open: lists inside the sections of a new page before it is published (the operations exist; the draft keeps a new section's words apart from its list, so this needs the draft model to carry list items for new sections, a separate change). Opening hours and social links have the Business screen (build 8).
49. Set `approved` in `src/content/brand.json` on each client site from its style guide (Huston Logic's choice; the template's are examples). Copy to approve: the logo tips and refusals in `src/edit-mode/logo-rules.ts`, the outside-color warning.
52. Decide (design, so yours): whether corner shape becomes a setting a look can change. Today the radii are fixed tokens in `src/app/hl.css`; they could move into `brand.json` with every page pixel-identical, but that reverses "Spacing, shape and motion are not settings" and needs designed alternatives (spec 2026-12-13 build 8, L0 and L7). Button style and spacing stay code either way.
53. Build 8 copy to approve: the Business screen's words, the Voice form's labels and hints (`src/settings/voice.ts`) and `src/content/voice.json`'s seed. (The ports are done.)
54. Build 9 copy and decisions. Copy to approve: the Undo and Redo labels, "Your changes", "Your style now" lines, the Files lines, the say-back ("Here is what I think you want:", "This uses 5 of your credits. Build it?"), the partial and Huston Logic lines, and the three demo samples' words (`worker/editor/edit-mode/script.ts`, `ask-script.ts`, `try-it/script.ts`). Decided by you on 13 December and built in build 10 (#87): a plan the AI answered but could not use keeps its credits. Follow-up, not urgent: `editReview` writes the draft twice in one request (from before build 9; Workers KV allows one write per key per second).
55. Two decisions from build 9 (details in `docs/EDITING.md`, "Two decisions for Grant (build 9)"). Sign-in: recommended passkeys beside the emailed code and one-month sessions (Zero Trust settings only, no code; steps there; test one passkey on two sites). AI key: recommended Huston Logic's key, one Anthropic workspace per site with a monthly spending limit of about $10, credits bundled in the monthly fee; an owner's own key only as a custom job.
56. Big asks (Stage 6; design `docs/superpowers/specs/2026-12-13-edit-mode-big-asks-design.md`): when you want them, follow its B8 (the key answer, the org secret, the Claude GitHub App per repo, two repo variables, the proposed workflow, then `big-ask-scope` as a required check after 5 clean runs and a proof PR). Off by default (`bigAsks.perMonth` 0); a build costs about $2 to $5.
57. Build 10 (`docs/superpowers/specs/2026-12-13-edit-mode-build-10-design.md`). Copy to approve: the new words listed in #86 to #92 (Something else here?, Format, button looks, Everywhere, reach, the note box, hide and move, Events and its sample events, the fourth sample, What changed, the video words). Decide or check: (a) the a11y suite's time, see item 51; (b) `ink` no longer ignores the brand (a leftover `#29332d` in `globals.css`), so template text is the brand ink `#1c1917`; client ports keep their ink where a page would change; (c) `prose` and `photo-text` `paragraphs` are lists of `{ text }`: each port runs `node scripts/migrate-paragraphs.mjs`; (d) `/blocks` sits near Lighthouse's 0.9 performance bar (one #88 run 0.87); (e) on your iPhone: the `contenteditable` typing card (Chromium-checked only), Format, Something else here?, hide and Show again, the videos; (f) worst case at the defaults: $3.08 a site a month; about $30 only if the AI service billed every plan call yet timed out.
61. From #118 and #119. Decide (design): the filled accent tile and the desktop columns (spec, "AI-default flags"). The ports and the Dependabot alerts are done.
62. From the editor call budget run (#122 to #124; ported): one ask on the live site and its log; confirm hustonlogic.com's account is on Workers Paid with `npm run provision -- --check ../huston-tech-website`
   (the plan line needs Account > Billing > Read; if a paid account reads as Free, send the line to Claude: the subscription's name was guessed without a live account). Then Dylan's and Jewelry Creation Studios' sites.
63. Build 12 (#126, #127, #130 to #139; `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md`). In order:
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
   g. Done: the 2 Dependabot alerts are closed (#142).
   h. Delete the run's backup branches: `feat/b12-pr3-backend` to `feat/b12-pr8-backend`, `feat/b12-pr3-screens`, `feat/b12-pr5-screens`, `feat/b12-pr8-screens`, `backup/b12-pr5-unfinished`, `backup/b12-pr8-unfinished`, `backup/b12-handoff-notes`, and the merged branches `feat/hours-and-closures`, `fix/hours-follow-up`, `feat/lists-on-the-page`, `feat/quick-changes`, `feat/pristine-publish`, `feat/nudges`, `feat/photos-and-posts` if GitHub kept them.
   i. Done or under way: the ports (item 0).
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
   On hustonlogic.com, walk a sample site (`/demos/bakery?try-it`) in a private window: signed in as the owner you get the real editor, and there the question, the hours and the announcement are not offered, because the business is made up.

## For the master

- Asking for a change is now a conversation: the box is on every editing screen, it remembers what was said, and photos go in the message.
- Whatever an owner can tap, they can also ask for; the AI only proposes, and nothing goes live without Publish.
- When something does not fit or cannot be done, the editor does the closest thing and says so, or offers what it can do.
- "Build it for me" makes a new section as a preview the owner accepts or drops; two a month, on once a site is set up for it.
- "Send to a person" now emails Huston Logic and sends the owner a copy.
- A published change that a check stops loses nothing: the owner is told in plain words and Huston Logic is emailed.
- An owner's own edit can no longer fail a site's checks.
- Every client site runs on the Workers Paid plan: on the Free plan a save can be stopped after 10 milliseconds.
- The jewelry site and Dylan's site wait for the newest editor; Grant says when.
- Reviews from customers stay off until Grant turns them on per site.

## Last run: Edit mode build 13, "ask for anything" (2026-12-27 to 29)

- An autonomous run of Grant's brief of 27 December over four repos, with his eight points of 28 December added (the conversation, #163 and #167). The main session planned, judged and merged; builders, reviewers and pretend owners were subagents.
- Twenty pull requests here: #149 to #164 and #166 to #169. What each did is in its own text; the design files are `docs/superpowers/specs/2026-12-27-edit-mode-build-13-design.md` and `2026-12-29-ask-conversation-design.md`.
- **First-time owners:** three rounds on the way and a last one of three on the finished chat (a phone whose connection drops, a careful owner on a computer, one who pushes the limits). Every job done, no hard dead end; nine faults found and fixed in #167. One more on hustonlogic.com's own demo did every job; its small faults (Undo's words after Take back, a new button that did not look like one, a label out of its box) are fixed in #169.
- **Real faults the live site showed, fixed at the cause:** the AI service refused the request (#161: too many strict tools), saves stopped by the Free plan's 10 ms (Workers Paid, and #164), a test file that stopped a deploy (#158).
- **Not proven here:** a real phone's keyboard, microphone and photo picker, Safari, and a real screen reader.
- **Added after the run** (Grant's yes of 29 December, #171): **See it as visitors will**. The page in this view was compared by hand with pages really published, at 390 and 1440: the same picture but for what the view's own bar names (how some items stand side by side; the name beside the © in the footer). After it, the editor also takes the room around each section from the build, because it drew a site's own spacing too tall (found on hustonlogic.com).
- **For the next change** (small): the design picker does not say that two designs look the same on a phone. Ask case T22: the small model hides the newer of two galleries and does not ask which.

| Measure | Value |
|---|---|
| Wall-clock time | 06:30 UTC 27 December to 21:15 UTC 29 December (the last merge here), with stops for usage limits and one of two hours waiting for an approval |
| Commits | about 530 in the pull requests from #153 on, squashed when merged |
| Time in checks | not measured as a whole; a full `npm run check` takes 6 to 8 minutes and the browser suite about 25 on the cloud machine, run before each pull request |
| Time waiting on CI | 13 and a half hours from open to merge over the twenty (9 to 38 minutes each, but #156 at 6 hours and #167 at 2 hours 48 minutes, which were still being built while open) |
