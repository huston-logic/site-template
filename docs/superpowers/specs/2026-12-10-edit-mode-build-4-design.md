# Edit mode, build 4 (FR-26): sections and new pages, design

Date: 2026-12-11. Status: built in this run, off by default (it is part of Edit mode, `editor.editMode.enabled: false`).

## Goal

In Edit mode the owner adds, moves and removes sections on a page, and makes a new page, and sees the result on the page
before publishing. Tapping alone is enough; the ask box (build 2) can do the same when asked, and try-it mode (build 3)
does it in the browser only. The owner only ever picks from the sections designed for their own site (the library's and
`src/site-blocks/`), in the site's own colors, fonts and motion. Builds 1 to 3 hold unchanged
(docs/superpowers/specs/2026-12-10-edit-mode-build-1-design.md, ...-build-2-design.md, ...-build-3-design.md).

## The spike: drawing a new section before publish (about 20 minutes)

Two candidates: A, save each section's example as a ready-made piece of page at build time; B, send the section components
to the browser and draw from the draft's data. **A was chosen, because it holds and adds nothing for visitors.** What the
spike showed:

- A code page (`src/app/hl-sections/page.tsx`) renders every pickable section in every variant with `BlockView`, the
  wrapper real pages use, each inside a `<template data-hl-section data-hl-variant>`. `scripts/finish-build.mjs` cuts
  the 37 pieces out of its HTML (about 150 KB in all; one JSON file) and removes the page from `out/`.
- The site has one stylesheet for every page (Tailwind compiles every class the blocks use), so a piece put into any page
  draws exactly as the built section: inserted on `/` and compared with the same example on `/blocks`, steps, closing
  call to action, photo-text and FAQ matched at 390 and 1440 wide apart from sub-pixel offsets.
- Build 1's field markers are in the pieces, so the owner taps the new section's words and photos like any other.
- B would ship every block component (and React's renderer for them) to the owner's browser and duplicate the build's
  rendering; A reuses the build. B was not tried.

**What a draft shows differently from the published page** (said in the docs and in the bar's announcement):

- A new section has no entrance motion until it is published (the motion runs on a real build only).
- A new section's interactive parts (a video's play button, a form's Send) do not work until it is published.
- A new section's spacing next to the hero is worked out by the editor from the same rule (`rhythm.ts`); after publish the
  build draws it. They match for every library block; a site block with its own rule would differ.
- Every new section carries a dashed outline and the label "New section, not published"; a removed one is folded to a bar
  "Section removed, not published" with **Take back**. Moved sections are drawn in their new place, outlined "Moved".

## Decisions

**S1. The pieces (`src/edit-mode/sections.ts`, import-free).** A section is offered in the picker when its definition has
`placement.position` other than `"first"`, no `placement.onlyOn`, and no `notInPicker` reason. `notInPicker` is a new
optional definition field (a plain reason), set on the blocks that need a setting or a form made first: contact form,
form, catalog, quote builder, gift card and booking. A list block (posts, videos, episodes, testimonials, team) is offered
only while its collection has a live item, and draws those items, as the published page will. The business details block
draws the site's own details. A site's own block follows the same rules (src/site-blocks/README.md).

**S2. Where the pieces live.** `finish-build.mjs` writes `out/_sections/pieces.json` (`{ sections: [{ type, variant,
title, description, rhythm, joinsHero, position, maxPerPage, html }] }`) in every build that carries markers except a
production build without the owner's Edit mode, and `out/_try-it/sections.json` in a try-it build (only sections that show
no site data: no list blocks, no business details). In production with the editor on, `/_sections/*` is in
`run_worker_first` (scripts/config-rules.mjs) and the Worker answers it 404, so only `GET /owner/edit/sections` (behind
Access and the owner check) serves the file, read through `ASSETS`. The pieces hold the block examples (template words and
the example photos already in `public/`), live items and business details: nothing that is a draft in production, nothing
from an unpublished page.

**S3. The draft gains a layout.** Build 1's draft adds `layouts: { [page]: Entry[] }`, the page's blocks in draft order:
`{ from: <index in the page file>, removed?: true }` for a block that exists, `{ id, type, variant, content, removed?: true }`
for a new one (`id` is 6 lowercase letters or digits). A removed block keeps its place, so **Take back** restores it there.
`base: { [page]: string[] }` records the page's block types when the layout started; a page that moved on since says so
and asks to discard (as E6). A new block's words are edits like any other, at `/blocks/@<id>/content<field>`, and
`before` is the example's value.

**S4. New pages.** `pages: { [path]: { title, description, menu: boolean } }`; the new page's sections are its layout (new
blocks only). A new page starts with a hero whose headline is the page name. The path comes from the name (lowercase words
joined by hyphens, at most two segments, `PAGE_PATH_RE`, not a reserved first segment, not an existing page). The search
title (at most 60 characters) and description (50 to 160) are typed by the owner; the build refuses a repeat, as for any
page.

