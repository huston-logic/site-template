# Owner home, the handoff guide and the monthly note: design

Grant's brief of 13 December 2026, stage 1 (items 1.0, 1.1, 1.2). Three PRs. Visitors get nothing new: with the editor
off a production build is byte for byte what `main` builds, and everything under `/owner` answers only to the signed-in
owner (the existing Access check in `worker/editor/access.ts`).

## O. Shared ground (all three PRs)

- **O1. One home.** `/owner` stays the one place. No second sign-in, no second address. The footer link
  ("Site owner? Sign in", `src/lib/sign-in-link.ts`) already leads there; the editor's own menu gets an "Owner home" link to
  `/owner`.
- **O2. Owner files are built, then served through the sign-in.** The guide and the notes are HTML files the build writes
  into `out/_owner/` only while `editor.enabled` is true (`scripts/finish-build.mjs`). `/_owner/*` joins `EDITOR_PATHS`
  (`scripts/config-rules.mjs`), so the Worker runs first for it, and the Worker answers every `/_owner/...` request from the
  public with the 404, as it does `/_sections/`. `/owner/guide`, `/owner/guide/<file>`, `/owner/notes` and
  `/owner/notes/<YYYY-MM>` read `env.ASSETS` at `/_owner/...` after the sign-in check (`worker/editor/owner-files.ts`). A
  missing file is a plain owner page ("Your guide isn't ready yet"), never an error. A build with the editor off writes no
  `_owner/` folder, so nothing changes for visitors.
- **O3. Plain pages.** Owner pages keep the owner page's rules: no inline script, no outside resource, every value escaped,
  WCAG 2.2 AA, 44px targets, tested at 390 and 1280 wide (`tests/a11y/owner-*.spec.ts`, rendered from the pure renderers).
- **O4. No account, key or secret is made or asked for.** Google readers are proved against recorded sample responses only.

## A. PR 1: the owner home (1.0)

- **A1.** `renderOwnerHome` opens with four tiles, each a link with a one-line description: **Edit this site**
  (`/owner/edit`; while Edit mode is off the tile says so and links to the waiting list below), **Your guide**
  (`/owner/guide`), **Your notes** (`/owner/notes`), **Connections** (`/owner/connections`). The sections below stay.
- **A2. Connections** is read-only: one row per connection with **Connected** or **Not connected** and one plain line of
  what it does. Rows: where form messages go (`contact.destination`), Google Analytics and Google Search Console (O4, C3),
  payments, booking, the ask box. A row is Connected only when its settings are filled in and the Worker holds its secret
  (checked by name, never read out). Never shows an id, a key or an address beyond the site's own.
- **A3.** Proof: route tests (`owner-routes.test.ts`): the four pages need the sign-in, `/_owner/*` is 404 to the public,
  a missing file is the friendly page; `config-rules.test.mjs`: `/_owner/*` is in the editor paths only with the editor on;
  a11y specs for the home and Connections at 390 and 1280.

## B. PR 2: the handoff guide (1.1)

- **B1. Facts file.** `src/content/handoff.json`: `plan` (`"standard"` or `"plus"`), `fee` (an override string such as
  "No charge", or null for the plan's price), `plans` (the two plans' names, prices and lines, the template defaults in
  Grant's brief), `both` (the two shared lines), `from` (the person and business the guide and note come from). Rules in
  `src/handoff/facts.ts` (import-free): a blank value is listed by name; while any is blank the guide is a DRAFT.
- **B2. One renderer.** `src/handoff/guide.ts` (import-free, data in, HTML out) draws the guide. The data is gathered in Node
  by `scripts/handoff/guide-data.mjs` from `site.config.ts`, `src/content/*.json` and the live page files: name, address,
  pages, what is on (forms, booking, payments, ask box, uploads), what only Huston Logic changes (read from settings:
  `fixedBrand`, `fixedMenu`, `payments`, `booking`, `editor.uploads`, `editor.editMode.ai`, `contact.pagePath`, the domain),
  and one small, medium and big ask written from this site's own home headline and pages.
- **B3. Sections, in order:** the nine in Grant's brief (at a glance; signing in; changing things by tapping; asking; only
  Huston Logic; Send this to Huston Logic; what is checked and undo; your plan and what is yours, from
  `docs/OFFBOARDING.md` in three lines; "The five things you'll do most" as a one-page card). Second person, short.
