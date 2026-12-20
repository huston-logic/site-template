# The owner home's look: design direction

Grant's brief of 20 December, change 1. The owner home (`/owner`) works; it looks unfinished. This changes how it and its
pages look, and nothing they do. It is the first thing a paying client sees after signing in, mostly on a phone.

## What stays exactly as it is

- Every route, method, form, field, `action`, hidden input, redirect, status code and header (`worker/editor/owner-routes.ts`
  is not touched), every CSP, the Access and owner checks, the same-origin and size checks on every POST.
- Every word. Nothing is added, removed or reworded, except one existing phrase reused on the guide (G3).
- Plain HTML drawn by the Worker; every value through `escapeHtml` (text, never HTML). No new script, no style attribute, no
  inline script, no outside resource, no font file (the CSP has no `font-src`), no new dependency. `uploads.js` is unchanged,
  so every id and class it reads or writes (`upload-form`, `upload-files`, `upload-grid`, `upload-progress`, `upload-status`,
  `upload-empty`, `card up`, `thumb`, `thumb doc`, `muted meta`, `tag`, `up-actions`, `rename`, `rename-form`, `btn`, `sr`) keeps
  its meaning.
- 44px targets, the rust focus ring, the skip link, one `h1`, heading order, landmarks. The a11y suite stays green; no
  threshold, axe rule or known issue changes.

## The feeling

A calm, finished product: one quiet surface, real spacing, one clear first action. Not a dashboard (no numbers in boxes, no
charts, no shadows), not a template (no identical cards, no eyebrows, no arrows on links). The site's own colors, through
`editor.pageColors`, so each client's home reads as theirs.

## Color roles (`editor.pageColors`, no new hex values)

| Role | Token |
|---|---|
| Page background | `silver` |
| Surfaces (panels, the header band) | `white` |
| Text; muted text | `ink`; `ink2` |
| Hairlines and panel borders | `line` |
| The one accent: the first tile, primary buttons, the "waiting" rule, a live change's mark | `green` (hover `greenDeep`) |
| Quiet fills: the connector address, the upload results, a tag's fill | `tint` |
| Code and preview wells, empty thumbnails | `silver2` |
| Focus ring; a stuck change's mark | `rust` |

Text on `green` is `white` when the pair reaches 4.5 to 1, else `ink` (a light brand color must not fail AA). The page's
own sizes, radii and spacing are fixed in the page's CSS, like the Edit mode sheet's: they are not settings.

## Type

System UI stack only (no font can load). One scale: `h1` 2rem (2.5rem from 64rem wide), `h2` 1.25rem, panel titles
1.0625rem, body 1.0625rem/1.55, small 0.9375rem. Weights 400 and 650 to 700 only. Sentence case everywhere, left aligned.
Lines under 70 characters: panels cap their text at 40rem.

## Layout

```
phone (390)                         desktop (1440)
+------------------------------+    +-----------------------------------------------------------+
| Example Co      Owner page   |    | Example Co  Owner page              Signed in as ...      |
| Signed in as ...             |    +-----------------------------------------------------------+
+------------------------------+    |  Your site                                                |
| Your site                    |    |  +---------------------------+ +-------------------------+ |
| [ Edit this site  (accent) ] |    |  | Edit this site (accent)   | | Your guide              | |
| [ Your guide               ] |    |  +---------------------------+ +-------------------------+ |
| [ Your notes               ] |    |  | Your notes                | | Connections             | |
| [ Connections              ] |    |  +---------------------------+ +-------------------------+ |
| Add this to your home screen |    |  Add this to your home screen                             |
| Waiting for your yes  |rule  |    |  +-- main (1fr) ------------------+ +-- aside (20rem) ----+ |
|  [proposal panel]            |    |  | Waiting for your yes           | | Ask box this month  | |
| Your uploads                 |    |  | Your uploads                   | | Connect your AI app | |
| Recent changes (one panel)   |    |  | Recent changes                 | | What you can change | |
| Ask box / Connect / What ... |    |  +--------------------------------+ +---------------------+ |
+------------------------------+    +-----------------------------------------------------------+
```

