# Edit mode, build 6 (FR-26): the tile sheet, design

Date: 2026-12-12 (built 2026-12-13). Status: built in this run, off by default (part of Edit mode,
`editor.editMode.enabled: false`).

## Goal

Grant tried build 5 on an iPhone. Typing in the top card works and stays exactly as it is. The sheet itself needed a
second round: too many words, rows that open in place, and nothing that showed what else could change. Build 6 turns the
sheet's first screen into big one-word tiles, gives each tile its own screen, adds the Page, New, Style and (PR 2) Files
tiles, and makes sure a tap never ends at "can't". It applies to the owner's editor and try-it mode alike. Builds 1 to 5
(docs/superpowers/specs/2026-12-10-edit-mode-build-1-design.md to ...-2026-12-11-edit-mode-build-5-design.md) still hold
except where this file says otherwise.

## Decisions

**D1. First screen: tiles.** A tap (or Enter on a field or a section mark) opens the sheet on the tile screen:

- A small heading names what was tapped in one or two words: Headline, Paragraph, Button, Question, Answer, Photo, Phone
  number, Email address, Address line, Hours note, Post title, Summary, Words; "Edit" when nothing changeable was tapped.
  No "This headline" and no "In: ..." line.
- The thing tapped, as a full-width tile: **Text**, **Image** or **Button**. When nothing changeable was tapped, the tile is
  left out and one plain line says why (build 5's P3 sentences).
- Two per row: **Section** (only when the tap was inside a section), **Page**, **New**, **Files** (PR 2), **Style**.
- Under the tiles, one row: **Ask for something else**. For a thing that cannot change, the row reads **Send this to
  Huston Logic** when the ask box is off, and both rows show when it is on.

Each tile is one word with an icon, white bold text on its own color from the editor's palette (all at least 5.5 to 1):
Text `#6d28d9`, Image `#0f766e`, Button `#1d4ed8`, Section `#4338ca`, Page `#067647`, New `#be123c`, Files `#9a3412`,
Style `#86198f`. Tiles are at least 64 px tall (the full-width tile 72 px), 16 px corners, a 2 px white inner ring, and
press in on `:active`. On a dark page the sheet stays white, so contrast does not depend on the page.

**D2. Two levels, never more.** A tile opens its own screen in the same sheet (build 5's `showView`, no second dialog):
a header with a **Back** arrow (returns to the tiles, focus back on the tile), the screen's name, and **Close**. A screen's
action that needs a form (Choose what shows, Change its description, Change where it goes, a picker, the ask) replaces
the screen in place; **Back always returns to the tiles**, so the sheet is never more than two levels deep. No dropdowns
and no rows that open in place: build 5's This section and This page disclosure rows are removed. Screens slide in from the
right (220 ms); under reduced motion they appear at once. On a phone the sheet is at most about half the screen
(`max-height: min(52dvh, 640px)`), and a long screen scrolls inside the sheet. A tile with one possible action does it at
once: **Text** with the ask box off (or out of credits) opens the top card (touch) or typing in place (mouse and keyboard).

**D3. What each tile holds.** Every screen ends with an ask row (D5).

- **Text** (ask box on): **Change the words**; the suggestion chips (build 5's P6); **Rewrite it for me** (the free ask,
  aimed at the field's section, as build 5's Something else).
- **Image**: **Take or choose a photo** (build 5's Swap photo: the file chooser at once), **Pick from your files** (PR 2),
  **Choose what shows**, **Change its description**.
- **Button**: **Change the words**; **Change where it goes**: one tap on any of this site's pages, or a web address
  (`https://...`), saved as a draft edit of the action's `href` (D7). It shows where the button goes now.
- **Section**: **Move up**, **Move down**, **Remove** (refused ones stay focusable with their reason, as in build 4), and
  **Ask for a change to this section**.
- **Page**: **Your pages**: every live page of the site and every draft new page, one row each; the current page is marked
  and not a link. A row goes to that page with Edit mode on and the draft intact (the owner's draft is on the server; the
  demo keeps its draft in `sessionStorage`, D8). Then **This page**: Name in the menu (when the page is in the menu), Title
  for search, Description for search, one form screen (D7).
- **New**: **Section** (the picker; the new section goes after the tapped section, or after the last section that is not a
  closing one), **Page** (build 4's new page form), and in PR 2 **Item in this list** when the tapped section has a list.
- **Files** (PR 2): the upload inbox. In PR 1 the tile is hidden.
- **Style**: the warning (D4), then **Brand color** and **Accent color** as swatches (a fixed list of 8 each,
  `src/edit-mode/brand-swatches.ts`) plus, in the owner's editor, **Other color** (a color input); the three fonts
  (Headings, Body, Accent), each opening a list of this site's allowed fonts for that role; the **Logo** as it is now, with
  **Ask for a new logo**. A color goes through `set_brand_color` and a font through `set_font`, inside their limits: a
  color that is hard to read is refused with the operation's own words. A color shows on the page at once (the editor sets
  the `--hl-*` variables from the draft's palette; Show before takes them off). A font cannot show before publishing,
  because only the published fonts' files are on the site; the screen says so. On a fixed-brand site the screen says "Your
  brand is set by Huston Logic." and offers the ask.

**D4. Things that show on every page.** The business details (footer and details sections), the menu names and the brand.
Before any such change, on the tile screen of such a thing and on the Style screen, one plain line: "This shows on every
page. A change here changes them all." The review dialog adds one line above the change list: "Shows on every page:
<labels>." (the Worker's change list is unchanged). The header, footer and menu that no operation changes keep build 5's
"part of every page" line.

**D5. A tap never dead-ends.** Every screen ends with an ask row. With the ask box on, it opens build 2's ask, aimed as
build 5 aims it. Always, with or without the ask box: **Send this to Huston Logic**, a screen with a 1 to 1,000 character
box and one button. It posts to the one new route, `POST /owner/edit/request` `{ words, page, what }` (`what`: the small
heading and the section's name), which records it with the editor's existing `request_feature` (a labelled issue, `@`
mentions defused). A daily cap in code: 5 a day per owner (UTC day), counted in `EDITOR_KV` before the issue is opened and
given back if GitHub cannot be reached. Answers: `200 { ok, message, left }`, `400` (words missing or too long), `429`
(cap reached: "You've sent 5 requests to Huston Logic today. Send more tomorrow."), `403/415/413` as every Edit mode POST.
It is a 404 while Edit mode is off. In try-it mode nothing is sent: "On your own site, this sends your request to Huston
Logic."

**D6. The look.** Build 5's palette, spring, quick feedback ("Working on it"), the saved-change glow and the Live! burst
stay. Still no points, streaks, badges or sounds. Icons are inline SVG built with `createElementNS`, `aria-hidden`.

**D7. What the draft route now accepts (no new operation).** The draft route's edits still become the editor's existing
operations and run its full build (every check, the validator, the change list). Three new targets are accepted, each
mapped to an operation the chat tools already use:

| Target and pointer | Operation | Limits (the build's own) |
| --- | --- | --- |
| a live page, `/title`, `/description`, `/menu/label` (when the page has a menu entry) | `set` on the page file | title 1 to 60, description 50 to 160, menu label up to `MENU_LABEL_MAX`; repeats refused by the build |
| a page, `<action pointer>/href`, where `<action pointer>/label` is an editable button label (existing or new section) | `set` (or the new section's content) | the validator's link rules |
| `settings:brand`, `/colors/brand`, `/colors/accent`, `/fonts/display`, `/fonts/body`, `/fonts/accent` | `set_brand_color`, `set_font` | contrast pairs and the curated font list; refused on a fixed-brand site; brand changes still need a preview (`workersSubdomain`) |

The ask box's tools are unchanged: the AI is still offered only build 2's fields.

**D8. Try-it mode.** The demo answers the new targets in the tab: page names and search text by the same limits, links to
its own pages or an `https://` address, and the brand from `out/_try-it/brand.json`, which the build writes with the same
functions the operation uses (`roleFailures`, `deriveFromBrand`, `nearestPassing`): each swatch is marked readable (with
its palette) or refused (with the nearest readable shade). The demo offers swatches only, no Other color. Its page list is
`out/_try-it/site.json` (live pages, names, search text). The demo's draft is kept in `sessionStorage` (`hl-try-draft`), so
a move to another of the site's pages keeps it; Reset and Exit clear it.

## What does not change

The top typing card. The operations, the Worker's checks, the change list, publishing, undo, credits and caps; the one
new route is D5's. Visitors: with Edit mode off a production build is byte-identical to `main`; with it on, visitors' pages
gain nothing (the editor files load only for the signed-in owner or the demo tab).

## PR 2: files, list items, words inside pictures

**F1. Files.** The **Files** tile opens the upload inbox: the state answer's `uploads` (id, name, kind, whether it is on the
site; newest first), photos as thumbnails from the existing preview route, PDFs by name. **Add a photo or file** uses the
existing `POST /owner/uploads` with its limits and checks. **Pick from your files** on the Image screen opens the same
list as a picker: a photo there becomes the image's `upload:<id>` through the existing draft route (the description is
kept, and still required). With uploads off, the tile says photos aren't set up on this site yet and offers the ask. In
the demo, files stay in the tab (as `data:` URLs, the demo's photo rule) and are never uploaded.

**F2. List items.** A list of objects in a section of a live page (a FAQ's questions, steps, a gallery's photos, highlights,
legal sections, video cards; never a collection's posts, team or testimonials) takes three actions on the existing
`POST /owner/edit/layout`: `add-item` (appends a copy of the list's last item, whose words are then tapped and changed
like any others), `remove-item` and `restore-item`. They become the editor's existing `remove_item` and `insert_item`
operations, after the sets and before the section moves; the list's own minimum and maximum are kept. **New > Item in
this list** shows when the tapped section has such a list; the Section screen gets **Take out this item** when the tapped
thing is inside an item. A taken-out item folds into a strip with **Take back**, like a removed section. Each added or
taken-out item is one change. Collection items (a post, a team member) stay a chat task (STATUS, Needs Grant 42).

**F3. Words inside a section's picture.** Example words an owner may want to change must be content fields in the block's
definition, so they can be tapped and asked about (docs/BLOCKS.md, src/site-blocks/README.md). `npm run
report:fixed-images` also lists words inside a section's picture (`svg` text, `role="img"`, `aria-hidden="true"`,
`figure`) that no field marks. No template block draws such a picture today.

## Tests

Worker: `worker/editor/edit-request.test.ts` (route, cap, defusing, give-back, off means 404), draft tests for D7
(accepted, refused, fixed brand, stale, operations produced). Build: `finish-build.test.mjs` for `brand.json` and
`site.json`. Browser (Chromium at 390 wide; WebKit where installed, `npm run test:sheet`): the proof list in the plan,
for the owner and the demo, axe on every screen, screenshots of every screen on a light and a dark page.