**S5. One build path.** The draft turns into operations in a fixed order: build 1's `set`s on existing blocks (original
indexes), then per page the layout's `remove_block`s (highest first), `insert_block`s (new content with its edits folded
in) and `move_block`s, then `add_page` for each new page with its blocks. Every save (add, move, remove, take back, a
tap on a new section, a new page) runs the editor's own `build` on the whole draft, so the content check, the placement
rules (first, last, per page), the design and motion rules, the search checks and the caps all hold. A refused save
stores nothing and returns the problems in plain words. A removed block's edits stay in the draft but are not published.

**S6. Sections a page must keep (`mustKeep`).** The first block (it holds the page's one main heading), the contact form on
the contact page, the catalog on the catalog page and the post list on `/blog`. Their **Remove** is disabled and says why.
**Move up** is disabled for the block under the first one; **Move down** for a block placed last (closing call to action).

**S7. Counting.** Each added, moved or removed section and each new page counts as one change (a new page with its
sections is one), as does each text or photo edit. The caps hold: 40 operations and 5 pages per publish (a new page counts), one change in flight, the daily cap.

**S8. Routes (under `/owner/edit`, build 1's checks, 404 while Edit mode is off).** `GET /owner/edit/sections` (the pieces);
`POST /owner/edit/layout` `{ page, action: "add" | "move" | "remove" | "restore", at?, type?, variant?, block?, direction? }`;
`POST /owner/edit/page` `{ name, title, description, menu }`. The state answer adds `layout` (the entries, for the page
asked) and `newPage` (when the path asked is a draft page). Review, publish, discard and undo are build 1's.

**S9. The browser.** In the editor script: a **+ Add a section here** button between sections and after the last one
(44 px, keyboard reachable, named "Add a section after <name>"); a picker (native `dialog`) listing each piece by its
plain name and description with a picture of it: the piece itself, scaled to fit, in a nested shadow root that loads the
site's own stylesheet, `inert` and `aria-hidden`. Each section gets a small bar with **Move up**, **Move down** and
**Remove** (disabled with a reason where S6 says). Moving keeps focus on the moved section's bar and announces "Moved
<name> up, now section 3 of 6" in the polite live region. **New page** in the bar opens a dialog (name, search title,
search description, a checkbox for the menu) and then shows the new page in place of the current one, with **Back**.
Inserted pieces get unique `id`s and their `data-motion` removed. Everything is built with `createElement`, the piece's
HTML only through `<template>` from the Worker's own file (never from owner text). Phone first; reduced motion respected.

**S10. The ask box.** Three more strict tools: `add_section { type, variant, after }` (type and variant are enums of the
pieces offered; `after` a section number or 0), `move_section { section, to }` and `remove_section { section }`. The
Worker maps them onto S8's actions through the same draft path; `cannot_do_here` still covers the rest with **Send to
Huston Logic**. The prompt lists the pieces by name and description only.

**S11. Try-it mode.** The try-it layer answers the layout and new-page actions in the tab's memory, from
`/_try-it/sections.json`, with the same placement and keep rules checked in the browser. Reset puts the page back.

**S12. Visitors.** With Edit mode off, a production build is byte-identical to `main` (the pieces page is removed; no file
is written). With Edit mode on, visitors' pages gain nothing: no marker or loader byte is new; the pieces file and the
larger `editor.js` are served only to the signed-in owner.

## Routes and answers (the contract between the Worker, the editor script and the try-it layer)

All under /owner/edit, build 1's checks (owner, rate limit, same-origin JSON POSTs, 16 KB), 404 while Edit mode is off.

## Keys
- A block on a page is named by its key: "<n>" (its index in the live page file) or "@<id>" for a new one (id: 6 chars [a-z0-9]).
- A new block's field pointer: "/blocks/@<id>/content<field>" (saved with build 1's POST /owner/edit/draft {page, pointer, value}).
- `before` of an edit on a new block is the value in the block's example content.

