# Plan: build 13, pull request 2: buttons, links and titles

Design: `docs/superpowers/specs/2026-12-27-edit-mode-build-13-design.md`, sections 5.2 ("Where a button goes",
"Putting back"), 5.4, 5.5 and 11 (it wins over this file). Reading reports: `recon/blocks-buttons.md` (every library
section, the button and link rules, the picker as it is, how a row could be drawn) and `recon/ops-map.md` section 1.
Two builders side by side on one contract; the main session merges, runs the block gate's critique and opens the
pull request.

Rules for both: a failing test first; `npm run check:fast` before every commit; no new dependency; no owner-only
path; every page pixel-identical while no section has a row (`npm run report:changes -- --all` against a build of
`main`); a production build's pages and scripts unchanged, its style sheet grown only by the row's own rules (listed
in the report); never a style class name in a doc, a comment or a test; every new owner word listed in the report.

## The contract (fixed; change it only through the main session)

- A section's definition says `buttons: "row"` or `buttons: { none: "<reason, 20 characters or more>" }`.
  `validateRegistry` fails a library section with neither; a site's own section without it is only reported
  (`npm run report:buttons`).
- `"row"` adds the field `buttons` to the section's content: a list of objects, at least 0, at most 2 (at most 1
  where the section has its own `action` field), each `{ "action": { "label", "href", "style"? } }` with the same
  rules as any button (`labelMax` 40, the vague-words check, the link check). Absent and `[]` both mean no row and
  draw nothing.
- Marks: each button is `field("/buttons/<i>/action/label")` through `ActionLink`, as existing buttons are.
- The first button's default look is the site's filled button, the second its text link (`actionLook` fallback by
  position); `style` overrides.
- Draft: an absent `buttons` list is an empty list to the list engine. `add-item` on it takes `content`
  `{ action: { label, href, style? } }` and refuses without it (a button is never a copy of another). Remove, move
  and hide work as for any list item.
- A spot on a page: the draft takes `/blocks/<n>/anchor` (a slug of the section's heading, unique on the page,
  letters, digits and hyphens, at most 40) only together with a link that points at it; an existing anchor is never
  renamed. It becomes a `set` on the page file.
- Menu: the draft takes `/menu` (`{ label, order }` to put a page in, `null` to take it out) and `/menu/order` (a
  move earlier or later swaps with its neighbour) beside today's `/menu/label`; all three refuse with the one
  fixed-menu line where the menu is fixed.

## Builder B2a: the sections (the site's side)

Owns: `src/blocks/schema.ts`, `validate.ts`, `definitions.ts`, every `src/blocks/library/*/definition.ts` and
component, `src/blocks/action-look.ts`, a new `src/components/hl/ButtonRow.tsx`, `src/app/(site)/blocks/**` (the
showcase), `scripts/blocks-catalog.mjs`, `scripts/check-content.mjs` (only what the new field needs), a new
`scripts/buttons-report.mjs` with its test, `docs/BLOCKS.md` and `docs/blocks.json` (generated), `docs/PROCESS.md`
rule 16 (one sentence: a changed section passes the same gate), `src/site-blocks/README.md`, their tests.

1. Schema and validation for the declaration and the field (shared helper, not 20 copies); `ContentOf` typing; the
   registry check; `describeField` and the catalog. Tests first.
2. `ButtonRow`: a Server Component, tokens only, the site's own `ActionLink`, nothing for an empty list, 44 px
   targets, wraps on a phone. One place decides its spacing.
3. Each library section, by `recon/blocks-buttons.md` section 5: the row where that design wants it, under the
   section's words (inside a two-column section's text column, not under the whole section). Sections with their own
   button take at most one more and never show more than two. The no-row sections state their reason.
4. Showcase: the row on two sections' examples (so the marks test and the dark palette cover it), and one strip,
   "Every section with a button row", that draws each such section once with two buttons from showcase-only content,
   so a new section added by an owner never starts with placeholder buttons.
5. `report:buttons`: after a build, which of a site's own sections declare neither. Exit 0.
6. Screenshots of the strip and the two examples at 1440 and 390, light and dark, into the folder the prompt names,
   for the main session's critique. Fix what you can see is wrong first.

## Builder B2b: the editor (the Worker and the three browser scripts)

Owns: `worker/editor/edit-mode/drafts.ts`, `lists.ts`, `layout.ts`, `own-rules.ts`, `routes.ts`, `script.ts`,
`layers/*.ts`, `try-it/script.ts`, `try-it/layers/*.ts`, `src/edit-mode/fields.ts`, `new-item.ts`, `doc-fields.ts`,
`owner-words.ts`, `jobs.ts`, `capabilities.ts`, the list blocks' marks for 5.5 (`latest-posts`, `post-index` and
the other collection lists: marks only), `tests/a11y/**` for these flows, their Worker tests,
`worker/editor/call-budget-routes.ts`.

1. The list engine treats an absent `buttons` list as empty and takes `add-item` with a button's content; the state
   answer says which sections have room. Tests first, with the strict KV fake.
2. **Add a button** in a section's three dots and in More (only where there is room): it opens the Button screen on
   a new button: its words, then **Where it goes**, then Save as one change. The lists layer draws no on-page Add for
   this list. An existing button's screen gains **Remove this button**, and with two buttons **Move it first** or
   **Move it second**.
3. **Where it goes**, one plain row per kind, in this order: a page of this site; a spot on a page (pick the page,
   then one of its sections by its heading); the demo (only where try-it is on); call a number (the site's own
   number offered first); send an email (the site's own first); one of your files (PDFs in the owner's files and on
   the site); another website (the https box, as today); your booking link (only where the site has one).
   `locateHref`, `linkRefusal` and `placeName` learn each kind; every refusal is in the owner's words. The same
   screen will serve links inside words (pull request 3): keep it callable with any "save this address" function.
4. A post's title where posts are listed (5.5): the list blocks mark the title as the document's field; the typing
   card shows the one line under the box. The same for a team member's name, an event's name, a video's and an
   episode's title where a list shows them and they are not marked yet.
5. Menu: the Menu screen gains, per page, **In the menu** (a switch), and **Move earlier** and **Move later**; the
   draft rules of the contract; one line where the menu is fixed.
6. **Taken out** on a collection's Add screen: items taken out in an earlier publish, each with **Put back**
   (`restore-doc` reaches archived items; it becomes `set_item_status` live). The state answer lists them by name
   (never a review's words).
7. The demo's twins for 2 to 6, on the sample page. Tap budgets: add "Add a button" and "Where a button goes"
   (job 18) with honest ceilings; the tap report still passes.
8. Browser specs, few: add a button and send it to a spot (phone and 1280, keyboard only at 1280); remove it; a
   post's title from the blog list; a menu move; put back; axe on each new screen. A tap edit makes no ask request.
9. A call-budget scenario for each new action.

## The main session, after both report

Merge (B2a first); `npm run check`; the block gate's design critique from the screenshots; the whole browser suite
with a trace and under load; a production build compared with `main`'s; add the new entries and recipes to
`src/edit-mode/abilities.ts` once pull request 1 has merged; the three reviews; the pull request with every new
owner word.
