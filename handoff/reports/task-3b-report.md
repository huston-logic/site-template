# PR 1, Task 3 part B: tap scripts for the 33 owner jobs, today's numbers

Status: DONE_WITH_CONCERNS
Worktree: /home/user/site-template/.claude/worktrees/agent-ab760a2eb7ed624d1
Branch: worktree-agent-ab760a2eb7ed624d1 (from 1b7664b, not pushed)

## Commits
- a04ff27 test(edit-mode): a tap script for each owner job against today's editor, with its ceiling
- 6cc1bc3 docs: today's taps, screens and choices for the 33 owner jobs

## Table (`npm run report:taps`, /blocks/sample?try-it, 390 x 844, touch)

| Job | Tier | Budget | Taps | Screens | Most choices | Result |
|---|---|---|---|---|---|---|
| 1 closed-day | 1 | 2 | - | - | - | cannot |
| 2 regular-hours | 1 | 2 | 3 | 2 | 47 | over |
| 3 announcement | 1 | 2 | - | - | - | cannot |
| 4 fix-words | 1 | 2 | 4 | 3 | 13 | over |
| 5 swap-photo | 1 | 2 | 4 | 3 | 13 | over |
| 6 change-price | 1 | 2 | - | - | - | cannot |
| 7 contact-details | 1 | 2 | 3 | 2 | 12 | over |
| 8 gallery-photos | 2 | 3 | 11 | 8 | 13 | over |
| 9 add-review | 2 | 3 | - | - | - | cannot |
| 10 services | 2 | 3 | 11 | 8 | 13 | over |
| 11 team-member | 2 | 3 | 5 | 3 | 13 | over |
| 12 special-offer | 2 | 3 | - | - | - | cannot |
| 13 question-answer | 2 | 3 | 11 | 8 | 13 | over |
| 14 write-post | 2 | 3 | 6 | 3 | 13 | over |
| 15 add-event | 2 | 3 | 6 | 3 | 13 | over |
| 16 price-list-item | 2 | 3 | - | - | - | cannot |
| 17 button-words | 2 | 3 | 4 | 2 | 13 | over |
| 18 book-now | 2 | 3 | 4 | 2 | 13 | over |
| 19 social-links | 3 | 4 | 4 | 2 | 47 | within |
| 20 add-video | 3 | 4 | 5 | 3 | 13 | over |
| 21 replace-pdf | 3 | 4 | - | - | - | cannot |
| 22 hide-and-show | 3 | 4 | 4 | 2 | 13 | within |
| 23 areas-served | 3 | 4 | 4 | 2 | 47 | within |
| 24 menu-links | 3 | 4 | 4 | 3 | 13 | within |
| 25 new-page | 3 | 4 | 6 | 3 | 13 | over |
| 26 about-story | 3 | 4 | 4 | 3 | 13 | within |
| 27 hiring | 3 | 4 | - | - | - | cannot |
| 28 before-and-after | 3 | 4 | - | - | - | cannot |
| 29 booking-days | 3 | 4 | - | - | - | cannot |
| 30 catalog-piece | 3 | 4 | - | - | - | cannot |
| 31 gift-card-amounts | 3 | 4 | - | - | - | cannot |
| 32 logo-colors | 3 | 4 | 3 | 2 | 33 | within |
| 33 search-text | 3 | 4 | 4 | 3 | 13 | within |

21 of 33 can be done, 12 cannot, 7 meet budget, none of them tier 1. `sentence` is false for all seven tier 1 jobs (ask box disabled in the demo).

## Paths measured ("words" = Text, Change the words, type, Done)
2. Tap the hours, Business, set Monday's opening time (free), Save facts.
4. Tap the hero headline, then words.
5. Tap the first photo, Image, Take or choose a photo, Save.
7. Phone only. Tap the phone, Text (opens the words at once for a business detail), Done.
8. One photo. Gallery heading, New, Item in this list; new photo, Image, choose, Save; its caption, words. (7 without the caption.)
10. Add part. Heading, New, Item in this list; title words; body words.
11. Add part. Team heading, New, Add a team member, type name (focused), Role box, Add this team member.
13. Heading, New, Item in this list; question words; answer words.
14. Heading, New, Add a post, title (focused), Summary box, First paragraph box, Add this post.
15. Heading, New, Add an event, name (focused), start (free), Place box, Description box, Add this event.
17. Words part. Tap the button, Button, Change the words, Done.
18. Tap the button, Button, Change where it goes, a page. The sample has one page ("Sample"), so this is the mechanism, not a real booking destination. A typed web address costs 5.
19. Headline, Business, Instagram box, Save facts.
20. Video heading, New, Add a video, title (focused), Video address box, Add this video.
22. Section heading, Section, Hide this section, Show again. Both halves together.
23. Headline, Business, Service area box, Save facts. The area shows on no page.
24. Rename part. Headline, Switch page, "Name in the menu" row (focuses the box), Save.
25. Headline, New, Page, name (focused), title box, description box, Make the page.
26. First paragraph beside the photo, then words.
32. Headline, Style, the first "Try the look".
33. Title part (description too would be 5). Headline, Switch page, "Title for search" row, Save.

