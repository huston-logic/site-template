# Edit mode, build 9: fixes from the phone, asks in three sizes, more by tapping, easy sign-in, design

Date: 2026-12-13. Status: built in this run, off by default (part of Edit mode, `editor.editMode.enabled: false`). Builds 1
to 8 (`docs/superpowers/specs/2026-12-10-edit-mode-build-1-design.md` to `...-2026-12-13-edit-mode-build-8-design.md`)
still hold except where this file says otherwise. The empower-and-warn rule (build 7) holds. Four pull requests (PR 1 to
PR 4) and one docs-only pull request (PR 5, two decisions for Grant). Grant's brief of 13 December is the source.

Standing rules for every PR: the top typing card is not changed; with Edit mode off and the new settings off, every page is
pixel-identical to `main` and a production build carries nothing new; the sheet never grows past about half the screen on a
phone and never goes more than two levels deep; keyboard and screen reader users can do everything; targets are at least 44
px; reduced motion is respected; no new dependency; mocks and the fake AI only.

## PR 1: fixes from the phone

**F1. Undo and Redo, for unpublished changes.** The bar gets **Undo** and **Redo** buttons. Each names its step in plain
words: "Undo: headline on Home", "Redo: moved Reviews up" (the accessible name is the same; the visible label may shorten
to "Undo" on a narrow phone with the full words in a `title` and the accessible name).
- The draft keeps a history: `history.undo` and `history.redo`, each a list of steps `{ label, page, at, snapshot }`, where
  `snapshot` is the draft as it was before the step (without its own history). Every route that changes a draft (a field
  save, a section add, move or remove, a new page, a list item, a look, a brand, logo or business save, an ask, a take
  back, Drop last ask, Discard of one row) pushes one step and clears `redo`. Undo restores the newest `undo` snapshot and
  pushes the current draft to `redo`; Redo does the reverse. Snapshots mean no per-kind reverse code.
- A group made by one ask is one step (an ask writes the draft once, or pushes one step for all its writes).
- Caps: at most 40 steps each way (the publish cap is 40 changes); the oldest step drops. Publishing or Discard (all)
  clears both lists. A step whose snapshot no longer fits the published base (the site moved on under it: a published
  change, another device) is refused with "That step can't be undone now: the page changed since." and the lists cleared.
- Labels come from the operation's own label and the page's menu name or path: "headline on Home", "moved Reviews up",
  "new page Pricing", "look Classic in forest green", "your business facts", "your ask: make Home friendlier".
- Routes: `POST /owner/edit/history` with `{ action: "undo" | "redo" }`, behind the same owner checks as every
  `/owner/edit` route, answering the state's `draft` and the new labels. The state answer carries
  `history: { undo: string | null, redo: string | null }` (the next label each way, or null).
