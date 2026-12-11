# Edit mode, build 5 (FR-26): the tap sheet and phone polish, design

Date: 2026-12-11. Status: built in this run, off by default (it is part of Edit mode, `editor.editMode.enabled: false`).

## Goal

Grant tried try-it mode on an iPhone (Safari, address bar at the bottom). It worked but did not feel easy: the text being
typed sat under Safari's bar and the keyboard's bar, a tap on an image that is part of a section's design did nothing,
and nothing said that sections and the page could change too. Build 5 redesigns how Edit mode is used, for the owner's
editor and try-it mode alike, without changing what it can do: the operations, the Worker's checks, the change list,
publishing, undo, credits and caps are builds 1 to 4's (docs/superpowers/specs/2026-12-10-edit-mode-build-1-design.md to
...-build-4-design.md). The one Worker addition is the suggestion route (P6), which is an ask with a fixed instruction
and reuses the ask's meter, provider and checks.

## Decisions

**P1. One tap, one sheet.** Any tap on the page (or Enter on a focused field or section mark) opens one sheet from the
bottom of the screen: a native `dialog` opened with `showModal()` (focus is held in it, Escape closes it, the page is
inert to screen readers while it is open), styled as a bottom sheet with a nearly clear backdrop, so the page stays in
view. A tap on the backdrop closes the sheet and opens it again for the thing under the finger: the sheet is never
stacked. The sheet has a grab handle and a **Close** button; Escape, the phone's Back (one `history.pushState` per open,
`popstate` closes it) and a downward swipe on the handle or header (more than 80 px, or a fast flick) close it. Focus goes
back to the tapped thing. The tapped thing is outlined while the sheet is open (`data-hl-target`: a 3 px accent outline
over a white halo, so it shows on light and dark pages) and scrolled to sit above the sheet.

**P2. What the sheet holds, top to bottom.** About six rows at first glance, no scrolling for the basics:

1. The tapped thing in plain words, as the sheet's heading: "This headline", "This paragraph", "This button",
   "This question", "This answer", "This photo", "This phone number", "This email address", "This address line", "This
   hours note", "These words" (from the element and the field's pointer and label).
