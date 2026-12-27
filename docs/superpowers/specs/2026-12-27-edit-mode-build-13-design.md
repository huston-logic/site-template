# Edit mode, build 13: ask for anything

Date: 2026-12-27. Source: Grant's brief of 27 December ("Edit mode build 13, ask for anything"), written after he used
the editor as the owner of hustonlogic.com on 26 December. Builds 1 to 12 still hold except where this file says
otherwise. The empower-and-warn rule (build 7) holds. Status: design; each part is built in its own pull request
(section 12). The code map of build 12 (`2026-12-22-edit-mode-build-12-code-map.md`) is still the map; four reading
passes of 27 December add to it and are quoted where they matter.

## 1. What this is for

An owner should never feel fenced in. Anything the owner can do by tapping, the AI does when asked, in the owner's own
words, several jobs in one sentence. When something truly cannot be done, the editor does the part it can, says what is
left, and one button sends that part to a person, who is told at once. And nothing an owner publishes can fail a check.

**Goals.** (A) An owner's change never fails a check, and if one is stopped anyway nobody is left wondering. (B) One
list of operations for tapping and asking, with no "can't" that stands alone. (C) A request reaches a person by email.
(D) Format, not just Bold. (E) One name for the AI and one for a person. (F) "Build it for me" built for real, proved
against mocks, ready for Grant's ten minutes of set-up. (G) Proved with tap budgets, first-time owners and prompts run
by real models.

**Not goals.** No change to the safety design: the AI returns only fixed operations, never code or raw HTML; every
change is a draft until Publish; the same checks, the quality guard, the credit meter and the 25-call budget apply. No
new dependency. No account, secret, DNS, payment, required check, threshold or owner-only path is touched: each of
those is a `.proposed` file and a line under Needs Grant. No default model changes.

**Anti-goals (a failure even if it works).** A tap edit that calls AI or costs a credit. Editor code in a visitor's
page. A screen with two ways to reach a person, or with "Ask AI" and "Send to a person" side by side and no line under
each. An undo line that quotes half a sentence. A review written or rewritten by the AI.

## 2. What was found

Each fault of 26 December was traced before any design. F1 was run; F2 to F6 were traced to the lines that produce
them and are pinned by a failing test first in the pull request that fixes each.

| # | Fault | Found | Cause |
| --- | --- | --- | --- |
| F1 | Grant's published change failed a required check | Yes, and it is two failures, not one. On `change/owner-pvhdck9k` (an announcement and one closed day): `check` fails on "the shipped notice.json passes and shows nothing"; and `a11y` fails in two of six groups on `edit-mode-hours.spec.ts`, "where no page shows hours...", because that test opens the site's real Home, which now shows an announcement | Tests of the code read the site's own content. The browser suite does it throughout: its shared helpers derive the headline, the second section and the other page from the real page files, and 89 spec files use them |
| F1b | His change then vanished | The bar said "Change 137 stuck. It did not go live, so the page is back to how visitors see it." The draft had been emptied at publish and the stuck state then dropped the copy it kept, so the words existed only in the open pull request. Nobody was told; the open pull request blocks his next publish | `editPublished` and `editState` (drafts.ts); `status.ts` detects a failed check only while the owner's page is open |
| F2 | The text bar offers only "Bold" | `wordActs` (script.ts) builds Done, Bold, Cancel. Build 10's design said "Format"; only the type's name survived | `FORMAT_ALLOWED = ["bold"]` |
| F3 | "Send", "Send to Huston Logic" and "Send this to Huston Logic" on one screen | After `cannot_do_here` the answer screen holds the ask line's **Send** (asks the AI again), **Send to Huston Logic** (sends the held ask) and **Send this to Huston Logic** (opens a second request) | Three buttons added by three builds |
| F4 | A request opened an issue and nothing else | No email exists anywhere in the editor. After a send the box keeps its words and the second button stays, so a second tap opens a second issue (135 and 136) | `sendToUs`, `requestFeature` |
| F5 | Three plain asks refused | The first call's tools are `change_text`, three section tools, `special_hours`, `ask_owner`, `size_up` and `cannot_do_here`, whose own description tells the model to refuse links, list items, settings and other pages. A post's title is never offered: the ask reads only the page's own section fields, never a document. No tap adds a button either: an empty optional button has no element to tap | `ask/provider.ts`, `ask/contract.ts` `PLAN_STEPS`, `ask/service.ts` (no `docs`), `fields.ts` |
| F6 | "Undid: your ask: should say "test4". Anywhere on the pag…." | The step's label is "your ask: " plus the owner's words cut at 39 characters mid-word, then "…", then the sentence's own full stop | `askLabel` (ask/service.ts), script.ts `stepHistory` |

