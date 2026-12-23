# Edit mode, build 12: zero learning curve

Date: 2026-12-22. Source: Grant's brief of 22 December ("Edit mode build 12, zero learning curve"). Builds 1 to 11 still
hold except where this file says otherwise. The empower-and-warn rule (build 7) holds. Status: design; each part is built
in its own pull request (section 12). A code map for builders is in `2026-12-22-edit-mode-build-12-code-map.md`.

## 1. What this is for

An owner who has never seen the editor, and reads no instructions, makes the changes owners make most, on a phone,
without one wrong tap. And nothing an owner does can make the site look worse.

- **A. Zero learning curve.** The only skills allowed are ones every phone user has: tap a thing and type, pick a photo
  from the camera roll, answer yes or no, and say what they want in a sentence.
- **B. Pristine by construction.** The editor fits, crops, checks and tidies what the owner gives it. Quality is the
  editor's job, never the owner's.

**Goals.** Meet the tap budgets in section 11. Every label on screen is an owner's word. Every list can grow and shrink on
the page. Hours, closures and announcements have their own flow and come down on their own. The site asks, the owner
says yes. A "Looks good" pass before Publish.

**Not goals.** No change to the back end's shape: the fixed operations, drafts, the change list, the checks, the publish
path, Undo and history, credits and the 25-call budget all stay. No Google API. No email. No new dependency. No account,
secret, DNS, payment, required check or owner-only path is touched (one new secret name is defined and queued for
Grant: section 6.4).

**Anti-goals (a failure even if it works).** A screen between a tap and typing. A label that is a field's internal name.
An AI call the owner did not ask for, or one outside the credit meter. Anything new in a visitor's page. A warning that
blocks (only the existing hard stops block: contrast, a page that would break, security).

## 2. What was found

The faults of 21 December (hustonlogic.com, `?try-it`, 375 px), reproduced on this repo on 22 December, on the demo at
375 px with touch (a page of `/blocks` sections, the way the existing specs open it):

| # | Fault | On this repo | Cause |
| --- | --- | --- | --- |
| 1 | Nothing says the page can be tapped | Partly. A pill "Tap anything to change it." floats above the bar, points at nothing, and is marked seen the moment it is shown | `showFirstHint` (script.ts:1265) |
| 2 | A headline took four taps | Yes: headline, Text, Change the words, Done | `renderMain` then `textView`; the demo never skips the Text screen (try-it/script.ts:2764) |
| 3 | The first tap opened too much | Yes: the ask line, a microphone, Send, four samples, a note and seven tiles | `renderMain` (script.ts:2500) |
| 4 | A photo tap offered "Make this headline shorter" | Yes in the code: the samples never read what was tapped (script.ts:2517, try-it/script.ts:2487). The template's Home has no photo, so it shows there only on a site that has one | samples are per page, not per thing |
| 5 | The card said "Headline, line 1 (first voice)" | The port's words, but this repo's fault: the card prints the block definition's own label (script.ts:1584). The template's labels happen to be plain | `slot.field.label` reaches the screen in about 20 places |
| 6 | "That's the most this text can hold" with no count before and no help | Yes. The counter shows only from 80%. Typing over a selection at the limit worked in Chromium; the code can refuse it when the browser reports no selection inside the card (script.ts:181, 1344) | `updateCounter`, `atLimit`, `beforeinput` |

Also found while reading: `/blocks?try-it` does not make the showcase's sections editable (there is no page file for it;
the specs rebuild a page from its sections). The template's six pages have no photo, no hours and no gallery, so most
jobs in section 11 cannot be tried anywhere in the demo. The add-post form says "You can add the rest by tapping the
post", but a post's body cannot be tapped. A new gallery item is a copy of the last photo. `/owner` requests are limited
to 30 a minute, which a batch of 12 photos passes.

## 3. Approaches

**The first screen.** (a) *Tap it, change it:* a tap acts at once (words get a cursor, a photo gets one big button), with
at most three actions, then Ask and More. (b) *Fewer tiles:* keep the tile sheet, trim it. (c) *Small toolbars beside the
thing,* as desktop editors do. Chosen: (a), as the brief says. (b) keeps a screen between the tap and the typing. (c)
puts small targets under the phone's keyboard.

**Lists.** (a) *On the page:* a plain Add at the end of each list and a small handle on each item. (b) *In the sheet
only,* as today. (c) *Drag and drop.* Chosen: (a). (b) is the trip through New and Section the brief removes. (c) is not
a skill every phone user has and cannot be done by keyboard.

