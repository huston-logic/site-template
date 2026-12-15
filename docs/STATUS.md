# Status: site-template

Business priorities live in the Google Doc "00 Huston Logic: Source of Truth"; this file is the repo's status.
How sites are built: `docs/PROCESS.md`. Rules for keeping this file: CLAUDE.md, "Status and source of truth", and the
caps in `docs/PROCESS.md` (max 150 lines; current state, Needs Grant, For the master and the last run only). Older
history, unchanged: `docs/history/STATUS-history.md`. Last verified with `gh` on 2026-12-15 (no open PRs before this run).

## Current state

- **Repo:** `huston-logic/site-template`, a GitHub template; default branch `main`, ruleset "Protect main", "Allow auto-merge" on.
- **Live:** not checked from the repo; client sites deploy from their own repos.
- **Merged:** PRs #1 to #84 except #3 (Dependabot, closed unmerged) and #43 (a closed proof PR); build 9: #79 (fixes from the phone), #80 (asks in three sizes), #81 (more by tapping), #82 (easy sign-in, the showcase recorder), #83 (two decisions), 2026-12-13, all required checks green. #84 and #85 (big asks, thin and off). Build 10: #86 to #92 merged 2026-12-13. Owner home, guide and note: #95, #96 merged 2026-12-14; #97 merged; #98 merged. Run of 14 December, stage 4: #99 to #103 merged. Run of 15 December: #104 (build 11, PR 1: ask from anywhere) merged with every required check green; stage 2, the showcase videos, open (see Last run).
- **Edit mode (#61 to #104), off by default:** every sheet starts with the ask line (type or speak; free commands cost no credit, #104); one tap opens a sheet of one-word tiles (Text, Image, Button; Section, Switch page, New, Files, Style, Business); words, photos, links, page names and search text,
  the logo, brand colors (approved first) and fonts (shown at once), sections, pages, files and list items; Send this to Huston Logic; the ask box and try-it mode (saves nothing). Mocks and a fake AI only. Build 8: Looks (a whole-site set of colors and fonts, tried at once, one change) and the Business tile (facts, hours, social links and the voice the AI writes in).
- **Also in `main`:** Dylan's four improvements (#51 to #55), search basics (#50, #53); the editor, uploads, collections, brand, forms,
  tracking, catalog (#37, #41, #42), fonts (#38); off by default, mocks only: payments (#39, #45), booking (#40), certificates (#44).
- **Still open per `docs/TEMPLATE.md`:** README polish; which Huston content rules in AGENTS.md stay as defaults (item 31).

## Needs Grant

In order. First: read "Needs your eyes" on #74 (AGENTS.md), #70 (CLAUDE.md: auto-merge for every PR), #71 (AGENTS.md, README), #68 (AGENTS.md) and #67 (AGENTS.md), then on #63 (AGENTS.md, package.json, site.config.ts), then on #61 (the same three), then on #53 (AGENTS.md, CLAUDE.md, README, package.json) and on #51, #52, #54, #55, and the owner words listed in #55.

0. Port the four improvements (`docs/superpowers/specs/2026-12-07-template-four-design.md`) to Dylan's site
   (huston-logic/structural-integrity-engineering), one PR, proven with `report:changes -- --all`. Dylan's: `contact.pagePath: "/contact-us"`; `fixedBrand:
   true` with his own `palette.css`, `fonts.ts` and `public/brand/` logo; his `services--*.json` port unchanged; his `Logo.tsx`, OG and theme color stay (B7).
   Also port rule 19 (#50) and the search checks (#53). The content check may name repeated titles or "Learn more" buttons there: fix the copy with the
   client, never the check. Set `listings` (`staffedLocation` only for a staffed storefront) in `business.json`, then run `npm run check:search -- <domain>`.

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
33. For each new client repo made from this template: turn on "Allow auto-merge", apply the ruleset, set the Worker secrets yourself
   (`docs/pipeline/client-onboarding-checklist.md`, `docs/SECRETS.md`, `docs/ruleset-protect-main.json`, `docs/LAUNCH-CHECKLIST.md`). Also (was item 27): Rehearse `docs/OFFBOARDING.md` once on a test site, then change its status line from "Not yet rehearsed".
35. Turn Edit mode on for hustonlogic.com later (accounts, so yours). Its code is already there, off (ghuston/huston-tech-website#86). After the
   editor (item 20) and uploads (item 22) work there, set `editor.editMode.enabled: true`, `npm run check:config`, PR, merge; then walk it on a
   phone (`docs/EDITING.md`, "Edit mode").
36. Ask box on hustonlogic.com later (after 35; its code is there too; `docs/EDITING.md`, "The ask box"): an Anthropic workspace with a monthly spend
   limit and a key; `npx wrangler secret put ANTHROPIC_API_KEY`; `editor.editMode.ai.enabled: true`, `sync:config`, PR; one ask on a phone.
37. Run `npm run test:asks` once with the key set on your Mac (cents). Mocks could not prove the real API takes the request, how often each
   model's answers are valid, or the real cost; then pick the default model.
38. Try-it on hustonlogic.com (`docs/EDITING.md`, "Try-it mode"): already in its code and turned on, with a "Try editing this site" link on Home
   (ghuston/huston-tech-website#86 and #87, merged). It goes live once that site's failed production deploy is fixed (its STATUS, Needs Grant 0);
   then walk it on a phone. Previews of a prospect's repo: `tryIt.previews: true`.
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
51. The `a11y` suite and its time (13 December). Build 10 took it to 673 tests and 9.6 of 10 minutes; the runner is CPU-bound, so more workers barely help. Done on your word ("do whatever you need"): 3 CI workers, a 13-minute Playwright cap (install, build and Chromium take about a minute, so the job's 15-minute limit still stops a hang), and the test server compresses each file once. The lasting fix is yours (owner-only path): three shards behind the same required `a11y` check, as on jewelry-creation-studios. On a branch: `cp docs/proposals/a11y-shards/ci.yml.proposed .github/workflows/ci.yml`, then `node .claude/hooks/selftest.mjs`, then PR; the ruleset needs no change (the aggregate job is still named `a11y`; its one job-level `if: !cancelled()` exists so a failed shard reports red, not skipped). After it merges, the cap can go back to 10 minutes.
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

59. Build 11, PR 1 (#104, ask from anywhere). Copy to approve: the words listed in #104. Decide: the microphone header
   (`microphone=(self)` only while Edit mode is on; off everywhere today). Privacy page wording (copy, yours and the client's) for a site with
   Edit mode on: spoken words are recognised by the browser, on the device where it can, else by its maker's speech service (Google, Microsoft or
   Apple); only the words reach the site. On your iPhone: tap a headline, speak an ask with the microphone, say "undo", and check the line
   steps aside for the typing card (tests cannot show iOS dictation or the keyboard).

60. The showcase videos (stage 2): watch `out-showcase/` after `npm run build && npm run showcase:record` on your Mac (the template's own
   template shows its `[[placeholders]]`). A fresh viewer could not tell "Grant" in "Stuck? Send it to Grant." is the "Send this to
   Huston Logic" button: decide whether the words or the picture should connect them.

## For the master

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


## Last run: ask from anywhere, edited videos, hustonlogic.com showcase (2026-12-15, in progress)

Process run of Grant's brief of 15 December, three stages; Opus planned and reviewed, Sonnet implemented (two in parallel).
- **Stage 1, #104** (merged): the ask line atop every sheet, the tapped field as context, free commands, the microphone, the
  greyed demo line. Whole a11y suite locally 756 passed, 0 failed; 14 review findings fixed. CI a11y 9.8 minutes.
- **Stage 2** (this PR): `showcase:record` rebuilt around `src/content/showcase-script.json`: cards, arrows, a punch-in and cuts drawn
  by the recorder only; phone 9:16, computer 16:9, about 37 s, each file under 1.3 MB, `script.txt` for screen readers.
