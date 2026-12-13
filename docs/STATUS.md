# Status: site-template

Business priorities live in the Google Doc "00 Huston Logic: Source of Truth"; this file is the repo's status.
How sites are built: `docs/PROCESS.md`. Rules for keeping this file: CLAUDE.md, "Status and source of truth", and the
caps in `docs/PROCESS.md` (max 150 lines; current state, Needs Grant, For the master and the last run only). Older
history, unchanged: `docs/history/STATUS-history.md`. Last verified with `gh` on 2026-12-13 (#74 merged 07:46 UTC).

## Current state

- **Repo:** `huston-logic/site-template`, a GitHub template; default branch `main`, ruleset "Protect main", "Allow auto-merge" on.
- **Live:** not checked from the repo; client sites deploy from their own repos.
- **Merged:** PRs #1 to #84 except #3 (Dependabot, closed unmerged) and #43 (a closed proof PR); build 9: #79 (fixes from the phone), #80 (asks in three sizes), #81 (more by tapping), #82 (easy sign-in, the showcase recorder), #83 (two decisions), 2026-12-13, all required checks green. **Open:** big asks, thin and off (Stage 6.2), auto-merge queued. #84 (big asks design) merged.
- **Edit mode (#61 to #82; build 9 done), off by default:** one tap opens a sheet of one-word tiles (Text, Image, Button; Section, Switch page, New, Files, Style, Business); words, photos, links, page names and search text,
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
6. For each site that sells gift cards on the Google Sheet: add the tabs "Gift cards" and "Gift cards preview" with the header row in
   `docs/PAYMENTS.md`, paste the new `docs/apps-script/contact-sheet.gs` and deploy a new version.
7. Pipeline app (separate repo): `/intake` now takes a payment id as a key, so a repeated webhook makes one record (run 17). This template does not send it
   yet: send `key`, `kind`, `value` and `details` from the payment and booking handlers and correct `docs/TRACKING.md` and `docs/PAYMENTS.md`. Its own run.
8. First catalog site: `docs/EDITING.md`, "Catalog" (settings, import dry run then `--write`, a page with the `catalog` block), then one real
   quote on the preview (Sheet row, both emails); delete the test row.
10. For each site that saves to the Google Sheet: add five header cells to row 1, `Came from | Campaign | Click ID | First seen (UTC) | Days to note`: columns L to P on "Submissions" and "Preview", G to K on "Forms" and "Forms preview". First check those columns are empty and move any column the owner added there to the right. Rows already save with the new cells (the Apps Script takes up to 20 columns); sites on the Pipeline app need nothing. Every site's privacy page should mention the source cookie, tags or not (`docs/TRACKING.md`, wording).
11. Before ads run on a site (accounts, so yours): `docs/TRACKING.md`, "Set up one site", steps 1 to 11: GA4 property and two
   enhanced-measurement switches off, Google Ads Lead and Purchase conversion actions and labels, auto-tagging on, enhanced conversions off, link
   Ads to GA4, key events, the Meta Pixel with Automatic advanced matching off. Put the IDs in `site.config.ts`, `npm run sync:config`, PR. Then
   test each tag on the live site and update the privacy page (`docs/LAUNCH-CHECKLIST.md` D12 to D15; the privacy wording is a copy decision for
   you and the client).
12. On the first live site with tracking, confirm what local tests could not: GA4 DebugView and Meta Test events show the events, the console has
   no CSP error, and a Safari visitor back after 7+ days still shows the ad (ruling 2).
14. Decide whether Google Ads should build remarketing lists. Off now: page views go to GA4 only, because a page view to Ads sets third-party
   cookies on every page (best practices fell to 73). Ruling 17 in `docs/superpowers/specs/2026-11-27-ad-tracking-design.md`.
15. For each site that saves to the Google Sheet, before its owner adds a form: open the Sheet, add two tabs named "Forms" and "Forms preview", each with the header row `Received (UTC) | Form | Name | Email | Answers | Mode`; for the Apps Script writer, paste the new `docs/apps-script/contact-sheet.gs` into the script, set Script Properties `TAB_FORMS` and `TAB_FORMS_PREVIEW` only if you named the tabs differently, then Deploy, Manage deployments, edit the web app, New version (same URL, so no Worker secret changes). Until then a new form's answers still reach the owner by email, which says "Sheet: NOT saved - add this one by hand". Sites on the Pipeline app need nothing.
16. On the first real site with a download form, send one test submission and look at the email the visitor gets (only mocked so far), then
   delete the test row or lead.
17. For each client site, set the per-client values from the last run: `business.timeZone` in `site.config.ts`, the palette, fonts and logo in
   `src/content/brand.json`, the business details in `src/content/business.json`, then `npm run sync:config`. Remove or archive the template's
   example posts, videos, episodes, testimonials and team member the site does not use (the launch gate fails on their placeholders).
18. `.github/workflows/ci.yml` in `main` has no content or design check steps, and the uncommitted steps from an earlier run are no longer in your
   working copy (read on the Mac, 2026-12-07). Item 19's proposed file includes them.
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
26. Connect a site to a Pipeline app copy (only mocked tests so far): set `INTAKE_SECRET` in the app copy and the site, set `contact.destination`
   to `"pipeline"`, `contact.pipelineUrl` and `contact.rateLimitIds`, `npm run sync:config`, merge, then send one test note and delete the test
   lead. Optional: teach the intake a form-name field (today the form's name is the first line of the message).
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
51. Decided 13 December: the `a11y` suite runs on 2 CI workers (`workers` in `playwright.config.ts`), not a higher cap; the 10-minute cap and the 15-minute job limit stay. Locally with `CI=1` the full suite (380 tests) passed in 6.6 minutes. If a red `a11y` still says "Timed out waiting 600s", re-run failed jobs once and tell Huston Logic.
52. Decide (design, so yours): whether corner shape becomes a setting a look can change. Today the radii are fixed tokens in `src/app/hl.css`; they could move into `brand.json` with every page pixel-identical, but that reverses "Spacing, shape and motion are not settings" and needs designed alternatives (spec 2026-12-13 build 8, L0 and L7). Button style and spacing stay code either way.
53. Build 8 copy and ports. Copy to approve: the Business screen's words and the Voice form's labels and hints (`worker/editor/edit-mode/script.ts`, `src/settings/voice.ts`), and `src/content/voice.json`'s seed. Every site needs `src/content/voice.json` now (the content check fails without it): a client port copies it with the code. The build now also refuses a social link that is not https on its network's own site (the draft route already did): check each client's `business.json` before porting. Port builds 6 to 8 to hustonlogic.com with item 45.

54. Build 9 copy and decisions. Copy to approve: the Undo and Redo labels, "Your changes", "Your style now" lines, the Files lines, the say-back ("Here is what I think you want:", "This uses 5 of your credits. Build it?"), the partial and Huston Logic lines, and the three demo samples' words (`worker/editor/edit-mode/script.ts`, `ask-script.ts`, `try-it/script.ts`). Decide: a failed or empty plan gives its 4 credits back (your brief), so a month of failing plans could cost about $30 for one site (2 tries per say-back); keeping the credits when the AI answered but the plan was unusable would close that. Follow-up, not urgent: `editReview` writes the draft twice in one request (from before build 9; Workers KV allows one write per key per second).
55. Two decisions from build 9 (details in `docs/EDITING.md`, "Two decisions for Grant (build 9)"). Sign-in: recommended passkeys beside the emailed code and one-month sessions (Zero Trust settings only, no code; steps there; test one passkey on two sites). AI key: recommended Huston Logic's key, one Anthropic workspace per site with a monthly spending limit of about $10, credits bundled in the monthly fee; an owner's own key only as a custom job.
56. Big asks (Stage 6; design `docs/superpowers/specs/2026-12-13-edit-mode-big-asks-design.md`): when you want them, follow its B8 (the key answer, the org secret, the Claude GitHub App per repo, two repo variables, the proposed workflow, then `big-ask-scope` as a required check after 5 clean runs and a proof PR). Off by default (`bigAsks.perMonth` 0); a build costs about $2 to $5.

## For the master

- One ask box now sizes the ask: small changes happen at once; bigger ones are said back first, cost 5 credits and are built from existing parts only; anything new goes to Huston Logic with a write-up.
- Owners can add and take out team members, posts, videos and episodes by tapping, change a section's design and a video's link; new reviews still need the client's written OK through Huston Logic.
- Owners can undo and redo their unpublished changes one step at a time; each step is named, such as "Undo: headline on Home".
- The count of unpublished changes opens a list of every change, with a take back for each one.
- Owners have a sixth tile, Business: their facts (name, phone, email, address, service area, opening hours, social links) and their voice in one place; no AI cost.
- What the owner writes as their voice, and their facts, now go with every AI suggestion and rewrite, as information only; links never go.
- Owners can try a whole new look for their site in one tap: a set of their approved brand colors and a font pairing, shown on every page at once, published as one change; no AI.
- A look changes only colors and fonts; corner shape, button style and spacing stay part of the design (whether shape becomes a setting is open).
- The accessibility check in CI now runs two test workers side by side instead of raising its time limit.
- Edit mode's rule, decided 12 December: it empowers and warns, it does not restrict; a limit stays only where it costs AI money, protects visitors or protects security.
- Owners can now change their logo by tapping, with plain instructions; SVG logos still go through Huston Logic, because an SVG can carry hidden code.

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