2. Its likeliest actions, likeliest first. Words: **Change the words**, then suggestions (P6), then **Something else**
   (the free ask, aimed at the tapped thing's section). Photo: **Swap photo** (opens the file chooser at once), **Choose
   what shows** (the five crop choices), **Change its description**. Button: **Change the words** (its link stays a chat
   task: no operation changes a link). A same-site link that is not a field: **Go to this page**.
3. **This section: <its name>** and **This page**, two disclosure buttons (`aria-expanded`) that open in place, one at a
   time. This section: **Add a section below**, **Move up**, **Move down**, **Remove**, **Change this section** (the ask,
   aimed at the section, only when the ask box is on). This page: **Add a section** (after the last section that is not
   a closing one), **New page**, **Your new pages** (one row each), **Change this page** (the ask, whole page). A refused
   action stays focusable (`aria-disabled`) with its reason under it, as build 4's bars did.

A tap on empty space, a form control, or anything that is not a field opens the same sheet with This section open at the
top. A tap outside every section (the header or footer, not a business detail) opens This page.

**P3. A tap never does nothing.** A thing that cannot change still opens the sheet and says why in one line: an image
built into a section ("This photo is part of the section's design, so it can't be changed here."), words built into a
section ("These words are part of the section's design, so they can't be changed here."), the header or footer ("This is
part of every page. Huston Logic can change it for you."), a removed section is not tappable (its strip is). With the ask
box on, **Change this section** follows, and its "needs Huston Logic" answer carries build 2's **Send to Huston Logic**;
there is no other Send route, and adding one would be a new capability, so none is added. A tap inside a `summary` that
is not a field opens and closes it as usual.

**P4. The page looks like the page.** Build 4's per-section bars and **+ Add a section after ...** buttons are removed
(their actions are in the sheet). What stays on the page: a new section's dashed outline and a moved section's dotted one,
each with a small tag ("New, not published", "Moved") drawn in the editor's overlay with `pointer-events: none`; a
removed section's folded strip with **Take back** (the one in-flow mark); a draft new page's strip (Back, Discard this
page). Each section gets one quiet mark in the overlay: a 44 px button named "Section 2 of 6: Highlights" that is
clipped out of sight until it has keyboard focus, so keyboard and screen reader users reach every section, and the page
looks unchanged. Photos lose their "Change photo" buttons: an image field gets `tabindex="0"` and a hint ("Press Enter to
change this photo"), and opens the sheet. The bar keeps Editing, the count, Show before, Review and publish, Discard,
Exit, Undo and Drop last ask; New page, Your new pages and Ask move into the sheet.

**P5. Typing that is never covered.** On a touch screen (`(pointer: coarse)` or the tap's `pointerType` is touch or
pen), **Change the words** opens a card fixed to the top of the screen: a second `dialog` (the sheet closes first, so one
at a time) with the field's name, a `textarea` holding the raw text (`**` for bold; 16 px so iOS does not zoom;
`enterkeyhint="done"`, Enter is Done, line breaks are stripped on input and paste), the counter from 80 % of the limit,
**Bold**, **Done** and **Cancel**. The page shows the words live underneath, painted with build 1's `renderText`, and is
scrolled so the edited words sit just below the card. The card follows `visualViewport.offsetTop` (`resize` and `scroll`
events), never the keyboard's height, so it stays at the top with the address bar at the top or bottom, the keyboard's
own bar showing, or Android Chrome's resizing viewport. Done saves through build 1's draft route; a refusal shows in the
card. With a fine pointer and a real keyboard, **Change the words** keeps build 1's typing in place and its toolbar.

**P6. Suggestions first, then a free ask.** Only while the ask box is on (`BOOT.ask`) and credits are left. For a text
field in a section (not a document, not a photo description), the words part shows chips that fit the field: a headline
(an `h1` to `h3`, or a pointer ending `/title`, `/heading` or `/headline`) **Punchier**, **Shorter**, **Friendlier**, **Fix
typos**; a button label **Punchier**, **Shorter**, **Fix typos**; any other words **Shorter**, **Friendlier**, **Fix typos**.
A chip calls `POST /owner/edit/ask/suggest` `{ page, pointer, style }` (`style`: `shorter`, `friendlier`, `punchier`,
`typos`). The Worker resolves the field from the same field list the state answer uses (an existing or a new section),
takes the owner's draft value or the live one, runs the ask's checks and meter (the per-minute cap, then month and day
credits, before the AI call; build 2's refund rule) and makes one Messages call with two strict tools:
`offer_options { options: string[] (1 to 3) }` and `cannot_do_here { reason }`. The instruction is code-written (never
owner text); the field's words go inside `<page_data>`; the system is build 2's (voice guide, content rules). Each option
is kept only if it is a string on one line, within the field's limits, with no `[[`, no `<`, and not the current words.
Answer: `{ ok, outcome: "options", options, credits }`, or `cannot` (`reason`), `unusable`, `refused` (`problems`),
`no-credits`, `too-fast`, `unavailable`, as for an ask. One suggestion is one credit however many options it returns.
Nothing is saved: the options show in the sheet, and picking one saves it through build 1's draft route (all of build
1's checks), shows it on the page as unpublished and closes the sheet. **Something else** opens the free ask in the sheet,
aimed at the tapped thing's section ("About: This headline, in Highlights"); a new section, which the ask cannot aim at,
gets the whole page. AI off, no key, or no credits: no chip and no ask row show, and with no credits one quiet line says
when they come back. Never a scripted or fake suggestion. Try-it's demo ask gets the same: `POST /api/try-it/ask` with
`suggest: { pointer, style }` in place of `ask` (same origin, Turnstile, the rate limit and the meter, as T9), for
fields in the page file.

**P7. Pleasant, not a game.** Feedback within a tenth of a second on every tap (the sheet opens with no request; a busy
control says "Working on it" at once; buttons press in on `:active`). The sheet springs up (320 ms, an ease with a small
overshoot); a saved change pops (a short accent glow around it); the bar celebrates once when a change reaches live (a
small burst of dots and "Live! Change N is on your site."). No points, streaks, badges, levels or sounds. Under reduced
motion every movement is off and the words and marks stay.

**P8. The editor's own look.** One fixed palette, apart from the site's brand (the boot's colors are no longer used by
the editor's chrome): text `#1f1b2d`, muted `#4b4560`, surface `#ffffff`, soft `#f3f0ff`, lines `#d9d3ea`, the accent
violet `#6d28d9` (7.1:1 on white) and `#5b21b6`, warnings `#b42318`, good news `#067647`. Rounded controls (12 px, pills
for chips), `system-ui` type, plain friendly words. Marks on the page use the accent over a white halo, which passes 3:1
on light and dark pages.

**P9. The first hint.** The first time Edit mode starts on a device (`localStorage` `hl-edit-hint`), a pill above the bar
says "Tap anything to change it." It goes on the first tap or key press and does not come back.

**P10. Try-it mode (STATUS 42).** `out/_try-it/sections.json` pieces gain `fields` (build 1's field list for the piece's
example, each with its value), so the demo lists a new section's fields and its words can be tapped; the try-it layer
answers `/blocks/@<id>/content<field>` saves by the same rules, and a new page's hero headline holds the page's name.

**P11. Images an owner cannot change.** `src/site-blocks/README.md` and `docs/BLOCKS.md` say that an image the owner
should be able to change must be an `image` field in the block's definition. `npm run report:fixed-images` lists, from
the built pages, every `<img>` inside a section that no field marks, by page and block type, so a site build can see what
an owner will not be able to tap. A report, not a gate (a site may mean some images to stay).

## What does not change

The Worker's routes and checks other than P6's two additions, the draft, the operations, the change list, publish,
undo, credits, caps and the loader. With Edit mode off a production build is byte-identical to `main`; with it on,
visitors' pages gain nothing (the editor files are served only to the signed-in owner or the try-it tab).

## Tests

`worker/editor/suggest*.test.ts` and `worker/try-it-ask.test.ts` additions (fake AI: options, limits, credits, refund,
cannot, attacks, off means 404). `tests/a11y/` Edit mode specs move to the sheet; `tests/a11y/edit-mode-sheet.spec.ts`
and `try-it-sheet.spec.ts` walk the proof list at 390 wide and save screenshots. The a11y job runs Chromium; the same
specs run in WebKit with `npm run test:sheet` where WebKit is installed (P12).

**P12. What a browser test cannot prove.** Playwright's WebKit is not iOS Safari: it has no on-screen keyboard, no
bottom address bar and no keyboard accessory bar, so it cannot show where iOS puts a fixed card while typing. The hand
checks are listed in docs/EDITING.md ("Check it on a real phone").
