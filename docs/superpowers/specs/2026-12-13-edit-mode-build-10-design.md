# Edit mode, build 10: tap what I meant, format, lists and hiding, everywhere, events, show what changed, the computer, the films, ready for any client site

Date: 2026-12-13. Status: built in this run, off by default (part of Edit mode, `editor.editMode.enabled: false`; Events
is a collection no page uses). Builds 1 to 9 still hold except where this file says otherwise. The empower-and-warn rule
(build 7) holds: limits only where something costs AI money, protects visitors or protects security. Grant's brief of 13
December (stage 1, items 1.1 to 1.8, and the add-on items A to D) is the source.

Standing rules for every PR: with Edit mode off and no page using Events, every page is pixel-identical to `main` and a
production build carries nothing new; the sheet never grows past about half the screen on a phone and never goes more than
two levels deep; keyboard and screen reader users can do everything; targets are at least 44 px; reduced motion is
respected; no new dependency; mocks and the fake AI only; `tryIt.ai.enabled` stays false. The top typing card keeps its
position and keyboard behavior (only its Bold button changes, T6).

## Pull requests

The session pushes one branch, so the brief's items are grouped into seven PRs that merge one after another:
PR A (1.1, 1.2), PR B (1.3), PR C (1.4, 1.5, add-on B), PR D (1.6, add-on A), PR E (add-on C), PR F (1.7, add-on D),
PR G (1.8). Grouping keeps each CI wait to one per area; each PR still covers its items in full.

## PR A: tap what I meant (1.1) and Format (1.2)

**T1. The cause.** The editor already lets a field beat the link around it (`ctxFor` checks `[data-hl-f]` first). A tap
goes wrong when a mark sits on an element holding more than its own field: a card whose whole surface is the button's
`<a>` with the label mark on it, or a heading with no mark inside a marked link. Then `closest("[data-hl-f]")` finds the
outer mark and the editor says Button. Rule (docs/BLOCKS.md "Edit mode marks", `src/site-blocks/README.md`): a mark goes
on the element that holds exactly that field's words or picture and nothing else; never on a card, a link around a card,
or any element holding other text. A link around a card carries no mark: its address is the card's link field.

**T2. The most specific thing wins.** `ctxFor` builds the list of changeable things under the finger, innermost first: each
marked field the tap is inside (only the innermost is chosen), the doc it belongs to, the same-site link around it (when
that link's address is a field, it is "This card's link"), then the section. The chosen thing is the innermost marked
element whose own words contain the tap point (`caretPositionFromPoint` / `caretRangeFromPoint`, falling back to the
target). A mark whose element holds other marks or other words is never chosen for a tap on those other words: those words
are Text if marked, else fixed words.

**T3. "Something else here?"** When more than one changeable thing is under the tap, the first screen ends with one row,
**Something else here?**, listing each in plain words with its current words cut to 40 characters: Heading "Accelerated
Websites", Text, Button "Start a website", This card's link, This section. Tapping one selects it (the sheet re-opens on
it, one level, not deeper). Keyboard: the row is a list of buttons.

