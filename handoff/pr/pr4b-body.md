Needs your eyes: no change to AGENTS.md, CLAUDE.md, package.json or README. New owner words to approve: the section titles "Price list", "Special offer", "Before and after", "We're hiring" and their descriptions (in the four `definition.ts` files and `docs/BLOCKS.md`); the field names Headline, Paragraph, Small heading, Button, Last day, Items, Item, Name, Line under the name, Price, Line at the end, Word over the first photo, Word over the second photo, Pairs, Pair, Photo before, Photo after, Caption, Jobs, Job; the help lines "The last day the offer shows. Leave empty for an offer with no end." and "Cropped to a 4 by 3 shape, the same as the photo after."; on the page "Ends December 26" (`chrome.endsWord`) and, in Edit mode builds, "Ended December 26: Special offer" (`chrome.endedWord`). One new checked color pair: the accent on the tint at 3 to 1 (the focus ring on the offer's panel); a client palette must pass it when this is ported.

Owner note: Four new section designs: a price list, a special offer, before and after, and We're hiring.

## What changed

Edit mode build 12, PR 4b: four library sections owners ask for, each through the block gate (PROCESS rule 16).

- **Price list** (`price-list`): a heading and items with a name, an optional line and a price. Two designs. A price never wraps away from its row; a very long one wraps under the name.
- **Special offer** (`offer`): a small line, a headline, a line of text, an optional button and an optional last day. The last day shows ("Ends December 26"). After that day, in the business's time zone, the build leaves the section out, the way it leaves a hidden one out. Two designs.
- **Before and after** (`before-after`): pairs of two photos, each under its own word, with a line under the pair. No slider and no script. Two designs.
- **We're hiring** (`hiring`): a headline, a line, a list of jobs and a button. An owner turns it off and on with Hide and Show again. Two designs.
- One renderer rule, in `src/blocks/ends.ts` and `src/blocks/sequence.ts`: a section whose design names a last-day field is left out after that day.

## Why

Design spec `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md`, section 7.6: the jobs "change a price-list item", "a special offer with an end date", "a before-and-after pair" and "We're hiring on and off" had no section to do them in.

## Checks

- [x] `npm run check` passes
- [ ] Required checks green on GitHub: `check`, `a11y`, `lighthouse`, `dependency-review`
- The block gate: registry entry, example, `/blocks` and `/blocks/dark`, `check:design`, `check:content`, and a design critique from screenshots of every design at 1440 and 390 px in both palettes (I looked at all of them; one round of fixes).
- `report:marks` and `report:lists` come out clean for the four.
- One review pass (code, accessibility, security); findings fixed: example prices are zero amounts ("$00") so an untouched example cannot be published as a real price; each half of a pair is its own figure with its word as the caption; "Ends" and "Ended" are content, not code.
- A production build of a site that uses none of them: every page and script is the same as `main`'s; the one style sheet gains only these sections' rules (listed in a comment below).
- Local Lighthouse on `/blocks`: performance 0.97 to 0.99.

## Placeholders and decisions

- An ended offer stays up until the next publish on a site without the rebuild timer (PR 4 adds the timer). `docs/EDITING.md` says so.
- Edit mode cannot change the last day by tapping yet, and shows no bar for an ended offer yet (the stand-in takes no room). PR 5 adds dates to Edit mode.
- The price list's example prices are the only example text allowed to hold a price, and only as zero amounts (`scripts/check-content.test.mjs`).
- The four sections join the sample page with PR 5, with their tap budgets.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01AZUwK2CC5U2KD1gi648JTW
