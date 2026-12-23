Needs your eyes: AGENTS.md changed (the Edit mode paragraph: tap it, change it; owner words; layers and shared rules; `edit-mode/owner-words.ts` joins the modules the Worker may import). No change to CLAUDE.md, package.json or README. `playwright.config.ts` now sets the browser's font on Linux (see below) and `docs/CLOUD-RUNS.md` says why. Every new or changed word an owner sees is under "Owner words to approve" below. Two open calls for you: the "Add a section" list still shows our design names "Hero" and "Highlights"; and a bold word uses 4 of a line's letters (now in "Known limits").

Owner note: Tap any words on your site to change them at once; photos and buttons open with one clear choice.

## What changed

Edit mode build 12, PR 2: tap it, change it (design spec section 5).

- **A tap acts at once.** Words open ready to type (a card at the top on a phone, in place with a mouse). A photo opens "Photo" with **Choose a photo** first. A button opens its words, with **Where it goes: Contact** under them. A part of the page opens **Move up**, **Move down**, **Hide**, **Remove**. The first screen of tiles is gone; what it held is behind **More**, and the ask line is behind **Ask**.
- **Owner words only.** One list of plain words (`src/edit-mode/owner-words.ts`) names every thing an owner can tap. A definition's label never reaches an owner, and tests fail if one does (a unit test on the scripts, and a sweep that taps every marked thing on the sample page). A part of the page is "This part of the page" with its heading in quotes.
- **Limits help.** The count shows from the first letter ("38 letters left"). Typing past the limit is allowed; Done then says why it waits, one line says why the spot is short, and **Shorten it for me** offers versions that fit (one ask on a real site; a prepared sample in the demo).
- **The same words elsewhere.** The save is never held up. One line then offers "Also in 2 other places. Change those too?"
- **First visit and the bar.** A ring and "Tap to change" on the first headline, until the first saved change. The bar says only what matters: the count, Undo and Publish; the rest lives in Your changes. After each save: "Saved. It goes on your site when you tap Publish."
- **Refusals an owner can act on.** The common ones say what to do in owner words. "Undo last change" now lists every reversal it makes; none is silent.
- **For the next pull requests:** empty layer files with their markers, and one way to bring shared rules into the editor and the demo (`scripts/shared-rules.mjs`, a generated file checked by `npm run check:config`).
- **Found by CI on this pull request, fixed at the cause.** (1) The editor uses the device's system font, which is wider and taller on GitHub's runners (DejaVu Sans) than on the machine this was built on (Inter): one sheet was cut off by 17 px and a long sample wrapped. A tap's screen now takes the height its content needs, no action button wraps at 390 or 320 wide in the wider font, and on Linux the browser suite lays text out in CI's font (`tests/a11y/ci-fonts.conf`, set in `playwright.config.ts`), so what fits locally fits on CI. (2) A question's words sit inside a `<summary>`; in a newer Chromium (and in Firefox) a Space typed there activates the summary, and the editor read that click as "a tap outside" and ended the edit: "Do you deliver?" was saved as "Do ". A click no pointer started now never ends an edit or toggles the answer.
- A test from #130 now sends its form by the keyboard and waits for the request itself (it failed once in a full run here and never again in 160 runs under load); and that pull request's missed follow-up (a test server's error text, the code scanner's note) is here.

## Why

The six faults found on 21 December: nothing said the page can be tapped; a headline took four taps; the first tap opened a wall of choices; a photo tap offered headline help; the typing card showed a definition's label; and the limit gave no count and no help.

## Numbers

Taps from "Edit mode is open" to "saved", on the sample page, counted by the tests (`npm run report:taps`):

| Job | Budget | Before | Now |
| --- | --- | --- | --- |
| Fix or change some words | 2 | 4 | 2 |
| Swap a photo | 2 | 4 | 2 |
| Change our phone, email or address | 2 | 3 | 2 |
| Change our regular hours | 2 | 3 | 2 |
| Change a button's words | 3 | 4 | 2 |
| Change where "Book now" goes | 3 | 4 | 3 |
| Change the story about us | 4 | 4 | 2 |
| Hide part of a page | 4 | 4 | 3 |

13 of the 21 jobs the editor can do now meet their budget (7 before). No ceiling went up. The jobs still over budget are the ones the next pull requests build (hours, lists, posts).

First-time owners: three simulated owners who have never seen the editor (hurried, cautious, not technical), working from screenshots alone. Each result was checked against the saved draft, not the owner's own word.

