# Four template improvements from Dylan's site: design

Date: 2026-12-07. Source: `huston-logic/structural-integrity-engineering`, `docs/STATUS.md` ("For the master", "For the
template") and `docs/SITE-DIFFERENCES.md` (D1, D2, D6, D10, D11). Bringing that site up to the template needed four things the
template did not have. Each becomes one PR here, with tests. Porting them back to that site and to hustonlogic.com is
Grant's (Needs Grant), not this run's: no client repo is touched.

## General rulings

- **G1. Defaults stay as they are.** A site that changes no setting builds pixel-identical pages. Each PR proves it with
  `npm run report:changes -- --all` against a build of `main`, then `npm run compare:screens` (exact, no tolerance).
- **G2. Settings live in `site.config.ts`** and are judged by `scripts/config-rules.mjs` (`npm run check:config`). Both new
  settings are owner-only (the site editor can never change `site.config.ts`).
- **G3. Order.** Screenshots first, because the other three are proven with it. Then the contact path and the fixed brand
  (independent files, built side by side). Two-level addresses last: they change the same route file and path rules as the
  contact path, so they branch from `main` after it merges.
- **G4. Docs.** `docs/EDITING.md`, `docs/EDITING-LANES.md` and `docs/TEMPLATE.md` change where behavior changes; AGENTS.md
  where a rule changes (listed on each PR's "Needs your eyes" line).

## 1. Deterministic screenshots

- **S1.** `scripts/change-report.mjs` launches the browser with software rendering (`--disable-gpu`,
  `--disable-gpu-rasterization`, `--disable-partial-raster`, exported as `BROWSER_ARGS`). Why: with the GPU, two shots of
  one build of Dylan's site differed by up to 47 of 255 on large scaled photos, so "identical" could not be proven.
- **S2.** Before each shot, after `document.fonts.ready`: every image is set to eager and decoded. Why: lazy photos below
  the fold otherwise depend on how far the page had got when the shot was taken.
- **S3.** New option `--all`: photograph every route the build has (the route list in `src/lib/routes.ts`), whatever the
  change touched. It is the gate for template changes that must not move a pixel. A route missing on one side is skipped
  on that side, as today.
- **S4.** Nothing else changes: `compare:screens` stays exact by default, the CI `change-report` job uses the same script
  (no workflow edit), and the report format is unchanged.

## 2. A configurable contact path

- **C1.** One setting, `contact.pagePath`, default `"/contact"`. It is one segment (`/` and lowercase words joined by
  hyphens), never `/`, a reserved path, `/blog`, `/booking`, `/gift-cards` (their folders own the addresses below them) or
  an address the site editor's Worker answers (`/mcp`, `/owner`, `/oauth`). The thanks page is always `<pagePath>/thanks`. The existing
  `contact.bookingFallbackPath` must be `<pagePath>#book` or start with `<pagePath>#` (check:config), and is now what the
  booking button falls back to (it was a copy of the same text in `src/content/site.ts`).
- **C2.** One place in code: `CONTACT_PATH` and `THANKS_PATH` in `src/blocks/contact-path.generated.ts`, which
  `npm run sync:config` writes from `contact.pagePath` (`check:config` fails on drift), re-exported by `src/blocks/schema.ts`.
  Generated rather than imported from `site.config.ts`, because client components need the path and importing the config
  object would ship all of it (owner emails, ids) to the browser (found in review). Everything that wrote `/contact` or
  `/contact/thanks` reads them: `REQUIRED_LIVE`, `RESERVED_PATHS`, the link check, `noindexRoutes`, the catalog's forbidden
  paths, the booking fallback, `ContactForm`'s move to the thanks page, the links in the catalog, quote, gift card and form
  blocks, the block examples and the example post, and the accessibility tests.
- **C3.** The thanks page is built by the catch-all route (`src/app/(site)/[...path]`); the fixed `contact/thanks` route
  folder goes. Its HTML, metadata (noindex) and words are unchanged. `/booking/thanks` and `/gift-cards/thanks` stay fixed.
- **C4.** The contact page file is `<pagePath>.json`; check:content still requires it live. Changing the path is a Huston
  Logic change (a `public/_redirects` line from the old address if the site is live). The editor treats it as before.

## 3. Two-level page addresses

- **P1.** A page path is `/`, one segment (`/about`) or two (`/services/residential`); each segment is lowercase letters,
  digits and single hyphens. Never deeper.
- **P2.** In the file name a `/` is `--`: `services--residential.json`. A segment never holds `--`, so the mapping is exact
  both ways, and it is the one Dylan's site already uses (his files port unchanged). `pathForFile` and `fileForPath` stay the
  one place.
- **P3.** The parent page need not exist or be live. Why: archiving `/services` must not fail its children; linking the
  parent is the owner's choice.
- **P4.** A two-level path is refused when its first segment already owns the addresses under it: a reserved one-segment
  path (`/blocks`, `/api`, `/_next` ...), `/blog` (posts), or a page holding the catalog block (its pieces). Reserved
  two-segment paths (`<contact>/thanks`, `/gift-cards/thanks`, `/booking/thanks`) stay reserved. The catalog block and the
  blog stay on one-segment pages, so a piece or post is never three deep.
- **P5.** The catch-all route builds two-segment pages: a two-segment address is a catalog piece when its first segment is
  the catalog page, otherwise a page. The sitemap, the route list, the menu and the link check read the page files, so they
  follow. The menu stays flat (no submenus); a two-level page can have a menu entry like any page.
- **P6.** The editor, the change scope (`rules.pageFile`) and the change report accept the new file names through the same
  helpers; the owner can ask for "a page under Services" by chat.

## 4. A fixed-brand option

- **B1.** One setting, `fixedBrand`, default `false` (top level, like `giftCardRedemption`). For a site whose brand does not
  fit `src/content/brand.json` (its colors are not the 13 roles, its font is not curated, its logo is a drawn SVG).
- **B2.** With `fixedBrand: true`, `src/app/palette.css` and `src/lib/fonts.ts` are the site's own code: `sync:config`
  stops writing them from brand.json and `check:config` stops comparing them. Instead `check:config` fails if `palette.css`
  leaves out any `--hl-*` color the template's tokens use (so every library block still has its colors) or if either file is
  missing. The site may add its own variables. `fonts.ts` must still export `fontVariables` (the typecheck enforces it); its
  fonts need not be curated, and checks that judge `fonts.ts` against brand.json are skipped.
- **B3.** brand.json stays and still feeds what CSS cannot reach: the logo, the theme color, the OG image and the gift
  certificate. Huston Logic keeps it matching the code. With a fixed brand the logo may also be a committed file in
  `public/brand/` (svg, png or webp), because it is Huston Logic's file, not an upload. Its other rules still run.
- **B4.** The editor refuses every brand change with one message: "On this site the colors, fonts and logo are set by
  Huston Logic, so they cannot be changed here. Ask Huston Logic." That covers `set_brand_color`, `set_font` and `set` on the
  brand settings (the logo). `get_settings` for brand and the editor's instructions say so; the editor never writes
  brand.json, `palette.css` or `fonts.ts`, and refuses an undo that would write brand.json back (found in review). Uploads,
  pages and every other setting work as before.
- **B5.** The change scope makes brand.json, `palette.css` and `fonts.ts` tier 3 (Huston Logic) on a fixed-brand site, and
  sees a logo committed in `public/brand/`.
- **B5a.** Every site serves `/brand/*.svg` with a sandbox CSP and `nosniff`, as `/files/*` is, so a committed SVG logo
  opened on its own can run no script (found in review). The template has no `public/brand/` files, so nothing it serves
  changes; an SVG still shows in an `<img>`.
- **B6.** A site's own sections can show uploaded photos. `photoFile(src)` (`src/lib/photo-files.ts`) gives any photo's
  width and height, read at build time from its file in `public/` (JPEG, PNG or WebP; uploads are always WebP), plus any
  smaller copies the site lists in `src/site-blocks/photos.ts` (site-owned, ships empty). A section that draws a photo at
  its own size uses it, so an owner's upload works there as well as the site's own photos; an unknown file stops the build
  with its name. Cropped slots (`Photo`) already take any photo. A test proves the content check accepts an upload in a site
  block's image field.
- **B7.** The port to Dylan's site keeps his `Logo.tsx` (an inline drawn mark beside the name), his OG route and theme color
  (D11) unless they are redrawn; that is a port decision, listed for Grant.
