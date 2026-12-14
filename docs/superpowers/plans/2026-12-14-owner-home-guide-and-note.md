# Plan: owner home, handoff guide, monthly note (2026-12-14)

Spec: `docs/superpowers/specs/2026-12-13-owner-home-guide-and-note-design.md`. Process run, stage 1 of Grant's brief of 13
December. Opus plans, merges and reviews; three Sonnet implementers work in parallel worktrees; PRs open one at a time from
the session branch, each with auto-merge queued (docs/CLOUD-RUNS.md).

## PR 1: owner home (spec A, O1 to O3)

1. `scripts/config-rules.mjs`: add `"/_owner/*"` to `EDITOR_PATHS`; test in `config-rules.test.mjs`; `npm run sync:config`
   leaves the template's `wrangler.jsonc` unchanged (editor off).
2. `worker/index.ts`: `/_owner/` from the public is the 404 (beside `/_sections/`).
3. `worker/editor/owner-files.ts`: `ownerFile(path, assets)` maps `/owner/guide` to `/_owner/guide/index.html`,
   `/owner/guide/<name>.<jpg|png|webp|js|css>` to the same folder, `/owner/notes` to `/_owner/notes/index.html`,
   `/owner/notes/<YYYY-MM>` to `/_owner/notes/<YYYY-MM>.html`; any other name is null. Strict patterns, no `..`.
4. `owner-routes.ts`: GET routes `/owner/guide`, `/owner/guide/*`, `/owner/notes`, `/owner/notes/*`, `/owner/connections`;
   a missing file is `renderMessage` "Your guide isn't ready yet" / "No notes yet" (200). Owner file responses get the owner
   CSP (`script-src 'self'` only for the guide page, for its print button) and `cache-control: no-store`.
5. `owner-page.ts`: four tiles at the top of `renderOwnerHome` (spec A1); `renderConnections(data)` (spec A2) with rows built by
   `worker/editor/connections.ts` from the config and the secret names present on `env` (never values).
6. The editor's own menu: an "Owner home" link to `/owner` (find the sheet's Page or top menu in
   `worker/editor/edit-mode/script.ts`; the try-it demo keeps no owner page, so the demo leaves it out).
7. Tests: `owner-routes.test.ts` (sign-in, 404 public, missing-file page, method rules), `owner-page.test.ts` (tiles,
   Connections rows), `tests/a11y/owner-page.spec.ts` gains the home with tiles and Connections at 390 and 1280.
8. Docs: `docs/EDITING.md` (owner home, Connections), AGENTS.md one line (Edit mode paragraph: `/owner` is the owner's home;
   `/_owner/` files). `npm run check:fast`, commit.

## PR 2: handoff guide (spec B)

1. `src/content/handoff.json` with the template defaults from the brief; `src/handoff/facts.ts` + test (blanks listed, DRAFT
   when any blank, fee override).
2. `scripts/handoff/guide-data.mjs` + test: the facts of this site (pages, features on, what only Huston Logic changes, three
   asks from the home headline and pages, the logo and brand colors from `brand.json` or the fixed brand's palette).
3. `src/handoff/guide.ts` + test: the nine sections, cover, DRAFT mark on every page and the missing list, print CSS
   (Letter, breaks, black and white), step lists that take optional screenshots.
4. `finish-build.mjs`: write `out/_owner/guide/index.html` (+ `print.js`, + shots from `src/content/handoff-shots/` if any)
   only when `editor.enabled`; test that an editor-off build writes no `_owner/`.
5. `scripts/handoff-guide.mjs` (`npm run handoff:guide`): `out-handoff/guide.html` (images inlined) and `guide.pdf`
   (Chrome via `@playwright/test`, page numbers in the footer); `--shots` drives try-it on the built site (preview server)
   for the stills; `--keep-shots`. `.gitignore`: `/out-handoff/`. Tests for argument parsing and the HTML only.
6. a11y spec `tests/a11y/owner-guide.spec.ts`: the rendered guide (draft and complete) at 390 and 1280.
7. Docs: `docs/EDITING.md` ("The handoff guide"), `docs/LAUNCH-CHECKLIST.md` row, `docs/PROCESS.md` line,
   `docs/proposals/handoff-skill.md`, README script line, AGENTS.md scripts list.

## PR 3: monthly note (spec C)

1. `site.config.ts` `reports: { ga4PropertyId: null, searchConsoleSite: null }` + `config-rules` checks (formats).
2. `worker/reports/auth.ts`, `ga4.ts`, `search-console.ts` + tests on recorded responses in `worker/reports/fixtures/`.
   Check Google's current docs first (rule 19): GA4 Data API v1beta `runReport`, Search Console API `searchAnalytics.query`.
3. `worker/counts.ts` + test: `countOne(kv, kind, now)`; wire into the contact Worker after a saved message (and the booking
   and order confirmations), via `ctx.waitUntil`, try/catch, only when `EDITOR_KV` is bound.
4. `scripts/owner-note/` (`sources.mjs`, `rules.mjs`, `render.mjs`) and `scripts/owner-note.mjs` (`npm run owner-note`):
   GitHub via `gh api` (merged PRs, Dependabot, the editor App, the latest green `main` lighthouse artifact), counts and
   credits via `--kv` (Wrangler, owner's login), Google via `GOOGLE_REPORTS_KEY_FILE`; writes `out-notes/<month>/`;
   `--save` writes `src/content/owner-notes/<month>.json`. Tests with fake sources only; the word count under 250.
5. `finish-build.mjs`: `out/_owner/notes/index.html` and `<month>.html` from `src/content/owner-notes/` when the editor is on.
6. Connections rows for Analytics and Search Console read `reports` (PR 1's builder).
7. a11y spec for a rendered note and the notes list at 390 and 1280.
8. Docs: `docs/TRACKING.md` ("Reports for the monthly note": setup steps for Grant and for a client, the privacy sentence),
   `docs/EDITING.md` ("Your notes"), `docs/proposals/monthly-note-send.md`, `docs/SECRETS.md` (no new secret name),
   AGENTS.md lines. `.gitignore`: `/out-notes/`.

## End of stage

Review (review-code, review-a11y, review-security on each PR's diff), pixel-identical proof (docs/CLOUD-RUNS.md: editor-off
production build byte-identical to `main`), STATUS.md with "For the master" lines and the timing table in PR 3.