Also found: the words `/owner` shows for a stuck change are the chat's ("Withdraw it first (ask me to undo change
N)"); a check that never finishes, or a pull request that is green but never merges, is never called stuck; the demo
shows no person button at all after a "can't"; the plan cannot write the words of a list item or a section it adds.

## 3. Approaches

**Keeping an owner's change from failing a check.**
(a) *Fix each test that pins content* as it is found. Needed, and done for the unit tests, but 89 browser spec files
lean on the real pages and no reading finds every assumption (a hidden first section, a renamed page, a headline in
bold).
(b) *Tests of the code run on content the owner cannot change; checks of the content run on the real content.* The
browser tests of the editor run against a frozen copy of the site's content (a snapshot in the repo); the page scans
and Lighthouse run on the real content, which only has to be valid, accessible and fast.
(c) *Skip the editor's tests on an owner's pull request.* Fastest for the owner, but a required job cannot tell an
owner's change from a developer's without the workflow's help, and that is an owner-only file.
Chosen: (a) and (b) together, with (c) written up as a `.proposed` workflow change for later. (b) makes the fault
impossible rather than unlikely, and needs no spec rewritten.

**Proving it.** (a) *In memory:* apply every change and run the validator. Fast, but it would not have caught F1.
(b) *A real copy:* make a copy of the site as a busy owner would leave it, and run the real checks on the copy. Chosen:
(b), with (a) as its first, fast stage. A copy of hustonlogic.com builds in 27 seconds (measured), so it fits inside
the checks that are already required.

**Letting the AI do more.** (a) *Add the missing steps to the two lists* (the first call's tools and the plan's
steps). (b) *One list:* every way the draft can change is one entry that names its tap and its AI step, or the written
reason it has none; the tools, the plan, the checks, the busy owner and the docs are all made from it. Chosen: (b).
(a) is how the two lists drifted apart.

**When the ask is about more than the thing tapped.** (a) *Always a second, bigger AI call* (today's medium ask: five
credits). (b) *The first call returns the steps; the editor says them back and waits for one tap.* No second call, one
credit, and the say-back lists exactly what will change, because it is made from the steps and not from the AI's
summary. The bigger call stays for asks that reach across the site. Chosen: (b).

**Buttons.** (a) *A field of each section,* drawn by the section where its design wants it. (b) *Drawn by the page
frame under every section.* Chosen: (a). (b) lands outside the section's own layout and cannot sit under the words of
a two-column section.

## 4. Part A: an owner's change never fails a check (pull request 1)

### 4.1 Fix F1 and sweep

**Already in `main`:** while this design was being written, another session of Grant's merged pull request 149 ("An
owner's own edit can no longer fail the site's checks", 27 December, 08:08 UTC). It fixes F1 in the unit tests, moves
the tests that need exact content onto the template's own examples in `worker/editor/fixtures/`, makes four browser
specs read what the site has now, and adds a guard, `scripts/owner-edits.mjs` with its test: a copy of the site gets
hand-written owner edits, and the content check and every test that reads live content must pass on it. It runs in
`npm run test:scripts`, which no required check runs, and by its own description does not cover sections taken out
or moved. This build keeps that guard and builds around it: what follows is what is still to do.

- `notice.test.ts` keeps "the shipped notice.json is valid" and tests "an empty notice shows nothing" on its own
  fixture. Every other pin found by the four sweeps of 27 December (one report per repo) is fixed the same way: the
  test brings its own fixture, or asserts consistency (the generated fonts file matches the brand file) instead of a
  value. The shared seed of the editor's tests stops reading the site's forms registry.
- **The rule, enforced:** a new unit test reads every test file and fails on an import or a read of an owner-writable
  file (the editor's own write list: page files, item files, form files, the settings files, the generated palette,
  fonts and forms registry) unless the file is on a short allow-list, each line with its reason ("validity only").
  The message says what to do: use a fixture.

### 4.2 The snapshot: tests of the editor run on content the owner cannot change

