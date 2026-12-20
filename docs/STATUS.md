# Status: site-template

Business priorities live in the Google Doc "00 Huston Logic: Source of Truth"; this file is the repo's status.
How sites are built: `docs/PROCESS.md`. Rules for keeping this file: CLAUDE.md, "Status and source of truth", and the
caps in `docs/PROCESS.md` (max 150 lines; current state, Needs Grant, For the master and the last run only). Older
history, unchanged: `docs/history/STATUS-history.md`. Last verified with `gh` on 2026-12-20.

## Current state

- **Repo:** `huston-logic/site-template`, a GitHub template; default branch `main`, ruleset "Protect main", "Allow auto-merge" on.
- **Live:** not checked from the repo; client sites deploy from their own repos.
- **Merged:** PRs #1 to #84 except #3 (Dependabot, closed unmerged) and #43 (a closed proof PR); build 9: #79 (fixes from the phone), #80 (asks in three sizes), #81 (more by tapping), #82 (easy sign-in, the showcase recorder), #83 (two decisions), 2026-12-13, all required checks green. #84 and #85 (big asks, thin and off). Build 10: #86 to #92 merged 2026-12-13. Owner home, guide and note: #95, #96 merged 2026-12-14; #97 merged; #98 merged. Run of 14 December, stage 4: #99 to #103 merged. Run of 15 December: #104 (ask from anywhere) and #105 (the showcase videos) merged with every required check green; stage 3 landed as ghuston/huston-tech-website#106. #107 and #108 (Dependabot) and #109 (the a11y suite in three shards) merged. Run of 20 December: catalog editing, #110 to #112 merged with every required check green; one-command setup: #114 and #115 merged with every required check green. Owner home look: #118 and Edit mode on by default: #119 merged with every required check green. Editor call budget: #123 and #124 merged with every required check green; #122 auto-merge queued.
- **Edit mode (#61 to #104; on by default with the editor since #119):** every sheet starts with the ask line (type or speak; free commands cost no credit, #104); one tap opens a sheet of one-word tiles (Text, Image, Button; Section, Switch page, New, Files, Style, Business); words, photos, links, page names and search text,
  the logo, brand colors (approved first) and fonts (shown at once), sections, pages, files and list items; Send this to Huston Logic; the ask box and try-it mode (saves nothing). Mocks and a fake AI only. Build 8: Looks (a whole-site set of colors and fonts, tried at once, one change) and the Business tile (facts, hours, social links and the voice the AI writes in).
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
19. Decide the content fast lane: `docs/proposals/content-fast-lane.md` (it names its rule 18, but 18 and 19 are now taken: use 20). To adopt it: first change the "Protect
   main" ruleset to add `change-scope` as a required check, then on a new branch run `cp docs/proposals/content-fast-lane-files/ci.yml.proposed
   .github/workflows/ci.yml`, `cp docs/proposals/content-fast-lane-files/lighthouserc.cjs.proposed lighthouserc.cjs` and `cp
   docs/proposals/content-fast-lane-files/site.a11y.spec.ts.proposed tests/a11y/site.a11y.spec.ts`, then PR. Per CLAUDE.md a new required check
   needs 5 clean runs and a deliberate-failure proof PR first. Then add it to PROCESS.md (text in the proposal). Forms add to the reasons:
   the scope check's form rules block an editor change only once `change-scope` is required.
20. Turn the editor on for the first site (accounts and secrets, so yours): `docs/EDITING.md`, "Set up the editor on one site", steps a to g.
   Brand changes by chat also need `editor.workersSubdomain` set.
21. On that first site, confirm what mocks could not: a real AI app connects; `/site-version.json` shows the deployed commit and `drafts: false`;
   `/blocks` is the 404 page; a preview link opens; the yes-to-live minutes; a draft post shows on its preview and not on the live site; a
   Spotify and an Apple Podcasts episode play; a form added by chat sends, lands in the Sheet's Forms tab (after item 15) and emails the owner.
22. Turn uploads on for that site: `docs/EDITING.md`, "Set up uploads on one site", steps h to l. Then confirm a portrait iPhone HEIC photo shows
   upright, a PDF downloads with the sandbox header, a phone video is refused, and a transparent PNG logo stays transparent.
23. Decide the one-connector option for clients with a site and the Pipeline app: `docs/proposals/one-connector.md`.
29. Copy decision (yours): older client sites may still say "Websites are hosted on Cloudflare, in an account in your name". That is false under
   managed hosting.
31. Decide the AGENTS.md question from `docs/TEMPLATE.md` section E: which Huston content rules stay as template defaults. Same kind (was item 46): Decide: README and AGENTS.md say the launch gate fails on false `decisionsConfirmed` flags; the template has none (from hustonlogic.com). Drop or port.
33. New client sites: `npm run provision` (`docs/PROVISION.md`) now makes the repo, ruleset, auto-merge, label, Cloudflare pieces,
   Access app, register row and PR, and pipes each secret to Wrangler; it lists what is left for you. First: make its two tokens
   (section 3 and 4 there), then the dry run and `--check ../huston-tech-website` (commands in "Last run"); the Cloudflare endpoints and
   token permission names were written without a live account: send any `unknown` line to Claude. Still yours: rehearse `docs/OFFBOARDING.md`.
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

59. Build 11 (#104, #105). Copy to approve: the words listed in #104 and the beats in `src/content/showcase-script.json`. Decide: the
   microphone header (`microphone=(self)` only while Edit mode is on), and whether "Stuck? Send it to Grant." should name Huston Logic (a fresh
   viewer could not link it to the button). Privacy wording for a site with Edit mode on: the browser recognises speech, on the device where it
   can, else through its maker (Google, Microsoft, Apple). On your iPhone: speak an ask, say "undo", watch the line step aside for typing.

60. Catalog editing (#110 to #112; spec `docs/superpowers/specs/2026-12-20-catalog-editing-design.md`). Copy to approve: the words listed in each PR
   and `src/catalog/plain-problems.ts`. Decide: the warning starts at 10 pieces; 10 pieces' own files per publish stays (base price bulk asks over
   10 go to Huston Logic). For Jewelry Creation Studios: port with `docs/EDITING.md`, "Port notes for a client site" (its `shown-price.ts` returns
   the fee plus materials plus tax; its cart skips unavailable pieces), turn the flag on, then the 5-step phone check there on a real phone (mocks could not prove a real AI's `price_change`, or iOS Safari).
61. From #118 and #119: port both to ghuston/huston-tech-website and Dylan's site in a session with those repos attached (not attached here; a site that
   set `editMode.enabled: false` keeps it). Decide (design): the filled accent tile and the desktop columns (spec, "AI-default flags"). Dependabot: 4 open
   alerts on dev-only `minimatch` and `glob` (1 high); an upgrade, so yours to approve. Then the 5-step phone check on the first editor site.
62. From the editor call budget run (#122 to #124): port #123 and #124 (and #122's HOSTING.md section) to ghuston/huston-tech-website in a session with it attached (not attached here; its own #123 already has the ask's reason words), then one ask on the live site and its log; confirm hustonlogic.com's account is on Workers Paid with `npm run provision -- --check ../huston-tech-website` (the plan line needs Account > Billing > Read; if a paid account reads as Free, send the line to Claude: the subscription's name was guessed without a live account). Then Dylan's and Jewelry Creation Studios' sites.

## For the master

Earlier lines: `docs/history/STATUS-history.md`.
- Every client site runs on the Workers Paid plan: on the Free plan one Edit mode ask could pass the 50-call limit per request and fail at random.
- Editing a site now makes far fewer calls (one ask: 620 to 16 on a large test site), and every failure says why in the log.
- A new client with the editor on can edit by tapping at once: Edit mode is now on by default; the ask box and uploads still wait for their set-up.
- The owner home has a finished look in each client's own colors, with Edit this site first.

## Last run: editor call budget (2026-12-20)

- Process run of Grant's brief of 20 December (hustonlogic.com's asks passed the Free plan's 50 calls). Opus planned and reviewed; Sonnet implemented in three parallel worktrees; review-code and review-security ran once on each branch and every finding was fixed.
- **#124** (merged, every required check green): call-counting harness and budget test (≤ 25 outgoing calls per request; 72 routes, table in the PR), GraphQL batch reads, the `blob:<sha>` cache. **#123** (merged, every required check green): one fixed reason word in every GitHub and assistant failure log, `platform_call_limit`. **#122** (green, auto-merge queued after #124): `provision --check` reports the Workers plan; HOSTING.md and PROVISION.md say client sites run on Workers Paid and why.

| Measure | Value |
|---|---|
| Wall-clock time | about 21:15 to 23:05 UTC, with a 35-minute pause for usage |
| Commits | 11: 5 in #124 (one merges `main`), 3 in #123, 2 in #122, 1 here |
| Time in checks | about 30 minutes (`check:fast` per commit, 7 full checks across the three branches) |
| Time waiting on CI | about 25 minutes, mostly in parallel with reviews |