- **B4. Look.** A cover with the business name, its logo and brand colors and a small "Made by Huston Logic"; print CSS with
  `@page` Letter margins, page breaks before each section, `break-inside: avoid` on figures, lists and steps; readable in
  black and white (no meaning in color alone); page numbers in the PDF footer. A "Print or save as PDF" button is a
  `<button>` that the page's one same-origin script turns on (no inline script; without JavaScript the browser's own Print
  still works and the button is hidden).
- **B5. Where it lives.** `finish-build.mjs` writes `out/_owner/guide/index.html` (and its screenshots) while the editor is on.
  `npm run handoff:guide` writes `out-handoff/guide.html` (one self-contained file, images inlined) and `out-handoff/guide.pdf`
  (system Chrome through `@playwright/test`'s chromium, `page.pdf`). `out-handoff/` is git-ignored.
- **B6. Screenshots.** `npm run handoff:guide -- --shots` builds stills of THIS site's try-it editor at 390 wide (text, photo,
  button, section, Switch page, Style and Looks, Business, Files, Undo and the changes list, Review and publish) into
  `out-handoff/shots/`; `--keep-shots` also copies them to `src/content/handoff-shots/` so the in-site guide shows them once
  committed. Without shots each step is a numbered list, still complete.
- **B7.** A blank fact never fails a build. `docs/LAUNCH-CHECKLIST.md` gains one row; `docs/PROCESS.md` names the guide where
  handoff is described; a handoff skill is only a proposal (`docs/proposals/handoff-skill.md`).

## C. PR 3: the monthly note (1.2)

- **C1.** `npm run owner-note -- --month YYYY-MM` gathers every number with its source into `out-notes/<month>/data.json`, then
  writes `note.html` (the owner's page), `note-email.html` (tables and inline styles only) and `review.html` (Grant's copy: each
  number names its source; each left-out section is listed as "not connected: <what to connect>"). `--save` also writes
  `src/content/owner-notes/<month>.json` (the owner's sections only, counts and words); the build renders it to
  `out/_owner/notes/` (O2) and `/owner/notes` lists them, newest first.
- **C2. Sources.** (1) GitHub: merged PRs in the month (count, editor PRs as the owner's, Dependabot as security updates, the
  rest as Huston Logic's work, each in plain words from an `Owner note:` line in the PR body, else its cleaned title); the
  latest `lighthouse-reports` artifact of a green `main` run for speed and accessibility. (2) Monthly counts (C4). (3)-(5)
  Google readers (C3). (7) AI credits from `askuse:<month>` in `EDITOR_KV`. A source the command cannot reach is "not
  connected"; a number that cannot be traced is never shown.
- **C3. Google readers** (`worker/reports/ga4.ts`, `worker/reports/search-console.ts`, `worker/reports/auth.ts`): read-only,
  through `worker/google-auth.ts` (the calendar's pattern: a service account JWT signed with Web Crypto) with the scopes
  `analytics.readonly` and `webmasters.readonly`. GA4 Data API `runReport` (sessions by session source/medium; sessions, key
  events and `advertiserAdCost` by session campaign); Search Console `searchanalytics.query` (clicks, impressions, top 5
  queries). Settings: `reports: { ga4PropertyId, searchConsoleSite }` in `site.config.ts`, both null by default. The command
  reads the key from a file named by `GOOGLE_REPORTS_KEY_FILE` (outside the repo); the Worker's Connections row checks the
  existing secret name `GOOGLE_SERVICE_ACCOUNT_KEY`. Tests use recorded responses only.
- **C4. Counts.** The site keeps no monthly count today. The contact Worker adds 1 to `count:<kind>:<YYYY-MM>` in
  `EDITOR_KV` (the one store a site with the editor has) after a message, booking or order is saved: a number and nothing else,
  never awaited before the visitor's answer, never failing a submission. Without `EDITOR_KV` the note says "not connected:
  this site keeps no count". The command reads it with the owner's own Wrangler login (`--kv`), never in CI.
- **C5. Words.** Under 250 words, first person from `from.name`, no hype, no AI call. "One thing worth doing" comes from fixed
  rules over the month's numbers. Plus sites get an empty place for Grant's own suggestions (`--suggestions <file>`).
- **C6. Not built here** (STATUS.md): Meta ad spend, a direct Google Ads connection, uptime from an outside monitor. Sending is a
  proposal: `docs/proposals/monthly-note-send.md`.

## Not changing

Credit settings, the contact form's behaviour for visitors, any threshold or required check, any owner-only path.
