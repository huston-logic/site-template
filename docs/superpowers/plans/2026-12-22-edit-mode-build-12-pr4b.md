# Edit mode build 12, PR 4b: four new sections

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]` boxes.

**Goal:** Four library sections owners ask for and the library lacks: a price list, a special offer with a last day, a
before-and-after pair, and "We're hiring". Each passes the block gate (docs/PROCESS.md rule 16).

**Architecture:** Each is a block in `src/blocks/library/<type>/` (`definition.ts`, a Server Component), registered in
`src/blocks/definitions.ts` and `src/blocks/components.tsx`, shown on `/blocks` from its example. One new renderer
rule: a block whose definition names a last-day field is left out of the page after that day. No client script.

**Spec:** `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md`, sections 7.6, 7.5 and 9, and the code map.

## Global constraints

- Tokens only (`npm run check:design`): no hex, no raw sizes, no Tailwind default durations. Colors only from pairs in
  `src/brand/contrast-pairs.ts`, so `/blocks/dark` passes. The site's entrance motion only; no signature animation.
- Repeated items are one list of objects (docs/BLOCKS.md). Every text an owner may want to change is a content field,
  marked with `field(pointer)` on the element that holds exactly those words; nothing is fixed in the component.
- One `<h2>` per section through `headingId`; real `alt` on every photo; 44 px targets; no carousel, slider or script.
- A site that uses none of these sections ships the same pages and scripts as before; the one style sheet may grow only
  by these sections' own rules (list the new classes in the PR).
- `/blocks` sits near Lighthouse's 0.9 performance bar: photos below the first screen load lazily, as other blocks do.
- Field labels are plain owner words (Headline, Paragraph, Name, Price, Photo, Button, Last day), never internal names.
- `npm run blocks:catalog` regenerates `docs/BLOCKS.md`, `docs/blocks.json` and the list in `docs/EDITING-LANES.md`.

## Review focus

- A price with a long name on a phone: the name wraps, the price stays whole on its line and is never cut.
- An offer on its last day shows; the day after, in the site's time zone, it is left out; with no last day it always shows.
- An offer with no button and no small line; hiring with one job and with ten; a pair with no caption.
- A before-and-after pair where the two photos have different shapes: both are cropped to the same shape.
- The dark fixture palette: every text and background pair of the four sections is a checked pair.

---

### Task 1: Price list (`price-list`)

**Files:** Create `src/blocks/library/price-list/definition.ts`, `PriceListBlock.tsx`. Modify
`src/blocks/definitions.ts`, `src/blocks/components.tsx`.

**Definition:** title "Price list"; description "A heading and a list of things with a price each, such as services, a
menu or a price list. Each has a name, an optional line and a price."; fields `heading` (text, "Headline", max 90),
`intro` (text, "Paragraph", max 240, optional), `items` (list "Items", min 1, max 30, of object "Item": `name` text
"Name" max 60, `detail` text "Line under the name" max 140 optional, `price` text "Price" max 24), `note` (text "Line
at the end" max 160, optional); variants `list` (one column of rows: the name and line on the left, the price on the
right, soft dividers) and `two-column` (the rows in two columns on wide screens, one on phones); placement any,
`maxPerPage: 4`, rhythm section; motion default. Example: heading "A short heading for the price list", four items with
prices such as "$12", "$18.50", "from $45", a note.

- [ ] Add a failing registry test (`src/blocks/price-list.test.ts`): the example passes `validateBlock`; an item with no
  price is refused; 31 items are refused.
- [ ] Write the definition and the component. Rows are a `<ul>`; each price is `<span>` marked `/items/<i>/price` with
  one line (it never wraps); the name is the row's own heading text (not a heading element unless the design needs one).
- [ ] `npm run check:content`, `npm run check:design`, the test. Commit.

### Task 2: Special offer (`offer`) and the last-day rule

**Files:** Create `src/blocks/library/offer/definition.ts`, `OfferBlock.tsx`, `src/blocks/ends.ts`,
`src/blocks/ends.test.ts`. Modify `src/blocks/schema.ts` (a definition may carry `endsOn?: string`, the name of its
date field), `src/blocks/BlockRenderer.tsx`, `src/blocks/definitions.ts`, `src/blocks/components.tsx`,
`src/edit-mode/markers.ts` (the stand-in mark may carry a reason).

**Interfaces (produces):** `blockEnded(def: AnyBlockDefinition, content: unknown, today: string): boolean` and
`endLine(date: string, today: string): string` ("Ends December 26"; the year is added only when it is not this year) in `src/blocks/ends.ts` (import-free). The renderer treats an ended
block as a hidden one: not built; in a build that carries Edit mode marks it leaves the existing stand-in
(`goneMark`) with the name "Ended December 26: Special offer". `today` is `todayIn(siteConfig.business.timeZone, new
Date())` from `src/settings/notice.ts`, read once per render.

**Definition:** title "Special offer"; description "An offer with a last day: a small line, a headline, a line of text
and an optional button. After its last day the section is left out of the page."; `endsOn: "endsOn"`; fields `eyebrow`
(text "Small heading" max 40 optional), `heading` (text "Headline" max 80), `body` (text "Paragraph" max 240
optional), `action` (action "Button", labelMax 32, optional), `endsOn` (date "Last day", optional; help "The last day
the offer shows. Leave empty for an offer with no end."); variants `panel` (a tinted panel across the column) and
`plain` (no panel); placement any, `maxPerPage: 2`, rhythm section. The last day shows as a small line under the text
("Ends December 26"), marked `/endsOn`. Example: no `endsOn` in the example (so `/blocks` never loses it), heading "A
headline for a limited offer".

- [ ] Failing tests first (`ends.test.ts`): on the last day `blockEnded` is false, the day after true; no date false; a
  definition without `endsOn` false; `endLine("2026-12-26", "2026-12-01")` is "Ends December 26". A renderer test or build check: a
  page file with an offer that ended yesterday builds without it.
- [ ] Write `ends.ts`, the renderer rule, the definition and the component (uses `ActionLink`). Commit.

### Task 3: Before and after (`before-after`)

**Files:** Create `src/blocks/library/before-after/definition.ts`, `BeforeAfterBlock.tsx`. Modify the two registries.

**Definition:** title "Before and after"; description "Pairs of photos that show a change: one before, one after, with a
short line under each pair. The photos sit side by side; nothing slides."; fields `heading` (text "Headline" max 90),
`intro` (text "Paragraph" max 240 optional), `beforeWord` (text "Word over the first photo" max 20), `afterWord` (text
"Word over the second photo" max 20), `pairs` (list "Pairs", min 1, max 6, of object "Pair": `before` image 4:3 "Photo
before", `after` image 4:3 "Photo after", `caption` text "Caption" max 140 optional); variants `side-by-side` (the two
photos beside each other on every screen) and `stacked` (beside each other on wide screens, one above the other on
phones); placement any, `maxPerPage: 2`. Example: two pairs from `public/images/examples/`, words "Before" and "After".

- [ ] Failing registry test: the example passes; a pair with one photo is refused. Then the definition and component
  (`Photo` from `src/components/hl/Photo.tsx` for each; each word is a small label marked as its field; a pair is a
  `<figure>` with its caption as `<figcaption>`). Commit.

### Task 4: We're hiring (`hiring`)

**Files:** Create `src/blocks/library/hiring/definition.ts`, `HiringBlock.tsx`. Modify the two registries.

**Definition:** title "We're hiring"; description "Open jobs: a headline, a line of text, a list of jobs with a title
and a line each, and one button. Hide the section when nothing is open."; fields `heading` (text "Headline" max 80),
`intro` (text "Paragraph" max 300 optional), `jobs` (list "Jobs", min 1, max 10, of object "Job": `title` text "Name"
max 80, `detail` text "Line under the name" max 200 optional), `action` (action "Button", labelMax 32, optional);
variants `list` and `cards`; placement any, `maxPerPage: 1`. Example: two jobs, a button to `/contact`.

- [ ] Failing registry test, then the definition and component. Commit.

### Task 5: The gate, the docs and the pull request

- [ ] `npm run blocks:catalog`; `npm run check`; `npm run report:marks` and `npm run report:lists` after the build: the
  four sections come out clean (no unmarked text field, no numbered fields).
- [ ] Screenshots of each new section in each variant on `/blocks` and `/blocks/dark` at 1440 and 390; a design critique
  from them (the `human-touch-design` skill in audit mode, against `docs/STYLE-GUIDE.md`); fix what it finds.
- [ ] The a11y suite locally (`PW_CHROME`, own `PW_PORT`): `/blocks` and `/blocks/dark` scan clean; the edit-mode spec
  that checks each block's marks against its fields passes for the four.
- [ ] Docs: `docs/EDITING.md` (what a last day does, and that an ended offer stays up until the next publish on a site
  without the rebuild timer), `docs/EDITING-LANES.md` (generated list), AGENTS.md only if a rule changes.
- [ ] Prove a production build of a site that uses none of them: pages and scripts identical to `main`; list the style
  sheet's new rules. Review (review-code, review-a11y, review-security), fix, push, open the PR ("Needs your eyes": the
  new owner words in the four definitions; `Owner note:` "Four new section designs: a price list, a special offer, before
  and after, and We're hiring."), queue auto-merge, watch the required checks.
- [ ] After PR 1 is in `main`: add the four sections to the sample page (`src/content/sample-site.ts`) in a follow-up
  commit of the PR that next touches it (PR 5).