**T4. Button.** The Button screen offers: the words; where it goes (build 6's link screen); and its style, only among the
button styles this site has. The template has two: **Button** (the filled `Button`) and **Text link** (`TextLink`). An
action's content takes an optional `style: "button" | "link"`; absent means the block's own choice, so no page changes.
Each block that renders an action reads it through one helper (`actionLook(action, fallback)`). The style is saved with
the existing `set` operation at `<action>/style` and shows at once in the page (the editor swaps the element's classes
from the two built examples it reads from the page or the showcase, never new CSS). A site adds a style by adding it to
`ACTION_STYLES` in `src/blocks/schema.ts` and the helper.

**T5. Marks report.** `npm run report:marks` (after a build) lists every mark that wraps another mark or words that are not
its own field, and every text field of a block definition that no element in the `/blocks` showcase marks. It is a report
(exit 0). The template's own blocks must come out clean; a test runs it on the template's build output in CI's `check`
through `test:scripts` on fixtures.

**T6. Format, without symbols.** The typing card's Bold button becomes **Format**, which opens a small row in the card:
Bold, Italic, Link, each offered only where the content check allows it for that field. Block text allows only bold
(`Text`: `**bold**` and `[[placeholder]]`), so today the row shows **Bold** only; a field that allows none (a menu label,
a search title, a button label: any field rendered without `Text`, listed by `FORMAT_ALLOWED` in `src/edit-mode/fields.ts`)
shows no Format button. The card shows the words as they will look: a `contenteditable` area (plain text and `<b>` only,
built with DOM calls, read back to `**...**` by one serializer, never `innerHTML` from data) replaces the textarea, at the
same place with the same keyboard handling (Enter saves, Escape closes, `visualViewport.offsetTop`). Pasted content becomes
plain text. The desktop toolbar's Bold works the same way. No colors, sizes or fonts per word.

## PR B: lists, and hiding (1.3)

**L1. Rule** (docs/BLOCKS.md, `src/site-blocks/README.md`): any repeated items in a block (steps, cards, bullets, questions,
logos) are one list field of objects, which the owner can add to, take from, reorder and hide, with no AI. Never numbered
fields (`step1`, `step2`) and never a list of plain strings for something shown as items.

**L2. Reorder.** List items get **Move up** and **Move down** (build 6's list screen). A move is a draft list action
`move-item`; it becomes the editor's existing `remove_item` and `insert_item` (same content) at publish, after the sets.

**L3. Hide.** Any section and any list item can be hidden and shown again. A section's instance and a list item take an
optional `hidden: true` (allowed by the content check on every block and every object in a list). Hiding is the existing
`set` operation (`/blocks/<n>/hidden`, `/blocks/<n>/content<list>/<i>/hidden`) with value `true`; **Show again** sets null
(removes the key). The renderer skips hidden sections and filters hidden items before a block gets its content; in a build
that carries Edit mode marks it adds `data-hl-hid` (the list pointer and the hidden indices) to the block so the editor maps
shown indices back to the page file. Visitors never get a hidden thing. In Edit mode a hidden thing is a thin bar, "Hidden:
<what>" with **Show again**. Same checks as Remove (owner checks, the draft cap, history step, change list row).

**L4. Report.** `npm run report:lists` lists every block definition with repeated items that are not such a list: numbered
field names, lists of non-objects, and (after a build) repeated sibling elements in the showcase whose marks have no list
index. Every template block it finds is fixed in this PR (a list of strings becomes a list of `{ text }` objects with a
content migration in the same PR for every page file that uses it, so pages render the same).

## PR C: just this one, or everywhere (1.4); credits when a plan fails (1.5); anything else (add-on B)

**E1. Without AI.** When the owner saves words, a button label or a button style, and the same old value appears elsewhere
on the site (any live page's fields, the business details), the save first asks **Just this one** or **Everywhere it appears
(N places)**. Everywhere lands as one group: one history step ("everywhere: <old> to <new>"), every place a row in the change
list, and the every-page warning. Matching is exact on the stored value (after trimming). Places are read by a new route
`POST /owner/edit/same` (owner checks; reads the published pages and the draft) and saved by the existing draft save with a
list of targets. The demo reads `out/_try-it/pages/*.json`.

**E2. With AI.** A medium ask's say-back states its reach, "this page" or "the whole site", with a switch before **Build**.
The first call returns `reach`; the plan call's outline is that page or the whole site.

**C1. Credits.** Grant's decision: a plan the AI answered but could not use keeps its credits (no valid plan, no steps,
nothing landed). Credits come back only when the AI service itself failed (a network fault, a non-2xx answer, a timeout) or
our own side failed (the outline could not be read). The say-back's one retry stays only after a service failure. The new
worst-case dollars per site per month go in docs/EDITING.md and STATUS.md.

**B1. Anything else.** **Send this to Huston Logic** (the sheet's and the ask's write-up) opens one more step before it
sends: one optional box, "Anything else you want Grant to know? (optional)", 500 characters, with **Send** and **Skip**. The
words go into the request as "Owner's note:", plain text, as data. The demo still sends nothing and says so.

## PR D: Events (1.6) and show me what changed (add-on A)

**V1. Events collection.** Kind `events`: `name` (90), `start` (a date and a time, `YYYY-MM-DDTHH:MM`, the site's time zone),
`end` (optional), `place` (120), `description` (300), `link` (optional, the content check's link rules). Block `event-list`:
heading, intro, upcoming events in date order, past ones dropped at build time, "No events yet" when there are none. Off by
default: no page uses it, and the example item is archived. Owners add and take out events by tapping (New > Event; build
9's add-doc and remove-doc). Known limit: a past event leaves the list at the next publish (the site is static).

**V2. Fourth demo sample ask:** "Make me an events page tied to my calendar." Say-back in two parts ("I can build the events
page now. Connecting your calendar needs a one-time setup with Huston Logic."), "The page uses 5 of your credits. Build
it?"; Build lands a new Events page with three sample events as an unpublished draft, one Undo step; then three choices:
**Add my events myself** (opens New > Event), **Ask Huston Logic to connect my calendar** (the write-up; the demo sends
nothing and says so), **Drop it**.

**V3. Real sites.** The first call's `size_up` takes an optional `huston_part`; a medium ask with one is said back in two
parts and, after Build, offers the same three choices (the first only when the plan added an events list). The plan's steps
gain `add_doc` (events, posts, team, videos, episodes; never testimonials) through build 9's add-doc. No calendar connection
is built.

**A1. Show what changed.** For every ask (sample or real, small or medium): before anything changes, the page scrolls to the
first thing it will change and outlines it; then the change shows in about one second (the old words fade to the new); then
a note says what changed, with **Undo**. With several changes the note has **Next change** ("2 of 5"), stepping through each
the same way, across pages (the tour is kept in session storage and resumes on the next page). A sample that needs a page or
section goes there first. Reduced motion: scroll, outline and note, no animation. Tap edits are unchanged.

## PR E: the editor on a computer (add-on C)

At 1024 px wide and more with a fine pointer, the sheet is a side panel on the right (fixed, 24rem wide, full height, the
page keeps its width minus the panel), with the same screens. The typing card stays above the words. Hover outlines what a
click would select (only `(hover: hover) and (pointer: fine)`). Everything works by keyboard alone. Browser tests at 1280 for
tap to edit text, a button, Switch page, Style and Looks, Undo and Redo, an ask, Send to Huston Logic. Phones unchanged.

## PR F: films people can follow (1.7, add-on D)

`npm run showcase:record` makes two films from the same four chapters (headline by tapping; the medium sample ask; a Look
and Undo by name; the events ask to its three choices): one at 390 by 844 in a phone frame, one at 1280 by 800 in a browser
frame. Pace: about 1.5 s before each tap, 2 s on each result, readable typing; 40 to 60 s each. A ring where the finger (or
the click) lands and an outline just before, both drawn by the recorder's own init script, never by the editor or the site.
Captions: one short line per step, written as WebVTT (`captions.vtt`) and `captions.json`, shown large under the frame and
read by screen readers. Output per film: H.264 mp4 (baseline-compatible, `+faststart`, plays in iPhone Safari), webm,
poster, a still per step; each film with its poster under 4 MB; no sound; loaded only when Play is pressed (the site's job).

## PR G: ready for any client site (1.8)

**R1. Dark palettes.** Every block takes its colors from token pairs that `src/brand/contrast-pairs.ts` checks (no pair that
the check does not cover). The `/blocks` showcase gets `/blocks/dark`: every block drawn under a dark fixture palette (CSS
variables set on a wrapper), audited by the existing a11y run (no workflow change).

**R2. Fixed menus and brands.** `site.config.ts` gains `fixedMenu` (default false; a site whose menu is in code). With it the
editor refuses `/menu/label` and menu operations with one plain message, and the editor tests and browser specs for menus
and brands pick their expectation from the site's settings (`fixedMenu`, `fixedBrand`): they test the refusal there. No test
is skipped. Specs that assume the template's example words read them from the site's own page files.

**R3. Unmarked blocks.** `npm run report:marks` (T5) also lists a site's own blocks (`src/site-blocks/`) with text fields that
carry no Edit mode mark, so a port knows what to mark.
