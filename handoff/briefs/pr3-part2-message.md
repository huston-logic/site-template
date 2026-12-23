Fix round part 2 for Quick changes: the hours pull request is on `main` now, and the first-time owners have been through your build. Test first, same branch, same worktree. Do not push and do not open the pull request.

## First: bring the branch up to date

`git fetch origin main`, then `git merge --no-edit FETCH_HEAD`. Main now holds the hours, closure and announcement screens (`worker/editor/edit-mode/layers/hours.ts`, with `openHoursJob(name, day)` for `closure`, `hours` and `announcement`), a changed Business screen (its seven-day form is gone; it has **Hours** and **Announcement** buttons), and one change that folds what was saved together into one row in Your changes. Resolve conflicts keeping both sides' intent, run `npm run sync:config` and `npm run check:fast`, and commit the merge.

## Wire the first three jobs

In `src/edit-mode/jobs.ts`: "closed-day" goes to the closure screen, "regular-hours" to the Hours screen, "announcement" to the Announcement screen, each through `openHoursJob`. "announcement" comes back into the list (a site always has a place for one). The reserved id `closure` with its date (`#hl-job=closure&date=YYYY-MM-DD`) calls `openHoursJob("closure", date)`. Job scripts and ceilings: "closed-day" from the bar is Quick changes, the job, the day (not a tap), Save: lower its ceiling if that is shorter than today's, and keep `sentence: true` only if it still needs it.

## What the first-time owners did (18 sessions on your build; every one finished, each checked against its draft)

They found Quick changes at once and it took them to the right screen. What tripped them was what they found there:

| Job | Taps (hurried, cautious, not technical) | Wrong taps | Where they tripped |
| --- | --- | --- | --- |
| A new Instagram page | 5, 7, 10 | 0, 1, 2 | A tap on "Instagram" at the bottom of the page said only Huston Logic can change it. In Quick changes nothing said Instagram on the first list. The Business form is long; "Save facts" sits in the middle and "Save voice" at the end; nothing said "Saved" until the sheet was closed; an address typed without https:// was refused, with the red line far from the box |
| Add a town we serve | 7, 6, 8 | 1, 0, 2 | The same long form and the same Save. Two typed the whole request into "Say it in a sentence" and got the demo's "On your own site, this asks the AI." |
| A new page about catering | 8, 14, 13 | 1, 0, 0 | The form refused to make the page until two "search" boxes were filled in, which nobody understood; "Make the page" was below the fold; "New" was under "Everything else" |
| The main color | 4, 4, 4 | 0, 0, 0 | They guessed "Style"; nothing on the first list said color |
| The line under our name on Google | 7, 5, 5 | 1, 0, 0 | The job was last, behind "More things you can do", and never says "Google"; "Title" and "Description for search" did not say which is the line under the name; Save was below the fold |
| Saturday closes at 4 | 6, 7, 6 | 0, 0, 0 | "Change our regular hours" was easy to find; then the long Business form (the Hours screen on main replaces that now) |

Fix what the editor can fix:

1. **Each job opens a short screen of its own, with one Save.** The Business screen becomes a short list of what a business has: **Hours**, **Announcement**, **Phone, email and address**, **Social media links**, **Towns and areas you serve**, **How your site sounds**. Each opens a short form with only its own boxes and one **Save** at its end, in view without scrolling where the form is short. After Save the screen itself says "Saved, not published." (the bar behind an open sheet cannot say it). The jobs "Change our phone, email or address", "Change our social media links" and "Change the towns or areas we serve" open their own short screen directly. The words "facts" and "voice" leave every button: no "Save facts", no "Save voice".
2. **A problem is said beside its box, and the box is brought into view.** A refused save scrolls to the first box with a problem and puts the sentence right under it.
3. **An address typed without https:// just works.** "instagram.com/examplebakery2" becomes "https://instagram.com/examplebakery2" when it is saved (in the browser before the save and in the Worker's own tidy of a social link, with tests on both); "http://" becomes "https://". Only a thing that is not an address at all is refused, in the owner's words.
4. **A tap on a business detail in the header or footer opens that detail.** A social link, the phone, the email or the address shown at the top or bottom of every page opens its short screen (the footer is part of every page, but those details are the owner's to change). Everything else there keeps "Bottom of every page".
5. **The words on the list.** "Change how a page shows in search results" becomes "Change how a page looks on Google". On its screen the two boxes are "Title on Google" and "The line under the title", with one plain line of help each ("The blue line people tap." and "One or two sentences that say what the page is about."). On the Quick changes list, the first eight stay as they are; "More things you can do" then shows the rest in this order: social media links, towns and areas, the look ("Change our logo, colors or look"), Google, the menu, a new page, the story, hide and show, then the others.
6. **A new page asks for one thing: its name.** "What is the page about?" (its name, which also names it in the menu). The two Google boxes are filled in for the owner from that name and the business's own details (its name and town, nothing invented, no claim), shown under "How it looks on Google" for the owner to change if they want, and they pass the rules as filled. **Make the page** is in view without scrolling at 390 by 844.
7. In Your changes, the place named under a change to the business's details reads "Your business details" (it says "Your business facts" today); the word "facts" is shown to an owner nowhere.
8. The demo's ask line with the AI off answers a typed sentence with "On your own site, this asks the AI. Try a sample below." Two owners read that as a dead end. In the demo, when the typed words match a job on the list (by the same plain matching the free commands use: "instagram", "town", "deliver", "color", "google", "hours", "closed", "photo", "page"), offer that job as a button under the answer: "Or do it yourself: Change our social media links". On a real site with the ask box on, nothing changes.

## One rule CodeQL enforces

Never check an address with a substring that looks like a host name (`value.includes("instagram.com")`, `startsWith`, `endsWith`, `indexOf`), in code or in a test: CodeQL reports it as "Incomplete URL substring sanitization" (high) and that blocks the merge. Parse with `new URL(...)` and compare `host` exactly (item 3's tidy and its tests are where this bites).

## Then

- Job scripts and ceilings for every job these changes shorten (7, 19, 23, 25, 32, 33 and 1, 2, 3); `npm run report:taps`; the spec's section 11 column "After PR 3".
- `npm run check:fast` before each commit. On the final code: `npm run check`, the whole browser suite once (port 4841), the production comparison (the lists must be empty except `_timed.json`, which main now writes), and fresh pictures (prefix `p2-`, at 390 and 320, and the owner home at 390) of: the Business list, each short screen, a refused social address before and after the fix, a tap on Instagram in the footer, the Google screen, the new page form, the demo's "Or do it yourself" line. Look at each yourself.
- New or changed owner words go in your report's list, word for word.
- One heavy thing at a time. End commit messages with the attribution lines your own session's instructions give. Usage is limited: as few turns as the work allows.

Append "Fix round, part 2" to /tmp/claude-0/s/141306131677/scratchpad/reports/pr3-screens-report.md. Reply as before: status, commits, a one-line test summary, concerns, the report path.