## GET /owner/edit/state?path=P[&docs=...]  (adds to build 1's answer)
- page.blocks: as now, plus new blocks of P's draft layout: { index: "@id", type, fields } (values from the new block's content).
  For a draft new page P, `page` is { path: P, blocks: [its new blocks] } (not null).
- layout: null when P has no live page file and is not a draft new page; otherwise
  { page: P, isNew: boolean, entries: Entry[] } in draft order, where
  Entry = { key: "<n>" | "@id", type, variant, title (the definition's title), isNew: boolean, removed: boolean, moved: boolean,
            keep: string | null   // why Remove is not allowed (mustKeep), null = allowed
            up: string | null     // why Move up is not allowed, null = allowed
            down: string | null }
- newPage: null, or { path, name, title, description, menu } when P is a draft new page.
- newPages: [{ path, name }] every draft new page (for the bar's "Your new pages").
- draft.count: the number of changes (text/photo edits on blocks that are not removed + each added, moved, removed section + each new page).

## GET /owner/edit/sections
- { sections: [{ type, variant, title, description, rhythm, joinsHero, position, maxPerPage, pickable, html }] } (from out/_sections/pieces.json).

## POST /owner/edit/layout  { page, action, ... }
- add:     { action: "add", after: key | null, type, variant }  (after null = at the top, which the build will refuse when the first block must stay first; the UI only offers "after <key>")
- move:    { action: "move", block: key, direction: "up" | "down" }   (skips over removed entries)
- remove:  { action: "remove", block: key }
- restore: { action: "restore", block: key }
Answer 200: { ok: true, count, layout, id?: "@id" (add), position?: n, total?: n (move: 1-based place among non-removed sections) }
Answer 400: { ok: false, message, problems? } in plain words; nothing stored.

## POST /owner/edit/page  { name, title, description, menu }
Answer 200: { ok: true, count, path }. The new page starts with a hero (first piece whose position is "first", default variant) whose title is `name`.
## POST /owner/edit/page/drop { path }  -> { ok: true, count }  (drops a draft new page and its edits)

Review, publish, discard, undo: build 1's routes; the review's change list comes from the editor's own build of all operations.

## Tests

`src/edit-mode/sections.test.ts` (the picker rule, mustKeep); `worker/editor/sections.test.ts` (layout to operations,
the caps, stale base, take back); `worker/editor/sections-acceptance.test.ts` through `handleOwner` with the fakes (add,
edit its headline, move, remove and take back, a new page with two sections, review shows it, publish, live, undo; a
repeated search title refused; fixed brand; a site block); fake-AI tests for the three tools; `try-it.test.ts` additions;
`tests/a11y/edit-mode-sections.spec.ts` and `try-it-sections.spec.ts` at 390 wide; `report:changes -- --all` with Edit
mode off: every screen identical to `main`.

## Known limits

- The pieces show the examples; a list block shows live items, so a new item appears there only after a rebuild.
- A new page cannot hold the contact form, a form, the catalog, booking or gift cards (S1); those stay chat or Huston Logic tasks.
- No free dragging, spacing or layout controls; a section's variant is chosen when it is added and changed only by removing and adding again.