- `tests/site-snapshot/` holds a copy of the owner-writable files as they were when a developer last refreshed it
  (`npm run snapshot:site`). It is a fixture. The template has none (its content is the developer's own); every client
  site gets one at the port, and a port or any developer change to content refreshes it.
- `npm run test:a11y` becomes a small runner, `scripts/test-a11y.mjs`, with the same arguments. It runs the **site
  specs** (the page scans: `site.a11y.spec.ts`, and any spec a site lists as reading the visitor's pages) against the
  real build, as today. Where a snapshot exists it makes a copy of the repo with the snapshot laid over the content,
  builds the copy, and runs every other spec inside the copy, so the built pages, the files a spec reads from disk and
  the rig all see the same frozen content. Each shard does this for its own share; `--shard`, the reports and the
  13-minute cap work as before. Nothing an owner publishes can change what those specs see.
- A site's `playwright.config.ts` names its site specs in one list; a unit test fails if a spec is in neither group.

### 4.3 The busy owner

`scripts/busy-owner.mjs` makes two copies of the site as a busy owner would leave it, and runs the required checks on
them. It is the fuller form of pull request 149's guard and shares its way of copying the site; that guard's
hand-written edits stay as a fast first layer, for the things no tap does (booking settings, a form added by chat).

- **How the copies are made.** The script seeds the editor's own rig with the repo's real files, plays a session
  through the real draft methods (the functions a tap calls), reviews and publishes through the editor's own build, and
  writes what the publish would commit into the copy: the same files, the same generated files, real photo bytes from
  a fixture. Several publishes, each inside the caps an owner has (40 operations, 5 pages, 10 items).
- **Busy** (everything added): an announcement with a last day; a closed day and a day with different hours; new
  regular hours; every text at long but valid words, with every format its field allows; a button added wherever a
  section takes one, one of each kind of destination; every photo swapped; every list grown by a filled item and
  reordered; a post, an event, a team member, a video and an episode added where the site shows them, and a post
  retitled; sections moved and one added to each page; a new page with a menu link; page titles and descriptions;
  phone, email, address and social links; an approved look (where the brand is not fixed).
- **Spare** (everything taken away): every section hidden that may be hidden, every other one removed that may be
  removed; list items hidden and removed down to each list's least; optional words emptied; collection items taken
  out; buttons removed; the announcement down; hours cleared.
- The session is not hand-written: each entry of the one list of operations (section 5.1) says how the busy owner uses
  it and in which copy, and a unit test fails when an entry has neither a recipe nor a written reason. A new ability
  joins the proof by being on the list.
- **What runs, where, with no workflow change.**
  - `check`: `npm run test:worker` holds the busy owner's first stage always (both sessions in memory, the whole-site
    validator on each result), and on GitHub its second: on each copy `check:config`, `typecheck`, `test:worker`,
    `check:content`, `check:design` and `npm run build`, then the site specs with the runner's own Chrome.
  - `lighthouse`: `npm run test:lighthouse` runs Lighthouse as today, then on the busy copy's four heaviest pages with
    the same assertions and three runs each. All of its pages is a job of its own, in a `.proposed` workflow file,
    because the required job has 15 minutes.
  - An owner's own publish (a head branch that starts `change/`) runs the first stage only: the proof is about the
    code, and an owner's publish must not get slower.
  - Locally `npm run check:busy` runs everything; `npm run check` gains the unit and build stages.
- **A time budget, measured first.** The second stage may add at most 6 minutes to `check` on the largest site
  (`check` has 15 and uses under 3 today). It is timed on the template and on hustonlogic.com before the wiring is
  settled. If it does not fit, both builds and every unit and content check stay in `check`, and the page scans of
  the copies move to the `.proposed` job. The copy's own `test:worker` never starts the busy owner again.
- A failure names the copy, the check and the change that broke it, and the copy is kept for a look.

### 4.4 If a change is stopped anyway

- **What stopped means:** a required check finished red; no check started in 30 minutes; a check has not finished in
  45; every check is green and the pull request is still open 15 minutes later; or the pull request was closed
  unmerged by someone else.
- **The owner sees,** in the bar and on `/owner`: "Saved. It isn't live yet. Something on our side stopped it, Huston
  Logic has been told, and you don't need to do anything." The page looks as it does while any change is going live
  (the changed words and photos stay on it, marked not live); it is never rolled back. Words and photos can still be
  changed; adding, moving and removing say "Your last change isn't live yet. You can change words and photos now;
  adding and moving wait until it is." A second publish waits with the same plain words.
- **Nothing is lost.** At publish the whole draft as it was (words, sections, lists, items, new pages) is kept beside
  the change's number (`editpending:<ownerKey>`, the draft's own 30 days), not only its word edits as today. It is
  dropped when the change is live. If the change is withdrawn (**Undo last change**, which stays, in the owner's
  words on `/owner`, not the chat's) or its pull request is closed by anyone, every change in it comes back into the
  draft as unpublished changes, under any newer edit of the same thing.
- **Closed by someone else** is not "stopped": the pull request can never go live. The owner reads "Huston Logic took
  your last change back before it went live. It is in your changes again: publish when you like.", publishing is free
  again, and Huston Logic gets the same email with that reason.
- **Huston Logic is told at once,** by one email through the site's existing sender: the site, the change's number and
  title, each stopped check by name, and links to the pull request and the check. Sent once per change (a mark in
  `EDITOR_KV`). The address is the new setting `editor.agencyEmail`; left `null` it is the site's own email, as the
  brief says. On a client's site that is the client's own inbox, so `npm run check:config` warns (it does not fail)
  while the editor is on and the setting is `null`, the set-up steps in `docs/EDITING.md` name it, and when no email
  could be sent the screen says "Saved. It isn't live yet. Something on our side stopped it." and nothing about who
  was told.
- **At once, with nobody watching:** the state is read when the owner's page polls, and by a timer every 5 minutes
  while the editor is on (`worker/editor/watch.ts`, called from `scheduled`; the timer's line in `wrangler.jsonc` is
  generated and joins the 15-minute timer's where both exist). `scheduled` tells the two apart by the timer's own
  expression, so the 15-minute jobs (bookings, payments, the timed rebuild) run exactly as often as before. A check
  asks GitHub only while a change is in flight.
- When the stopped change is fixed and merges, the owner's bar says "It's live." as for any change.

## 5. Part B: ask for anything the editor can do

### 5.1 One list of operations (`src/edit-mode/abilities.ts`)

Import-free, read by the Worker, the tests and the docs. One entry per thing the draft can do:

```
{ id, does (owner's words), tap: [how a tap does it], ask: { step } | { free } | { never: "reason" },
  busy: { copy: "busy" | "spare", recipe } | { none: "reason" } }
```

- `tap` names real things: a layout action, a draft pointer family, a route. The draft code exports its own lists of
  those (`LAYOUT_ACTIONS`, the families `locate` accepts, the draft-changing routes), and a unit test fails when one of
  them is on no entry, when an entry's step is not a step, when a step is on no entry, or when an entry has neither a
  step nor a reason of at least 20 characters. That is the test the brief asks for.
- The first call's tools, the plan's steps, `runSteps`, the busy owner and the table in `docs/EDITING.md` are made
  from this list.

### 5.2 The steps

One vocabulary for the first call and the plan. Every step runs through the draft method its tap uses, so it meets
the same checks, limits and quality guard, and lands as a draft change.

| Step | Does | Tap twin |
| --- | --- | --- |
| `change_text` | New words for any offered field: a section's words, a button's words, a photo's description, a list item's words (a new one's too), a post's, event's, team member's, video's or episode's words wherever the page shows it, a page's title, description and menu name, the business name, phone, email, address lines, hours note and area served | the typing card, the screens of Business and Search text |
| `set_day` | A day for a date field: an offer's last day, an event's start | the day card |
| `set_photo` | One of the owner's files in a photo field, with its description; or only which part shows (top, middle, bottom, left, right) | Choose a photo, Choose what shows |
| `add_section` | A section of an offered design, with words for its own text fields | New, Section |
| `move_section`, `remove_section` | As today | the strip, More |
| `hide_section`, `show_section` | Hide and bring back | Hide, Show again |
| `set_design` | One of the section's designs | How this part looks |
| `add_item` | A new list item filled with real words | Add, on the page |
| `remove_item`, `move_item`, `hide_item`, `show_item` | By the item's number in its list | the item's three dots |
| `add_button` | A button under a section's words: its words, where it goes, its look | Add a button (new, 5.4) |
| `set_button` | An existing button's words, where it goes or its look | the Button screen |
| `remove_button` | Takes a button out | the Button screen (new) |
| `add_doc` | A post, event, team member, video or episode | Add, on the page |
| `remove_doc`, `restore_doc` | Takes an existing one out of the site (it stays in the files) and puts it back; this is what "hide" means for these | the item's three dots |
| `set_announcement` | The announcement's words and last day, or takes it down | the announcement's card |
| `set_closure` | A closed day or different hours for certain days, and whether to say so at the top | Closed or different hours |
| `set_hours` | The regular week | the Hours screen |
| `set_social` | A social link, or takes one out | Social links |
| `set_menu` | Puts a page in the menu or takes it out, renames it, moves it earlier or later (tap gains the last three; refused with one line where the menu is fixed) | the Menu screen |
| `new_page` | As today | New page |
| `set_look` | One of the approved looks | Colors and look |
| `set_color`, `set_font` | A brand color (the contrast check stays the hard stop) or a font from the curated list | Style |

**Where a button goes** is one shape for a button, a link in words (section 7) and the picker: a page of this site; a
spot on a page (a section; the editor gives that section an address when it has none); a phone number; an email; one of
the owner's files; an outside address that passes the link check; the booking link where the site has one; and, only
where try-it mode is on, a page of this site in demo mode ("the demo": the page's address with `?try-it`, which the
link check already allows).

**What one `do` may touch:** this page's sections, lists, buttons and the documents it shows; every site-wide setting
(the announcement, hours, facts, social links, looks); any page's place in the menu; and any collection item by name,
to take it out or put it back. A new page, and the words of another page or of a document this page does not show, go
to the bigger call, because only it is given their fields.

**Putting back something taken out earlier:** `restore_doc` reaches items taken out in an earlier publish too. The
tap twin is new: a collection's Add screen lists "Taken out" with **Put back** on each.

**The shape of a tool.** On the two models the editor uses, one request may hold at most 20 strict tools, 24 optional
values and 16 values that may be empty (a union with null), counted across all its tools; past that the request is
refused ("Schema is too complex for compilation"). Today's plan tool declares 21 may-be-empty values, so **Build**
may be refused on a live site today: nothing here could test that without a key, and it is on Grant's list to try.
From this build the plan call uses the same small tools as the first call (each with the page it is about, plus
`new_page`) in place of `make_plan`'s one wide step, and every tool has only required keys with no unions: a key a
call does not use holds `""`, `0`, `false` or `"none"`. A unit test builds every request the Worker can send and
counts strict tools, optional keys and unions against those limits. The Worker still checks every call itself and
never trusts a shape because it was strict.

**No step, with the reason on the list:** publishing, discarding and undoing something live (only the owner's own
button publishes); Undo and Redo (typed in the ask line they are free commands and use no credit); a review's words
(the planned exception: the AI never writes or rewrites one; it may take one out by the person's name, and a review's
words are still never sent to it); the voice (it tells the AI how to write, so the owner sets it); the logo (it is
judged by eye on the page); adding a file (the AI uses the owner's files and cannot make one); catalog pieces, prices,
gift cards and booking settings (their own switched-off features; the percent price ask exists); the quick questions
(already one tap); "Change it everywhere?" (the AI names each place itself).

### 5.3 The first call

- **What it is given.** Always the whole page, never only the tapped section: its sections by number (kind, design,
  hidden or not, whether a button fits), every field with an id, its limit and the format it allows, lists and their
  items, buttons and where each goes, and every post, event or other document the page shows, with its fields. The
  tapped field or section is marked. Then the site: every page's path and name and whether it is in the menu; every
  collection's items by name; the announcement, the hours and special days, the facts, the approved looks, the owner's
  files. Then today's date and a calendar of the next 28 days with their weekdays, so "this Saturday" is read, not
  worked out. Over its size cap the far sections are shortened; the tapped section never is. All of it is data inside
  tags, never instructions, as today.
- **Its tools:** one small tool per kind of step, and the reply may call several of them, in order: one call is one
  step, at most 8 in a reply. The steps of 5.2 are grouped so a request never holds more than 18 strict tools:
  `change_text` (words, and days of date fields), `set_photo`, `add_section`, `section` (move, hide, show, remove,
  design), `add_item`, `item` (remove, move, hide, show), `button` (add, change, remove), `add_doc`, `doc` (take out,
  put back), `set_announcement`, `set_closure`, `set_hours`, `set_social`, `set_menu`, `set_style` (a look, a color,
  a font), and three that are not steps: `leave_out`, `ask_owner`, `size_up`. `cannot_do_here` is gone.
  - `leave_out`: one part no step can do, as one plain sentence, with its kind: `build` (needs something new built)
    or `person`. The reply may hold steps and `leave_out` calls together. Below, `left` means those parts.
  - `ask_owner` gains `choices` (0 to 4 short answers the owner can tap). It stands alone: a reply with a question
    changes nothing.
  - `size_up` as today, alone, for a job that reaches across pages or needs many steps (`medium`), something that
    does not exist (`big`) or accounts and outside systems (`huston`).
  - Below, "a `do`" means a reply made of step calls.
- **The tap is a hint, not a fence.** The model is told that "this" means the tapped thing, and that an ask which
  names something else ("the bottom link", "the try it yourself section", "the blog post about prices") is about that
  thing. It is never told to refuse because of where the tap was.
- **Say it back before changing more than was pointed at.** The Worker decides, not the model: if every step is about
  the tapped thing (or, with the whole-page chip, there is one step), the change lands at once with the tour and Undo,
  as today. Otherwise the steps are held for 15 minutes and the screen says "Here is what will change:", one line per
  step written by the editor from the step itself ("Saturday, January 2: close at 2:00 pm", "A new button under “Try
  it now”: “See the demo”, going to Home in demo mode"), then **Do it**, **Change my ask**, **Cancel**. **Do it** makes
  no AI call and costs nothing more.
- **One blank.** When a `set_closure` step has different hours and no time, the say-back asks for it in place: "What
  time do you close on Saturday, January 2?" with four time chips made from the regular hours and a time box. Tapping
  a chip fills it and does everything: one tap. Any other missing detail is `ask_owner`, now with chips.
- **Several jobs in one sentence** are several step calls in one reply. The named test: "We're closing early this Saturday,
  and add a button under 'Try it now' that takes people to the demo." gives a `set_closure` (Saturday, no closing
  time, say so at the top) and an `add_button`; the say-back lists both and asks the time; one tap lands the special
  hours, the announcement and the button as one Undo step. One credit, one AI call.
- **Never a bare "can't".** Steps and `left` together: the steps land (said back first where 5.3 says so), then
  "I couldn't do 1 part: <the sentence>." and one button, **Send to a person**, which sends only that part (section 6).
  When big builds are on and the part's kind is `build`, **Build it for me** comes first and **Send to a person**
  second, each with its line (section 9). With nothing but `left`, the screen says what it is and offers the same.
- **The bigger call** (`size_up` medium, then **Build**, five credits) is unchanged in shape and uses the same steps,
  for up to 5 pages and 40 steps, with every page's fields and every document's. It also fills what it adds.
- **The demo's own AI** (`/api/try-it/ask`, off everywhere today) keeps its small set: rewording and one question.
  Anything else it answers as `left`, and the demo says "On your own site, the AI does this too." The browser applies
  the demo's answers, so the full steps are not rebuilt there.
- **Credits and budget.** A `do` is one credit however many steps it holds. The meter, the per-minute cap, the single
  KV write per key and the 25-call budget are unchanged; the larger context is read from the request's one site read.
  A new call-budget scenario covers a `do` with 8 steps and a held say-back.

### 5.4 Buttons are content (through the block gate, PROCESS rule 16)

- A library section declares `buttons: "row"` or `buttons: { none: "reason" }`; the registry check fails a library
  section with neither. `"row"` gives the section a field `buttons`, a list of at most two (its words, where it goes,
  its look), drawn by one shared component, `ButtonRow`, where that section's design wants it: under its words. A
  section that already has its own button (hero, photo and text, offer, hiring, latest posts, the closing call) keeps
  it and takes a row of at most one more, so no section shows more than two. No row: the two form panels, booking,
  gift cards, the quote builder (their own button is the action), the catalog (its cards are), the post list, the
  policy text. An absent or empty row draws nothing: every page is pixel-identical.
- The first button's look is the site's filled button, the second its text link, unless the owner picks otherwise.
- **By tapping:** a section with room shows **Add a button** in its three dots and in More; it opens the Button
  screen with the words box and **Where it goes**. An existing button's screen gains **Remove this button**.
  **Where it goes** offers every kind in 5.2, each as one plain row.
- A site's own sections get the same field with one line in their definition; the gate for them is a report
  (`npm run report:buttons`), not a failure, so a port never breaks.
- The showcase shows the row on two sections' examples and on its own "every section with a button row" strip, so the
  marks test, the dark palette and the accessibility scan cover it without every new section starting with two
  placeholder buttons.

### 5.5 A post's title, where the post is listed

On the blog list and on Home's posts, a tap on a post's title types that post's title (it is already the document's
field; the list marks it now), and the card says one line: "This changes the post's title everywhere it shows. Its
address stays the same." The same holds for the other collections' names.

### 5.6 Testing the prompts without a key

- `npm run asks:cases` writes, for each ask of a corpus (`tests/asks/corpus.json`: the owner's words, the page, what
  was tapped, and what must be true of the draft afterwards), the exact request the Worker would send: the system
  text, the message and the tools.
- A Haiku subagent (first calls) or a Sonnet subagent (plans) is given that request and nothing else, and answers
  with the tool call. `npm run asks:judge` runs each answer through the real Worker code on the rig and checks the
  draft against the case. At least 40 asks in an owner's own words, with F5's three and the named sentence; the
  prompts and tools are changed until all pass, and the corpus and the answers are kept as fixtures.
- Those answers are the prepared answers of the demo's samples, the first-time-owner rig and the film: a prepared
  answer is only ever one a real model gave to that exact request.
- Needs Grant lists which model each kind of ask uses and what a stronger one would cost per ask.

## 6. Part C: a request reaches a person (pull request 4)

- A request still opens its labelled issue. The Worker then emails Huston Logic at once (`editor.agencyEmail`, else
  the site's own address): the owner's words, the page, what was tapped, what the AI said was missing, the issue's
  link. The owner (the signed-in address) gets a short copy: their words and "Grant replies within two business days."
  Both go through the site's existing sender, plain text, with fixed subjects; the owner's words are quoted as data.
  Proved against mocks; one real test is listed for Grant.
- **One screen.** The request screen is a box holding the words (the ask, or only the part that was left) and one
  button, **Send to a person**, with its line. The separate note step is gone: the box is the note.
- **After sending** the screen changes: "Sent to Huston Logic. Grant replies within two business days, by email to
  <the owner's address>." The box and the button are gone. The same words are never sent twice within ten minutes:
  the Worker keeps the last request's fingerprint for 600 seconds and answers a repeat with the same sent screen, no
  second issue, no second email, no second count against the five a day.
- A failed email never fails the request (the issue is the record); it is logged by a fixed name and the sent screen
  then leaves out "by email".

## 7. Part D: Format (pull request 3)

- The text bar says **Format** in place of Bold. It opens one row: **Bold**, **Italic**, **Link**, **Accent** where
  the site's design has a second voice, and for paragraphs **List** and **New line**. A field shows only what its
  design allows; nothing is greyed out. A field with one choice shows that button alone.
- **What a field allows** is a preset in its definition: `heading` (bold, and accent where the site has one), `line`
  (bold, italic), `paragraph` (bold, italic, link, list, new line), or none (button words, names, prices). Library
  sections are annotated; a site's own section defaults to `line`.
- **With a mouse,** selecting words shows the same row beside the selection. Cmd or Ctrl with B, I and K work.
- **Link** opens the same **Where it goes** as a button.
- **Stored as safe marks, never HTML:** `**bold**` as today, `*italic*`, `[words](where)`, `==accent==`, and in a
  paragraph a line that starts with "- " is a list item and a line break is a new line. `Text` draws them as `strong`,
  `em`, a link (an outside one opens in a new tab with `rel="noopener noreferrer"`), the accent voice, `ul` and `br`.
  The validator refuses a mark the field does not allow and judges a link's address with the link check. A field's
  limit counts the letters a visitor reads, not the marks or a link's address.
- A paragraph that holds no list and no new line produces the same HTML as before; so does every text with no new
  mark. A production build of each site is compared with `main`'s.
- The AI is told each field's marks and may use them; what it writes passes the same validator.

## 8. Part E: one name for each thing (pull request 4)

- **Ask AI** is the button that sends an ask, and appears nowhere else. While it works the screen says "Asking the
  AI…"; when it has changed something the screen says what ("Changed: the headline on Home") and shows it, as the tour
  does today.
- **Send to a person** is the one name for reaching Huston Logic: it replaces "Send this to Huston Logic", "Send to
  Huston Logic", "Ask for a new look", "Ask Huston Logic to do the rest" and the note step's "Send". Never two on one
  screen.
- Where both show, each has one line under it: "The AI changes your draft. Nothing is live until you publish." and
  "Goes to Grant at Huston Logic. He replies by email within two business days."
- "ask", "credit" and "AI asks" become one word, **asks**: "This uses 1 of your asks. 96 left this month."
- **F6.** A step made by an ask is named for what it changed, by the editor: one change keeps that change's own name
  ("headline on Home"); several read "3 changes you asked for". The line is "Undid: 3 changes you asked for." No
  quoted ask, no cut word, one full stop. The demo's twin uses the same function.
- A unit test reads the three scripts and their layers and fails on a retired name.

## 9. Part F: Build it for me (pull request 6)

The design of 13 December (B1 to B9) holds; this build makes the runner real and closes the gaps the reading found.

- **Start.** The Worker opens the issue (label `big-ask`, the owner's words only inside a fenced data block).
- **Build** (the workflow, a `.proposed` file): job 1 runs the code-writing agent on `build/ask-<issue>` with the
  issue's number in its prompt and leave to read that one issue; it cannot run scripts. Job 2, with no secret, checks
  the branch out, writes the generated files the checks need (the block catalog), and labels the issue `big-ask-built`
  (or `big-ask-failed` if either job failed).
- **The pull request is opened by the editor,** not the workflow: it sees the label, checks every changed path
  against the fence (B3) itself and refuses a build that leaves it, then opens the pull request from the build branch.
  A pull request opened by the editor's App starts every required check; one opened by a workflow's own token would
  start none. The editor checks the fence again at the exact head before it says ready and before it merges. The
  required check `big-ask-scope` of B3 stays in the proposal and on Grant's list: both fences, not one.
- **With nobody watching.** A build takes longer than anyone keeps a sheet open, so the 5-minute timer of 4.4 moves
  builds along too (it opens the pull request, notes ready or failed), from one site-wide record of the runs in
  `EDITOR_KV`. Huston Logic is emailed when a build is ready, has failed or was accepted; the owner is emailed once
  when the preview is ready ("Your preview is ready. Open your site's editor to see it.").
- **Design review:** a job named `design-review` on build pull requests: a job with no secret builds and takes the
  change report's screenshots at 390 and 1440; a second, with the key and read-only tools, reads the pictures and
  passes or fails. The runner reads it with the other checks.
- **Ready** means: every required check and `design-review` green, and the preview's `/site-version.json` names the
  pull request's head. The preview link is worked out as the editor does for a look's preview.
- **Accept** adds `owner-accepted`. With `selfServe` off (the first ten builds) that is all, and the owner reads "Sent
  to Huston Logic for a final look". With it on, the editor merges the reviewed head once the rules allow it.
  **Drop** closes the pull request and the issue and deletes the branch.
- **The owner sees** on a big ask's answer, and first on any "can't" whose part is `build`: "Build it for me. This
  uses 1 of your 2 this month and takes about 40 minutes." The sheet can be closed: the bar shows the build's state,
  and reopening shows progress, the preview, **Accept** and **Drop**. Polling is every 30 seconds.
- **Undo** of an accepted build that is live takes the new section off the pages through a normal publish.
- Proved against the fake GitHub, which gains labels, issue state and comments. STATUS holds Grant's click-by-click
  list, about ten minutes, and what a build costs (the estimate of $2 to $5; not measured).

## 10. Part G: prove it

- **Tap budgets** hold; a ceiling is lowered where a job got shorter (adding a button; a request to a person).
- **First-time owners,** three personas on the sample page: every F item as a job, the Format row, a request to a
  person, and ten spoken-style asks answered by the prepared answers of 5.6. No wrong tap and no dead end, judged from
  the saved draft.
- One design critique at 390 and 1440 and one accessibility review of the whole branch.

## 11. Always true, and how each is proved

- **Tap edits never call AI and never cost a credit:** the existing browser test, extended to every new tap (a
  button, a format, a menu move).
- **Visitors' pages carry no editor code:** each pull request compares a production build with `main`'s, file by
  file; the style sheet may grow only by the rules of the button row and the new marks, listed in that pull request.
- **The AI returns only fixed operations:** every tool is strict; `runSteps` knows only the steps of 5.2; a step
  outside them is dropped and said.
- **No request passes 25 outgoing calls:** a scenario for each new route.
- **Try-it saves and sends nothing;** every new flow is on the sample page with answers marked "Sample".
- **Owner words:** every new or changed word is listed under "Needs your eyes" in its pull request.

## 12. Pull requests, in order

1. **An owner's change never fails a check** (Part A, this file, and the first version of the one list of 5.1: each
   entry's tap and its busy recipe; the AI's step joins it in pull request 5). Ported to the three sites at once.
2. **Buttons, links and titles** (5.4, 5.5, the picker, the menu moves).
3. **Format** (Part D).
4. **A request reaches a person, and one name for each thing** (Parts C and E).
5. **Ask for anything** (5.1 to 5.3, 5.6; the busy owner learns the new abilities).
6. **Build it for me** (Part F).
7. **The proof round** (Part G), the docs and STATUS.

2, 3, 4 and 6 are built side by side; 5 follows 2, 3 and 4. The runner of 6 needs nothing from 5; its "first on a
can't" button is wired in after 5 has merged.

## 13. Calls made here, for Grant to check

1. Editor tests run on a frozen snapshot of each site's content; only the page scans and Lighthouse read the live
   content. A developer refreshes the snapshot; an owner never touches it.
2. The busy owner's full run is in `check` and `lighthouse` on developers' pull requests only; an owner's publish runs
   its fast stage. Lighthouse on the busy copy covers four pages inside the required job.
3. A stopped change stays on the owner's page as "not live yet" instead of being rolled back, and a second publish
   waits for it.
4. `editor.agencyEmail` is one setting for both kinds of email (a stopped change, a request).
5. A timer every 5 minutes while the editor is on.
6. An ask that reaches past the tapped thing is said back and applied on one tap with no second AI call and no extra
   credits; the five-credit plan stays for asks across the site.
7. "Hide" for a post, event or person means taking it out (it stays in the files and can be put back).
8. The menu gains add, remove and move by tapping, so the AI can have them.
9. Italic is the browser's slant of the body font (no new font file); the accent mark uses the site's second voice.
10. The note step is folded into the request box.
11. The editor, not the workflow, opens a build's pull request, and checks the fence itself before it does.
12. Colors and fonts can be asked for; the logo cannot.
13. Every tool the AI is given has only required keys with empty values, because of the models' limit on values that
    may be empty; today's **Build** may already be past that limit on a live site (untested: no key here).
14. `editor.agencyEmail` defaults to the site's own email as the brief says; on a client's site the config check warns
    until it is set, and the screen never claims someone was told when no email went.
15. A design review of this file by a fresh reader raised thirteen questions; each is answered in place above
    (what a stopped change keeps, a pull request closed by someone else, the timer and big builds, the demo as a
    destination, which pages one ask may touch, putting back what was taken out earlier).