- **H1. The header band.** White, a hairline under it. Site name bold, "Owner page" muted beside it; "Signed in as" under it on a
  phone and at the right from 48rem. Content width 68rem.
- **H2. The four tiles are the hero.** One column on a phone, two from 40rem (the a11y test's 1 and 2 columns stay). The
  first tile, Edit this site, is the one bold thing: filled `green`, text on it in the on-accent color. While Edit mode is off
  it is a quiet tile with a dashed border instead, because it does nothing yet. The other three are white with a hairline.
  A tile's name is the link (the whole tile is its target, as now); hover darkens the border, no lift, no shadow.
- **H3. The rest, by weight.** From 64rem the page splits: the things to act on (waiting, uploads, recent changes) in the
  main column, the things to read once (ask box, connecting the AI app, what you can change) in a 20rem column beside it.
  The HTML order follows the reading order (main, then aside), so the visual order and the tab order agree. On a phone the
  aside comes after the main sections.
- **H4. Waiting for your yes** is the one section that asks for something: while anything waits, each proposal is a white
  panel with a 4px `green` rule on its left; with nothing waiting it is a single quiet line.
- **H5. Recent changes** are one panel with rows divided by hairlines, not a stack of cards. The state tag carries the state:
  Live has a `green` dot, Stuck a `rust` dot, the others a `ink2` dot (a dot plus the word, never color alone).
- **H6. Uploads** keep their grid; the upload form sits in a panel with the file field and button on one row from 40rem.
- **H7. Radii follow hierarchy:** panels 12px, buttons and fields 8px, tags fully round, thumbnails 6px. Borders, no shadows.
- **H8. Spacing:** a 4px base. Sections 2.5rem apart (3rem from 64rem), panel padding 1rem on a phone and 1.25rem from 40rem.

## Sub-pages

- **S1.** Publish, discard, remove, message, consent and Connections use the same band and a 40rem column on the `silver`
  background, their body in one white panel. The buttons keep their order. "Back to the owner page" stays where it is.
- **S2. Connections** is one panel: each row has its name, then its tag (Connected with a `green` dot, Not connected with an
  `ink2` dot), then its line.
- **G1. The guide** (`src/handoff/guide.ts`) is also the printed handoff PDF, so every change is inside `@media screen`;
  print is byte for byte the same rules. On screen: the `silver` background (the guide's own `line`/`tint` palette), the guide
  as one white sheet 46rem wide with 12px corners, and the same type stack.
- **G2. The notes** (`scripts/owner-note/render.mjs`, `pageShell`): the month's note reads as a letter, one white sheet on the
  `silver` background; the notes list is one panel of month links divided by hairlines. The email version is not touched.
- **G3.** The in-site guide (only when it carries its print button, the site build) gets the "Back to the owner page" link the
  other owner pages have, hidden in print. That phrase already exists on every owner page.

## AI-default flags (human-touch-design)

- **FLAGGED, kept:** a two-column dashboard at desktop. Alternatives: one 40rem column at every width (calmer, but 1440 is two
  thirds empty), or tiles four across (loses the 2x2 the tests and the spec of 13 December fix). Kept because the split puts
  "act" beside "read" and fills the screen without adding anything.
- **FLAGGED, avoided:** identical rounded cards. Only the proposals and uploads are separate panels; recent changes and
  connections are rows in one panel, and radii differ by level.
- **FLAGGED, avoided:** the middle-dot meta string. It is upload facts the script also writes ("PDF · 240 KB"), so it stays as
  text (the script is unchanged) but is set small and muted.
- **STYLE DECISION for the owner:** the accent tile. Alternatives: all four tiles white with only a `green` rule on Edit this
  site (quieter), or no accent at all. Chosen because the first action of a paying client should be obvious.

## Proof

Screenshots at 390 and 1440 of every owner page state (the a11y suite's states), before and after, and a design critique
from them (`docs/PROCESS.md`, rule 5), then fixes. `npm run test:a11y` for the owner specs, `npm run check`, and the
production build unchanged with the editor off: `npm run report:changes -- --all` shows every site page pixel-identical
(the owner pages are not in the site build).