## Cannot be done (how verified)
1. No date-specific hours; announcement not editable. I ruled the hours note out: it never comes down and the hours still say open.
3. Tapped the announcement in the browser: "This is part of every page. Huston Logic can change it for you." No end date anywhere.
6. No price on the sample page, no price field.
9. New on the testimonials section shows "Add a testimonial" disabled.
12. No offer section in the "Add a section" picker or block library; nothing has a last day.
16. No menu or price-list section.
21. No PDF on the sample; "Change where it goes" offers only pages or a web address, so an uploaded file cannot be linked from it.
27, 28. No such section in the picker or library.
29, 31. Booking and gift cards off on the sample; no screen seen for them.
30. No catalog on the sample.

## Stability
Three consecutive runs of the tap spec: 36 passed each time; the 33 result lines (taps, screens, choices, done, why, sentence) were identical. 1.2 to 1.4 minutes per run.
`npm run check:fast` passed (1056 worker/lib tests in the last shown group, content and design checks).

## Files changed
- tests/a11y/taps/scripts.ts (33 scripts, 7 sentences)
- tests/a11y/taps/ceilings.ts
- tests/a11y/tap-budgets.spec.ts (one line, see below)
- docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md (section 11)
- scripts/tap-report.mjs: unchanged; PW_PORT and PW_CHROME pass through to the spawned spec already.
- Driver: unchanged.

## The one spec change
Hide then Show again takes the draft count back to 0, so the spec's final `saved()` would report "no change saved". The spec now calls `saved()` only if the script has not already confirmed it: `if (!driver.result().done) await driver.saved();`. The job 22 script calls `d.saved()` between Hide and Show again and then checks the "Show again" bar has gone. Only job 22 calls it.

## Surprises in today's editor (observations)
- Tapping the opening hours says "These words are part of the section's design, so they can't be changed here", although the Business tile on that same sheet changes them. A dead end that reads as final.
- The first sheet has 12 or 13 choices for almost any tap; Business has 47.
- "Text" behaves two ways: page words go to a second screen with "Change the words"; business details open the card at once.
- A tapped photo's sheet offers the demo sample "Make this headline shorter".
- A new list item is a full copy of the last one (a second identical service or question, a second copy of a photo with its caption), and nothing opens to type in. "Change its words next" is left to the owner.
- After a new photo is picked, the description box is pre-filled with the OLD photo's description, and nothing saves until Save.
- A new team member, post, video or event does not appear on the page; only a status line says it will show at publish.
- Add-item lives under "New", next to "Section" and "Page", as "Item in this list".
- The gallery caption's sheet is headed just "Words".
- A menu name lives under "Switch page".
- Service area is saved but shows on no page.
- "Add a testimonial" is greyed out, although the sample site file says reviews are on (`site.can.reviews`); today's editor ignores it.

## Concerns
1. Judgment calls that set numbers: job 8 counts the copied caption (11, or 7 without); photo descriptions are never counted (jobs 5 and 8); job 18 picks the sample's only page (typed address is 5); job 1 is "cannot"; jobs 10, 11, 13, 17, 24, 33 measure the part named first. Jobs 8, 10 and 13 being 11 depends on "no copied words left".
2. The design's "Path after build 12" column was left as it was.
3. Commit trailers name Claude Sonnet 5.6 (my actual model, per the session's attribution rule), not "Claude Fable 5.2" as the task text asked.
4. Another implementer is changing the sample page's header, footer and posts. No script relies on those words; job 24 and job 3 read the header or menu behaviour, so rerun the spec after merging. If the announcement becomes tappable there, job 3 stays "cannot" because the script throws without trying.
5. Scripts for jobs that cannot be done do not probe the editor: they will not notice on their own when a later PR makes the job possible. The "lower the ceiling" failure only fires once the script is rewritten.
