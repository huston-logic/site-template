# Status: site-template

Business priorities live in the Google Doc "00 Huston Logic: Source of Truth"; this file is the repo's status.
How sites are built: `docs/PROCESS.md`. Rules for keeping this file: CLAUDE.md, "Status and source of truth", and the
caps in `docs/PROCESS.md` (max 150 lines; current state, Needs Grant, For the master and the last run only). Older
history, unchanged: `docs/history/STATUS-history.md`. Last verified with `gh` on 2026-12-07.

## Current state

- **Repo:** `huston-logic/site-template`, a GitHub template (`is_template` is true). Default branch `main`, ruleset
  "Protect main" active, "Allow auto-merge" on.
- **Live:** not checked from the repo; client sites deploy from their own repos.
- **Merged:** PRs #1 to #56, except #3 (Dependabot, closed unmerged), #43 (a closed proof PR) and the open ones below. #50 is rule 19.
- **Open:** this PR (#53, the search checks); Dependabot #46 to #48. GitHub reports 3 Dependabot alerts on `main` (1 high).
- **Four improvements from Dylan's site (#51, #52, #54, #55, in `main`):** deterministic screenshots with `--all`; `contact.pagePath`;
  `fixedBrand`; two-level page addresses. Every default is unchanged: all 20 screens pixel-identical to `main` in each PR.
- **Search basics (#50 in `main`, and this PR):** PROCESS rule 19; the content check and the editor refuse repeated titles and
  descriptions and vague link text; `listings` and `staffedLocation` in `business.json`; `npm run check:search -- <domain>`.
- **In `main`:** the site editor, uploads, collections, brand, forms and ad tracking (editor and uploads off by default, mocks
  only; tags off until IDs are set); catalog and quotes (#37), photo views (#41), per-piece amounts (#42); fonts loading only
  the faces used (#38). Off by default, mocks only: payments and gift cards (#39, Stripe; #45, PayPal), booking (#40),
  certificates at booking (#44, Stripe holds the balance). Details: `docs/PAYMENTS.md`, `docs/BOOKING.md`, `docs/EDITING.md`.
- **Still open per `docs/TEMPLATE.md`:** README polish; which Huston content rules in AGENTS.md stay as defaults.

## Needs Grant

In order. First: read "Needs your eyes" on #53 (AGENTS.md, CLAUDE.md, README, package.json) and on #51, #52, #54, #55, and the owner words listed in #55.

0. Port the four improvements (`docs/superpowers/specs/2026-12-07-template-four-design.md`) to Dylan's site and to hustonlogic.com
   (ghuston/huston-tech-website), one PR each, proven with `report:changes -- --all`. Dylan's: `contact.pagePath: "/contact-us"`; `fixedBrand:
   true` with his own `palette.css`, `fonts.ts` and `public/brand/` logo; his `services--*.json` port unchanged; his `Logo.tsx`, OG and theme color stay (B7).
   Also port rule 19 (#50) and the search checks (#53). The content check may name repeated titles or "Learn more" buttons there: fix the copy with the
   client, never the check. Set `listings` (`staffedLocation` only for a staffed storefront) in `business.json`, then run `npm run check:search -- <domain>`.

1. PayPal for Jewelry Creation Studios (`docs/PAYMENTS.md`, "PayPal"). The site went live with it on 2026-12-04 (huston-logic/jewelry-creation-studios#14).
   a. Done: #45 merged and ported. Copy still to approve: the "time no longer held" words in `src/content/booking.ts`, `stuck-payment-email.ts`, `src/payments/words.ts`.
   b, c, e. Done per the client repo's STATUS: the PayPal apps and secrets, `payments` and `giftCardRedemption` on. Five sandbox orders are on the Sheet's preview tab.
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
5. Before the first site sells gift cards, with a real Stripe test-mode key (accounts, so yours; `docs/PAYMENTS.md`): confirm the restricted key
   works with Checkout Sessions write, PaymentIntents write and Charges read (the Worker expands the charge; a missing permission fails every
   confirm), that the pinned `Stripe-Version` (`2025-10-29.clover`) is accepted, that Resend accepts the PDF attachment, and walk one test
   purchase with card 4242 4242 4242 4242.
6. For each site that sells gift cards on the Google Sheet: add the tabs "Gift cards" and "Gift cards preview" with the header row in
   `docs/PAYMENTS.md`, paste the new `docs/apps-script/contact-sheet.gs` and deploy a new version.
7. Pipeline app (separate repo): `/intake` now takes a payment id as a key, so a repeated webhook makes one record (run 17). This template does not send it
   yet: send `key`, `kind`, `value` and `details` from the payment and booking handlers and correct `docs/TRACKING.md` and `docs/PAYMENTS.md`. Its own run.
8. First catalog site: `docs/EDITING.md`, "Catalog" (settings, import dry run then `--write`, a page with the `catalog` block), then one real
   quote on the preview (Sheet row, both emails); delete the test row.
9. Watch item (design R7): about 1,600 pieces at 3 photos reaches Workers' default 20,000 asset files; each uploaded photo now takes 3 to 6
   Images transformations (5,000 free a month across all sites).
10. For each site that saves to the Google Sheet: add five header cells to row 1, `Came from | Campaign | Click ID | First seen (UTC) | Days to
   note`: columns L to P on "Submissions" and "Preview", G to K on "Forms" and "Forms preview". First check those columns are empty and move any
   column the owner added there to the right. Rows already save with the new cells (the Apps Script takes up to 20 columns); sites on the
   Pipeline app need nothing. Every site's privacy page should mention the source cookie, tags or not (`docs/TRACKING.md`, wording).
11. Before ads run on a site (accounts, so yours): `docs/TRACKING.md`, "Set up one site", steps 1 to 11: GA4 property and two
   enhanced-measurement switches off, Google Ads Lead and Purchase conversion actions and labels, auto-tagging on, enhanced conversions off, link
   Ads to GA4, key events, the Meta Pixel with Automatic advanced matching off. Put the IDs in `site.config.ts`, `npm run sync:config`, PR. Then
   test each tag on the live site and update the privacy page (`docs/LAUNCH-CHECKLIST.md` D12 to D15; the privacy wording is a copy decision for
   you and the client).
12. On the first live site with tracking, confirm what local tests could not: GA4 DebugView and Meta Test events show the events, the console has
   no CSP error, and a Safari visitor back after 7+ days still shows the ad (ruling 2).
13. Done in the Pipeline app (run 17): `/intake` stores `source` and `attribution` as outside text. Your call there: how long it is kept (its STATUS, 17a).
14. Decide whether Google Ads should build remarketing lists. Off now: page views go to GA4 only, because a page view to Ads sets third-party
   cookies on every page (best practices fell to 73). Ruling 17 in `docs/superpowers/specs/2026-11-27-ad-tracking-design.md`.
15. For each site that saves to the Google Sheet, before its owner adds a form: open the Sheet, add two tabs named "Forms" and "Forms preview",
   each with the header row `Received (UTC) | Form | Name | Email | Answers | Mode`; for the Apps Script writer, paste the new
   `docs/apps-script/contact-sheet.gs` into the script, set Script Properties `TAB_FORMS` and `TAB_FORMS_PREVIEW` only if you named the tabs
   differently, then Deploy, Manage deployments, edit the web app, New version (same URL, so no Worker secret changes). Until then a new form's
   answers still reach the owner by email, which says "Sheet: NOT saved - add this one by hand". Sites on the Pipeline app need nothing.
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
24. Update Playwright's Chromium on your Mac (installing a browser needs your OK): `npx playwright install chromium`.
25. hustonlogic.com (ghuston/huston-tech-website): convert to blocks (`docs/CONVERT-TO-BLOCKS.md`), then the editor settings and forms
   (`docs/EDITING.md`), managed hosting and the Pipeline destination, in the same run as item 0. Dylan's site is already on blocks.
26. Connect a site to a Pipeline app copy (only mocked tests so far): set `INTAKE_SECRET` in the app copy and the site, set `contact.destination`
   to `"pipeline"`, `contact.pipelineUrl` and `contact.rateLimitIds`, `npm run sync:config`, merge, then send one test note and delete the test
   lead. Optional: teach the intake a form-name field (today the form's name is the first line of the message).
27. Rehearse `docs/OFFBOARDING.md` once on a test site, then change its status line from "Not yet rehearsed".
28. Done 2026-12-07: hustonlogic.com has its own rate-limit ids (2101 to 2103, its `site.config.ts`). The register in `docs/HOSTING.md` now lists it
   and Jewelry Creation Studios (2001 to 2003); the next free ids are 2004 to 2006.
29. Copy decision (yours): older client sites may still say "Websites are hosted on Cloudflare, in an account in your name". That is false under
   managed hosting.
30. Decide whether CI's `check` job should also run `npm run check:process` (owner-only CI edit, like item 18).
31. Decide the AGENTS.md question from `docs/TEMPLATE.md` section E: which Huston content rules stay as template defaults.
32. Optional, later: an expired site notice comes down only at the next publish; a daily scheduled rebuild would fix it (an account step, not
   built).
33. For each new client repo made from this template: turn on "Allow auto-merge", apply the ruleset, set the Worker secrets yourself
   (`docs/pipeline/client-onboarding-checklist.md`, `docs/SECRETS.md`, `docs/ruleset-protect-main.json`, `docs/LAUNCH-CHECKLIST.md`).

## For the master

Earlier lines were copied to the master and moved to `docs/history/STATUS-history.md` (the four improvements: 2026-12-07).

- A site build now waits for a search brief (each page's search phrase, customer questions, business facts, the build-time SEO rows). Claude never writes one.
- Every page's title and description are written from its main search phrase, which now has its own line in the copy deck.
- The site refuses two pages with the same title or description, and buttons or links that only say "Read more" or "Click here".
- Search data now lists the business's social and directory pages. Address and hours go in only for a staffed storefront.
- One command now checks a live site's search basics before launch. Search Console checks still need Grant.

## Last run: Search basics enforced by code (2026-12-07)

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