- The demo keeps the same history in the tab (session storage), with the same labels and caps.
- Unchanged and still there: the take-back bars (a look's **Take it back**, **Drop last ask**) and **Undo last change**
  (a published change). The docs say, one line each: Undo and Redo step through your unpublished changes in order; a
  take-back bar reverses one look or one ask, even after other changes; **Undo last change** takes back something already
  live, through a new publish.

**F2. Changes, any time.** The bar's count ("3 unpublished changes") becomes a button. It opens the change list in the
sheet: newest first, plain words ("Headline: Fresh bread daily", "Moved Reviews up", "New page: Pricing"), the page each
is on. A row is a link to that page with Edit mode on; on the page it scrolls the changed thing into view and outlines
it. Each row has **Take back** (it reverses only that change, as Discard of one row, and is one Undo step). It is the
same list **Review and publish** shows (one function builds both); Review keeps its old and new words and **Publish**.
With no changes the count is not a button.

**F3. "Switch page".** The **Page** tile is renamed **Switch page**. Its screen keeps **Your pages** first and **This page**
(name in the menu, title and description for search) below; nothing else moves.

**F4. Style that shows and teaches.** Audit every control on **Style** and **Looks** (each swatch, Any color, the three
fonts, the logo, each look, Take it back). Each must change the page at once, with the sheet out of the way enough to see
it: after a pick the sheet lowers to a short peek (its heading, the picked row and **Show the sheet**) for 4 seconds or
until tapped, or the page scrolls so the changed part (the header, a heading, a button) is in view above the sheet. Any
control that cannot show at once is fixed or removed, and the PR says which and why. At the top, **Your style now**: one
line per brand color with where it shows ("Buttons and links", "Focus ring and warnings"), one per font with what it is for
("Headings", "Body text", "Quotes and accents"). At most 12 words a line, no design terms (no "hex", "accent", "token").

**F5. Files I can see.** The **Files** screen lists every upload with a thumbnail (photos; a PDF shows a file mark), its
name, its description and where it is used ("Used on Home, About" or "Not used yet", read from the draft's pages and the
published pages, matched on the upload's path). One line at the top: "Your AI can see these files and their descriptions
when you ask it to use them." The demo's line instead: "Files you add stay in this browser."

**F6. The a11y scan race.** Tests that scroll to the top and then scan wait for the top: `window.scrollTo({ top: 0,
behavior: "instant" })` and wait until `scrollY` is 0 before axe runs. No rule, threshold or timeout is loosened.

## PR 2: asks in three sizes (mock AI only)

**A1. Sizes.** One ask box. The first call goes to `claude-haiku-5-5` (`editor.editMode.ai.model`, default unchanged). In
that one call the AI either does a small ask with the existing tools, or calls a new tool `size_up` with `size`
(`medium`, `big` or `huston`), `understood` (one to three plain lines), and for a medium ask `pages` and `photos` (upload
ids from the files list it was given, at most 6). A small ask never costs two calls.
- Small: one change, or a few on one thing, through existing operations. 1 credit.
- Medium: many changes across sections or pages, using only existing operations and existing section designs.
- Big: needs something that does not exist (a new section design, a restyle past Looks and Style). Said back, then
  **Send this to Huston Logic** with the write-up (A5), until big builds exist (the big-asks design).
- Needs Huston Logic: accounts, domains, payments, outside systems, secrets. Same path as big.

**A2. Say it back before spending.** For a medium ask the box shows "Here is what I think you want:" with the understood
lines, then "This uses 5 of your credits. Build it?" (5 in all; the first credit is already spent reading the ask), and
**Build**, **Change my ask**, **Cancel**. Nothing more is spent until Build. With too few credits left, Build is off and
says how many are needed. The say-back is held 15 minutes (`holdSeconds`); after that Build asks to send the ask again.

**A3. The plan.** On Build, the Worker takes the 4 more credits, then calls the plan model (`editor.editMode.ai.planModel`,
default `claude-sonnet-5-5`) with the ask, the understood lines, the site's page outline (every live and new page: path,
name, sections with their type, variant and field ids and current words, cut at `maxOutlineChars`), the saved voice and
facts (the existing blocks), the files list (id, name, description, where used) and the photos named in A1. It offers one
strict tool, `make_plan`, whose `steps` are only these existing operations: `change_text` (page, field id, words),
`set_photo` (page, image field id, upload id, description), `add_section`, `move_section`, `remove_section` (as build 4),
`add_item`, `remove_item` (in-block lists, as build 6), `new_page` (name, title, description, menu, sections from the
existing designs). At most `maxPlanSteps` (40) steps on at most 5 pages. The Worker checks each step exactly as it checks a
tapped change (the same draft functions and limits). A step outside the list, or one that fails its check, is refused; the
others land. The box then says plainly which parts could not be done ("I couldn't do 2 parts: a new section design for
prices; a link to Instagram."). The plan lands as unpublished changes: one history step, one ask record for **Drop last
ask**, each change in the change list. If the plan call fails (network, a 120 second timeout, no valid plan) the 4 credits are given
back and nothing changes; if it lands nothing (no steps, or every step refused) they are given back and the say-back is gone.
Build is tried at most twice for one say-back (`maxBuildAttempts`), one at a time; `new_page` counts toward the 5 pages;
`remove_item` counts a list as the outline showed it.

**A4. Photos.** A medium ask may use the owner's files. The plan call gets the photos A1 named, at most 6, each downsized
by the Images binding to 768 px on the long side (WebP), as image blocks. Without uploads on, no photos are sent. The plan
writes the description of every photo it places (`set_photo` requires it); the owner can change it on the Image screen.
Cost: a 768 px photo is about 790 input tokens (768 x 768 / 750), so 6 photos add about 4,700 tokens, about $0.009 at Sonnet's price; a
photo ask costs the same 5 credits.

**A5. The write-up.** **Send this to Huston Logic** after a big or huston answer carries: the owner's words, what the AI
understood, the pages and sections involved, and what would need building (`needs`, from `size_up`). The Worker composes the
write-up itself, from what it kept when the AI answered, into one plain-text request of at most 2,000 characters, and sends it
through `POST /owner/edit/ask/send` (the editor's `request_feature`, the same daily cap of 5 as `POST /owner/edit/request`).

**A6. Credits.** `ASK_COSTS = { small: 1, medium: 5 }` in `contract.ts`. Monthly and daily totals unchanged (100 and 30).
Taken on Build, given back if the plan fails. Worst case for one site in a month under the defaults: section A8.

**A7. How each ask ended.** The monthly usage record gets counts of `done`, `question`, `partial` (could not do part) and
`sent` (sent to Huston Logic). Counts only, never words. Shown on `/owner` with the month's credits and cost.

**A8. Worst case.** Recomputed in docs/EDITING.md, "What is sent to the AI provider", from `contract.ts` and the final caps, at
3 characters a token: a small ask is at most about 26,000 input and 3,000 output tokens, $0.0041 at Haiku and $0.082 at Sonnet;
a plan call is at most about 35,000 input (with 6 photos at 790 tokens each) and 8,000 output tokens at Sonnet, $0.150; a
medium ask that works is $0.154 (Haiku first call), so 20 a month is about $3.08. With Sonnet as `model`, 100 small asks are
about $8.20 a month. A say-back can be billed for 2 plan tries while only its first credit stays spent: $0.304, about $30 a
month if every ask did that. The workspace spending limit stays the backstop.

**A9. The demo.** With try-it's AI off, the demo ask box offers three sample asks, each labeled **Sample**, that play
prepared answers from the build (no network): one small (a headline change lands in the tab), one medium (the say-back,
then Build, then several changes land in the tab, one Undo step), one that goes to Huston Logic (the write-up shown, with
"On your own site, this sends your request to Huston Logic."). Typing is greyed out with one line: "On your own site you
type anything here." Nothing is sent or saved. The samples never claim to be a live answer.

**A10. Whose key stays open.** The key lookup is one function, `askKey(env, site)` in `worker/editor/edit-mode/ask/key.ts`,
used by every AI call; it returns the configured secret today. No screen or route lets an owner enter, see or store a key.

## PR 3: more by tapping

**T1. Collection items.** On a list block that shows a collection (posts, team, testimonials, videos, episodes): the
**New** screen offers **Add a <kind>** (title or name first; it is written live by `add_item` at publish, so it is
unpublished until then and shows nowhere before), and the **Section** screen, on an item, offers **Take out this <kind>** (`set_item_status` archived; nothing is
deleted; **Take back** in the change list). T2. **Screens for build 7's queue:** a section's design (the variants its
definition lists, as `set` on `/blocks/<n>/variant`), a video's or episode's link (the embed rules of `src/blocks/embeds.ts`),
and a new page's lists before it is published. Anything with no operation is queued in STATUS.md.

## PR 4: easy sign-in, and the showcase recorder

**S1.** `editor.signInLink` (default `false`): a small footer link "Site owner? Sign in" to `/owner`. It renders only when
`editor.enabled` is true and the build is production on the site's own domain, so it is never a dead link. **S2.** After
sign-in `/owner` leads with one button, **Edit this site**, and a short "Add this to your home screen" tip for iPhone and
Android. When the sign-in has run out, the editor says so plainly and offers **Sign in again**; unpublished changes are
already kept on the site, so nothing is lost. **S3.** `npm run showcase:record` films the try-it editor at 390 by 844 on a
built site (20 to 30 seconds: change a headline; run the sample medium ask; try a look; Undo by its label) and writes an
H.264 mp4, a webm and a poster (under 2 MB together, no sound) plus a still per step, with captions as data in a JSON file,
never burned in. It can be re-run later against a live model (`--live`).

## PR 5 (docs only): two decisions for Grant

Easier sign-in without weakening it (Cloudflare Access session length, one-tap Google beside the emailed code, passkeys,
cost, exact steps for the recommendation), and whose AI key (Huston Logic's or the owner's), each written in
`docs/EDITING.md` with a Needs Grant line. Nothing built.