| Job | Before: taps, wrong taps | Now: taps, wrong taps |
| --- | --- | --- |
| Change the headline | 4, 4, 4 with 0 wrong | 2, 2, 2 with 0 wrong |
| Swap a photo | 9, 9, 10 with 2, 2, 3 wrong | saved at tap 2 by all three, 0 wrong (two more taps to describe the photo) |
| New phone number | 3, 3, 5 with 0 wrong | 2, 2, 2 with 0 wrong |
| Change a button's words | 4, 4, 4 with 0 wrong | 2, 2, 2 with 0 wrong |
| Hide a part of the page | not run before | 3, 3, 3 (4, 5, 4 before this pull request's fix round). All three still tap the part's heading first, then More, then Hide: one guess, no dead end |

## Checks

- [x] `npm run check` passes
- [ ] Required checks green on GitHub: `check`, `a11y`, `lighthouse`, `dependency-review`
- The whole browser suite on the final code, in CI's font: 911 passed, 135 skipped, 0 failed. The first CI run on this pull request failed four tests; both causes are described above and each has a test that fails without its fix (the Space one could not be made to fail in the local browser, so its test sends the summary a click with no pointer).
- A production build with Edit mode off is the same as `main`'s, file by file (104 files, none different): nothing new reaches a visitor.
- Tap edits make no ask request (a browser test); Shorten it for me goes through the credit meter (Worker tests with the fake AI).
- Every flow has its demo twin; the demo makes no request to `/owner/` and saves nothing.
- By mouse and keyboard at 1280 wide: the same controls in the same order (specs).
- One review pass, four readers (code twice, accessibility, security), each finding checked by a second reader: 16 findings, all fixed with tests where a test could pin them; security found nothing. Three fixes have no test of their own: the crop and description read when an upload ends, the logo form without Ask and More, and the zoomed-page half of the touch fix.
- Design critique from screenshots at 390 by 844, 320 wide and 1280 by 800, twice: fixed a button's raw address ("/contact" became "Contact"), a wrapped button, a cut-off chip, our block titles on a part's sheet, a title that ran into the sheet's handle, and the title "Edit" on things that cannot change.
- Not run here: WebKit (`npm run test:sheet`). Only a real iPhone can show the keyboard over the card, the camera roll, and a swipe on the sheet in Safari; that walk is in STATUS at the end of build 12.

## Owner words to approve

**Names of things** (the one list): Headline, Small heading, Paragraph, Words, Button, Photo, Caption, Price, Phone number, Email address, Address, Hours, Hours note, Announcement, Question, Answer, Name, Role, Bio, Review, Date, Place, Title, Summary, Link, Description, Post, Step, Service, Item, Event, Video, Episode, Team member, Section, Page, This part of the page, Pair.

**The typing card:** Done. Bold. Cancel. Ask. More. Where it goes: Contact. Calls 555 0142. Emails hello@example.com. Goes to: Contact. 38 letters left. 1 letter left. No letters left. 12 letters too many. 1 letter too many. Too long to save. Shorten it, or tap Cancel. Headlines stay short so they fit on a phone. Buttons stay short so they fit on one line. This spot holds N letters, so the page keeps its shape. Shorten it for me. uses 1 ask. Sample. Working on it. No shorter version fit. Shorten it yourself, or try again.

**A photo:** Choose a photo. Choose what shows. Describe it. Does the description still fit? It is read aloud to people who can't see the photo. Pick from your files.

**A part of the page:** This part of the page. Move up. Move down. Hide. Remove. Take back. Show again. How this part looks.

**Things that cannot change:** Top of every page. Bottom of every page. Part of the design. This is part of every page. Huston Logic can change it for you. Send this to Huston Logic.

**Ask:** About this headline. About this part of the page: "X". About the whole page. Or pick one (each uses 1 ask): Try a sample: For the whole page: On your own site, this asks the AI. Try a sample below. Asks are back (when).

**First visit, the bar, saving:** Tap to change. No changes yet. 1 change. Undo. Publish. Your changes. Discard all changes. Show before. Show my changes. Showing your site as it was. Saved. It goes on your site when you tap Publish. Going live. About five minutes. You can close this. Also in 2 other places. Change those too? Change them too. Also in 1 other place. Change that too? Change it too. Changed in the other place too. Changed in the other N places too. In the demo: Saved in this demo. Your real site does not change. This is a demo. On your own site, this is where you publish.

**Refusals:** This headline is 95 letters. It fits 90. These words are 95 letters. They fit 90. This headline needs at least N letters. This line can't be empty. This photo needs a description. This photo can stay as it is, or be one from your uploads. This headline only takes words. This photo takes a picture with a description. A button should say what it does, like 'Book a visit'. Say what the photo shows in a few words, like 'A baker shaping loaves'. That doesn't look like a phone number. That doesn't look like an email address. That page isn't on your site. Pick one of your pages. Another page already uses this. Give this page its own. Type a web address that starts with https:// A menu name like "More" doesn't say where it goes. Use the page's own name. Something in this change doesn't fit. Send this to Huston Logic. Open Your changes, tap Discard all changes, and start again.

**Change rows and Undo names** (examples of the pattern): Headline: (its words). Paragraph: (its words). Question 2: (its words). Question 2, answer: (its words). Button link: Contact. Button look: link. Photo: new photo. Photo description: (its words). Photo: shows another part. Pair 1, photo before. Pair 1, photo after. Address, line 1. Step 1, first words. Took out question 2: (its words). Added question: (its words). Reordered the questions. Hid this part of the page: "X". added a question on Help. took out question 1 on Help. moved question 1 up on Help. Undo last change: Takes out, Puts back, Hides question 2, Shows again question 2, Video address, Price: as it was before the change.

**Read aloud only:** Make this bigger (the sheet's handle). Change photo. (its description). Press Enter to change this.

**In the handoff guide** (`src/handoff/guide.ts`): the steps in "Changing things by tapping", the first-visit, Undo and Publish steps, and the first line of "Asking".

## Placeholders and decisions

- No placeholders.
- The bar has a **More** button until the next pull request turns it into "Quick changes".
- The review before Publish shows the owner's rows only, not the chat's old-and-new list (Show before has the old words).
- Validator sentences that are not among the refusals above still show as one plain line ("Something in this change doesn't fit. Send this to Huston Logic.").
- One small back-end change: saving the same words "everywhere" now accepts a single other place (it needed two).
- `worker/editor/edit-mode/shared.generated.ts` is written with Node's own type stripper; CI and this run both use Node 22.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01AZUwK2CC5U2KD1gi648JTW
