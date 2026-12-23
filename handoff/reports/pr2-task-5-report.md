# PR 2, Task 4b and Task 5

Branch `worktree-agent-a3a11bbb640c38638`, not pushed, no pull request opened. Commits: `7df4c28` (merge of main `46a2bcf`, no conflicts; main's
`origin` and `sec-fetch-site` handling in `routeOwner` kept), `94d0e8b` (cherry-pick of `3ad7bcf`, clean), `71b907e` (your notes, layers,
shared rules), `115e16c` (the sweep), `ca380ec` (docs), `1d6ddff` (the computer toolbar).

## Your notes on Tasks 3 and 4
1. A button's card: Done and Cancel, then "Where it goes: Contact" on its own row, in the card and the mouse toolbar. `placeName` in
   `owner-words.ts` says pages by name, "Calls 555 0142", "Emails ...", other sites without https:// and www. "Change where it goes" says the same ("Goes to: Contact").
   Very long addresses end in "..." by width; the full name is still read out. The demo's sample page now knows the names of the site's own pages.
2. The ring's label sits on the top edge at the right, else the bottom edge, else the left; it never covers marked words (tested at 390, 360 and 320).
   With no free place the ring stands without its label.
3. The Bold sentence is in "Known limits".

## Task 4b
- Markers and `layers/` as you listed them, with demo twins. `editScript(twins)` in `script.ts` splices everything; the owner's script keeps only the ask
  marker, which its route already took out. Each marker is on a line of its own; an empty layer leaves nothing.
- `scripts/shared-rules.mjs` uses `flatten` from `brand-judge.mjs` (now exported). It refuses by name a module that imports anything outside `src/`,
  a renamed import, a re-export or a dynamic import, and runs each result in a bare context before writing it.
- `HLWords` replaces the hand copies: why a spot is short, "This headline", plurals, "a question", section names and `placeName`.
- The "no backticks" test now skips the generated part: it is a JSON string, not part of the raw template.
- "The two scripts are what they were before" is proved as "the template with its markers taken out". The scripts do differ from the last commit, because `HLWords` was added.

## Task 5
- **Sweep** (`tests/a11y/taps/words-sweep.spec.ts`): every marked thing and section of the sample page, with Ask, More, Section and New. Fails on an unknown
  title or button, a block title or field label, or a button on two lines. A test of its own shows it catches each. It found nothing to fix.
  It does not judge the words inside the Switch page and Files screens (they hold the site's own names) and does not open Style or Business.
- **Jobs**: no ceiling changed since Task 3. The reasons for jobs 12, 16, 27 and 28 now say the sample page has no such section yet, since #127 added the designs.
- **Spec section 11**: a column "After PR 2" and new numbers for screens and choices. 13 of the 21 jobs that can be done meet their budget (it was 7).

## Test results on the final code
- `npm run check`: passed.
- Whole browser suite, twice. Before the last fix: 884 passed, 0 failed, 130 skipped. On the final code: 883 passed, 1 failed, 130 skipped.
  The failure was "a sandboxed frame cannot post the owner's form" (`owner-page.spec.ts:224`, phone project): the click in the frame sent nothing within
  5 seconds. It came with main's `46a2bcf`, and this branch changes nothing it tests. Run again alone it passed 30 of 30, and the whole file passed
  (70). I did not find the cause and changed nothing; it may fail at random on CI.
- Production build with Edit mode off against main `46a2bcf`: nothing differs.
- WebKit was not run. The first-time-owner sessions were left to you.

## Needs your eyes
- AGENTS.md: two sentences on layers and shared rules (this task), and the "Tap it, change it" sentences from Task 2.
- New owner-facing words: "Where it goes: Contact", "Calls 555 0142", "Emails hello@example.com", "Goes to: Contact".
- Open call for the owner: "Hero" and "Highlights" are our words, shown only in the "Add a section" list.

## Concerns
- The title "Send this to Huston Logic" takes two lines on a phone and touches the sheet's handle. The sweep checks buttons, not titles.
- At 1280 a tap on the hours can leave their first lines under the site's sticky header while the panel is open.
- `shared.generated.ts` comes from Node's type stripper. A different Node major could write it slightly differently and fail `check:config`; CI and this machine are both on 22.

## Screenshots (looked at)
`/tmp/claude-0/s/141306131677/scratchpad/pr2/shots/`: `t5-01` to `t5-22`, at 390 by 844 and (`-1280`) 1280 by 800.
Looking at them found one fault, now fixed with a test: on a computer the shorter version's text ran out of its button.