**Things that end on a date** (announcements, special hours, events, offers). The site is static: the build drops what
has ended, so a thing stays up until something is published.
(a) *The Worker at the edge* takes the element out of each page. Rejected: every page is a hydrated React page. If the
edge removes an element, React finds the page differs from its own data, logs an error and draws the element again; the
data files that page-to-page navigation loads still hold it; and the search data would need the same surgery. It also
puts the Worker in front of every page view.
(b) *A scheduled rebuild.* The Worker's timer reads a small file the build wrote (the moments at which this build's
pages would change) and, when one has passed, starts a build of the same commit through a Cloudflare Workers Builds
deploy hook (available since April 2026; the hook's address is its own credential). The build is the one place content
becomes pages, so the page, its data, the search data and the feed stay in step. Nothing is added to a visitor's page.
(c) *The site publishes its own tidy-up* through the editor's GitHub App. Rejected: it needs the editor, runs every
required check for each ending, and a stuck tidy-up would block the owner's next publish.
Chosen: (b). Its cost is one secret per site (the hook's address), which is Grant's to make: section 6.4.

**Where to measure and prove.** (a) Rebuild a page from `/blocks` sections in each test, as today. (b) A real sample
page. Chosen: (b), `/blocks/sample` (section 4.1). The showcase's business details carry no Edit mode marks, and a
first-time owner cannot be tested on a page of 45 labelled examples.

## 4. Part 0: measure first (PR 1)

### 4.1 The sample page

`/blocks/sample` is one page of a made-up small business, built from library blocks with example data: a hero with a
button, a photo with text, services (highlights, without photos, so a service can be added in three taps), a gallery,
reviews, a team, questions, events, videos, the latest posts (the site's own posts when it has any, else two sample
ones), business details with hours, phone, email and address, an announcement, and a closing section. Its header and
footer show the sample business. It has no PDF: the template ships none, and a file in `public/` would reach every
production build.

- The data is one import-free file, `src/content/sample-site.ts`: the page's blocks, the sample business, the sample
  announcement and sample items (team, reviews, events). Obviously example values (example.com, 555 numbers), as the
  showcase's are. Event dates are worked out from the build's day so they are always ahead.
- It is drawn by the same renderer and chrome as a real page, with the sample data passed in and **with Edit mode
  marks** (the showcase passes example data without marks; the sample page needs them).
- It is built and removed with `/blocks` (never in a production build), `noindex`, out of the sitemap, and scanned by the
  a11y run like `/blocks`.
- The build writes `out/_try-it/pages/blocks--sample.json` with the page, its own `docs` (the sample business,
  announcement and items) and its own `site` (its page list: the sample page alone, with its menu name and search text;
  and what the sample site can do, with reviews switched on). The demo uses a page file's `docs` and `site` in place of
  `/_try-it/docs.json` and `site.json` when it has them, and keeps that page's changes under their own key in the tab,
  so a change to the sample business never shows on the template's own pages. So `/blocks/sample?try-it` is a full demo
  of a small business site, with the flows in this file on it. A post's body is tapped on the template's own post page
  (`/blog/example`).
- New sections of this build (4b) join the sample page when they are built.

### 4.2 The tap-budget harness

- **The jobs** are data: `src/edit-mode/jobs.ts` (import-free). One entry per job in section 11: `id`, `tier`, `budget`,
  the owner's words for it, and what the site needs for it (section 5). The Quick changes screen (PR 3) reads the same
  file.
- **The harness** (`tests/a11y/taps/`): for each job, a script that does it on `/blocks/sample?try-it` at 390 by 844
  with touch, through a driver that counts. A **tap** is every tap on the page or the editor. Typing, picking a file,
  picking a date or a time, and scrolling are not taps. It also records the **screens** seen (each sheet, card or dialog
  the owner had to read) and the **choices** on each (visible controls that can be pressed). A job ends when the demo
  counts the change ("1 change, only in this tab"); a job the editor cannot do yet is recorded as "cannot be done".
  Each job has one named path in the editor, which sets its number. A tier 1 job may also have a **sentence** path (the
  brief: "budget 2, or one sentence in Ask"): the harness types one sentence into the ask line and records whether that
  alone saved the change. Ways in from the owner home and from a nudge are not in the demo; they are proved in specs on
  the owner rig (the fake Worker).
- `npm run report:taps` (after `npm run build`) starts the preview server, runs every job with the installed Chrome and
  prints the table: job, tier, budget, taps, screens, most choices on one screen, result. `--json` writes the same as
  data. It needs no dependency.
- **The budget tests** (`tests/a11y/tap-budgets.spec.ts`, phone project only): one test per job. Each job has a
  `ceiling` in `tests/a11y/taps/ceilings.ts`: today's number in PR 1, lowered to the budget by the PR that meets it. A
  test fails when a job takes more taps than its ceiling, or when a job that could be done cannot be done any more. So no
  later build can make a common change slower. A second test fails if any ceiling is above its budget without a reason
  written beside it.
- **The owner-words sweep** (PR 2 adds it to the same folder): taps every marked thing on the sample page and fails if a
  heading, label or row shows a word outside the list in section 5.3.

### 4.3 The first-time-owner rig

`scripts/owner-sim.mjs` (run by hand, never in CI): a small local server that holds one phone-sized browser per session
on the sample page and takes plain commands: tap at a point, type, scroll, go back, done, give up. Each answer is a
screenshot. A file chooser is answered with a sample photo, as a camera roll would. It writes a log per session: every
action, what was under the tap, the screens seen, and the draft at the end. Section 10 says how it is used.

### 4.4 Baseline

The harness's numbers on `main` are recorded in section 11 by PR 1, before any editor code changes.

## 5. Part 1: tap it, change it (PR 2)

### 5.1 What a tap does

| Tapped | What opens | Up to three actions | Then |
| --- | --- | --- | --- |
| Words | The words, with the cursor in them: in the top card on touch, in place with a mouse | **Done**, **Bold** (only where bold is allowed), **Cancel** | Ask, More |
| A button | Its words ready to type, in the same card | **Done**, **Where it goes** (shows the address now), **Cancel** | Ask, More |
| A photo | A sheet with the photo as it shows | **Choose a photo** (big), **Choose what shows**, **Describe it** | Ask, More |
| A price (section 7.5) | The number ready to type | **Done**, **Cancel** | Ask, More |
| A phone number, email or address line | The words, with the right keyboard | **Done**, **Cancel** | Ask, More |
| Hours | The Hours screen (PR 4; the Business screen until then) | | |
| The announcement | Its words ready to type (PR 4) | **Done**, **Last day**, **Take it down** | Ask, More |
| A section (empty space, or its keyboard mark) | A sheet named for the section | **Move** (up, down), **Hide**, **Remove** | Ask, More |
| An item's handle (PR 5) | A sheet named for the item | **Move** (up, down), **Hide**, **Remove** | Ask, More |
| Something that cannot change | A sheet with one line saying why | **Send this to Huston Logic** | Ask, More |

- **No screen in between**, with the ask box on or off, in the owner's editor and in the demo. The Text, Image and Button
  tiles and the "Change the words" row go.
- **Done, or a tap outside, saves the draft.** Cancel (or Escape) drops what was typed. Enter saves, as today.
- **Format** becomes **Bold**: the site has one format, so one button, not a button that opens a row of one.
- **Choose a photo** opens the phone's own chooser (camera roll or camera). The photo goes on the page at once as a
  draft and keeps the old description. The sheet then shows one line: "Does the description still fit?" with the
  description and **Describe it**. With photo uploads not set up, the button is off and says why, as today.
- **A button's look** (Button or Text link), **Pick from your files** and a section's **Design** move behind More.
- **Ask** opens the ask screen: the ask line (build 11), the microphone, Send, and under it only things that fit what was
  tapped. With the ask box on: the suggestions for that kind of thing (Shorter, Friendlier, Punchier, Fix typos for
  words; none for a photo), each marked "uses 1 ask". In the demo with the AI off: the sample asks whose target fits (a
  headline sample only on a headline; whole-page and site samples are labelled "for the whole page"). Free commands work
  as before, and now in the demo too: the demo's ask line is live, runs a free command in the tab, and answers anything
  else with "On your own site, this asks the AI." and the samples. The box is not focused for the owner on touch (the
  keyboard would cover the screen); a tap into it is a tap.
- **Unsaved words.** Ask, More, Where it goes and a tap outside all save first, as Done does. If the words cannot be
  saved, the card stays and says why. A tap outside only saves and closes; it does not open the thing under it.
- **The same words elsewhere.** The save is never held up. After it, one quiet line above the bar says "Also in 2 other
  places. Change those too?" with **Change them too** (one more Undo step). It goes at the next tap.
- **Other things under a tap.** A link (the menu, a card): **Go to this page**. A taken-out or hidden thing: **Take
  back** or **Show again**. The logo: the Logo screen. A catalog piece: its piece screen. Header or footer space: the
  "cannot change" sheet. When several things sit under one tap, "Something else here?" is the first row of More.
- **More** opens today's tiles: Section, Switch page, New, Files, Style, Business (and Catalog where it is on), then
  **Send this to Huston Logic**. From a thing in a list item it starts with the item's own row (Move, Hide, Remove).
  Everything that exists today is still reachable from More; nothing is removed.
- **With a mouse and keyboard** the same things happen: a click puts the cursor in the words in place, and the floating
  toolbar holds the same controls as the card (the counter, Done, Bold, Cancel, Ask, More). Photo, section and item
  sheets open in the side panel. Tab and Enter work as before.
- Typing in the card or in place never calls AI and never uses a credit.

### 5.2 Limits help

- The count shows from the start, in letters: "38 letters left". At none left: "No letters left".
- Typing or pasting past the limit is allowed. The count turns to "12 letters too many", **Done** says why it cannot save
  ("Too long to save. Shorten it, or tap Cancel."), and one line says why the spot is short, by kind (section 5.3):
  "Headlines stay short so they fit on a phone." With the ask box on and credits left, **Shorten it for me** (uses 1 ask)
  offers up to three shorter versions of the typed words that fit; picking one puts it in the box. In the demo the
  button gives a prepared answer: the words cut at a word to fit, marked "Sample".
- Selecting all and typing over always works: the limit is judged on the words as they would be after the keystroke, and
  a missing selection is read from the box itself.
- A required line that is empty says "This line can't be empty." An optional one can be emptied, as today.

### 5.3 Owner words only

- One import-free file, `src/edit-mode/owner-words.ts`, holds the list of plain kinds and the rule that picks one for a
  field: `ownerWord(field)`. The list: Headline, Small heading, Paragraph, Words, Button, Photo, Caption, Price, Phone
  number, Email address, Address, Hours, Hours note, Announcement, Question, Answer, Name, Role, Bio, Review, Date,
  Place, Title, Summary, Link, Description, Post, Step, Service, Item, Event, Video, Episode, Team member, Section, Page.
- A field or list in a block definition may name its word (`word`, `itemWord`); it must be on the list. Without one the
  rule picks from the field's kind, its name and its tag, as `fieldName` does today, and falls back to "Words" and
  "Item". The same rule fixes today's wrong names (a video title read as "post title"; a team name and a review read as
  "these words").
- The Worker's state answer carries each field's `word`. The editor and the Worker's change rows, Undo and Redo names,
  refusals and the "everywhere" list use the word, with the thing's current words where two could be confused
  ("Headline: Fresh bread daily"). The definition's `label` goes only to the AI (it helps it tell fields apart) and to
  the docs.
- **The check**, three parts: `npm run check:content` fails a definition whose word is not on the list; a unit test fails
  if the editor's scripts print a field's `label`; and the sweep (4.2) taps every marked thing on the sample page and
  fails on a word off the list. The shared validator's own sentences and the chat's change list are left as they are
  (the chat tools, `check:content` and many tests use them). Instead the draft route checks length and emptiness
  itself, in owner words ("This headline is 95 letters. It fits 90."), before the build runs; the review shows only the
  owner's rows; and any validator sentence that still gets through is shown as one plain line ("Something in this
  change doesn't fit. Send this to Huston Logic.") with the detail in the log.

### 5.4 First visit, and the bar

- **The hint** is on a real element: the first headline in view gets a soft ring that pulses twice and a small label,
  "Tap to change". It is drawn by the editor, takes no taps, and is still with reduced motion. It stays, on every page,
  until the owner's first saved change; only then is it marked seen. In the demo it is kept per tab, so Reset brings it
  back.
- **The bar** says only what matters now.
  - No changes: **Quick changes** (PR 3), "No changes yet", **Exit**.
  - With changes: the count ("3 changes", which opens Your changes), **Undo**, and **Publish**.
  - Show before, Redo, Discard, Undo last change, Drop last ask and Exit move into Your changes (and stay in the free
    commands). They are still one tap from the bar.
  - While a change goes live: "Going live. About five minutes. You can close this." Then the small celebration, as today.
  - In the demo: the same bar with "Demo" before the count. **Publish** is there and says, when tapped, "This is a demo.
    On your own site, this is where you publish."
- **Publish** opens the review (PR 8 puts the Looks good pass in front of it): the change list in plain words, then one
  button, **Publish**. "Review and publish" becomes "Publish".

## 6. Part 3: hours, closures and announcements (PR 4)

### 6.1 The data

- `business.json` gains `specialHours`: a list of at most 30 entries, each `{ from, to, closed: true }` or
  `{ from, to, opens, closes }`, with an optional `label` of up to 40 letters ("Thanksgiving"). Dates are `YYYY-MM-DD`
  in the site's time zone; `to` is the last day (the same day as `from` for one day). Rules, in
  `src/settings/special-hours.ts` (import-free, shared by the content check, the Worker and the demo): `from` is not
  after `to`; `to` is not more than 400 days ahead; a closing time is after its opening time; no two entries share a
  day ("You already have different hours for December 24. Change that one."). An entry whose last day has passed is
  ignored everywhere and dropped at the next save.
- The announcement is the notice the site already has (`notice.json`: `text`, `link`, `endsOn`). Owner word:
  **Announcement**. It becomes a document the editor can change (`settings:notice`, pointers `/text` and `/endsOn`),
  through the existing `set` operation on the notice settings. Its link stays a chat task: new words keep the link,
  and **Take it down** removes the words, the link and the last day together (a link with no words is refused by the
  notice's own rules). There is one announcement: a closure that also says so at the top replaces the one that is
  showing, and the screen shows those words and says "This replaces it." first.

### 6.2 What the site shows

- **Hours.** Wherever the site shows opening hours (the business details section), special hours that have not ended
  show under the weekly rows, soonest first, in the same style and the site's own way of writing dates: "Thursday, November
  26: closed", "Thursday, December 24 to Saturday, December 26: closed", "Thursday, December 31: 9 am to 1 pm". The rows are worded by one function beside `formatHours`. A site that shows no hours shows
  no special hours; its closure is the announcement. So where no live page shows hours, the job is still offered, the
  "say so at the top" box starts on, and the sentence path makes the announcement too and says so.
- **Search data.** On the home page, when the business has a staffed location (the existing rule for opening hours), the
  Organization data gains `specialOpeningHoursSpecification`: one entry per special-hours entry, with `validFrom`,
  `validThrough`, and `opens` and `closes` (both `00:00` for closed, as Google's guide says).
- **The announcement** is the bar at the top of every page, as today, now with Edit mode marks.

### 6.3 The owner's flows

- **Closed or different hours** (one screen, opened from Quick changes, from the Hours screen, from a nudge and by a
  sentence):
  - **Which day?** a date, and "to" a last day (optional).
  - **Closed** (chosen to start with) or **Open different hours** with two times.
  - **Also say so at the top of the site**, off to start with. When on, a line of words is filled in from the choice
    ("Closed Thursday, November 26.") and can be changed.
  - **Save** makes, as one step of Undo: the special-hours entry; and, when the box is on, the announcement with its
    last day set to the entry's last day. The search data follows from the entry. The screen then says "Saved, not
    published." and the Google line (6.5).
- **By a sentence, with no AI.** The free commands (build 11) learn closures: "closed Friday", "we're closed on December
  24", "closed December 24 to 26", "closed tomorrow", "open Friday 10 to 2". A match makes the same draft as the
  screen with the box off and says what it did with **Undo**: "Done: closed Friday, December 25. That one didn't use a
  credit." A day that could mean two dates asks. Anything it cannot read goes on as an ordinary ask. With the ask box
  on, the first call also gets a strict tool for special hours, so "we're closed the week of the 4th" works as a small
  ask.
- **Hours** (tap the hours where they show, or Quick changes): one screen with **A day off or different hours** at the
  top (opens the screen above; under it, each special-hours entry that has not ended, with Change and Remove), then
  **Every week**: the seven rows of today's Business screen and one **Save**. New: **Same as the day above** on each row.
- **Announcement** (tap it where it shows, or Quick changes): the words (120 letters), **Last day** (a date, optional;
  "It stays up until you take it down." when empty) and **Take it down**. One Save.
- The Business screen keeps the other facts and links to Hours.

### 6.4 Coming down on its own

- A build writes `out/_timed.json`: the site's time zone and `next`, the moments (as instants) at which this build's
  output would change: the end of the announcement's last day, the end of each special-hours entry's last day, each
  event's end (or its start when it has no end), and the end of each offer's last day (section 7.6). The rule that lists
  them is one import-free module, `src/timed/moments.ts`, used by the build and by the tests. The file is not linked
  from any page.
- `site.config.ts` gains `timed: { rebuild: false }` (owner-only). With it `true`, `npm run sync:config` adds the
  15-minute timer to `wrangler.jsonc` (the one booking already uses). The secret `REBUILD_HOOK_URL` is optional: it is
  not put in the list of secrets a deploy needs (a missing one there stops every deploy), it is written up in
  `docs/SECRETS.md`, and Connections shows whether it is set. `npm run check:config` refuses `timed.rebuild: true`
  while the site's time zone is unset or "UTC" (the check booking already has), so a last day ends at the business's
  midnight. The Worker's timer function is split so that booking, payments and this each run on their own.
- On each tick, in production only, the Worker reads `/_timed.json` from its own files (no outside call). If a moment
  has passed, it posts once to the hook. It keeps no memory: it posts when a listed moment falls in the 15 minutes before
  the tick's own scheduled time, and again in the same window six hours later if the file still lists the moment;
  never more. The new build drops what has ended, and its own file no longer lists the
  moment. The hook's address must be `https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/<id>`; anything
  else is refused. The log holds fixed event names and status numbers, never the address.
- With `timed.rebuild` off, or the secret missing, nothing changes from today: a thing that has ended comes down at the
  next publish. The editor says which is true on its screens: "It shows through December 26, then comes down by itself." or "It
  shows through December 26. After that it comes down the next time you publish a change." (one helper, `comesDownLine`).
- **Needs Grant** (a secret and a Cloudflare setting): per site, make a deploy hook for the production branch (Workers
  and Pages, the Worker, Settings, Builds, Deploy Hooks), `npx wrangler secret put REBUILD_HOOK_URL`, set
  `timed.rebuild: true`, `npm run sync:config`, pull request. Mocks cannot prove that the hook starts a build with no
  Authorization header, that the timer fires, or how long the rebuild takes; that is a five-minute check on the first
  site.
- The known limit "an expired notice stays up until the next publish" stays true only for a site without the hook, and
  `docs/EDITING.md` says so.

### 6.5 Also on Google

After a save of hours, special hours, the phone number or an address line, the screen shows one line: "Also update your
Google profile" with a link (the site's Google listing from `listings` in `business.json` when it has one, else
`https://business.google.com/`). No Google API is called.

## 7. Part 4: lists, on the page (PRs 5 and 6, and 4b)

### 7.1 Add, on the page

- In Edit mode, every list an owner can add to ends with one plain button, drawn by the editor in the list's own flow
  (so it takes a place in a grid): "Add a question", "Add a photo", "Add a service", "Add a step", "Add a team member",
  "Add an event", "Add a post", "Add a video", "Add a review" (only with the switch in 7.7). It is hidden under Show
  before and while a change goes live. A list at its most says why instead: "This list holds 12 photos."
- **A new item starts empty of the last one's words.** It is drawn with the block's example words as grey stand-ins, and
  the card opens on its first words at once. The card's main button is **Next** while the item has more lines (it moves
  to the next line), then **Done**. A line left untouched keeps nothing: optional lines are left out, and a required
  line left as the stand-in is refused in plain words. Nothing is saved until the last Done: the browser holds the item,
  then sends it whole in one `add-item` request (which gains an optional `content`, checked like any item), as one
  change and one Undo step. Cancel takes the drawn item away. A tap outside saves when the required lines are filled,
  and otherwise the card stays and says "Finish this question, or tap Cancel."
- **Where every item has a photo** (a block may require that all items have one or none do), the new item's steps end
  with **Choose a photo** and its description. That is one tap more than the budget, by the design's own rule.
- **A list in a section or page that is not published yet** has no Add and no handles (the draft keeps a new section's
  words apart from its list). One plain line stands at the list: "Publish this section first, then add to it."
- **A new team member, event, post, video or review is drawn on the page at once**, from a copy of an item beside it
  filled with the form's words and tagged "New, not published". A tap on it opens its form again with its words, until
  it is published.
- **Collections** (team members, events, posts, videos, episodes, reviews) open their short form, as today's New screen
  does, in one screen with one Save.
- The New tile keeps its rows; they call the same code.

### 7.2 Each item: Move, Hide, Remove

- Each item of such a list shows a small handle at its top corner in Edit mode (three dots in a 44 px target, named for
  the item: "Question 2: options"). It opens the item's sheet (5.1). A tap on an item's own empty space opens the same
  sheet. The card and the photo sheet of a thing inside an item start More with the same row.
- Move, Hide and Remove are today's draft actions (`move-item`, `set` on `hidden`, `remove-item`). An item of a
  collection (a team member, an event, a post, a video, a review) shows **Remove** only: taking it out archives it, and
  the site orders these by date or by a number Edit mode does not write. Nothing is deleted. Each is one change and one
  Undo step, with Take back.
- **A date is a thing you can tap** (PR 5): an offer's last day and an event's day open a date box with Done and Cancel.
  `date` joins text and photos as a kind the editor can change in a section or an item.

### 7.3 A gallery takes many photos (PR 6)

- **Add photos** on a gallery opens the chooser for many photos at once. The editor then, for each photo, in the
  browser: turns it upright; when the file is large and the browser can read it, scales it to at most 2000 px on its
  long side; and picks what shows for the slot's shape around the subject, which is saved as the photo's `focus`: the
  best of the five places the site has (middle, top, bottom, left, right), judged from the busiest part of the picture,
  or from a face in the few browsers that can find one. A photo too small for its slot gets one
  line before it is used: "This photo is small and will look blurry here."
- **Descriptions.** One screen shows every new photo, cropped as it will show, with one short question each: "What does
  this photo show?" With the ask box on, **Describe them for me** (uses 1 ask for up to 6 photos) fills the boxes; the
  owner can change any. It is one new metered call (section 9). Then one **Save** adds them all as one Undo step.
- Uploads go one at a time with "Adding photo 5 of 12". New photos are shown from the browser's own copy, so no
  preview is fetched. The 30-a-minute limit stays; a script request that passes it gets a JSON answer with how long to
  wait, the editor waits and goes on, and a slow-down is never shown as a lost sign-in.
- More photos than the gallery holds: the first that fit are added and one line says so.
- In the demo the photos stay in the tab; **Describe them for me** gives prepared lines marked "Sample".

### 7.4 A whole post (PR 6)

- **Write a post** (Add a post, Quick changes, or a tap on a post's body on its own page) opens the post screen: Title,
  Photo (optional), and the body. The body takes headings, bold, bulleted and numbered lists and links, through four
  plain buttons (Heading, Bold, List, Link). It is saved as the body parts the site already has (heading, paragraph,
  list). Pasted words come in plain. The microphone dictates into it.
- **Tidy it up** (ask box on; uses 2 asks) turns rough notes into a post in the site's voice: a title, a summary and
  the body. The owner sees it in the same screen, changes anything, or presses **Put my notes back**. It is one new
  metered call (section 9). In the demo it gives a prepared post marked "Sample".
- A post written by chat may hold parts this screen does not make (a quote, a photo). They show as fixed rows that can
  be moved or removed, and are saved back untouched.
- A post's body becomes a thing the editor can change: `/body` on the post, set whole through the existing `set`
  operation, checked by the collection's own rules. The request limit for this one route rises to 64 KB (the limit a
  proposal already has).
- A new post is live once published, as other added items are. Its date is today's.

### 7.5 A price is a price

- A text field whose whole value is one price ("$45", "$1,200", "from $750", "$12.50 each", "45 €") is a **Price**. The
  card shows the words around the number as they are and lets the owner type only the number, with the number
  keyboard. The format is kept: the sign and its side, the separators, and the number of decimals.
- A change of more than half asks once: "That's a big change: $45 to $450. Is that right?" with **Yes, $450** and **Fix
  it**. It never blocks.
- The rule is one import-free module (`src/pristine/price.ts`). Catalog prices keep their own screens (build of 20
  December); a price in a catalog piece opens that screen at the price.

### 7.6 New sections (PR 4b, through the block gate, PROCESS rule 16)

- **Price list** (`price-list`): a heading, and items with a name, a short line and a price. Serves services with
  prices, a menu and a price list.
- **Special offer** (`offer`): a small line, a headline, a line of text, an optional button, and a last day. After its
  last day the build leaves it out, and it is one of the moments in 6.4. The last day shows on the page ("Ends December
  26") and can be tapped. An ended offer is treated like a hidden section: a build that carries Edit mode marks
  leaves the stand-in bar, "Ended December 26", with **Change the last day** and **Remove**.
- **Before and after** (`before-after`): pairs of two photos with a caption each side and a line under the pair. No
  slider and no script.
- **We're hiring** (`hiring`): a headline, a line, a list of open jobs (a title and a line each) and a button. An owner
  turns it on and off with Hide and Show again.
Each gets its definition, example, component, a place on `/blocks` and on the sample page, and a design critique at
1440 and 390.

### 7.7 Reviews, behind a switch that starts off

`editor.editMode.reviews` (default `false`; Grant decides). Off: as today, a new review is a request to Huston Logic.
On: **Add a review** opens a form: what they said, their name, and an optional line for who they are. Save needs a
ticked box: "These are a real customer's words and they said I can use them." The words are never rewritten by AI: no
suggestion, ask or plan step is offered a review's words, and the plan's `add_doc` keeps refusing reviews.

### 7.8 Events

**Add an event** asks for a date (with an optional time), a name and a line. A past event falls off on its own (6.4).

## 8. Parts 2, 5 and 6

### 8.1 Quick changes (PR 3)

- Opened from the bar and from the owner home. Its heading is "What do you want to do?". At the top is the ask line
  ("Say it in a sentence…", with the microphone); under it, the jobs, in the owner's words, most common first.
- The list is the jobs file (4.2). A site reorders it, or hides a job, with `quickChanges` in
  `src/content/quick-changes.json` (a list of job ids; absent means the file's own order). A later build adds a job by
  adding an entry.
- **Only jobs this site can do.** Each job names what it needs (`needs`): for example hours shown on a live page, a
  gallery, a menu that is not fixed, reviews switched on, booking, the catalog, gift cards, photo uploads, a blog. The
  Worker works the answers out once from the site's files and settings (`worker/editor/edit-mode/capabilities.ts`); the
  demo does the same from its own files.
- **Straight to the right place.** A job names where it goes (`go`): a screen (Closed or different hours; Announcement;
  Hours; Business at phone, email or address; Write a post; Add an event; New page; Style; Switch page at the menu
  names), or a thing on a page (the first gallery's Add photos; the reviews' Add a review; the price list), in which
  case the editor goes to that page, scrolls to the thing and opens it. A job that needs the owner to point (fix some
  words, swap a photo, change a price or a button) closes the screen and shows the hint on the things of that kind:
  "Tap the photo you want to change."
- The owner home lists the same jobs as links, `/owner/edit?job=<id>`, which open Edit mode with that job's screen open.

### 8.2 The site asks, the owner says yes (PR 7)

- Nudges are made by code, never AI: `src/nudges/` (import-free; the rules, and `holidays.ts`, one list per country, US
  first, with fixed dates and "fourth Thursday of November" rules). The Worker, the demo and the monthly note use the
  same rules.
- The nudges, in order: a public holiday within 14 days with no special hours for it ("Thursday is Thanksgiving. Are you
  closed?" with **Yes, closed**, **No, open as usual**, **Not now**); a draft left unpublished for a day ("You have 3
  changes waiting." with **Publish them**); an announcement or event that has ended and still shows, or a date written
  on a page that has passed ("Your Home page says 'Open house March 3'. That date has passed." with **Show me**); hours
  not confirmed in six months ("Are these hours still right?" with **Yes** and **Change them**); a site with a gallery
  and no new photo in 90 days ("Got a photo of recent work?" with **Add photos**).
- At most two at a time. **Not now** hides one for 30 days. A one-tap answer makes a draft (closed for the holiday) or
  opens the right screen; **Yes** to the hours and **No, open as usual** only record the answer. What is remembered is
  kept in `EDITOR_KV` under `nudge:` (for the site: the day hours were last confirmed, the day a photo was last added,
  "open as usual" for a holiday; for each owner: snoozes); the
  six-month and 90-day clocks start the first time the rules run on a site, so nobody is nagged on day one.
- Shown on the owner home (a card above the tiles) and as one quiet line above the bar when Edit mode opens. The line
  goes when answered, and never covers a sheet.
- The monthly note gains one line, "Worth a look", from the rules that need only the site's files (a coming holiday
  with no special hours, an announcement or event that has ended, a passed date on a page). It cannot see drafts or
  answers.
- `editor.editMode.nudges` (`enabled`, default `true`; `country`, default `"US"`). No email is sent.

### 8.3 Pristine by construction (PR 8)

Each rule has one home and a test. `docs/EDITING.md` lists them all.

| Rule | What the editor does | Home |
| --- | --- | --- |
| A photo is sideways | Turns it upright | the photo pipeline (browser), the upload conversion (Worker) |
| A photo's file is huge | Scales it before upload where the browser can read it | the photo pipeline |
| A photo is the wrong shape for its slot | Picks what shows around the subject, and shows it cropped before it is used | `src/pristine/focus.ts` |
| A face would be cut off | Centres on the face where the browser can find one | the same |
| A photo is too small | One line before it is used; the owner decides | `src/pristine/photo.ts` |
| A new photo kept an old description | One line in Looks good: "New photo, old description. Still right?" | Looks good |
| Doubled spaces, spaces at the ends, line breaks, pasted formatting | Tidied as the words are saved | `src/pristine/words.ts` |
| ALL CAPS | One line: "This is all capitals. It reads as shouting." with **Use normal capitals** | the same |
| Placeholder brackets left in | One line: "This still says [[Hero headline]]." | the same |
| Words too long for the spot | The limit (5.2), and a measure of the real element at 390 and 1440 px wide: one line when it runs past its box or past the lines its kind allows ("This headline runs to 5 lines on a phone.") | `src/pristine/fit.ts` and the measure pass |
| An empty required line | Cannot be saved (today's rule) | the validator |
| A button's address does not answer | One line in Looks good with **Fix the link** | `worker/editor/edit-mode/looks.ts` |
| A phone number or email that is not one | One line at save; an email that cannot be an email is refused (today's rule) | `src/settings/business-facts.ts` |

- **The measure pass.** The site forbids being put in a frame (`frame-ancestors 'none'`), and that stays. So for each
  changed page the editor takes the page's HTML (its own, or fetched for another page), takes the scripts out, keeps
  the site's style sheets, puts the draft's words in by their marks, and writes it into two hidden frames of its own
  making (`srcdoc`), 390 and 1440 px wide. It measures each changed element: does it run past its box, and how many
  lines is it. The lines a kind allows are in `src/pristine/fit.ts` (a headline, a button, a name, a price). The frames
  run no script and send nothing. PR 8 starts with a small proof that this works under the site's real headers in
  Chromium; if it does not, the pass measures at the width the owner is on and says so.
- **Links.** The Worker checks each changed outside address once (https only, a 5 second wait, at most 10 per pass,
  inside the 25-call budget). The demo checks only links to the site's own pages and says so.
- **Looks good** runs when the owner presses Publish. All quiet: straight to the change list. Otherwise "Before you
  publish" lists each warning in one line with a one-tap fix, and **Publish anyway** is always there. Warnings never
  block. The existing hard stops stay the only blocks.
- **Publish is calm:** one button, the change list in plain words, "About five minutes. You can close this.", and the
  small celebration when live.

## 9. Always true, and how each is proved

- **Tap edits never call AI and never cost a credit.** The new AI paths are four, each a button the owner presses, each
  through the existing meter (`take` before the call, `refund` only on no answer), `askKey`, the per-minute cap and the
  request's single KV write: **Shorten it for me** (1; the suggestion call, given the typed words), **Describe them for
  me** (1 per 6 photos; a strict tool that returns one description per photo, each checked by the alt rules), **Tidy it
  up** (2; a strict tool that returns a title, a summary and body parts, checked by the collection's rules), and
  special hours as a tool of the existing first call (no new call). All use the site's `model`. Describe: one call per
  6 photos, each photo at 768 px or less, each call charged just before it runs; descriptions already back are kept if
  a later call fails. Tidy: notes of up to 6,000 letters, about 4,000 tokens out, a 60 second wait, told never to add
  facts; longer notes are refused in plain words before any charge. Worker tests with the fake AI prove the meter for
  each; a browser test proves a tap edit makes no ask request.
- **Visitors' pages carry nothing new.** Each PR compares a production build with `main`'s, file by file
  (docs/CLOUD-RUNS.md). With Edit mode off: every page and every script is the same, and the one style sheet may grow
  only by the rules of the new sections (listed in that PR), since the site has one style sheet for all its sections.
  With Edit mode on: pages may gain only `data-hl-*` marks. `/_timed.json` is a file no page links. Lighthouse numbers
  are unchanged.
- **Try-it saves nothing and spends nothing**, and shows every new flow on the sample page with prepared answers marked
  "Sample". The existing no-writes test covers each new flow.
- **No editor request passes 25 outgoing calls.** Every new route gets a scenario in `call-budget-routes.ts`.
- **Mouse and keyboard** do everything touch does: each new flow has a 1280-wide spec, by keyboard alone.
- **Owner words.** Every new word an owner sees is listed under "Needs your eyes" in its pull request.
- **Mocks and the fake AI only.** STATUS says what only a real phone or a real site can prove, as a walk for Grant of
  under ten minutes.

## 10. Proving it with first-time owners (Part 7)

- A simulated owner is a fresh agent that gets one sentence in an owner's words ("We're closed Friday for the holiday"),
  a persona, and screenshots of the sample page at 390 px from the rig (4.3). No docs, no code, no hints. It chooses
  where to tap from the picture alone, says what it expects before each tap, and says when it is unsure.
- Three personas at least: **hurried** (taps the first thing that looks right), **cautious** (reads everything, fears
  breaking the site), **not technical** (knows a phone, not websites; words like "sheet" or "section" mean nothing).
- Recorded per session: taps, wrong taps (a tap that had to be undone, closed or backed out of, or that opened
  something the task did not need), backs, hesitations in the agent's own words, and done or gave up. The main session
  judges each from the log and the final draft, not from the agent's own verdict.
- Before a PR is called done, the jobs it changes are run by all three. Trips are fixed and the jobs run again. At the
  end every job in section 11 is run by all three, until every job in tiers 1 and 2 is done by all three with no wrong
  tap. The before-and-after table goes in `docs/STATUS.md`.
- Then one design critique at 390 and 1440 and one accessibility review of the whole branch (keyboard, screen reader
  names, reduced motion, 44 px targets), as PROCESS rule 5 says.

### 10.1 The baseline round, on `main` (22 December)

Three simulated owners (hurried, cautious, not technical) did eight jobs on the sample page with today's editor: 24
sessions. Taps and wrong taps are in the order hurried, cautious, not technical.

| # | Job | Done | Taps | Wrong taps | Where they tripped |
| --- | --- | --- | --- | --- | --- |
| 1 | Closed this Friday | 3 of 3, but as words in another place | 6, 7, 9 | 2, 3, 4 | All three tapped the announcement first: "Huston Logic can change it for you" |
| 2 | Saturday closes at 4 | 0 of 3 | 10, 8, 11 | 6, 4, 7 | A tap on the hours: "part of the section's design, so they can't be changed here", with no way on |
| 4 | Change the headline | 3 of 3 | 4, 4, 4 | 0, 0, 0 | None; all read past the greyed ask box and the samples to find Text |
| 5 | Swap a photo | 3 of 3 | 9, 9, 10 | 2, 2, 3 | "Photo added" with the Save step cut off below; closing lost it; found again under Pick from your files |
| 7 | New phone number | 3 of 3 | 3, 3, 5 | 0, 0, 0 | "Text" read as a text message by one |
| 11 | Add a team member | 3 of 3 | 17, 13, 18 | 9, 4, 6 | Add showed only after a tap on empty space, then New; the new person was not drawn on the page |
| 13 | Add a question | 2 of 3 | 8, 20, 21 | 6, 4, 5 | The same; the new question came as a copy of the last one |
| 17 | Change a button's words | 3 of 3 | 4, 4, 4 | 0, 0, 0 | The tile "Button" did not say it changes the words |

Seen in most sessions: nobody was sure a change was kept ("1 change, only in this tab", "I don't know what a tab is");
a tap on the sheet's handle did nothing; the header's Menu button opened the editor, not the menu; a sheet's lower
buttons were cut off. Each is answered in sections 5 and 7 and in the plans for PRs 2, 4 and 5.

## 11. The jobs, their budgets and today's numbers

Budget = taps from "Edit mode is open" to "saved as a draft", not counting typing, picking a file, a date or a time.
A tap into a text box counts. A tier 1 job meets its budget by its taps, or by one sentence in the ask line (the
brief's words). "Today" is measured on `main` by the harness in PR 1 (filled in by that PR). "Path" is the way in the
editor that the harness measures; other ways in are named where they are shorter.

| # | Job | Tier | Budget | Today | After PR 2 | After PR 5 | Path after build 12 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Closed or different hours for a day | 1 | 2 | cannot | cannot | cannot | One sentence ("We're closed Friday"). By taps: Quick changes, the job, Save (3); from the owner home: the job, Save (2); from a nudge: Yes (1) |
| 2 | Regular hours | 1 | 2 | 3 | 2 | 2 | Tap the hours, Save |
| 3 | An announcement with an end date | 1 | 2 | cannot | cannot | cannot | Tap the announcement, Done (2). A new one: Quick changes, the job, Save (3); from the owner home: the job, Save (2) |
| 4 | Fix or change some words | 1 | 2 | 4 | 2 | 2 | Tap the words, Done |
| 5 | Swap a photo | 1 | 2 | 4 | 2 | 2 | Tap the photo, Choose a photo |
| 6 | Change a price | 1 | 2 | cannot | cannot | 2 | Tap the price, Done |
| 7 | Phone, email or address | 1 | 2 | 3 | 2 | 2 | Tap it where it shows, Done |
| 8 | Add photos to a gallery | 2 | 3 | 11 | 8 | 4 | Add photos, Save |
| 9 | Add a review (switch on) | 2 | 3 | cannot | cannot | 4 | Add a review, the tick, Save |
| 10 | Add, change or remove a service | 2 | 3 | 11 | 7 | 3 | Add a service, Next, Done; remove: the handle, Remove |
| 11 | Add or remove a team member; a bio or photo | 2 | 3 | 5 | 5 | 3 | Add a team member, Save; remove: the handle, Remove; a bio: tap, Done |
| 12 | A special offer with an end date | 2 | 3 | cannot | cannot | 2 | Tap its words, Done; its last day: tap the date, Done. A new offer section: More, New, the section (3) |
| 13 | Add a question and answer | 2 | 3 | 11 | 7 | 3 | Add a question, Next, Done |
| 14 | Write a post | 2 | 3 | 6 | 6 | 4 | Add a post (or Quick changes, Write a post), Save |
| 15 | Add an event | 2 | 3 | 6 | 6 | 3 | Add an event, Save |
| 16 | Change a menu or price-list item | 2 | 3 | cannot | cannot | 2 | Tap the item's words or price, Done |
| 17 | A button's words or where it goes | 2 | 3 | 4 | 2 | 2 | Tap the button, Done; where: tap, Where it goes, a page |
| 18 | Where "Book now" goes | 2 | 3 | 4 | 3 | 3 | Tap the button, Where it goes, a page |
| 19 | Social links | 3 | 4 | 4 | 4 | 4 | Quick changes, Social links, Save |
| 20 | Add a video by its link | 3 | 4 | 5 | 5 | 3 | Add a video, Save |
| 21 | Replace a PDF | 3 | 4 | cannot | cannot | cannot | Tap the button, Where it goes, Choose a file. Not on the sample page (it has no PDF); proved on the owner rig |
| 22 | Hide a section and bring it back | 3 | 4 | 4 | 3 | 3 | Tap the section, Hide; Show again (1) |
| 23 | Towns or areas served | 3 | 4 | 4 | 4 | 4 | Quick changes, Areas served, Save |
| 24 | Rename, add or reorder a menu link | 3 | 4 | 4 | 4 | 4 | Quick changes, Menu, a name, Save |
| 25 | A new page from a design | 3 | 4 | 6 | 6 | 6 | Quick changes, New page, Save |
| 26 | The About story | 3 | 4 | 4 | 2 | 2 | Tap the words, Done |
| 27 | "We're hiring" on and off | 3 | 4 | cannot | cannot | 3 | Tap the section, Hide; Show again (1) |
| 28 | A before-and-after pair | 3 | 4 | cannot | cannot | 4 | Add a pair, pick two photos, Save |
| 29 | Days that cannot be booked | 3 | 4 | cannot | cannot | cannot | Not built here: booking is off in the template and its settings are a chat task. Quick changes shows the job only with booking on and sends it to the ask line with the words filled in |
| 30 | A catalog piece or its price | 3 | 4 | cannot | cannot | cannot | Tap the piece, the price, Save (build of 20 December) |
| 31 | Gift card amounts | 3 | 4 | cannot | cannot | cannot | As 29: shown only with gift cards on; goes to the ask line with the words filled in |
| 32 | Logo, colors or a new look | 3 | 4 | 3 | 3 | 3 | Quick changes, Colors and look, a look |
| 33 | A page's title and description for search | 3 | 4 | 4 | 4 | 4 | Quick changes, Search text, Save |

Where a job cannot meet its budget by every path, the path that does is named, and the others are as short as the
design allows. Jobs 29 and 31 are not built as screens: their features are off in the template, mocked only, and each
has its own chat tools; they are queued.

**Today's screens and choices (22 December, main).** For the jobs that can be done: taps, screens seen (each new sheet,
card or dialog) and the most choices on one screen, from `npm run report:taps`. 21 of the 33 jobs can be done today and 7
meet their budget (19, 22, 23, 24, 26, 32, 33), none of them in tier 1. No tier 1 job can be done by a sentence: the
demo's ask line is off. An added list item starts as a copy of the last one, so jobs 8, 10 and 13 count replacing the
copied words (job 8 is 7 without the new photo's caption). After PR 2 the same 21 jobs can be done and 13
meet their budget: 2, 4, 5, 7, 17, 18, 19, 22, 23, 24, 26, 32 and 33 are at or under it; the rest wait for PRs 3 to 6. No tier 1
job can be done by a sentence in the demo yet: its ask line runs only the free commands.

| # | Taps | Screens | Most choices | Taps after PR 2 | Screens | Most choices | After PR 3 | Screens | Most choices |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | cannot | - | - | cannot | - | - | 3 | 2 | 20 |
| 2 | 3 | 2 | 47 | 2 | 1 | 46 | 2 | 1 | 27 |
| 3 | cannot | - | - | cannot | - | - | 2 | 1 | 6 |
| 4 | 4 | 3 | 13 | 2 | 1 | 5 | 2 | 1 | 5 |
| 5 | 4 | 3 | 13 | 2 | 1 | 7 | 2 | 1 | 7 |
| 7 | 3 | 2 | 12 | 2 | 1 | 4 | 2 | 1 | 4 |
| 8 | 11 | 8 | 13 | 8 | 4 | 15 | 8 | 4 | 16 |
| 10 | 11 | 8 | 13 | 7 | 4 | 15 | 7 | 4 | 16 |
| 11 | 5 | 3 | 13 | 5 | 3 | 15 | 5 | 3 | 16 |
| 13 | 11 | 8 | 13 | 7 | 4 | 15 | 7 | 4 | 16 |
| 14 | 6 | 3 | 13 | 6 | 3 | 15 | 6 | 3 | 16 |
| 15 | 6 | 3 | 13 | 6 | 3 | 15 | 6 | 3 | 16 |
| 17 | 4 | 2 | 13 | 2 | 1 | 5 | 2 | 1 | 5 |
| 18 | 4 | 2 | 13 | 3 | 2 | 5 | 3 | 2 | 5 |
| 19 | 4 | 2 | 47 | 4 | 2 | 47 | 4 | 2 | 20 |
| 20 | 5 | 3 | 13 | 5 | 3 | 15 | 5 | 3 | 16 |
| 22 | 4 | 2 | 13 | 3 | 1 | 8 | 3 | 1 | 8 |
| 23 | 4 | 2 | 47 | 4 | 2 | 47 | 4 | 2 | 20 |
| 24 | 4 | 3 | 13 | 4 | 3 | 8 | 4 | 2 | 20 |
| 25 | 6 | 3 | 13 | 6 | 3 | 8 | 4 | 2 | 20 |
| 26 | 4 | 3 | 13 | 2 | 1 | 5 | 2 | 1 | 5 |
| 32 | 3 | 2 | 33 | 3 | 2 | 33 | 3 | 2 | 33 |
| 33 | 4 | 3 | 13 | 4 | 3 | 8 | 4 | 2 | 20 |

After PR 3, with the hours screens of PR 4 and the short screens the first-time owners asked for, 23 of the 33 jobs can be
done and 16 meet their budget. New page is 4 taps (was 6). Closed or different hours is 3 by Quick changes (the day is not a
tap) and one sentence does it alone. 19, 23, 24, 25 and 33 are measured by way of Quick changes, 32 by its Style tile under
"Everything else". The tiles are on the Quick changes screen itself, under "Everything else", not behind a row: a row would
have made Style one tap longer (4 taps).

**After PR 4** (22 December). The three jobs it is about, from `npm run report:taps`; 15 of the 33 jobs now meet their budget.

| # | Taps | Screens | Most choices | How |
| --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 26 | Tap the hours, A day off or different hours, Save; or the one sentence "We're closed Friday" alone, which is how it meets its budget |
| 2 | 2 | 1 | 26 | Tap the hours, Save (46 choices before: the hours have a screen of their own) |
| 3 | 2 | 1 | 6 | Tap the announcement, Done; its last day is in the same card |

Social links and Areas served (19 and 23) keep their 4 taps; the most choices on their screen went from 47 to 29.

**After PR 5 (lists, on the page).** With PR 4 merged in, 29 jobs can be done and 25 meet their budget. Jobs 6, 9, 12, 16, 27 and 28 can be done for the
first time. Two of the jobs this pull request changed stay one tap over: 9 (a review: the box for their name and the tick are each
asked for on purpose; the path in the table left out the tap into the second box) and 14 (a post, which PR 6 rebuilds). Job 8 is 4
until PR 6.

| # | Taps after PR 5 | Screens | Most choices |
| --- | --- | --- | --- |
| 6 | 2 | 1 | 5 |
| 8 | 4 | 1 | 4 |
| 9 | 4 | 1 | 6 |
| 10 | 3 | 2 | 3 |
| 11 | 3 | 1 | 5 |
| 12 | 2 | 1 | 5 |
| 13 | 3 | 2 | 3 |
| 14 | 4 | 1 | 6 |
| 15 | 3 | 1 | 9 |
| 16 | 2 | 1 | 5 |
| 20 | 3 | 1 | 5 |
| 27 | 3 | 1 | 7 |
| 28 | 4 | 1 | 5 |

**After PR 6 (many photos at once, and a whole post).** The same 29 jobs can be done and 27 meet their budget. Job 8 adds three
photos: Add photos, Describe them for me, Save. Job 14 types the title, taps into the post, types it and saves; the summary fills itself
with the post's own first words, and shows, until the owner types one. Still over: 9 (a review) and 25 (a new page).

| # | Taps after PR 6 | Screens | Most choices |
| --- | --- | --- | --- |
| 8 | 3 | 1 | 6 |
| 14 | 3 | 1 | 12 |

## 12. Pull requests, in order

| PR | Part | What |
| --- | --- | --- |
| 1 | 0 | This spec and the code map; the sample page; the jobs file; the harness, `report:taps`, the budget tests with today's ceilings; the owner rig. No editor screen changes |
| 2 | 1 | Tap it, change it: sections 5.1 to 5.4, the owner-words check and sweep |
| 4b | 4 | The four new sections (independent of the editor; built beside PR 2) |
| 3 | 2 | Quick changes and the owner home's job links |
| 4 | 3 | Hours, closures, announcements, the timed file and the rebuild timer |
| 5 | 4 | Add on the page, item handles, prices, events, the reviews switch |
| 6 | 4 | Many photos at once, and the whole post |
| 7 | 5 | Nudges and the note's "Worth a look" line |
| 8 | 6 | Pristine rules, Looks good, calm publish |
| 9 | 7 | The final first-time-owner run, the critique and the accessibility review's fixes, STATUS and the port list |

Every PR: the docs it changes (`docs/EDITING.md`, `docs/EDITING-LANES.md`, `docs/BLOCKS.md`), a "Needs your eyes" line
with its new owner words, an `Owner note:` line, every required check green on GitHub (rule 18), auto-merge queued, and
its jobs' ceilings lowered. A plan per PR is in `docs/superpowers/plans/2026-12-22-edit-mode-build-12-pr<N>.md`, written
before that PR is built.

**How the code is laid out, so parts can be built side by side.** The editor's script is one 7,650-line file. New
screens are written as their own layer files (`worker/editor/edit-mode/layers/<name>.ts`, each a script string spliced
into the editor at a marker, the way the free commands and the ask box are), with the demo's side in
`worker/editor/edit-mode/try-it/layers/<name>.ts`. Rules that the Worker, the demo and the build share are import-free
modules under `src/` (`owner-words`, `jobs`, `special-hours`, `timed`, `pristine`, `nudges`). Only PR 2 rewrites the
core of the script.

**Models** (Grant's brief): the main session writes the spec and the plans, reviews, and judges the owners. Every
implementer, docs writer and simulated owner is a subagent on Opus or Sonnet, named in the call.

## 13. Calls made here, for Grant to check

1. The sample page `/blocks/sample` is new; the brief said "the /blocks try-it", which has no editable sections.
2. A scheduled rebuild through a deploy hook, not the edge (section 3). It needs one secret per site, so it is built up
   to the secret and queued.
3. Typing past a limit is allowed and Done explains; today it is blocked at the last letter.
4. A swapped photo keeps its old description and is saved at once (the budget is 2); Looks good asks if it still fits.
5. A new list item starts with grey stand-in words, not a copy of the last item.
6. Jobs 29 and 31 (booking days off, gift card amounts) go to the ask line, not to new screens.
7. Quick changes by its list is three taps for a closure; a sentence, the owner home and a nudge meet the budget of 2.
8. Nudges are on by default with Edit mode; the country is "US".
9. "Review and publish" becomes "Publish"; "Format" becomes "Bold"; counts are in "letters".
10. New asks cost: Shorten it for me 1, Describe them for me 1 per 6 photos, Tidy it up 2.
11. After two builders read this file (22 December), these were settled and written in above: the measure pass uses
    frames of the editor's own making, never the site's pages in a frame; the demo's ask line runs free commands; a
    tier 1 job may meet its budget by one sentence; a new item is held in the browser until Done; a list that requires
    photos together costs one tap more; the same-words question comes after the save, not before; collection items
    show Remove only; dates can be tapped; the rebuild secret is optional and the timer keeps no memory; Take it down
    removes the announcement's link too; a closure replaces a showing announcement and says so; the shared validator's
    sentences stay and Edit mode checks first in owner words; "nothing new for visitors" allows a new section's own
    style rules.
