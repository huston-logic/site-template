# The site editor

For Huston Logic and for the site owner. The first half says what the editor does. The second half is the setup for one site, and the message for adding it to a client site that already exists.

## What it is

- The site owner changes their own pages by chatting with their own AI app, such as Claude. They sign in once, connect the AI app to the site, and ask for changes in plain words.
- Nothing runs an AI on Huston Logic's side. The owner's AI app does the talking. The site's own Worker does the checking and the writing. A Worker is the small program on Cloudflare that also runs the contact form.
- The AI app talks to the Worker through MCP. MCP is a standard way for an AI app to use tools that live somewhere else. Here the tools read the site and propose changes.
- Each change is written to the site's repository on GitHub as a pull request. The repository is the folder of code and pages for the site. A pull request is a proposed change that joins the site only after its checks pass.
- The editor is off by default. It is turned on for one site with `editor.enabled` in `site.config.ts`, after the setup below.
- The editor works only on the live domain. Previews and local runs do not offer it, so no preview can hold the key that writes to GitHub.
- The owner can upload photos and PDFs on the owner page, then ask their AI app to use them. See Uploads below.

## How a change goes live

1. **Ask.** The owner asks in plain words, for example "Change Friday hours to 9 to 3."
2. **Read the list.** The AI proposes the change. Nothing changes yet. The change list is built by code. It shows the old and new words, block by block, and the AI must show it exactly as it comes back. A long changed part of a post is cut around the change and says so; the address of every new or changed link in it is still listed whole.
3. **Say yes.** The AI publishes only after the owner says yes to that list.
4. **Preview (optional).** The AI can push the change to a preview copy of the site. The preview link is reported as ready only when the preview shows the change.
5. **Publish.** The Worker creates a branch named `change/owner-<id>` and opens a pull request titled "change: <summary>". It turns on auto-merge with squash, which merges the change as one commit once the checks pass. If GitHub says the pull request can merge at once, the Worker merges it directly.
6. **Checks.** The same required checks as any change run: `check`, `a11y`, `lighthouse` and `dependency-review`. CodeQL also runs. The change-scope check and the change report run too, but do not block yet (see Known limits).
7. **Merge and deploy.** Merging into `main` deploys the site through Cloudflare Workers Builds.
8. **Live.** Each build writes its commit to `/site-version.json`, along with `drafts`: `true` when the build includes draft items (any build that is not the production build), `false` for production. When that file names the merge commit or a later one, the change is live.

To check, the owner asks "is it live yet?" The AI asks the Worker, which answers with one of these words:

- `checking`: the pull request is open and the checks are still running.
- `stuck`: the change is open and will not merge on its own. See "If a change is stopped" below.
- `going live`: merged, but the deploy has not reached the site yet. After 30 minutes the answer adds that this is taking longer than usual and that Huston Logic can see it.
- `live`: the site shows the change.
- `stopped`: the pull request was closed without merging.

The first time a change is seen live, the Worker stores the time. Later answers say "live N minutes after your yes".

### If a change is stopped

A change is stopped when a required check finishes red; no check has started 30 minutes after publishing; a check has not finished after 45; every check is green and the pull request is still open 15 minutes after the last one finished; or someone other than the owner closed the pull request without merging it.

- **The owner reads,** in Edit mode's bar and on `/owner`: "Saved. It isn't live yet. Something on our side stopped it, Huston Logic has been told, and you don't need to do anything." When no email could be sent it says only "Saved. It isn't live yet. Something on our side stopped it." The page looks as it does while a change is going live. Words and photos can still be changed; adding, moving and removing wait.
- **Huston Logic is emailed once,** with the site, the change's number and title, why it stopped, and links to the pull request and the first stopped check. The email goes to `editor.agencyEmail`, or to the site's own address (`contact.siteEmail`) while that is `null`, from the site's own sender. It uses the contact form's `RESEND_API_KEY`: there is no new secret. A send that fails is owed (a list of at most 20 in `EDITOR_KV`): the timer tries again, also after that change was closed and another one published.
- **Nothing is lost.** The whole draft as it was published is kept until the change is live (30 days at most). If the owner takes the change back (**Undo last change**, or **Withdraw** on `/owner`) or someone closes the pull request, every change in it comes back into the draft as unpublished changes. A newer edit of the same thing wins. It comes back at the next look at Edit mode, or when the owner taps **Publish**, whichever is first. If it was closed after the owner opened the review, nothing is published and the review says: "Your last change was taken back before it went live. Look at your changes again, then tap Publish." A closed one reads: "Huston Logic took your last change back before it went live. It is in your changes again: publish when you like." The second sentence shows only when that owner's own changes hold it: a change published from chat or from `/owner`, or by another owner, has only the first. What was kept stays under its key, marked as put back, until the next publish or 30 days.
- **With nobody watching,** a timer looks every 5 minutes while the editor is on (`npm run sync:config` writes it into `wrangler.jsonc`). It asks GitHub only while a change is in flight.
- **When it is fixed** and merges, the bar says "It's live." as for any change.

### A save that was stopped

Cloudflare can stop a request on its time limit, and a phone can lose its connection after the request has left. Either way the page gets no answer, and it cannot know whether the change was saved. So:

- Every POST of the editor carries a request id (the header `x-hl-request`, `worker/editor/edit-mode/again.ts`). The draft keeps the last 8 that saved something, in the same write as the change, with the short facts of the answer (a count, the id of what was made). The same id again changes nothing: it is answered from the draft as it is now. A refusal is not kept; it is judged again. The record is no part of a step of Undo, and a discard or a publish leaves it.
- A change writes its step of Undo first and the draft last, so a step whose change never landed is newer than the draft's own newest step, and is left out. Undo and Redo write the draft first.
- The page sends a stopped request once more by itself, 1.2 seconds later, with the same id. Pressed again after that, the same request still has its id. An ask is never sent again by itself, because it counts.
- Stopped twice, it says which it was: **That took too long to save. Try again.** (Cloudflare's error 1102, and 522 and 524), **Something went wrong on our side. Try again.** (any other server error with a page of its own) or **Couldn't reach the site. Check your connection and try again.** What was typed stays where it was typed.
- A publish that was stopped is found by the branch named after its proposal: its pull request is queued if it is still open, the draft is settled, and the answer is that change's number. A photo's id is made from its request id, so it is added, and counted, once. A request to Huston Logic carries a mark in its issue, by which a stopped one is found.

## Edit mode

Edit mode lets the owner change the site by tapping it. The owner taps a piece of text or a photo, changes it, and sees the change on the page before it goes live. Tapping does not use AI. An optional ask box does: the owner types what they want, and an AI makes the edits (see "The ask box" below). Edits from either way run the same checks, show the same change list, publish the same way and have the same undo as a chat change. Edit mode is on by default once the editor is on, so a new client can edit at once. It is off while the editor is off. To keep the editor on without Edit mode, set `editor.editMode.enabled` to `false` (see "Set it up on one site" below). The ask box and uploads stay off by default. A visitor with no account can also try Edit mode in a demo, where nothing is saved (see "Try-it mode" below).

### The rule: empower and warn

Grant decided this rule on 12 December 2026. The editor lets an owner change anything they can follow simple instructions for. Where a change is risky, the editor warns plainly. The owner can always send a request to Huston Logic with **Send to a person**. A limit stays only where it costs AI money, protects visitors (contrast, which is how far apart the text and background colors are, accessibility, and a page that would break) or protects security.

In build 7 this means:

- The logo is changed by tapping **Style**, then **Logo**. The owner no longer has to ask for it.
- A picked font shows on the page at once.
- Approved colors come first. Any other color can be used, with a warning.
- The contrast check stays the one hard stop. A color that is hard to read is not used, and the screen offers the nearest readable shade.
- Previews have no limit an owner can reach.
- The search text fields say why they have their limits.

Every limit that stays, and why, is in the table in `docs/superpowers/specs/2026-12-12-edit-mode-build-7-design.md` (section R1).

### What it does

- The owner opens their own site in Edit mode. They tap a piece of text and type over it, or tap a photo and swap it.
- The change shows on the page, marked as unpublished. **Show before** shows the published words and photos. While it does, one line above the bar says "Showing your site as it was." with a button, **Show my changes**.
- The owner publishes with one button. Nothing goes live before that.
- Unpublished changes are saved on the site, for that owner. They survive closing the browser or changing device. A draft is kept for 30 days after the last change.
- A bar sits at the bottom of the page and says only what matters now. With no changes: **Quick changes**, "No changes yet" and **Exit**. With changes: **Quick changes**, the count ("3 changes"), **Undo** and **Publish**. The count opens **Your changes**, which has the rest under its rows: **Show before** (and **Show my changes** to come back), **See it as visitors will** (the part of that name), **Redo**, **Discard all changes**, **Undo last change** (when a published change can be taken back), **Take back the AI's last change** and **Exit**. With no changes, "No changes yet" is itself a button when something is waiting there (a Redo, or a published change to take back). While a change goes live the bar says "Going live. About five minutes. You can close this." After each save one line above the bar says "Saved. It goes on your site when you tap Publish."; it goes after four seconds. The bar is never more than two rows on a phone.
- **Undo and Redo** step through the unpublished changes, one at a time, in order. Each button names its step: "Undo: headline on Home", "Redo: headline on Home" (the button shows only **Undo**; the step is its name for a screen reader and its tooltip). A step is always said in the owner's words: a post or a person by its name ("title of your post “Fresh bread”"), never a file's name or an address. Undoing a **Take back** says what came back: "Your change is back: headline on Home." **Undo** is in the bar, **Redo** in **Your changes**. A new change clears Redo. The history is kept on the site with the draft, for up to 40 steps each way (the oldest drops). Publishing and **Discard** (all) clear it. A step is refused, and the history cleared, if the page changed since (a published change, another device): "That step can't be undone now: the page changed since." An ask is one step, whatever it changes. In the demo the same history lives in the tab.
- The count in the bar ("3 changes") is a button. It opens **Your changes** in the sheet: one row per change, newest first, in plain words ("Headline: Fresh bread daily", "Moved this part of the page: “What people say”", "New page: Pricing") with the page each is on. A row is a link: on that page it scrolls the changed thing into view and outlines it until the next tap or key. Each row has **Take back**, which reverses only that change (a moved section goes back where it was). It is one Undo step. With no changes, the count is only words. **Publish** shows the same rows, drawn by the same code, without Take back; the old and new words fold under "See the old and new words". **Undo last change** shows rows too (`undo-rows.ts`): what each thing goes back to. Anything else that goes back, with no row of its own, is said as "Page: as it was before the change" (or the item, or the settings), so nothing goes back unsaid. A row whose words changed also carries the old ones (`was`, cut at 120 letters).
- Three ways back, in order of how much they undo: **Undo** and **Redo** step through your unpublished changes in order. A take-back bar (a look's **Take it back**, **Take back the AI's last change**) reverses one look or one ask, even after other changes. **Undo last change** takes back something already live, through a new publish.
- Tapping anything on the page opens a sheet (a panel that slides up from the bottom of the screen). The sheet is for that one thing. It shows what can be done with that thing; everything else is under **More**, or typed into the ask box at its foot. See "How the owner uses it" below.
- **On a computer** (build 10, add-on C): at 1024 px wide or more with a mouse (`(hover: hover) and (pointer: fine)`), the sheet is a side panel on the right, 24rem wide and full height, with the same screens, instead of a bar across the bottom. While it is open the page keeps its width minus the panel (the editor adds right padding to the page, and takes it away when the sheet closes), so the thing you are changing is never under it. A click on the page behind the panel acts on what is there: words get the cursor and the panel closes; anything else opens in the panel. The panel has no handle to drag; Close, Escape and Back close it. Typing stays where the words are (in place with a mouse; the top card for touch or a pen). Moving the mouse over the page outlines, with a dashed line the editor draws itself (`data-hl-hover`, never a change to the site's styles), what a click would pick. The keyboard does everything: Tab to a field, or to a section's quiet mark, and press Enter or Space: words get the cursor (Tab then reaches their buttons, **More** included), anything else opens in the panel; Tab moves inside the panel; Escape closes it and puts focus back on the thing. Enter on a link or a button of the page opens what a tap on it opens, and the two are one stop (`tieLinks`); Ctrl or Cmd and Enter still follow a link. The first Tab stop of the page is "Go to the editing bar". The thing being changed is brought below whatever of the site stays at the top of the screen (`topCover`). Phones are unchanged. Browser tests: `tests/a11y/edit-mode-computer.spec.ts` (1280 by 800, mouse and keyboard).

### See it as visitors will

With changes waiting, the page is covered in the editor's own marks. **See it as visitors will** shows the page with the changes and nothing of the editor: no bar, no ask box, no Add, dots, rings or outlines, and nothing where a hidden or removed thing stood.

- **Where it is.** On the screen before publishing, under **Publish**, and in **Your changes**, beside **Show before**. Typing "preview", "show it as visitors will see it" or a few plain wordings like them does the same, and costs no ask.
- **What stays.** One small bar at the bottom: "As visitors will see it" and **Back to editing**. Escape and the phone's own Back do the same. All three lead back to the same screen, place on the page and button; the check before publishing does not run twice.
- **What works in it.** The menu, folded questions and videos work. A link to another page of the site opens that page in the same view; **Back to editing** there leads home to where the view was opened (the check before publishing then runs once more, because the page was loaded again). A website, a phone number, an email, a file or a form does nothing and says so in one line. Nothing is saved, sent or published, and no AI is called.
- **What it cannot draw.** A few things only the site's own build can draw: a part's new look, the menu's order, a hidden part or item shown again, how some items stand side by side when their number changes, the name beside the © in the footer. The bar names those that apply ("One change shows only once you publish: the menu.").
- **In the demo** it is the same.

For developers: the layer is `worker/editor/edit-mode/layers/visitor.ts`. The room around each section in the editor comes from the renderer's own rule: the build writes it with the section's piece (`pieceSpacing` in `scripts/finish-build.mjs`), so a rhythm only one site has is right there too (`tests/a11y/try-it-spacing.spec.ts` opens every live page). One switch, `visitor`, is read by the drawing functions, so a mark drawn through them later is covered; what is on the page already is taken out step by step and put back in reverse. The view is carried to another page by `hl-edit-visit` in the tab's `sessionStorage`, for at most half an hour. `tests/a11y/edit-mode-visitor.spec.ts` puts one of every kind of change on a page and fails when anything of the editor but that bar can be seen (`editorSeen` in `visitor-support.ts`); a new mark in the page belongs in a `data-hl-strip` host, where that test finds it. Markup the view draws like the site's own (an announcement, a row of buttons, days off) is held to the components by `worker/editor/edit-mode-layers.test.ts`: a site that changed `Notice.tsx`, `ButtonRow.tsx`, `Arrow.tsx`, `PageHero.tsx` or `BusinessDetailsBlock.tsx` changes the constants at the top of the layer too.

### How the owner uses it

1. Open `https://[[Site domain]]/owner` and sign in with the email code. Choose **Edit this site**. Until your first saved change, the first headline in view has a ring and the words "Tap to change" (it takes no taps, and is still under reduced motion).
2. Tap a thing and it is ready to change (build 12). Tap words and the cursor is in them. Tap anything else and one sheet slides up from the bottom, named for what you tapped ("Photo", "This part of the page", "Link" and so on), with its few things to do. Then comes one quiet button, **More**, and the ask box stands at the foot of the sheet. (The opening hours and the logo open a form with its own Save, which has no **More**; the box is there too.) A thing that cannot change is named by where it is, "Top of every page", "Bottom of every page" or "Part of the design"; one plain line says why, with **Send to a person**. A tap on one of the site's own controls (the menu button, the arrow of a question, a play button, a form) does what it does for a visitor.
3. **More** holds everything else. From a thing inside an item it starts with the item's own group, headed by the item's word and its first words (**Question**, “Do you deliver?”), with the item's **Move up**, **Move down**, **Duplicate**, **Hide** and **Remove**. Then, or first when there is no item, comes **This part of the page**, the part the tapped thing is in, with its heading in quotes: **Move up**, **Move down**, **Duplicate**, **Hide**, **Remove** and **How this part looks**. If other things were under your finger, **Something else here?** comes next, then the big tiles, one word each: **Switch page**, **New**, **Files**, **Style** and **Business**, and **Add a question**, **Add a team member** and so on where the section has a list. A button also has **Where it goes** and **How it looks** there, and a photo has **Pick from your files**. **Send to a person** is last. Opened from a thing, its first row is **Quick changes**. The bar's button opens **Quick changes** (below), which ends with the same tiles for the whole page.
4. The ask box is on every screen, for whatever is quicker to say than to tap (see "The conversation on the screen"). Each tile opens its own screen in the same sheet, with a **Back** arrow, the screen's name and **Close**. The sheet never goes deeper: the thing, then **More**, then one screen of its. Screens slide in from the right. With reduced motion on, they appear at once. The screen a tap opens is as tall as what it holds, whatever font the phone uses; only one taller than the phone scrolls. If a screen of **More** is cut off, tap the handle at its top to make the sheet taller; tap it again to put it back. The handle is a button, "Make this bigger", for a keyboard and a screen reader too.
5. With the ask box on, **More** on words in a section also offers quick suggestions: **Shorter**, **Friendlier**, **Punchier** or **Fix typos** (the set fits what you tapped: a headline, a button or other words). Each gives a few choices, usually two or three. Pick one to put it on the page. It is not published until you publish it.
6. To change words, tap them. On a phone or tablet, a card opens at the top of the screen. It holds the words, how many letters are left, **Done**, **Format** (only where the words may be formatted; a button has **Where it goes** there), **Cancel** and **More**, and the ask box under them. A tap outside the card keeps your words, as **Done** does, and opens nothing. Typing or pasting too much is allowed: the count says "12 letters too many", **Done** waits, and one line says why the spot is short. With the ask box on, **Shorten it for me** (1 ask) gives up to three versions that fit; a tap puts one in the box. In the demo it gives one prepared answer, marked **Sample**. **More** and **Send** keep your words first, as **Done** does; if the words cannot be kept, the card stays and says why. The page shows your change underneath while you type. The card shows your words as they will look, never as symbols. **Format** opens one row with only what that spot allows: a heading has **Bold** and, where the brand has a second voice, **Accent**; a line has **Bold** and **Italic**; a paragraph has **Bold**, **Italic**, **Link**, **List** and **New line**. A spot with one choice shows that button alone, and a button's words, a menu name and search text show neither. Select words and press a button (press it again to take it off); with nothing selected it works on the word at the cursor. On a touch screen, tap a word once **Format** is open, or the first and then the last of several, and a line says what is picked. **Link** keeps your words, then opens **Where it goes**; **Take the link off** is there too. In a paragraph Enter is a new line (in a list, the next item; on an empty item the list ends), and **Done** (or Ctrl or Cmd with Enter) keeps the change. On a computer, selecting words also shows the same buttons beside them, and Ctrl or Cmd with B, I and K work. Pasted words are plain text. The site keeps these as plain marks in the words (`src/lib/marks.ts`); you never see them. Press **Done** to keep the change (Enter does the same, except in a paragraph), or **Cancel** (or Escape) to drop it. On a computer with a mouse you type in place, and a small toolbar by the words has the same buttons: **Done**, **Format** where the words may be formatted (**Bold** alone where bold is the only choice), **Cancel** and **More**. The keys work there as in the card.
7. For a photo, press **Choose a photo** and pick one. It is on the page at once, as one unpublished change, with the old description. The sheet then asks "Does the description still fit?" and shows it, with "It is read aloud to people who can't see the photo."; **Describe it** changes it. While a photo goes in, the other two buttons wait; if it fails after you have gone on, the bar says so. A photo that had no description opens **Describe it** straight away: a description is required. Write what the photo shows. **Choose what shows** picks the part to keep (middle, top, bottom, left or right) when the photo is cropped. A photo you added earlier is under **More**, **Pick from your files** (see Files below).
8. For a button, a tap puts the cursor in its words. The card also has **Where it goes**, with the page or address it goes to now; it keeps your words first. **How it looks** is under **More**. **Where it goes** lists this site's pages and every other kind of place ("Buttons and where they go" below); the screen shows where the button goes now. Under **How it looks**, choose **Button** (the filled button) or **Text link**, the two looks this site has. The page shows the choice at once, and it is a change like any other: Undo, the list of changes and Take back all work on it. Choosing the look the button already has is no change.
9. For a section, tap its empty space. The sheet is called **This part of the page**, with the section's own heading under it (never the design's name; the change rows, Undo and the ask chip name a section the same way): **Move up**, **Move down**, **Hide** and **Remove**. One that is not allowed stays there, turned off, and the screen says why. The same four are at the top of **More** on anything inside the section, with **How this part looks** (its design). An item of a list (a question, a step, a photo of a gallery) has three dots at its corner that open the item's own sheet, with the same four; a tap on the empty space inside an item opens it too. See "Lists, on the page". A part that can have a last day and has none (an offer) also has **Give it a last day**.
10. For **Switch page**, **Your pages** lists every live page and each new page you have started, one row each. The page you are on is marked and is not a link. A row goes to that page with Edit mode on and your unpublished changes kept. Under **This page** are three fields on one form screen: **Name in the menu** (when the page is in the menu), **Title for search** and **Description for search**. A menu name shows on every page, so the screen says: "This shows on every page. A change here changes them all." A tap (or Enter) on a link of the menu itself, in the header or the footer, opens that link's own small sheet, **Menu link: About**, with **Go to this page** (not for the page you are on) and **Change its name in the menu**: one box and one **Save**, and the menu shows the new name at once. The code is `worker/editor/edit-mode/layers/menu.ts`; on a site with `fixedMenu` a menu link says Huston Logic can change it.
11. **New** starts with what this site can add, in plain words ("A post or some news", "An event", "A team member", "Photos"): the jobs of Quick changes that add something (`adds` in `src/edit-mode/jobs.ts`), each going straight to its Add. One that would go on another page comes last and says so ("A service, on Services"). Then, **Section** opens the picker of this site's section designs. The new section goes after the section you tapped. If you did not tap a section, it goes after the last section that is not a closing one. **Page** opens the new-page form: a page name, a title for search, a description for search, and whether to show the page in the menu. When the section you tapped has a list, **Item in this list** (or **Add a question** and so on, straight under **More**) adds one more item to its end, the same way as the plain **Add** under the list on the page (see "Lists, on the page" below).
12. For **Style**, the screen starts with the line "This shows on every page. A change here changes them all." Then comes **Looks**. A look is the brand color, the accent color and the three fonts (headings, body and accent), chosen together. **Your look now** comes first. Under it are three or four looks made from the site's approved colors and font list. Each one is drawn as a small picture of real page parts: a heading, a paragraph and a button. One tap shows the whole site in that look at once, on every page, still unpublished. **Take it back** returns the site to the look it had before. **Send to a person** under the looks opens the request screen, with "A new look: " already written in. The rules for looks are in "Looks" below. Then **Brand color** and **Accent color** each show, in this order: **Approved colors**, marked "From your brand's style guide" (the brand's own color and the colors Huston Logic approved for it); then **Other colors**; then **Any color**, a color picker with **Use this color**. A color shows on the page at once. A color that is not one of the approved ones shows one warning: "This color isn't one of your brand's approved colors. It moves your site away from your brand, and it changes every page." A color that is hard to read is marked **Hard to read** and is not used. The screen says why, and offers one button, **Use <color> instead**, for the nearest readable shade. Then the three fonts, **Headings**, **Body** and **Accent**, each open the site's list of fonts for that role. A picked font shows on the page at once. **Logo** opens the Logo screen (step 13). On a site with a fixed brand, the screen says "Your brand is set by Huston Logic." and offers to send a request. A brand change needs a preview before it can be published (see "Brand guardrails" below).
13. For **Logo**, the screen shows the logo as it is now, or "Your business name, as text" when no logo is set. Under it are short tips, **Choose a logo file**, a description box (filled in with your business name) and **Use this logo**. When a logo is set, **Use my business name instead** is there too. The tips, in plain words:
   - An SVG (a drawing file made of shapes) is the best kind of logo file. But an SVG can carry hidden code, so this site never takes one from an upload. Send it to Huston Logic with the button on the screen, and they add it.
   - To change the logo yourself now, use a PNG (a picture file) with a clear background. JPEG and WebP work too.
   - Wide and short works best, like a sign: at least 160 by 80 pixels. About 600 by 200 is best. The logo shows 40 pixels tall at the top of every page.
   - Two versions help. One has your business name (upload it here). The other has only the mark, for the small icon in the browser tab (send it to Huston Logic).

   Each check that fails says what is wrong and how to fix it. The checks are: an SVG, a file that is not a picture, a PDF, a file too big, too small, taller than it is wide, more than 6 times wider than it is tall, and a description that is missing. The new logo shows at the top and bottom of the page at once. It is a brand change, so it needs a preview before it can be published.
14. For **Business**, the screen is a short list of what a business has; each row opens a short screen with one **Save** (see "Business: facts and voice" below).
15. On a keyboard, press Tab to a text or photo, then press Enter to open its sheet. Each section also has a hidden button, "Section 2 of 6: ...", that shows when you Tab to it.
16. A tap on something that cannot change still opens the sheet and says why in one line. Close the sheet with **Close**, a swipe down, the browser's Back (on an iPhone, swipe in from the left edge), or Escape.
16a. **The same words elsewhere** (build 10; an offer after the save since build 12). Your words are saved at once. When exactly the same words (after trimming) stand in other places on the site (another page's text, or the business details), one quiet line above the bar says "Also in 2 other places. Change those too?" with **Change them too**. That changes them all, or none, as one more Undo step. The line goes at your next tap. Words in an item or section you just added are never asked about, and more than 40 places is not offered.
17. **Send to a person** is the one way to reach Huston Logic, with or without the ask box. It is last under **More** and in **Quick changes**, on the **Logo** screen, and wherever something can't be changed or the ask box can't do it. Other screens with a **Save** of their own, **Your menu** and **Where it goes** do not have it: go back, or close the screen, and use **More** or **Quick changes**. It opens one screen: a box, "What do you need? Say it in your own words." (1 to 1,000 characters), and the button, with the line "Goes to Grant at Huston Logic. He replies by email within two business days." After it is sent, the box and the button give way to one line: "Sent to Huston Logic. Grant replies within two business days, by email to <the owner's address>." (without "by email to" when no email could go). See "Send to a person" below.
18. Press **Publish** in the bar. The sheet says "Checking how it looks…" for a moment (**Skip the check** goes on without it, and the next screen says "You skipped the check."). Then one screen opens. When something is worth a look it is **Before you publish**: at most 8 things on top, worst first, each with **Show me** and, where there is one, its fix; then **Your changes**; then **Publish anyway** beside **Keep editing**. When nothing is, it is **Ready to publish**, with "Looks good." and one button, **Publish**. When a fix clears the last warning, the title and the button change in place. So a publish is never more than two presses. See "Pristine by construction" below.
18a. The changes are one row each, in plain words. A change to something that shows on every page adds one line above them: "Shows on every page: <labels>." The old and new words fold under **See the old and new words**. "It takes about five minutes. You can close this."
18b. **Show me** closes the screen and outlines the thing. "Back to the list" above the bar opens the screen again where it was; it goes at the next tap elsewhere.
18c. After the first change of a session a small label above **Publish** says "Publish puts it on your site" (in the demo, "On your own site, Publish puts it live"). It goes at the next tap. An owner who has published from that browser does not see it again (`hl-edit-published` in the browser's storage).
19. The bar says "Going live. About five minutes. You can close this." When the change is live it says "It's live." with a small burst of dots (none under reduced motion). If the change is stopped, nothing is lost: the bar says "Saved. It isn't live yet...", names no check, and Huston Logic is emailed once.
20. To take back the last change, open **Your changes** and press **Undo last change**. It shows the same **Ready to publish** screen. Press **Publish** to confirm it, as for any change.
20a. To step back through changes you have not published, press **Undo** (and **Redo** to go forward again). To see everything waiting, press the count in the bar; **Take back** on a row reverses just that change. (**Redo** is in **Your changes**.)

### What it can change

Edit mode can change:

- Text in a section, such as a heading, a paragraph, a question or an answer.
- The words on a button, and where it goes. In a section that takes them, buttons of your own: add one, change which comes first, take it out. See "Buttons and where they go" below.
- Links on words inside a paragraph, to the same places as a button. See "Format" below.
- A photo in a section: the photo itself, its description, and which part is kept when it is cropped.
- On a blog post's own page: the post's title, its summary (the line under the title) and its photo.
- A team member's photo, where the team section shows it.
- Which pages are in the menu, and in what order. See "The menu" below.
- A page's name in the menu, and its title and line under the title on Google.
- The brand color and the accent color, and the three fonts (headings, body and accent) from the list the site offers. A color or a font shows on the page at once.
- A look: the brand color, the accent color and the three fonts, changed together from the looks the site offers. See "Looks" below.
- The logo, in the header and footer. Tap **Style**, then **Logo**.
- The business name, in the header when there is no logo, and in the footer.
- A testimonial's words: the quote, the name, the role and the business.
- A video's title and caption.
- An episode's title and summary.
- A team member's name, role and bio.
- Sections on a page: add, move and remove them, and make a new page. See "Sections and new pages" below.
- Items in a list inside a section, such as the questions of a FAQ, steps, highlights or the photos of a gallery: add one, move it, hide it, remove it, take it back. See "Lists, on the page" below.
- A price: only its number is typed. A day: an event's day and time, and an offer's last day. See "Lists, on the page" below.
- Photos and files you add: the **Files** tile keeps them, and **Pick from your files** puts a photo on the page.
- Business details, where the site shows them: the phone number and email address (in the footer and in a business details section), each address line, and the hours note. Changing the words of a phone number or email keeps its link right: the link is made from the new words when the change is published. On the page you are editing, only the words change until then.
- On the **Hours** screen: the opening hours (each day's open and close times, or closed), and days off or days with different hours. On the page: the announcement's words and its last day. See "Hours, closures and announcements" below.
- On the **Business** screens: the social links, the towns and areas you serve, and the address lines. Social links show in the footer once published. The service area shows on no page yet. See "Business: facts and voice" below.
- The voice: how the AI writes for you. It is set under **Business**, **How your site sounds**, and it is shown on no page.
- An optional line can be emptied: delete all its words and save. The line then shows "This line will be removed" until the change is published, and it is still tappable, so the owner can type the words back (typing the original words, or **Take back** in **Your changes**, puts it back as it was). Published, the line is removed from the page. A line that is already gone cannot be tapped, so it is added back by chat.

- Collection items (build 9): add a post, a team member, a video or an episode, an event, and remove one (a review can always be removed, and added only where the site allows it). See "Collection items, designs and addresses" below.
- A section's design: pick another of the designs its block lists, under **More**, **How this part looks**.
- A video's or an episode's address: its three dots, then **Change the address**.

Edit mode does not change these. Ask by chat for them, or wait for a later build:

- A post's date and body (a new post starts with the first paragraph you type; the rest is a chat task).
- Adding a review (a testimonial), unless Huston Logic has turned that on for the site (`editor.editMode.reviews`).
- Lists inside the sections of a new page that is not published yet (publish the page first, then add to its lists).
- Removing a required line: a title, a heading or a phone number cannot be saved empty.

### Collection items, designs and addresses

Build 9, PR 3. All of it goes through the editor's existing operations (`add_item`, `set_item_status`, `set`), so nothing new can reach the site.

- **Add.** Under the last item of every section that shows a collection stands one plain button: **Add a team member** (or an event, a post, a video, an episode, a review). It opens a short form in one screen with one **Save**, with only what the collection needs: a team member's name and role; an event's name, day, time (optional) and a line about it; a video's or episode's title and address; a post has a screen of its own ("Writing a post" below). **New** has the same rows and opens the same form. Nothing is invented: the date is today's, a team member's place is after the last one, and the slug (the item's file name and address) is made from the title or name, with a number added if it is taken. The new item is drawn on the page at once, from a copy of an item beside it, with the tag "New, not published"; a tap on it opens its form again, and its three dots remove it. It is one change in the count, one step of Undo and a row in the change list ("Added team member: Bea Cole") with **Take back**. It becomes an `add_item` with status `live`, so it shows for visitors once published.
- **Remove.** Each item has three dots at its corner ("Alex Example: options", by the item's own first words); its sheet has **Duplicate** (not for a review) and **Remove**, and **Change the address** for a video or an episode. There is no Move or Hide: the site orders these items by date or by a number Edit mode does not write. Removing is one change and one Undo step, with **Take back** on the item and in the change list. On publish it is a `set_item_status` to `archived`: the item's file stays and can be restored; nothing is deleted. Removing an item you only just added takes it out of the draft.
- **Reviews are not added here unless the site allows it.** `editor.editMode.reviews` in `site.config.ts` is `false` by default (Huston Logic decides). With it off, the **Add a review** row is shown but cannot be used and says: "New reviews need the client's written OK first. Send to a person." with a **Send to a person** row beside it. With it off there is no Add under the reviews on the page either. With it on, **Add a review** stands there and opens a form (What they said, Their name, Who they are (optional)) that ends with a box: "These are a real customer's words and they said I can use them." **Save** is off, and says why, until the box is ticked; the editor sends the tick (`consent: true`) with every save of a review, the first and each change, and the Worker refuses one without it: "Tick the box to say these are a real customer's words." **For Grant:** to turn it on for a site, set `editor.editMode.reviews: true` in its `site.config.ts` (it needs the editor and Edit mode on), once the client knows that a review needs the customer's written OK. No ask, suggestion, plan or **Shorten it for me** is offered a review's words, on or off. A review can always be taken out.
- **An item added in this draft can be changed again** (build 12): `POST /owner/edit/layout` with `{ action: "change-doc", key, values }` gives it new answers, judged as adding it was (a review whose words or name change needs `consent: true` again). It stays the one added item. The state answer's `items` holds each added item's answers.
- **A list item can be added whole** (build 12): `add-item` takes an optional `content`, the item as the owner filled it in, checked field by field in the owner's words before anything is stored (`src/edit-mode/new-item.ts`). Without it the item starts as a copy of the last one. Each list in the state answer says what one item holds (`fields`) and whether it needs a photo (`needsPhoto`). In place of `content`, `items` takes 1 to 24 items as one change, one step of Undo and one row ("Added 5 photos to this part of the page: “From the shop”"), whose **Take back** takes them all out. If the list has less room than that, the first that fit are added and the answer says `added`, `left` and `max`; one item that does not pass refuses them all and is named by its place. The 12 new files a publish can carry (see "Limits" below) cut a batch the same way: a cut answer says `why` (`list` or `files`), and every batch answer, like the state answer, says `files: { held, max }`.
- **Days** (build 12): a `date` field of a section (an offer's last day) and an event's start can be changed by tapping it. An event that has an end keeps its length: the end moves along with the start, as part of the same change (`movedEnd` in `src/blocks/event-time.ts`), unless the draft sets the end itself. A section's own optional day is offered even when it has none (its value is null), so an offer can be given one. They are saved as `YYYY-MM-DD`, or `YYYY-MM-DDTHH:MM` for an event; null takes an optional one out. An ask is never offered a day.
- **Taken out, and Put back** (build 13). A collection's Add screen lists what was taken out in an earlier publish under **Taken out**, each by its name with **Put back <name>**: one tap, one change, and it shows again once published. A review goes back only once the box on that screen, "These are a real customer's words and they said I can use them.", is ticked. What was taken out in this draft has **Take back** where it was. The demo has nothing taken out, so it shows no such list.
- **A title typed where it is listed** (build 13). A tap on a post's title in a list types that post's title, and the card says "This changes the post's title everywhere it shows. Its address stays the same." The names and titles of people, events, videos and episodes say the first sentence only.
- **Caps.** One publish holds at most 10 items (added, taken out or changed). The 11th says "One publish carries changes to 10 items, such as posts, events and people, and you have that many. Publish what you have, then go on." Added and taken-out items count with the other changes toward the 40.
- **Addresses.** A video's or episode's address is judged by the rules in `src/blocks/embeds.ts`, in the owner's editor (the Worker) and in the demo (`window.HLItems`, flattened from the same file by `scripts/brand-judge.mjs`). Only YouTube and Vimeo for videos, Spotify and Apple Podcasts for episodes. Another address is refused in plain words with an example. The three dots on a video or episode, and **More** on its words, have **Change the address**. The change is an ordinary `set` on the item's `/url`.
- **Design.** Under **More**, **How this part looks** lists the designs the block's definition offers, each drawn with the site's own look, and marks the one on the page. Picking one is a `set` on `/blocks/<n>/variant`; picking the design it already has is no change. The static page cannot show another design before it is published (the design is part of how the page is built), so the sheet says so and the change shows after you publish. In the demo the design is kept in the tab. A section you added yourself keeps the design you picked when you added it.
- **In the demo,** adding, taking out and the address are kept in the tab only, with the same forms and words. A collection item is found on the page by its mark; the demo's file names the sections that show a collection.

- **Events (build 10).** A fifth kind the owner can add: an event has a name (90 characters), a start (a day alone, written `YYYY-MM-DD`, or a day and a time, `YYYY-MM-DDTHH:MM`, in the site's time zone, `business.timeZone`), and, each optional, an end, a place (120), a description (300) and a link. An event with a day and no time shows only the day, and comes before that day's timed events. The **Events** section (`event-list`, in the section picker) lists the upcoming events, soonest first, and shows "No events yet" when there are none (its `emptyText`). A past event is dropped when the site is built, so it leaves the list at the next publish (the site is static; an event is over once its end, or its start when it has no end, has passed; one with a day and no time is over when that day is). Off by default: no page uses the section, and the example event (`src/content/collections/events/example.json`) is archived, so nothing ships until the owner adds the section and an event. **Add an event** stands under the events (a form with Name, Day, Starts, Ends, Where and Description, the last four optional; a link is added by chat; the end is on the day it starts) and an event's three dots remove one, the same as a team member. The AI can add the section and events in a medium ask (below). Nothing connects to a calendar.

### Limits

- Each text box has the length limit of its section. The number of letters left always shows (a phone number and an email address show it only when it is too long), and typing past the limit is allowed: it cannot be saved until it fits.
- A page's **Title on Google** (the blue line people tap) is 1 to 60 characters, and **The line under the title** is 50 to 160. A longer one gets cut off on Google. A description under 50 doesn't tell searchers enough.
- A color, font or logo change needs a preview link, set up on the site as it is for a chat change. The review shows the preview link first.
- **Send to a person** sends up to 5 requests a day.
- Text is plain text with a few safe marks, only where the field allows them (its `format` preset, `src/blocks/schema.ts`): bold, italic, the accent voice, links, new lines and lists. A button's words, the page's search text, a menu name and the business details take none. Pasted formatting is removed. No colors, sizes or fonts per word. A limit counts the words a visitor reads.
- A required text box cannot be saved empty. An optional one can (see above).
- A document change (a post, a team photo, the business details) or an item added or taken out counts toward the 40 changes but not toward the 5 pages; one publish can hold up to 10 items.
- One publish holds up to 40 changes on up to 5 pages.
- One publish carries at most 12 new photos and files (a catalog photo counts as two, because its small card copy goes with it, and so does a photo put where a section asks for a phone copy). Each new file is one more call to GitHub, and the editor keeps every request small so it works on any Cloudflare plan. A choice that would be the thirteenth is refused as the owner makes it: "One publish can carry 12 new photos and files. Publish what you have, then add this one." Several list items added at once are cut to the ones that fit, and the screen says how many were added; when not even the first fits, nothing is added and it says "One publish can carry 12 new photos and files. Publish what you have, then add more." While a photo in the draft counts as two, these lines, the review and the **Add photos** screen say why, after the number: "A photo at the top of a page takes two places, because a smaller copy is made for phones." or "A catalog photo takes two places, because a smaller copy is made for the catalog." Taking something away, or taking a change back, is never refused for room. What it gives back can leave more than 12 in the draft; then the review says to tap **Take back** on a few, and one more photo is answered "Your changes hold more than that now. Open Your changes and tap Take back on a few first." The chat tools are not held to this rule: a chat proposal with more than 12 new files can pass the Worker's call budget when it is published. The review of a color or logo change also clears up to 10 leftover preview branches; with many new photos it clears fewer, so the review stays inside the budget.
- Only one change can be on its way at a time. A new publish is refused until the first change is live or stopped.
- Edit mode counts toward the same daily limit as chat (`editor.dailyChangeLimit`, 10 a day by default).
- Photos need uploads to be set up (see "Set up uploads on one site" below). Without uploads, the **Image** screen offers the description only.
- A photo description is required. It can be up to 200 characters.

### When something is full (build 13)

A limit bends before it refuses. When nothing can bend, the owner reads the reason and what can be done, never only "no". Every limit is one row of a table, `LIMITS` in `src/edit-mode/limit-rows.ts` (what is done instead, which buttons are offered); its words are in `src/edit-mode/limits.ts` and nowhere else, which a test holds.

- **A design may hold less than its list.** A design in a section's definition may say what it holds, `holds: { items: { max: 2 } }` (src/site-blocks/README.md). The list's own `min` and `max` are the widest any design takes. When the design on the page is full and another holds one more, the editor changes to it and adds, as one step: "That design holds 2 photos, so I changed it to the one that holds 4." Of several, the one with the least room to spare is taken. Taking out or hiding one too many works the same way. Before the button is pressed, a line above it says so. **Undo** puts both back. The design is an ordinary change of its own in Your changes; taking only that back is refused while the part holds too many for the old design. The page shows the new design once it is published.
- **No design holds more.** The number stands where Add was, with one button, "Need more photos?". It opens **Room for more**: **Duplicate this part** (when the page has room for a second one), **Send to a person**, and, last, **Build it for me** (only where a build could start; opening the screen asks the Worker, `POST /owner/edit/ask/offer`, and costs no ask; its room is kept while that is asked, so nothing moves under a finger).
- **A move goes as far as it can.** Asked to put a part at the top: "Nothing can go above the top section, so I moved it to second." A part added after the closing section goes just above it, and says so.
- **Too many of one kind of part.** The list of sections names the nearest one that says the same kind of thing. A page with 20 sections offers **New page**. On the page itself a design is never named: "A page takes one part like this, and this page has it."
- **A third button.** **Add a button** asks which of the two it takes the place of, and opens that one to change.

**Duplicate** makes a copy right after the original, as it looks now with the changes not published yet, as one step. It stands beside Move up, Move down, Hide and Remove for a part and for an item of a list, and for a person, a post, an event, a video or an episode; "duplicate this" in the ask box does the same without an ask.

- A part's copy is a new part: everything in it can be changed before it is published. It has no address of its own until something links to it. The top part, the closing part and a part a page has once say why and what to do instead. A copy of a part with a form shows the same form.
- A copy of a person has the name, the role and the place in the order, never the photo or the story, which are somebody's own. A copy of a post has its words and photo, today's date and an address of its own, and its title and summary end with "(copy)", then "(copy 2)" and so on, until they are changed: two pages of a site may not have the same ones. A copy of an event whose day was changed ends when that event now does. The copy of a hidden item in a list shows. A review is a customer's own words, so it has no Duplicate. A button in a row has none either.

**A photo can come with something new in an ask.** "Add Maria to the team with this photo" and "write a post about this" put it on the person and the post. A new page shows it in its top section where the site's design has a photo there. An event, a video and an episode have no place for one: the thing is made, the photo stays in the files, and the answer says to ask for a part with it.

**What the conversation keeps of each step** is made in `ask/landed.ts`: one line with the words before and after, and what the step touched or made, by the name the draft gave it, so "make it shorter" in the next message finds it.

### Set it up on one site

Edit mode needs the editor. Do steps a to g in "Set up the editor on one site" first. To use photos, also do steps h to l in "Set up uploads on one site". Then:

1. Check `site.config.ts`. `editor.editMode.enabled` is `true` by default, so with the editor on, Edit mode is on. Only set it to `false` to keep the editor on without Edit mode.
2. Run `npm run check:config`. It checks the Edit mode settings. The ask box and catalog editing are refused while the editor is off.
3. Open a pull request, and merge it once its checks pass.

With uploads off, Edit mode still changes words, buttons and the rest. The photo actions stay hidden until uploads are set up (see "Set up uploads on one site").

For tapping, nothing else is needed. There is no new secret and no new binding, and Edit mode itself does not change `wrangler.jsonc`. There is no new Access application either: the Edit mode routes are under `/owner`, which Access already covers. The optional ask box is the one exception: it adds one secret, `ANTHROPIC_API_KEY`, and its setup is in "The ask box" below.

### What visitors get

- **With Edit mode off**, a production build (the live site) carries nothing for it. Visitors get the same page as before.
- **With Edit mode on**, each page carries a small loader script of about 150 bytes, and field markers. A marker is an attribute: a small label in the page's HTML that tells the editor which text or photo it is. Markers do not change how the page looks.
- The loader does nothing for a visitor. It loads the editor only when the browser holds the Edit mode cookie, which the owner gets by choosing **Edit this site**. The editor's script comes from `/owner/edit/editor.js`, behind the owner's sign-in. Visitors cannot load it.
- Previews and CI builds always carry the markers and the loader, as they carry drafts. The accessibility and Lighthouse checks run with them.
- Build 5 changes only the editor's own files, which only the signed-in owner (or the demo tab) loads. The editor's script grew from about 72 KB to 114 KB (20 KB to 31 KB compressed), or 123 KB (33 KB compressed) with the ask box; the demo's script from about 109 KB to 152 KB (41 KB compressed). Visitors never load either.
- Build 6 changes only the editor's own files, which only the signed-in owner (or the demo tab) loads. Visitors never load them. Sizes: the editor's script grew from about 118 KB to 169 KB (32 KB to 44 KB compressed), or 127 KB to 179 KB (34 KB to 47 KB compressed) with the ask box; the demo's script from about 156 KB to 230 KB (41 KB to 60 KB compressed). Files and list items account for the last step of that growth (about 19 KB for the editor and 29 KB for the demo); the demo's page files also gain a short list of each block's lists. With Edit mode off, a production build is unchanged: every page is byte for byte the same as before.
- Build 7 changes only the editor's own files. It also adds the editor-only font files: one per font on the site's list, about 480 KB in all. A build copies them to `/_edit-fonts/` only when it carries Edit mode or the demo. The editor loads only the one font that is picked, and visitors never load any of them. Sizes: the editor's script grew from about 165 KB to 184 KB (43 KB to 48 KB compressed); the demo's script from about 225 KB to 259 KB (58 KB to 68 KB compressed), which includes the color check it runs in the browser. One font file is 21 KB to 49 KB, and only a picked one loads. With Edit mode off, a production build is unchanged: every page and every script and style file is byte for byte the same.

- Build 8 changes only the editor's own files, which only the signed-in owner (or the demo tab) loads. Visitors never load them. Sizes: the editor's script grew from about 189 KB to 196 KB (49 KB to 51 KB compressed), or 199 KB to 206 KB with the ask box; the demo's script from about 265 KB to 277 KB (70 KB to 73 KB compressed). With Edit mode off, a production build is unchanged: every page and every script and style file is byte for byte the same as on `main`.
- Build 8, PR 2 (the Business screen, with facts and voice) changes only the editor's own files, which only the signed-in owner (or the demo tab) loads, and the edit marks on the opening hours, which load only with Edit mode on. Visitors never load the editor. Sizes: the editor's script grew from about 196 KB to 213 KB (51 KB to 56 KB compressed), or from 206 KB to 224 KB with the ask box; the demo's script from about 277 KB to 310 KB (73 KB to 81 KB compressed). With Edit mode off, a production build is unchanged: every page and every script and style file is byte for byte the same as on `main`.

### Why a call failed (the log reasons)

The owner always sees the same plain sentence ("GitHub could not be reached" or "The assistant could not be reached"). The Worker log says why, in one fixed word, and never the error's text, a key, a link or anything a visitor wrote. A GitHub failure logs `github_error` with `operation`, `status` and `reason`; an assistant failure logs `ask_no_answer`, `suggest_no_answer`, `plan_no_answer`, `describe_no_answer`, `tidy_no_answer` or `try_it_no_answer` with `status` and `reason`. `describe_unusable` and `tidy_unusable` are answers that did not pass the site's rules; `describe_failed` and `tidy_failed` are faults on our own side.

- `timeout`: no answer in time.
- `limit`: the platform's call limit for one request was used up (a Worker on the Free plan may make 50 outgoing calls per request). The log also says `platform_call_limit` with `where` set to `github` or `assistant`.
- `request`: the request could not be built or sent as written, such as a key that cannot be sent as a header.
- `network`: the call could not be made at all.
- `key` (GitHub): the App's private key could not be read.
- `auth`, `rate_limit`, `not_found`, `conflict`, `server`, `http` (GitHub, from the reply's status): 401; 403 or 429 with GitHub's rate-limit headers; 404; 409 or 422; 500 and up; anything else.
- `truncated` (GitHub): the repository is too large for GitHub to list all its files at once, so the editor stops rather than read a short list.
- `graphql` (GitHub): a GraphQL read answered with an error of a kind not named above (a `RATE_LIMITED` error is `rate_limit`, `NOT_FOUND` alone is `not_found`).
- `spend_limit_workspace`, `spend_limit_organization`, `spend_limit_tier` (assistant): a spending limit was reached: the one set on the site's own workspace, the one set on the whole Anthropic account, or the cap of the account's usage tier. Raise it in the Anthropic Console, or wait for the new month.
- `billing` (assistant): Anthropic could not take a payment. The payment details in the Anthropic Console need a look.
- `schema_too_complex` (assistant): the request's strict tools are too large together for the API to prepare. This is a fault in the code: see `STRICT_CAP` in `worker/editor/anthropic-rules.ts`.
- `tool_choice_refused` (assistant): the request forced a tool on a model that does not take that. Also a fault in the code: see `FORCED_TOOL_MODELS` in `worker/editor/edit-mode/ask/contract.ts`.
- Otherwise the assistant's own error type, for example `authentication_error` or `invalid_request_error`, when the reply gives a short one, or `http`.

### Known limits

- Access's sign-in ends after its set time. Then the editing tools stop loading, and the page stays as visitors see it. Open `https://[[Site domain]]/owner/edit` again to start a new session.
- Each owner has their own unpublished changes. If two owners both edit, the first to publish wins. The other owner's review then fails, because the page has moved on.
- A chat change made while an Edit mode draft is open can make some of the draft's edits out of date. The review says which text changed. Discard that edit and type it again.
- The count is of the words a visitor reads: the marks and a link's address use none.
- Every current browser keeps the text box to plain text. An older browser may let more into the box, but the text is still read back as plain text.

### Check it on a real phone

The automatic browser tests cannot prove everything about the phone experience. Their browsers have no on-screen keyboard, no bottom address bar (the bar with the web address, which Safari can move to the bottom of the screen) and no bar above the keyboard. So a person checks these by hand on a real phone.

On an iPhone in Safari, with the address bar at the bottom:

1. Open a page with `?try-it` at the end of its address.
2. Tap a headline. The card is at the top with the cursor in the words, and no sheet opens. The headline is outlined.
3. The cursor and the words are visible above the keyboard and its bar. The page shows the words just under the card while you type.
4. Type until the count says there are too many letters. **Done** goes pale and says why; delete some and it works again.
5. Select a word, press **Format**, then **Bold**. It shows bold, with no stars. Then tap outside the card: the words are kept.
6. Press **Done**.
7. Open the card again and rotate the phone. The card stays at the top, and the words stay visible.
8. Tap a photo and swipe the sheet down. It closes. Open **More**, then **Business**, and tap the handle: the sheet gets taller. Swipe inside it: the page behind stays still.
9. Open a sheet and swipe in from the left edge of the screen (Safari's Back). The sheet closes and the page stays open.
10. Tap a photo and press **Choose a photo**. Choose a portrait photo from the camera roll. It shows in place at once, and the sheet asks if the description still fits.
11. Tap a design image (one built into a section). The sheet says why it cannot change, and it offers **Send to a person**. In the demo, it says nothing is sent.
12. Tap the empty space of a section and press **Move down**. Then tap some words and open **More**: it starts with **This part of the page** and the same four buttons.
13. Open **Switch page** and choose another page. Your count of unpublished changes is kept.
14. Open **Style**, then **Brand color**. Tap an approved color, one under "From your brand's style guide". The color changes on the page at once.
15. Tap a color under **Other colors**. The warning shows: "This color isn't one of your brand's approved colors." The color still changes the page.
16. Tap the pale yellow swatch. It is marked **Hard to read** and is not used. The screen says why and shows **Use ... instead**. Tap that button to use the nearest readable shade.
17. Go back to **Style**, open **Headings** and pick a font. The headings change at once.
18. Open **Logo**. Choose a logo from the camera roll. It shows at the top of the page at once, and its description is filled in with your business name.
19. Open **Logo** again. Choose a screenshot that is too small (under 160 by 80 pixels), or an SVG from **Files**. The screen shows why it cannot be used.
20. Open **New** and press **Section**. The picker opens. The sheet is no taller than about half the screen, and a long screen scrolls inside it.
21. Turn on VoiceOver (the iPhone's screen reader, which reads the screen aloud). Swipe across the tiles. Each one is read as a button with its one word. **Back** and **Close** are read too.
22. Turn on reduced motion (Settings > Accessibility > Motion, a setting that turns off movement on screen). Open a screen. It appears without sliding.
23. Open **Files** and press **Add a photo or file**. Choose a photo from the camera roll. It is listed as a thumbnail. Then add a PDF. It is listed by name.
24. Tap a photo on the page, tap **Image**, and press **Pick from your files**. Tap the photo you added. It shows on the page, and its description is kept.
25. Tap a question in a FAQ, open **New**, and press **Item in this list**. A copy shows at the end of the list with a dashed outline, and its first words are ready to change. Change them.
26. Tap another question, open **More**, and press **Take out this item**. The question folds into a bar. Press **Take back** and it unfolds.
27. Open **Style**. **Looks** comes first, with **Your look now**, then a few looks. Each has its small picture. The names and pictures are readable at phone size.
28. Tap a look. The page changes its colors and fonts at once. Open **Switch page** and go to another page. The look holds there too.
29. Open **Style** and press **Take it back**. The page is back as it was.
30. Turn on VoiceOver. Each look is read as a button with its name and its two fonts.
31. Open **Business**, then **Hours**. The sheet is no taller than about half the screen, and a long screen scrolls inside it. Tap a time box, such as Saturday's closing time. The phone's own time picker opens.
32. Pick a new closing time for Saturday and press **Save**. Then open a page that has a business details section. The new hours show there at once.
33. Under **Business**, **How your site sounds**, fill in **How it sounds, in three words** and one more part. Press **Save**. Open the screen again and check that the words are still there.
34. Turn on VoiceOver. Each day's **Open** checkbox and its two times are read with the day's name.
35. Type a very long headline and press **Publish**. "Checking how it looks…" shows for a moment, then **Before you publish** says how many lines it runs to on a phone. Press **Show me**: the lines you count on this phone are the same number.
36. On your own site, give a button the address of a page that is not there (a real site's address with nonsense after it) and press **Publish**. The button's address is listed as one that doesn't answer. Then try the address of a page that works, and one of your own site's pages typed as a full `https://` address: neither is listed.
37. Press **Publish**, then **Publish** again, and close the browser. Open the site after ten minutes: the change is there. If you stay, the bar says "It's live."

Steps 36 and 37 need the owner's sign-in; the demo publishes nothing and checks no outside link.

Then repeat steps 1 to 35 with the address bar at the top. To move it there, go to Settings > Apps > Safari > Tabs > Single Tab.

On Android, repeat steps 1 to 35 in Chrome, with the phone's Back button for step 9 and TalkBack for step 21.

The catalog in Edit mode has its own 5-step phone check. See "Phone check, 5 steps, in try-it mode" under "Changing the catalog in Edit mode".


### Quick changes

**Quick changes** is the first button of the bar. It opens one screen, "What do you want to do?":

1. The jobs this site can do, in the owner's words, at most eight, then **More things you can do**, which shows the rest on the same screen: what can be added first (a post or some news, an event, a question and answer, a service, a team member, a video, a review, a before and after pair), then social media links, towns and areas, the look, Google, the menu, a new page, the story, hide and show, then the others.
2. **Everything else**: the tiles (**Switch page**, **New**, **Files**, **Style**, **Business**, **Catalog** where there is one) and **Send to a person**, with its line under it. It takes along what is typed in the ask box.
3. The ask box at the foot, as on every screen, and **See chat** at the top once there is a conversation.

Choosing a job is free; it never calls AI.

| The job | What happens |
| --- | --- |
| One with a screen (a closed day, hours, the announcement, phone, social links, areas served, colors and look, Google, menu name, new page) | The job's own short screen opens at its field. **Back** returns to Quick changes. |
| An add (a photo, a team member, a question, a post, an event, a video, a review) | The editor goes to the page that has it and presses the list's own **Add** at its end: a new item walked line by line, or the short form of a team member, post, event, video or review, with **Back** to Quick changes. A video goes to a video list before a single video. Where nothing can be added, one line says so, with **Send to a person** and **Back**. |
| One you point at (words, a photo, a price, a button, a part of the page) | The screen closes, the things wear a ring and one line says what to tap, for example "Tap the photo you want to change." When none of them is in sight, the page moves to the first one. Both go at the next tap. A special offer, a price list and "We're hiring" point only inside their own part, on the page that has it. While a part of the page is asked for, a tap anywhere in one picks it. |
| A piece for sale or its price | The Catalog screen, a list of the pieces. |

**Which jobs show.** The list is `src/edit-mode/jobs.ts`: each job has its words, what it `needs` and where it goes (`go`). `src/edit-mode/capabilities.ts` works out from the live pages and the settings what this site can do, so a site with no gallery, a fixed menu or booking off never offers that job. A site's own section says which jobs it answers with `serves` in its definition (`serves: ["faq"]` for its list of questions; `src/site-blocks/README.md`). A job that could only fill in the ask box (booking days, gift card amounts) is not listed until something can carry it out, and **Add a review** is listed only while the reviews switch is on. The Worker sends the answer in the state (`jobs`); the demo reads it from the build's `_try-it/site.json`, or the sample page's own `site`. A page can stand for a made-up site of its own (`pageMark(path, true)`, the sample page): its file in `_try-it/pages/` then carries its own `docs`, `site` and, when its look is its own, `brand`, which the demo uses there; the owner's editor takes the marks off that page's business details, announcement, items and logo, so a tap there never changes the real site's.

**The order file.** `src/content/quick-changes.json` is optional: `{ "jobs": ["closed-day", "swap-photo"] }` puts the jobs in that order and leaves out the ones it does not name. An unknown or repeated id fails `npm run check:content`. It is an owner-only (tier 3) change.

**Adding a job.** Add one entry to `src/edit-mode/jobs.ts` with its `needs` and `go`, its script and ceiling in `tests/a11y/taps/`, and, for a new need, the rule in `capabilities.ts`.

**From the owner home.** `/owner` shows "Edit this site" first, then the card "What do you want to do?" with four jobs and **More things you can do**. A link is `/owner/edit?job=<id>` (with `to=` when the job's page is not home). `/owner/edit` checks the id and passes it on in the address as `#hl-job=<id>`, which no server sees; the editor reads it once and removes it. `job=list` opens Quick changes, `job=changes` opens Your changes, `job=publish` opens the screen before publishing, and `job=closure` (with an optional `date=YYYY-MM-DD`) opens the hours. An unknown id, a job this site cannot do, or one the order file leaves out, opens Edit mode plainly. A job whose thing is on another page is kept in the tab for that one page load (`hl-edit-job`). The job is taken out of the address when the editor starts, and again if the page's own start-up writes it back; a job this tab has read is not run again on a reload or on Back, while a link followed anew is (`quickArrival` in `layers/quick.ts`).

The code is `worker/editor/edit-mode/layers/quick.ts` (the demo's twin is in `try-it/layers/`). Browser tests: `tests/a11y/edit-mode-quick.spec.ts` and `try-it-quick.spec.ts`.

**In the demo with the ask off.** When a typed sentence names a job on the list in everyday words ("a class coming up", "news", "the menu", "what it costs", "we hired a baker", "a holiday"; the table is `src/edit-mode/job-words.ts`, one test per row), the answer is "You can do that yourself:" with that job's button under it. Otherwise it is "On your own site, this asks the AI.", with "Try a sample below." only where samples are below.

### Tapping what you meant (build 10)

The most specific thing under your finger wins. Text inside a card, or inside a link, is its own words, not the card or the button around it. When more than one changeable thing sits under a tap (a heading and the link around its card, say), **More** has **Something else here?**, a row of buttons that name each one in plain words, with its current words cut to 40 characters: Heading "Accelerated Websites", Text, Button "Start a website", This card's link, This section. Tapping one is the same as tapping that thing on the page. The row shows only when there is more than one thing besides the section.

Why this can go wrong, and the rule that prevents it: the editor finds the innermost marked thing under a tap (`ctxFor` in `worker/editor/edit-mode/script.ts`). A mark that sits on an element holding more than its own field, such as a card, or a link around a card, makes the words inside it unreachable, or makes a heading read as the button around it. The rule, in `docs/BLOCKS.md` ("Edit mode marks") and `src/site-blocks/README.md`: a mark goes on the element that holds exactly that field's words or picture and nothing else; a link around a card carries no mark. A mark that wraps is still handled: a tap on words the wrapper does not own is not a tap on the wrapper, and the wrapper is offered under **Something else here?**. The keyboard follows the same rule (Enter on a field inside a marked link opens that field).

`npm run report:marks` (after `npm run build`) lists the marks that wrap another mark or words that are not their own field, and every text field of a block definition (the template's, and this site's own, listed apart) that no element in the `/blocks` showcase marks. It is a report and always exits 0. Two template fields are drawn only in another state (the contact form's booking button, the post index's empty text), listed in `STATE_ONLY` in `scripts/marks-report.mjs`.

**A button's look.** An action (`label`, `href`) takes an optional `style`: `button` or `link`, one of `ACTION_STYLES` in `src/blocks/schema.ts`. Absent means the block's own look, so no existing page changes. A block draws its action with `ActionLink` (`src/components/hl/ActionLink.tsx`), which reads the look through `actionLook` (`src/blocks/action-look.ts`). A build that carries Edit mode marks also carries one hidden example of each look (`data-hl-looks`, in `BlockRenderer`), so the editor draws the owner's pick with the site's own classes and never new CSS. The pick is saved with the existing `set` operation at `<action>/style`; an empty value takes the key out. To add a look, add it to `ACTION_STYLES` and to `actionLook` and `ActionLink`.

### Owner words (build 12)

An owner never reads a block definition's own field label. Everything Edit mode names, it names with one plain word from the short list `OWNER_WORDS` in `src/edit-mode/owner-words.ts` (Headline, Paragraph, Button, Photo, Question and so on).

- **The rule.** `ownerWord` picks the word: the definition's own `word`, else photo, button, the field of a document (a post, the business details), a price (the words there now are one amount), the field's name, and its length. It ends at "Words". `itemWord` does the same for one item of a list and ends at "Item".
- **Your own blocks.** Give a field a `word`, or a list an `itemWord`, only where the rule would pick a wrong one. `npm run check:content` fails a word that is not on the list.
- **Where it goes.** The state answer gives each field its `word` beside its `label`, and inside a list a `row`, the name a change goes by ("Question 2", "Question 2, answer"). In **Your changes** a row inside an item goes by the item's own first words ("Sourdough loaf, price: $8.00", "Do you deliver? Answer: ..."; `byItsWords` in `src/edit-mode/owner-words.ts`). A list has `itemWord`. The demo's files carry the same. The `label` is for the AI, the chat tools and these docs. `worker/editor/owner-words-script.test.ts` fails if a script prints it.
- **Refusals.** A save checks length and emptiness before the build: "This headline is 95 letters. It fits 90." and "This line can't be empty." The rules an owner meets most have a sentence of their own (`worker/editor/edit-mode/own-rules.ts`; the decision is the validator's own function): a vague button, a menu name that says nothing ("More"), a photo description that says nothing, a phone number, an email address, a link to a page that is not there, a search title another page uses, and a web address without https. A change that would leave a link to a part that is not there names the page to change first: "This would leave a link on the page “Opening hours” leading nowhere. Change that link first." (a link on no page the owner has, such as the thanks page's, ends "Send to a person."; a page or item that is not live does not count until it is, and a link inside a hidden part still counts, since the part can be shown again). Any other refusal by the site's own checks reads "Something in this change doesn't fit. Send to a person.", and the log has `editor_draft_refused` with a count and no words of the owner's. The forms for a new page, a new item and the catalog keep their own detail. Chat keeps the full sentences.
- Names the code writes itself (the search title, the brand, the voice, opening hours) are not definition labels and stay as they are.
- **Sections and places.** A section is "This part of the page" with its own heading in quotes (`partHeading`, `partOfPage`), never its design's title; only the "Add a section" list shows those titles. Where a button goes is said by `placeName`: a page's name, "Calls 555 0142", "Emails hello@example.com", another site without its https://, and a bare address only when no page has it.
- **The sweep.** `tests/a11y/taps/words-sweep.spec.ts` taps every marked thing and every section of the sample page on a phone, with their Ask, More, Section and New screens. It fails on a title or a button that is on neither `OWNER_WORDS` nor the editor's own list in that file, on a block title or a field label, and on a button whose words take two lines. A new button's words are added to that list, where a review sees them.

### Pristine by construction (build 12)

Nothing an owner does should make a page look worse. Each rule below has one home and a test. **By itself** means the editor fixes it as the change is saved. **Warns** means one line, which never stops a publish. **Blocks** means it cannot be saved or published.

| Rule | By itself | Warns | Blocks | Where its code lives |
| --- | --- | --- | --- | --- |
| A photo is sideways | Turned upright | | | `worker/uploads/` (Cloudflare Images) |
| A photo's file is big or holds camera and location data | Kept as WebP, at most 1600 px and 450 KB, with the hidden data removed | | Over 20 MB, or not a photo type we take | `worker/uploads/` |
| A photo is the wrong shape for its place | Cropped to the place; the owner picks what shows | | | `focusView` in `script.ts`, `focus` in the photo's value |
| A photo has no description, or a file name | | | "Say what the photo shows in a few words…" | `altProblem` in `src/blocks/validate.ts`, `own-rules.ts` |
| A new photo kept the old description | | "New photo, old description. Still right?" with **Change the description**; saving it as it is answers it for this visit | | `lgPhotos` in `layers/looks.ts` |
| Doubled spaces, spaces at the ends, line breaks, spaces inside brackets | Tidied; the page shows the words as they are kept | | | `tidyWords` in `src/pristine/words.ts` |
| Pasted formatting | Only the words are kept | | | the card and the in-place editor, `script.ts` |
| All capitals (two words and 8 letters or more) | | "This is all capitals. It reads as shouting." with **Use normal capitals** | | `wordsWarnings` in `src/pristine/words.ts` |
| Example words left in | | "This still says [[Hero headline]]." | A new placeholder | the same; the block check |
| The example's words left in a part, an item or a page added in this draft | | "These are still the example's words. Type your own, or take the line out." Several in one part are one row: "This new part still has 4 lines of example words." Words already published are never compared | | `exampleWarnings` in `src/pristine/example.ts` |
| A page made in this draft that holds only its name | | "This new page has only its name so far. Add a part to it, or it will look empty.", last of all. A published page is never judged | | `nameOnlyWarning` in `src/pristine/example.ts` |
| A price that is still the example's ($00) | | "This price is still the example's. Type the real one." | | the same |
| Too many letters for the spot | | The count, and **Shorten it for me** | Done waits until it fits | the field's `max`; `tooLong` in `src/edit-mode/owner-words.ts` |
| Words that do not fit on a phone or a wide screen | | "This headline runs to 5 lines on a phone. Shorter reads better." or "This button's words don't fit on a phone.", with **Shorten it for me** (1 ask, said beside it by `askCost` in `layers/photos.ts`, as beside every button that spends asks) | | `src/pristine/fit.ts` (the lines each kind may take) and the measure pass, `layers/looks.ts` |
| A required line is empty | | | "This line can't be empty." | `drafts.ts` |
| A button says only "Click here" | | | "A button should say what it does, like 'Book a visit'." | `own-rules.ts` |
| A button goes to a page the site does not have | | | "That page isn't on your site. Pick one of your pages." | `own-rules.ts` |
| An outside link does not answer | | "This button's address doesn't answer: example.com/menu" with **Fix the link** | | `worker/editor/edit-mode/looks.ts`, `src/pristine/links.ts` |
| A phone number or an email address that is not one | | | "That doesn't look like a phone number. Use numbers, like 555 0142." and "That doesn't look like an email address." | `isPhone` and `isEmail` in `src/settings/business-facts.ts`, `own-rules.ts` |
| A color that is hard to read | The nearest readable shade is offered | A color outside the approved ones | The color is not used | `src/edit-mode/judge.ts`, `src/brand/contrast-pairs.ts` |
| A logo that is too small | | | Refused, with the size it needs | `src/edit-mode/logo-rules.ts` |
| Too much in one publish | | | 40 changes, 5 pages and 10 items in one publish | `MAX_PAGES` and `MAX_ITEMS` in `worker/editor/operations.ts` |

- **The measure pass.** The site's headers forbid putting its pages in a frame, and that stays. So the editor copies the page's own HTML (this page's as it shows; another changed page's by a plain request, with the draft's words put in by their marks), takes out every script, handler, embed and outside address, and puts the copy into two hidden `srcdoc` frames of its own, 390 and 1440 px wide, with `sandbox="allow-same-origin"`: they can run nothing, and ask only for the site's own style sheets, fonts and photos. It counts the lines of each changed text and looks for words past their box. At most 5 pages and 60 texts, 8 seconds in all. When the frames do not come up it measures at the owner's own width and says "Measured at this screen's width only." A font picked in Style is loaded in the frames too. What this page cannot measure (words in a new part or item on another page, a new page, a detail this page does not show, anything past the caps) takes "Looks good." away and adds "Some changes could not be checked from this page. You can still publish." A page's name in the menu is not measured.
- **The links and the words** are one request, `POST /owner/edit/looks`: https addresses with a public name only, 10 at most, 5 seconds each, redirects not followed. The answer also carries what is worth a line about the draft's words. The log holds counts only.
- **The check and the review run side by side**, each its own request within the 25 calls: the check only reads, and a hard stop is said at once. The review writes the draft, and Workers KV takes one write to a key each second, so the editor sends it at least 1.1 seconds after the last save.
- **Never in the way.** A check that fails or takes over 12 seconds is left out, and "Looks good." is shown only when everything was looked at. The site's own check still runs on every publish.
- **A fix is one step of Undo**, and everything is looked at again after it. Until that is done its row says "Checking…" and neither the publish button nor another fix can be pressed. A fix on another page opens that page first.
- The rules reach the browser as `HLPristine` (`src/pristine/browser.ts`, see "Layers and shared rules"). Tests: `src/pristine/*.test.ts`, `worker/editor/looks.test.ts`, `looks-words.test.ts`, `edit-mode-tidy.test.ts`, `edit-mode-review-writes.test.ts`, `tests/a11y/edit-mode-looks-good.spec.ts`, `edit-mode-looks-frames.spec.ts` (it records no trace: Playwright's trace puts a script of its own into every frame) and `try-it-looks-good.spec.ts`.

### Layers and shared rules (build 12)

The editor is one script, `worker/editor/edit-mode/script.ts`. A new part of it is a **layer**: a file of its own, put in at a marker, so two pull requests do not edit the same lines.

- **A layer** is one string constant in `worker/editor/edit-mode/layers/<name>.ts` (`format`, `quick`, `menu`, `hours`, `business`, `lists`, `photos`, `post`, `buttons`, `nudges`, `looks`), listed with its marker, in the order they run, in `layers/index.ts` (`menu` shares `quick`'s marker and `business` shares `hours`'s). One more, `big-build`, is not in that list: the script's route adds it with the ask box ("Build it for me"). It runs inside the editor's own function, after the ask box, so it can call and replace that function's functions. Its twin for the demo is the file of the same name in `worker/editor/edit-mode/try-it/layers/` (`menu` and `business` need none): it comes right after the owner's layer in the demo's script, so the demo's version of a function wins. An empty layer leaves nothing in either script. To add one, add its marker to `script.ts`, its two files and its line in both `index.ts` files.
- **A shared rule** is a function the Worker and the browser must agree on. It lives in an import-free module under `src/` (it may import other import-free modules there). To give it to the browser, add a line to `SHARED_RULES` in `scripts/shared-rules.mjs` (the variable's name, the file and the exports the script uses) and run `npm run sync:config`. That writes `worker/editor/edit-mode/shared.generated.ts`; commit it. `npm run check:config` fails when it is out of date, and a module that imports anything else is refused by name. The editor and the demo then have the rules as a plain variable (`HLWords.whyShort(...)`). Nothing of this is on a visitor's page.
- Never copy a rule into a script by hand, and never build script text from a function's own source: the Worker's code is minified, so its helpers can go missing.
- Tests: `worker/editor/edit-mode-layers.test.ts` and `scripts/shared-rules.test.mjs`.

### Sections and new pages

A section is one block of a page, such as a hero, a set of questions or a closing call to action. In Edit mode the owner can add a section, move it, remove it, and make a new page. Each change shows on the page before it is published.

#### What it does

- Tap empty space in a section, or anything in it that is not a word or photo, to open its sheet: **Move up**, **Move down**, **Hide** and **Remove**. The same four start **More** on anything inside the section.
- **New**, then **Section**, adds a section. The new section goes after the section you tapped. If you did not tap a section, it goes after the last one that is not a closing section.
- **Section** under **New** opens a picker. The picker lists this site's own section designs. Each one has its plain name, a short description and a picture of it, drawn in the site's own colors, fonts and style.
- Press a design to add it. The new section shows with example words and photos, with a dashed outline and a small **New, not published** tag. Tap its words and photos to change them, as for any other text or photo.
- A moved section appears in its new place, with a dotted outline and a small **Moved** tag.
- **Remove** folds the section into a bar that says **Section removed, not published**. Press **Take back** to put it back in its place. Take back works until the change is published. A section you added and never published leaves nothing behind: it is gone at once, like an item you added, and **Undo** brings it back. The line that says so has its own **Undo** when no other change is waiting, because the bar then shows none.
- Some sections must stay on their page. These are the top section, the contact form on the contact page, the catalog on the catalog page and the list of posts on the blog page. Their **Remove** is turned off, and the button says why. **Move up** is turned off for the section under the top one, and **Move down** for the section that closes the page.
- **New**, then **Page**, asks for one thing: **What is the page about?** That name names the page, its address and its menu link (24 characters at most in a menu). Under **How it looks on Google**, **Title on Google** and **The line under the title** are filled in from the name and the business's name and town (`src/edit-mode/new-page-words.ts`), for you to change if you like. **Make the page** is in view without scrolling. The new page starts with a top section whose headline is the page name. While that is all it holds, **Add a part to this page** stands under the headline and opens the list of sections; it goes once the page has a second part. Its address comes from the name: "Holiday hours" becomes `/holiday-hours`.
- **Switch page**, then **Your pages**, lists the live pages and your new pages, one row each. A row goes to that page with your unpublished changes kept.

#### Limits

- Each added, moved or removed section counts as one change. Each new page counts as one change. Each text or photo edit counts as one change, as before.
- One publish holds up to 40 changes on up to 5 pages. A new page counts toward the 5.
- Only one change can be on its way at a time, and the daily limit applies (see "Limits" above).
- A page's title on Google and the line under it may not repeat another page's. The build refuses a repeat.
- The picker leaves out sections that need something set up first: the contact form, a form, the catalog, the quote builder, gift cards and booking.
- The picker also leaves out list sections whose list has no live item yet. These are latest posts, the post list, the video list, podcast episodes, testimonials and the team.

#### What a draft shows differently

- A new page shows what will go live: its name as the headline, and nothing else until sections are added. Lines its top part could have (a small line, an introduction, a button) are not in the draft, so they are not drawn. A new section holds its design's whole example, and all of that shows.
- A new section does not move into view with the gentle rise that published sections have. That motion runs only on the published site.
- A new section's buttons and players do not work until it is published. For example, a video's play button and a form's Send button.
- The space next to the top section is worked out by the editor, by the same rule the build uses. It matches for every standard section. A site's own section with its own spacing rule may look a little different until it is published.
- Each new section has a dashed outline and the tag **New, not published**. A removed section is folded, as described above. A moved section has a dotted outline and the tag **Moved**.

#### What visitors get

- Nothing new. With Edit mode on, visitors see the same pages as before.
- The section pictures are one file, about 57 KB. Only the signed-in owner can load it.
- The editor script grew from about 44 KB to 73 KB (about 20 KB compressed). Only the signed-in owner loads it.

#### Known limits

- The picker shows each section with its example words. A list section shows the live items it has. A new item appears in it only after a rebuild.
- A section's design (its variant) is chosen when the section is added. To change the design, remove the section and add it again.
- A new page cannot hold the contact form, a form, the catalog, booking or gift cards. Those are still chat or Huston Logic tasks.
- There is no free dragging, and no controls for spacing or layout.

### Files and lists

The **Files** tile, and everything about the items of a list inside a section: adding, moving, hiding and removing one, prices and days. Both show in the owner's editor and in the demo, and both change the page only as a draft until it is published.

#### Files

- The **Files** tile opens the owner's upload inbox. **Add a photo or file** opens the file chooser. It uses the same upload route, limits and checks as the owner page and the **Take or choose a photo** row: JPEG, PNG, WebP, HEIC and PDF, judged by their first bytes. A file the site refuses is refused in the screen, in the site's own words, and progress shows while it uploads.
- The first line says what the files are for. In the owner's editor: "Your AI can see these files and their descriptions when you ask it to use them." In the demo: "Files you add stay in this browser."
- Below it the screen lists every upload, newest first, one row each: a thumbnail (a photo; a PDF shows a "PDF" file mark), its name, its description (the words written beside the photo where it is used) and where it is used: "Used on Home, About", or "Not used yet". The Worker works out where from the live pages and from the unpublished draft (including new pages), matched on the upload's served path (`/images/uploads/<id>.webp`, `/files/<name>-<id>.pdf`) or its draft value `upload:<id>`; a photo that a draft edit replaces no longer counts for the page it was on (`worker/editor/edit-mode/upload-usage.ts`, `usedOn` and `description` in the state answer's `uploads`). The screen asks for the state again when it opens, so a photo just placed shows at once. In the demo the same is read from the tab's own edits.
- On the **Image** screen, **Pick from your files** opens the same list with photos only. Tapping one puts it on the page as a draft. The image keeps its description, which is still required. If it has none, the next step asks for one. **Back** always returns to the tiles.
- Where photo uploads are not set up on a site, the **Files** screen says "Photo uploads aren't set up on this site yet." and offers the ask row, and **Pick from your files** says the same.
- In the demo, a picked photo is read in the browser and kept in the tab, as a photo always is there. A PDF is listed by name only. Nothing is uploaded. The files are kept with the demo's draft in the tab, and **Reset** and **Exit** clear them.

#### Lists, on the page

Build 12, PR 5. The code is one layer, `worker/editor/edit-mode/layers/lists.ts`, with the demo's answers in its twin.

- **Which lists.** A list of items in a section: the questions of a FAQ, steps, highlights, a price list, a gallery's photos, before-and-after pairs, open jobs, legal sections, video cards. The collections (team members, events, posts, videos, episodes, reviews) have a form instead; see "Collection items, designs and addresses".
- **Add.** One plain button stands after the last item of every list: **Add a question**, **Add an item**, **Add a pair** and so on, by the list's own item word. The new item is drawn at once and shows only what is typed: a line not typed yet is an empty pale bar, and an optional line that is skipped is gone at once. None of the design's example words are used. The card opens on its first line. The main button is **Next** while there is another line, then **Done**. A line marked "(optional)" may be left empty and is then left out. From the second line on there is **Back** too, and what was typed on every line is kept. The boxes go by the owner's words, from one table (`boxName` in `src/edit-mode/owner-words.ts`): a question has Question and Answer, a job Job and Details, a pair Before and After, a team member Name, Role and About; anything else has Name, then Description, and a price is Price. Where every item has a photo, the last step is **Choose a photo** and its description. An item that is only photos (a gallery's photo, a pair) is one screen.
- **Format** stands in the card of a new item as it does for one that is there already: each line offers what its field takes. **Link** waits until the item is on the page, because its words are saved nowhere before that. In a long line Enter is a new line.
- **Nothing is saved until the last Done.** Then the whole item goes in one `add-item` request with its `content`: one change, one step of Undo. **Cancel** (or Escape) takes the drawn item away. A tap outside saves the item when every needed line is filled; otherwise the card stays and says "Finish this question, or tap Cancel." The answer of a request may be lost after the change is in: the page is asked for once more, and the item is never offered to be sent a second time.
- **One tap goes on.** With a card, words being typed in place or a filled form open, a tap on another thing that can change (words, a photo, a price, a day, an Add, the dots) saves the open one and opens that thing. If the open one is refused it stays and says why. A tap on anything else only closes, as before.
- **A saved new item is brought into view**, with its "New, not published" tag.
- **Where a new item stands.** Where the published page will have it: an event by its day (and one whose day changes moves at once), a new post, video or episode first (it has today's date), anything else last.
- **A full list** says so where Add was, with one button, "Need more photos?" (see "When something is full"). A list in a part that is not published yet has its Add and its dots like any other (next).
- **A new part is a whole part.** Everything in a section on the site can be done in one that is only in the draft, on a page of the site or a new one: its items are added, duplicated, moved, hidden and taken out, its buttons too, its design changes and it is hidden. The part's words are the owner's own changes until one of its lists or its own button changes; then they go into the part itself (`foldSection` in `worker/editor/edit-mode/layout.ts`), which holds its lists whole, so an item is named by its place and one taken out is gone (**Undo** brings it back). Its design and whether it shows are kept on the part. It is published as it then stands, as one new section. The page draws it again from its design (`newWrap` in `script.ts`), with a place for every item it holds.
- **Three dots** stand at each item's top corner ("Do you deliver?: options" to a screen reader, by the item's own first words cut at 40 letters, with its place and its part as its description; an item with no words of its own is "Photo 2 of 4: options"; a 44 px target drawn half above the item, and never up over the end of what stands above it, so it covers no price and no words). An Add is heard with its part: "Add a question to Common questions". They open the item's sheet, named for the item, with its first words under the name: **Move up**, **Move down**, **Hide** and **Remove**, then **More**. One that is not allowed is off and says why. The sheet stays open after a move, so an item can go up twice.
- **Remove** folds the item into a bar that says "Item taken out, not published". Press **Take back** to unfold it. Removing an item you added takes it away at once.
- Each list keeps its own limits: never below its fewest or above its most. A change that is being published cannot be changed until it is live, and the buttons and dots are put away meanwhile, as they are under **Show before** and (the dots) while a card or the sheet is open.
- All of it is reached with Tab in page order, and is drawn in the editor's own boxes (`data-hl-strip`); no element of the site is restyled.
- In the demo, the same things happen in the tab with the same limits, are kept in the demo's draft, and are cleared by **Reset**.

#### Photos (build 12, PR 6)

The code is `worker/editor/edit-mode/layers/photos.ts`; the numbers it judges by are `src/pristine/photo.ts` and `focus.ts`, shared as `HLPhoto` and `HLFocus`.

- **What happens to every photo chosen through Choose a photo or Add photos**, in the browser, before it is sent: it is read upright; a file over 2 MB is scaled to at most 2,000 px on its long side (JPEG); the part that shows is picked around the busiest part of the picture, or a face in the few browsers that can find one, as the photo's `focus` (middle, top, bottom, left or right); and it is compared with the widest its place gets on any screen (`widestShown`): the `Photo` component writes its `sizes` on a marked photo as `data-hl-sizes`, in Edit mode builds only. The upload route, its limits and its checks are the same as before, and SVG is never taken. A photo the browser cannot read (HEIC in Chrome) goes as it is, kept at its middle, with no word about its size.
- **A small photo** is not used at once: "This photo is small and will look blurry here." with **Choose another** and **Use it anyway**.
- **Add photos.** A list whose items are one photo each (a gallery) has **Add photos** in place of its Add. The chooser takes many. They go in one at a time under "Adding photo 5 of 12". When the owner's limit of 30 requests a minute is reached, the upload waits and goes on by itself. Then one screen, **Your new photos**, says under its name which photos the new ones join ("These join “From the shop”.", or "These join your other photos." where that part has no heading) and shows each photo cropped as it will show, with "What does this photo show?" and a box. **Save** is off until every box has words, and sends one `add-item` with `items`: one change, one Undo step, one row. A small photo has **Leave out photo 3**. **Add a caption** opens a box for one, where the list's items have a caption. Enter (a phone keyboard's Next) goes from box to box, an open caption included, and from the last one to **Save**, which it does not press; a pasted line break becomes a space.
- **Too many.** The gallery's own room: "This gallery holds 12 photos. The first 4 were added." The room in one publish: "One publish can carry 12 new photos. The first 4 were added. Publish, then add the rest." When the publish has less room than the gallery, the screen says how many can be added before the chooser opens. Where each photo brings a phone copy, the screen says why it takes two places, and how many fit: "You can add 6 now."
- **Leaving loses nothing** until the page is reloaded. The photos, their words and captions wait, and **Add photos** shows them again: "You have 3 photos waiting. Finish them or leave them out." An upload under way finishes; the rest go on when the screen is open again. A refusal that comes back after the screen was closed is said in the bar.
- The question "Got a photo of recent work?" opens the same chooser at once when the gallery is on this page. On a page the owner was just brought to, a browser opens no chooser by itself, so the Add is ringed and one line says to tap it.
- **Describe them for me** (ask box on) uses 1 ask for up to 6 photos and fills only the boxes that are empty. The line under it says what is left ("This uses 1 of your asks. 27 left this month."). Closing the screen stops any further ask, and what one already gave is kept. Choosing, typing and saving never call the AI.
- `openPhotosJob()` opens the chooser of the page's gallery (Quick changes and New). A browser opens a chooser only from a tap, so when the job brings the owner to another page the gallery's Add is ringed there, with "Tap Add photos."
- In the demo the photos stay in the tab and the words are prepared ones, with "Sample answer" beside each box. The line under **Describe them for me** says so before the tap: "A sample: this fills in example words, not words about your photos. On your own site the AI writes them from your photos, for 1 of your monthly asks."

#### Writing a post (build 12, PR 6)

The code is `worker/editor/edit-mode/layers/post.ts`; how a body is stored and what is wrong with one is `src/edit-mode/post-body.ts` (`HLPost`).

- **Ways in.** **Add a post**, a tap on a post added in this draft, and, on a post's own page, a tap on its words or the **Change this post** button under them. `openPostJob()` opens a new one from any page (for Quick changes).
- **The screen** has, in this order, Title (90 letters), the post itself, Photo (optional) and Summary (170). The post is a box that shows the words as they will look, with **Heading**, **Bold**, **List** (dots, then numbers, then plain) and **Link** (one of the site's pages, or an https address; one typed without https:// just works). While the owner has typed no summary of their own, it is the post's own first sentence or two, and a line says so. Pasted words come in plain. The microphone button types what the browser hears; the editor never records or sends sound. It never moves the focus, and it stops when another screen opens. Save waits while a photo is going in, and says why.
- **A quote or a photo** an older post holds is a grey row with **Move up**, **Move down** and **Remove**, and is saved back untouched. A published post with no photo of its own has no Photo part; ask by chat to give it one.
- **Save** is one Undo step. A new post is one change ("New post: ..."). A published post is saved with `POST /owner/edit/draft` and `{ page, pointer: "/body", value, post: { title, description, image } }`, all or none; each line that changed has its own row, and the body's row ("Post body changed") lists only the parts that differ. When some of those words are cut it says "Open the post to read all of it."
- **Closing the screen loses nothing** until the page is reloaded: what was typed is there again the next time it opens, with a photo that arrived late, a tidied post and **Put my notes back**. **Start over** drops it. The bar says "Your post isn't saved yet. Open it again to finish it." as the screen closes, whatever is still on its way. That line stands alone: the saved line, the offers, the hint over Publish and the site's question wait for it, and it goes at the next tap.
- **Tidy it up** (ask box on) uses 2 asks and turns rough notes into a title, a summary and a body. **Put my notes back** undoes it. While it runs the boxes are read-only. The AI is told to add no facts, and any web address that is not in the notes withholds the whole answer; the owner reads the post before saving.
- On the page a new post is drawn as the site will show it: with its photo, or as the design shows a post without one. The design keeps that second look in a hidden copy beside each card with a photo (`bareMark` in `src/edit-mode/markers.ts`, only in a build with Edit mode); a design without one loses the photo's box.
- **Publish** checks the outside links in a post too. A new post's row lists where each of its links goes.
- In the demo the post stays in the tab, and Tidy it up gives one prepared post, marked "Sample answer".

#### Buttons and where they go (build 13)

The code is the layer `worker/editor/edit-mode/layers/buttons.ts` with its demo twin; the sections' side is `buttons` in a block's definition (`src/site-blocks/README.md`).

- **Add a button.** A section with room for one has **Add a button** in its sheet and under **More**. From **Quick changes** the parts with room for one are outlined under one line, "Tap the part of the page that needs a button." It asks what the button says (40 letters) and where it goes, and **Save** makes it one change. A section takes two buttons at most, or one beside a button of its own (two again once its own is out); where it has room for no more, or takes none, **More** says why in one line. After **Save** the page moves to the new button. Until it is published it stands where it will be (with the section's other buttons, else under its words) in the look it will have, read off a button of the page, with "New, not published" under it; a tap on it opens its screen again. **Your changes** says where a button goes by its words and the place's name, "Button “See the prices” goes to Services", and an added button can be taken back there from any page.
- **A button that is there** is typed by tapping it. Under its words is **Where it goes**. One of the section's row also has **Remove this button** and, with two in the row, **Put this button first** or **Put this button second**; after a move the screen says "Moved this button first, not published." and the same button stays in hand. How it looks is under **More**.
- **A section's own button** (part of its design) has **Remove this button** too, where the design can do without one. Until it is published its place says "Button taken out, not published", with **Take back**. Where the design always has a button, the screen says so: "This part's design always has a button. You can change its words or where it goes, or hide the whole part.", with **Hide this part**. Emptying the words of a button is refused and points at **Remove this button**. In the ask box, "take out the button" does the same.
- **Where it goes** is one screen for a button and for a link inside words. The place it goes to now is always in the list, marked, also when its page is in no menu. It has a row for each kind of place: one of the pages, **A spot on a page** (a page, then one of its parts by its heading), **The demo** (only where try-it mode is on), the business's own number and email with what they are in the row (**Call 555-0142**, **Email hello@example.com**), each with a row for another one (**Call another number**, **Email another address**; where the business has none, **Call a number** and **Send an email**), **One of your files** (a PDF), a web address, and **Your booking link** (only where the site has one). A row that needs more opens one more screen, and **Back** comes back to that row. A place that cannot be used is refused in one plain sentence under its box (`linkRefusal`, `worker/editor/edit-mode/own-rules.ts`).
- **A spot on a page** has no address until something goes there. The first link gives the section one, made from its heading (`src/edit-mode/spots.ts`), in the same change; it is no change of its own, and it is dropped when no link in the draft goes there. A section's address is never renamed. A link inside words waits for it as `/page#new--spot`, which the Worker (and the demo) replaces before anything is kept.
- **A closing section stays last.** Its **Move up** and **Move down** are turned off and say so, nothing can be added after it, and one is added only at the end. The editor says so before it asks the site's check (`moveLimits` and `addLimit`, `src/edit-mode/sections.ts`; the demo has the same).

#### The menu (build 13)

**Your menu** opens from **Switch page** and from Quick changes. Each page has **In the menu: Yes** or **No**; one that is in it also has **Move earlier**, **Move later** and **Change its name**. With one page in the menu there is nothing to move: the screen says "Home is the only page in your menu." and offers **New page**. The top of the site has room for 6 pages. However many moves are made, the order is one change ("The order of your menu"). On a site whose menu is code (`fixedMenu`) Quick changes does not offer it, and the screen under **Switch page** only says that Huston Logic can change it.

#### Format (build 13)

The layer is `worker/editor/edit-mode/layers/format.ts`; the marks and their one reader are `src/lib/marks.ts`.

- **Format** under the words opens one row with only what the field takes: a heading has **Bold** and **Accent** (where the brand has a second voice), a line **Bold** and **Italic**, a long text **Bold**, **Italic**, **Link**, **List** and **New line**. Names, prices and a button's words take none. A field with one choice shows that button alone. **Bold**, **Italic**, **Accent** and **List** say whether the words picked have it already. With a mouse or a keyboard and no words picked, a mark or a link goes on the word at the cursor, and **List** on its line.
- **On a touch screen words are picked by tapping.** Opening **Format**, or pressing a mark with no words picked, starts it, and a line says "Tap a word. For more than one, tap the first, then the last." A tap picks that word; a tap on another word picks the run from the first to it; a tap inside a run starts again at that word. The line then says what is picked: "Picked: “warm loaf”". The marks and **Link** go on those words. No mark goes on a word nobody named. Holding a word and dragging its handles works as before.
- **With a mouse** the same buttons also stand beside the words picked. Ctrl or Cmd with B, I and K work.
- **Link** keeps the words first and opens **Where it goes**. On words that are a link already it also has **Take the link off**. A PDF that is not on the site yet can be linked; it goes there with the publish. In a list item that is still being written there is no **Link**: it comes once the item is saved. In **Publish**, each side of a before and after also lists where its links go ("Link: ..."), because the words alone do not show it. The assistant links only to a page of the site, to an address already in the words, to the phone number or email in your business details, or to an address you typed in the ask; any other is left out and named, with what to type in the ask, and the rest of the ask is done (`worker/editor/edit-mode/ask/given-links.ts`; the one check is `writesStray` in `ask/steps.ts`, for words, buttons, new parts, items and pages, a video's address and a social link).
- **In a long text** Enter is a new line (Ctrl or Cmd with Enter is **Done**), and pasted lines are kept.

#### Prices and days

- **A price is a price.** Words that are one price ("$45", "from $750", "$12.50 each", "45 €") open the card with the words around the number shown as they are and one box for the number, with the number keyboard. The sign, its side, the commas and the cents stay as they were (`src/pristine/price.ts`, shared with the browser as `HLPrice`). Anything else is refused: "Type the price as a number, like 45 or 12.50." A change of more than half asks once: "That's a big change: $45 to $450. Is that right?" with **Yes, $450** and **Fix it**. There is no letter count, and no "Also in 2 other places": two things that cost the same are still two things. A new item's price is one line of words that takes what the owner types; a number with no sign of its own gets the sign the list's other prices have: "3.75" is kept as "$3.75" and "from 45" as "from $45", and "6.5" as "$6.50" where the list writes two decimals (`newPrice`). A catalog piece's price keeps its own screen.
- **A day is picked.** An event's day opens the card with Day, Starts (optional) and Ends (optional), saved as one step; the end is on the day it starts, unless the event already runs over several days, and then its last day moves along. An offer's last day has only the date box. A day or time with only part of it typed is asked for again ("Pick a real day.", "Type the whole time, like 6:30 PM.").
- **What happens after a last day** is one line under the day box and under the change's row, always from `comesDownLine` in `owner-words.ts`: "It shows through December 27, then comes down by itself." on a site that rebuilds itself that night, else "It shows through December 27. After that it comes down the next time you publish a change." A day that has passed is not refused: "That day has passed. It comes down as soon as you publish." The change reads "Special offer: ends December 27".
- Everything in an offer leads to its last day: under any words being typed, on the sheet of a photo or a link, on its own sheet and in **More** there is one button, **Change the last day** (with the day above it, "Ends January 13, 2027") or **Give it a last day**. It opens the day card in one tap, and what was typed is kept first. An offer with no last day shows nothing to tap on the page; until it is published the day stands under the offer's words as a button of the editor's. An offer's day can be emptied to take it away.
- With a mouse a price, a day and a review open in the same card, not in place.
- **A review's words and name** are kept only with the tick "These are a real customer's words and they said I can use them.", on a new review and on a published one, whatever the reviews switch says; the draft route refuses them without it (`consent`).

#### Moving and hiding (build 10, PR B)

- **The rule.** Any repeated items in a block (steps, cards, bullets, questions, logos, paragraphs) are one list field of objects, so the owner can add to it, take from it, move an item and hide an item, with no AI. Never numbered fields and never a list of plain words. `npm run report:lists` lists every block that breaks the rule (numbered field names, lists of words, and, after a build, repeats in the `/blocks` showcase whose marks carry no list index). The template's own blocks come out clean; a test checks. This is why the Text section and the Photo with text section now hold their paragraphs as `{ "text": "..." }` objects; the page files of an older site that holds them as plain strings need the same change (`"paragraphs": [{ "text": "..." }]`) before they take this template update. Run `node scripts/migrate-paragraphs.mjs` in the site's repo (optionally with the pages folder as its argument): it rewrites `prose` and `photo-text` paragraphs in `src/content/pages/*.json`, prints each file it changed and is safe to run twice.
- **Move.** An item's **Move up** and **Move down** (its three dots, or **More** on anything inside it) swap it with the next item that shows. The page shows the new order at once. A move is a draft list action, `move-item` on `POST /owner/edit/layout` (`reset-order` takes every move back), kept in the list's draft as the order. At publish it becomes the editor's existing `remove_item` and `insert_item` (the same content, with the owner's words in it), after the sets, the removals and the additions. It counts as one change per item moved. Undo, Redo and the change list name it ("moved question 2 down on Services", "Reordered the questions").
- **Hide.** A section and any entry of a list of objects take an optional `hidden: true` (the content check allows it on every block and every list entry; a list still needs its fewest entries that are not hidden). Hiding is the existing `set`: **Hide**, on a section or an item, saves `true` at `/blocks/<n>/hidden` or `/blocks/<n>/content/<list>/<i>/hidden`, and **Show again** saves null, which removes the key. The same checks as taking it out hold: the top section, the contact form, the catalog and the post list cannot be hidden, and a list cannot go below its fewest visible entries; a change in flight blocks it. The renderer leaves a hidden section out and takes hidden entries out of a block's content before the block gets it, so visitors never get them and a page with nothing hidden is built exactly as before. A hidden section is not on the page, so its address is not either: while a button or link on the site goes to it, **Hide** says no in the words **Remove** uses ("This would leave a link on the page “Help” leading nowhere. Change that link first."), for a tap, an ask and the content check alike (`anchorsOf` in `src/blocks/validate.ts`).
- **What the owner sees.** A hidden thing is a thin bar at its place: "Hidden: Highlights" with **Show again** (44 px, reachable by keyboard); "Hidden, not published: ..." while it is only hidden in the draft; "Will show when published: ..." with **Hide again** after Show again on something the page file hides. A build that carries Edit mode marks (never a visitor's production build) leaves an empty stand-in `data-hl-gone` where a hidden section was, and `data-hl-hid` (JSON: each list and the page-file indexes and words of its hidden entries) on a block with hidden entries, so the editor numbers the marks by the page file. A section left out because its last day has passed gets the same stand-in, named "Ended December 26: Special offer", with the day in `data-hl-ended`; the editor draws a bar there: "Special offer, ended December 26" with **Change the last day** and **Remove**. A hidden entry's bar stands where it was while it is only hidden in the draft, and at the end of its section once the page file hides it.
- **The AI.** The outline a plan call gets marks a hidden section (`hidden`) and lists a list's hidden items (`hidden_items`), and the plan instructions say to leave their words alone unless the owner asked about them. Plan steps number items as the list shows them, in the owner's order.
- **Also fixed.** A strip for a taken-out item inside a numbered or bulleted list used an `li` as its shadow host, which browsers refuse; it is now a `div` inside an `li` that takes no number. Undo is available again right after a section or list action (the bar was updated while the action was still marked busy).
- In the demo, the same move and hide actions work in the tab, with the same words and limits, are kept in the demo's draft and are cleared by **Reset**.

### Looks

Build 8 adds looks to the **Style** screen. A look is one ready-made set of brand choices: the brand color, the accent color and the three fonts, changed together.

#### What a look can change

- In a look: the brand color (with the colors worked out from it), the accent color (the color of focus rings and error text), and the headings, body and accent fonts.
- Not in a look: the page and text colors, which Huston Logic sets. The logo. The corner shape, the button style and the spacing. These are fixed in the site's code, so a look cannot change them.
- Corner shape could become a setting later. Whether it does is a decision for Grant. It is not in this build.

#### How looks are made

- No AI is used. Each look is made from the brand's approved colors and the list of fonts the site offers.
- Each look passes the same contrast checks as a color change (see "Brand guardrails"). A look that fails any check is never offered.
- The looks are worked out from the published site, so they stay the same while you try one. A look that is already on the page is not offered again.

#### Trying a look and taking it back

- Tap a look on the **Style** screen. The page changes its colors and fonts at once, on every page. The screen says "<name> is on every page, not published."
- **Take it back** returns the site to the look it had before.
- If you change a color or a font by hand after trying a look, the look stops being one change. Each edit then counts on its own, and **Take it back** is no longer offered for it.
- Publishing or discarding clears the look.
- A look you try is kept in the draft for you, like any other unpublished change.

#### Publishing a look

- A look is one change. The review lists it first as "New look: <name>", and the brand's detail lines follow it.
- A look is a brand change, so it needs a preview before it can be published, as other brand changes do (see "Brand guardrails").
- The look is saved with the same steps as a color or font change, and only the fields that differ from the live site are changed.

#### The demo

- **Your style now** (build 9) is the first thing on **Style**: one line per brand color with where it shows ("Brand color, forest green: links, small headings and soft backgrounds.", "Second color, rust: focus ring, link underlines and warnings.") and one per font with what it is for ("Outfit is for headings.", "Inter is for body text.", "Newsreader is for quotes and accents."). At most twelve words a line, in plain words.
- **A change you can see** (build 9, F4). Every control on **Style** and **Looks** changes the page at once: each swatch and **Use this color** (Any color), the readable-shade button, the three fonts, the logo, each look and **Take it back**. After a pick the changed part of the page is marked (`data-hl-shown`, an editor-only mark) and scrolled above the sheet, and the sheet lowers to a short **peek**: its heading, the picked row ("Brand color: forest green") and **Show the sheet**. The peek lasts four seconds or until **Show the sheet** is tapped; focus moves to that button and, when the sheet comes back, returns to the control that was picked. With reduced motion there is no peek: the sheet stays where it is and the page scrolls the changed part above it. The peek has no animation. Where it shows: a color shows on the first part of the page drawn in that color (found by its computed color), a font on the first heading, body text or accent text, the logo in the header, a look on the first heading.
- The demo shows the same **Style** screen, with the same looks. Nothing is saved and nothing is published.
- The tried look is kept in the browser tab, like the demo's other changes. **Reset** and **Exit** clear it.

### Business: facts and voice

The **Business** tile opens a short list of what a business has: **Hours**, **Announcement**, **Phone, email and address**, **Social media links**, **Towns and areas you serve** and **How your site sounds**. Each opens a short screen with its own boxes and one **Save** at its end. After a save the screen itself says "Saved, not published." and, under it, "Close this, then press Publish when you're ready.", because the bar behind an open sheet cannot. The Hours, Closed or different hours and Announcement screens say the same (`savedSay` in `layers/hours.ts`). **Back** returns to the list, or to Quick changes when a job opened the screen. Leaving a screen any other way saves what you typed. What cannot be saved keeps the screen open once, with the cursor on it, its reason and "Not saved yet. Fix this, or leave again to drop it."; the next way out leaves and drops that one value, and everything else is kept (`hrLeave` in `layers/hours.ts`, the one rule for all these screens). Nothing here uses AI to save; the AI only reads it.

- **Phone, email and address**: the business name, phone, email and up to four address lines. The screen says the name, phone and email show on every page, and ends with a quiet **Social media links** row to that screen (what you typed is saved first).
- **Social media links**: one box for each network (Instagram, Facebook, LinkedIn, YouTube, TikTok, X, Pinterest and Threads). An address typed without `https://` gets it, and `http://` becomes `https://` (`src/settings/tidy-address.ts`, run by the browser and again by the Worker). Only something that is not that network's address is refused: "That is not an Instagram address. It looks like instagram.com/yourname." They show in the footer once you publish.
- **Towns and areas you serve**: up to 120 characters. It shows on no page yet and is not in the search data.
- **How your site sounds**: **How it sounds, in three words** (up to 60 characters), **How it speaks to customers** (300), **Words it uses** (200), **Words it never uses** (200) and **One example sentence** (240). Plain words only: no line breaks, no `<` or `>` and no `[[` brackets. It is stored in `src/content/voice.json` and shown on no page. A new site starts with a plain-words sentence and the voice guide's banned words.

A problem is said right under its box, and the box is brought into view. Each box that changes is one unpublished change.

**The header and footer.** A tap on a social link, the phone, the email or an address shown at the top or bottom of every page opens that detail's screen, and so does Enter or Space on it: in Edit mode it never follows the link. Anything else there keeps its "Top of every page" or "Bottom of every page".

#### What the AI reads

Every suggestion and every ask sends the non-empty voice boxes and the facts (not the links) to the AI, as described under "What is sent to the AI provider" in "The ask box". The words you have not yet published win over the published ones.

#### The demo

- The demo shows the same **Business** screens. Its changes stay in the browser tab, as its other changes do. **Reset** and **Exit** clear them.
- The demo sends the tab's voice and facts with a demo ask only while the demo ask box is on. With it off, nothing leaves the tab.

### Hours, closures and announcements

Build 12, PR 4. Three screens and one sentence. Nothing here uses AI or a credit. The rules are in `src/settings/special-hours.ts` and `src/settings/closure-sentence.ts` (shared with the browser as `HLClosure`), the screens in `worker/editor/edit-mode/layers/hours.ts`, with the demo's side in `try-it/layers/hours.ts`.

- **Hours.** Tap the hours where they show (or the days off under them), or open **More**, **Business**, **Hours**. At the top is **A day off or different hours**, and under it each one that has not ended, with **Change** and **Remove**. Then comes **Note about hours**, a short line that goes with the hours, saved by the same **Save**. Then comes **Every week**: a day is one row with **Open** and its two times. **Same as the day above** shows on a day that differs from the one above it. One **Save** keeps the whole week. Changed times are also kept when you leave the screen any other way (Back, Close, a tap outside); times that cannot be saved keep the screen open once, with the reason under the box, and leaving again drops only that day. When the site could not be reached the line says so instead ("Try again, or leave again to drop it."), and the next way out sends everything once more: what still cannot be sent is dropped, and a value the site refuses then is said and kept first. A way out pressed while a save is on its way waits for the answer. **Don't show opening hours** hides them.
- **Closed or different hours.** Pick the day, and a last day if it is more than one. Choose **Closed** or **Open different hours** with two times (they start from that weekday's usual hours). **Also say so at the top of the site** adds the announcement, with a sentence filled in that you can change; when an announcement is showing, the screen says "This replaces: ..." with its words. **Save** makes one step of Undo of all of it. Then the screen says when it comes down and links to your Google profile, because Google keeps its own copy of your hours.
  - Leaving with a day filled in and not saved is said once ("Not saved yet. Press Save to keep this, or leave again to drop it."): a day off is never made by leaving.
  - The day shows under the weekly hours until its last day has passed, and goes into the search data where the opening hours do.
  - A site that shows no opening hours has nowhere else to say it, so the announcement is always made there, and the box says so.
  - At most 30 at a time, no more than about a year ahead, and no day in two of them.
  - If you **Remove** a day off whose own announcement is still up, the screen says so and offers **Take it down**.
- **Announcement.** The line at the top of every page. Tap it and type; **Show until** and **Take it down** are in the same card, and **Done** keeps the words and the day as one step. A site that shows none has nothing to tap: use **More**, **Business**, **Announcement**. It holds 120 letters. With no last day it stays up until you take it down.
  - There is one announcement. Your own new words keep a link that was beside the old ones; a closure takes that link off with the old words, and **Take it down** removes words, link and last day. **Take back** on the words brings back the link, and the last day as it was before them. Adding a link stays a chat task.
  - **Words that say you are closed** ("We are closed this Friday, December 25, for the holiday.") get one line above the bar after Done: "Show Friday, December 25 as closed in your hours too?" **Yes** makes the day off, says so ("Friday, December 25 now shows as closed in your hours."), and gives the announcement that last day when it has none. The line goes at the next tap. It is not shown when the day is already off, or when the site shows no hours. It reads each sentence, so "Closed Friday. Happy holidays!" gets it too; two different days off in one announcement get no offer, nor do a weekday and a date that do not agree.
- **One thing done is one change.** Words and the day they show until, or a day off with its announcement, are one change in the bar's count, one row in **Your changes** and in the review (its other parts are plain lines under it), and one **Take back**. A part you change later on its own becomes a change of its own. The rule is `src/edit-mode/day-off.ts` (`HLDayOff`).
- **In one sentence.** Type it in the ask box: "closed Friday", "we're closed on December 24", "closed December 24 to 26", "closed tomorrow", "open Friday 10 to 2". It is saved at once, as the screen saves it with the box off, and answered "Done: closed Friday, December 25." with **Undo**. Where the site has no announcement built in, the new one is drawn above the header at once, marked **New, not published**, with **Change**. A weekday means the next one (today counts), and "this Friday" the same. "Next Friday" may be either of two days, so it is asked: "Which Friday do you mean?", with what was typed before it and the two dates as buttons; the box is empty again, and nothing changes until one is pressed. On a Friday it can only be the one a week away, and there is no question. The rule is `src/settings/closure-sentence.ts`, for both editors; an ask that goes to the AI (a longer sentence with "next Friday" in it) gets the same question from the same file, whatever day the AI picked. In an ask that is one of several big steps the part is left out and says "Which Friday do you mean? Ask again with its date.". Anything it cannot read for certain goes on as an ordinary ask; with the ask box on, the AI can set a day off too ("we're closed the week of the 4th"), for the ask's one credit.
- **One announcement takes another's place.** When an ask, or a sentence in the ask box, puts up an announcement while another one shows, the line that says what was done names the old one: "It replaces “Now taking holiday orders”." It is worked out from the announcement that was showing (`replacedLine` in `src/edit-mode/step-words.ts`), in both editors, with no AI. It says nothing when none was showing, when the old one's last day has passed, or when the words are the same.
- **Coming down.** A page is made when the site is published, so a thing with a last day comes down at the first publish after it. With `timed.rebuild` on and the deploy hook set (docs/SECRETS.md, `REBUILD_HOOK_URL`) the site publishes itself again within about 15 minutes of the end of that day, and the screens say "It shows through December 26, then comes down by itself." instead of "It shows through December 26. After that it comes down the next time you publish a change."
- **For the builders.** `POST /owner/edit/closure` (`{ entry, announce, replaces, until }`) makes the one step; `until: true` leaves the announcement's words and only gives it the last day it lacks. `POST /owner/edit/draft` on `settings:notice` `/text` takes `endsOn` beside `value` for the same reason. `openHoursJob(name, day)` in the hours layer opens a screen from a job: `"closure"` (with a day: filled in, **Closed** chosen, the box ticked), `"hours"` or `"announcement"`.

### Where a change shows

A row of **Your changes** is a link to where the change shows: on this page when it is here, else on the first page in menu order that shows it, scrolled into view and ringed. A change that no page shows is no link and says so in its row ("Shown on no page. The AI reads it.", or "The AI and Google read it." for a page's title and description; a color or a font "Shows on every page."). What cannot be ringed yet, such as an announcement on a page built without one, is said in one line: "That shows on the page once you publish." The rule is `src/edit-mode/shows-where.ts`, shared by the Worker and the demo (`HLShows`).

### The site asks

The site asks its owner a quick question when something may need them. The questions are made by rules in code (`src/nudges/`). No question is written by AI, none sends email, and an answer never publishes anything. They show in two places:

- **On the owner home**, in a card called **A quick question**, between **Edit this site** and **What do you want to do?**. The first question shows; a second is folded under it as **One more question**. Each answer is its own button, so the card works with scripts off. An answer that only records something says so: "We'll ask again in a month.", "Your hours stay as they are.", "Thanks. Nothing changed."
- **In Edit mode**, as one quiet line above the bar, one question a visit (this browser tab, today; Exit ends it). It is looked at again after every saved change and every Undo, so it goes when the owner has done the thing by hand. It is the last in the row: the saved line, the first hint over Publish, an offer above the bar, a message, the note after an ask, an open sheet, card or dialog all go first, and it comes back when they are gone, never under a finger that is down or within 400 ms of a tap. It never comes up over what has the keyboard's focus: it waits until the focus or the page has moved. It takes at most a third of the screen; longer words, and on a short screen the answers, scroll down inside it, never sideways. Under 256 px of height it takes a little more than a third, so that one answer and the top of the next still show. A refused answer stays, with the reason under it. Tab reaches it before the bar, and the page can be scrolled clear of it. The code is `worker/editor/edit-mode/layers/nudges.ts`.

 At most two show at a time, in the order below, and at most one of them is about something that ended or passed. Every question also has **Not now**, which hides that question from that owner for 30 days.

| It asks | When | Answers and what each does |
| --- | --- | --- |
| "Thursday is Thanksgiving. Are you closed?" | A public holiday is today or within 14 days, the site has no days off or different hours for it, it is not on a weekday the business is closed every week, and it was not answered "open" this year. | **Yes, closed** saves the closure as a change that is not yet published. If the site shows no opening hours and an announcement is already up, nothing is saved and it opens **Closed or different hours** with that day filled in, so the owner sees what would be replaced. **No, open as usual** only records the answer for this year. |
| "You have 3 changes waiting to be published." | The last unpublished change is a day old. | **Publish them** (or **Publish it**) opens the screen before publishing. |
| "Your announcement ended on December 26 and still shows." | Its last day has passed and the live pages still hold it. | **Take it down** takes it down as a change that is not yet published. |
| "Your offer ended on December 27 and still shows. Publish to take it down?" | A special offer's last day has passed and the live pages still hold it. Nothing else in that part of the page is asked about. | **Yes** opens the screen before publishing. A build leaves an ended offer out by itself; when nothing else waits to be published, **Yes** also hides that part of the page, so there is a change to publish. |
| "Your event 'Open house' is over and still shows." | A listed event has ended and the live pages still hold it. | In Edit mode, **Take it down** takes the event out as a change that is not yet published. On the owner home the answer is **Show me**, which opens that event with its sheet. |
| "Your Home page says 'Open house March 3, 2026'. That date has passed." | A live page holds a date with its year that passed within the last year. A date with no year is never asked about. Policy pages and words such as "since" or "updated" before the date are left alone. | **Show me** goes to that page and outlines the words. |
| "Are these hours still right?" (the hours are listed under it) | The site has opening hours and nobody has said they are right for six months. The first six months start on the day the site's questions first ran. | **Yes** records that day. **Change them** opens **Hours**. |
| "Got a photo of recent work?" | A live page has a gallery and no new photo went into a gallery for 90 days, counted the same way. | **Add photos** goes to the gallery and opens its Add, as Quick changes does. |

An answer that opens something is asked again on the next page until the thing is done. After **Yes, closed** Edit mode says "Friday, December 25 now shows as closed in your hours. Saved, not published." with **Show me** (goes to the day in the hours and rings it), **Also say so at the top** (the closure screen for that day, box ticked) and **Undo**. Another answer that made a change says "Saved, not published." with **Undo**, and the home says "Saved, not published. Choose Edit this site to publish it."

Under every question stands "Nothing goes live until you press Publish." With `timed.rebuild` on, an ended thing is left to the timer: it is not asked about until the timer's second try, six hours on, has had its time. The photo question is asked only where the gallery's own Add works (uploads on).

**In the demo** the same rules (`HLNudges`, from `scripts/shared-rules.mjs`) run in the tab on the page's own data, and an answer changes only the tab. When nothing is due it asks about the next holiday of the year, so one question always shows. The build writes the country into the demo's site file; with the questions off it writes none and the demo asks nothing.

**What is remembered**, all in `EDITOR_KV`, with no personal data:

- `nudge:site`, shared by the site's owners: the day the questions first ran, the day the hours were last confirmed, the day a photo last went into a gallery, and the holidays answered "open" with their year.
- `nudge:<owner key>`, one per owner (the key is a short hash of the email): which questions that owner hid, and until which day. It expires on its own.

**Turning it off:** `editor.editMode.nudges` in `site.config.ts` is `{ enabled: true, country: "US" }` by default. With `enabled: false` there is no card and no line, and the two routes (`GET /owner/edit/nudges`, `POST /owner/edit/nudge`) answer 404. It also does nothing while the editor or Edit mode is off.

**Adding a country's holidays:** add its two-letter code and its days to `HOLIDAYS` in `src/nudges/holidays.ts` (a fixed date, or the nth weekday of a month), then set `country` to that code. `npm run check:config` refuses a country with no list.

**The monthly note** repeats one of these facts under **Worth a look** (see "Your notes").

### The ask box

The ask box is an optional part of Edit mode. The owner types what they want in plain words, and an AI (a computer model that writes text) turns it into edits. The AI is Claude, made by Anthropic. The ask box is off until Huston Logic turns it on for the site.

#### What it does

- The ask is made in the one ask box, which is on every screen (see "The conversation on the screen" below). Type in it, or tap the thing you mean first, for example "make this shorter" or "say we're closed Dec 24 and 25". An ask can be up to 500 characters.
- What you tapped is outlined while the sheet is open.
- Every ask ends in one of these ways (a job on many pages first has a say-back of its own, see "Three sizes" below):
  - **Done.** The change is made, shown on the page and marked as not yet published. The bar says how many changed. Then **Your changes** has **Take back the AI's last change**.
  - **Said back first.** More than one change, something hidden or taken away, words that would leave a line empty (even in the thing you tapped), a page that is not on screen, or something other than what was tapped, is listed in plain lines before anything happens: **Do it**, **Change my ask** or **Cancel**. **Do it** makes every change as one step, asks the AI nothing and uses no ask. A time the owner did not say ("we're closing early this Saturday") is one question in the same list, with four times to tap and a box for any other; a time the day cannot have is said there, and the question stays up. Two days that each miss a time are asked about one after the other. It waits an hour: after a newer ask, or when what it would change has changed since, **Do it** changes nothing and says so. If the answer to **Do it** is lost on the way, pressing it again gives the same answer and makes nothing twice.
  - **One question back.** The AI needs one thing it does not know, such as a new price. Tap one of its short answers, or type one. A new phone number or email for the business is always asked for when the ask does not give it: the AI never takes one from a page.
  - **Part of it.** What can be done is done, and each part that cannot is named with what it needs: a new part built, or a person. **Send to a person** passes those on.
  - **None of it.** The same list, with nothing changed. The box never only says that it can't.
  - **Out of credits.** The box says when credits come back. See "Credits" below.
- Changes from an ask are not live. They publish only when you press **Publish** in the bar and again under the list, the same as tap edits.
- **Take back the AI's last change** in **Your changes** puts back the words the last ask changed. It does not touch your other edits.
- To speak, press **Microphone** in the ask box, or the microphone key on your keyboard. Either types what you say. The site does not record your voice (see "The microphone" below).

#### One conversation

The ask box is one conversation. What the owner said and what was answered is kept in order, on every page, and every new message is sent with the ones before it, so "move it higher", "no, the other one", "use the second photo instead" and "yes, but keep the prices" are understood. This part is about the Worker's side (`worker/editor/edit-mode/ask/thread.ts`, `service.ts`).

- **What is kept.** `askthread:<ownerKey>` in `EDITOR_KV`, the newest 60 messages, for 30 days after the last one. It survives closing the sheet, another page, another device and a failed reply. **Start over** (`POST /owner/edit/ask/clear`) empties it and lets go of whatever was waiting; the changes already made stay. `GET /owner/edit/ask/thread` and the state answer (`ask.thread`) give it to the screens.
- **What the AI is told.** The newest 12 messages, at most 6,000 characters, as data in `<conversation>`: the owner's words, the answer, what was changed (the words before and after) and what it was about, by the numbers and ids the page has now. A change the owner took back is marked, and so is the newest one, the only one **take_back** can undo.
- **How a change is said.** Before it is made, as what will change ("Hide “Our tea”"). Once it is made, as things are now (`ask/done.ts`): "Changed: Section heading on Home is now “Sample cakes”, not yet published.", "Changed: “Our tea” is hidden now, not yet published." New words are shown, shortened. A part that could not go where it was asked is said with where it is: "Changed: “Questions people ask us” moved. Nothing can go above the top section, so I moved it to second. Not yet published." Several changes are counted, or named when they are fields of one page, and each has its line under the message. What is taken back is said by what stands again: "Taken back. Section heading is “Our sample cakes” again."
- **What a thing is called.** One rule for an ask, its choices, **Your changes**, **Undo**, what the screens say themselves and the demo (`src/edit-mode/thing-names.ts`, shared as `HLNames`): by what a visitor reads on it. An entry of a list goes by its caption, title or question ("the photo “Almond slices”"); with none, by its place and its part, and then, short, by what its photo shows ("photo 3 in “From our counter” (“A tall jug beside two small cups”)"). Its place is the one on the live page until the owner moves something in that list. Where two things on the page have the same name, it says which: "the second “Our cakes”", and "the second “Our cakes” (the copy)" while the copy is not published. An entry or a button that another part has too says which part it is in. The AI gets these names (`called`, `ask/names.ts`) and is told to use them, and which section an unpublished copy was made from (`copy_of`).
- **What still fits.** `more_that_fit` on a list and `more_buttons_that_fit` on a section are how many can still be added, never how many there may be; the AI is told that only 0 is full, and then to offer another section of the same kind, or one made to hold more, before taking anything out.
- **"No, the other one"** takes the last change back and makes the other, as one step for **Undo**. Both are said, the one taken back first. What is no longer the newest change is not taken back: the answer says so and what to do.
- **A yes or a no typed** ("yes", "go ahead", "never mind") to what is waiting is **Do it** or **Cancel**, and uses no ask. While a Build is going on neither can be done: the answer says that it is still being built, and Undo takes it back once it is in. "Yes, but only the first" is a new ask about it.
- **What waits, waits an hour:** a say-back, a question, a bigger job and a write-up. After that the answer says "That waited too long, so the page may have changed." and **Ask again** sends the same words.
- **The same message twice.** The browser gives each message an id. One that is finished is answered again from the record, one still running says so (`askrun:<ownerKey>:<id>`, kept a day, whatever another screen sends after it), and neither uses a second ask. The draft remembers the newest six messages that changed it, so one is never made twice. A page opened meanwhile is told which message that is (`running`, beside the conversation). A reply that failed stays in the conversation and can be tried again with the same id; when the AI gave no answer the ask is given back, and one message is run at most three times.
- **A free command** the browser ran ("undo", "hide this") is written down too (`POST /owner/edit/ask/note`), so the next message knows of it.
- **A thing on another page.** The answer names the page and has one button, "Open About and do it there", which goes there with the words of that part. An address, a number or a social page's name in them that the owner never gave does not go along: the button then sends the owner's whole message.
- **Photos in a message.** Up to 12, by the ids of files already in the owner's files. The AI is sent their pictures (768 pixels, as WebP) in order, and "this" and "these" mean them; it costs no more. A photo with no words is answered without the AI and for free: "It's in your files. Where should it go?", with up to five places on the page and **A new part**. When a message has no photos, those of the newest message with photos among the last three go along, at most 4. When a change needs a photo it was not given, the answer asks for one, and a photo sent alone is the answer. A photo that has left the files is named, and the owner is asked to add it again.
- **More than one answer holds.** An ask of more than 8 steps is made in two parts: the first are done, "That is a lot for one go, so I did the first part. 2 more things are left:" says the rest back, and **Do it** makes them with no AI and no ask. **Cancel** keeps the first part. Nothing is taken away before a yes: when the ask starts with that, all of it is said back.
- **A part made into another kind** ("put this photo in it", of a part that holds none) comes from the AI as two steps, a new part beside the old and the old one taken out. When the new one keeps words or a photo of the old, the two are one change (`ask/instead.ts`): said as one, one step for **Undo**, one row in **Your changes**, at the old one's place and with its address, so links to it still work. It is made at once when everything the old part held is in the new one; else it is said back first with what would be lost. **Take back** on that row puts the old part back. On the page there is only the new part: no box says the old one was taken out.
- **A full list, by a tap.** `POST /owner/edit/ask/offer` writes down a version of that section that holds more, in words of our own, for **Build it for me**. It is offered only where a build could start.

#### The conversation on the screen

Build 13. This part is about what the owner sees (`worker/editor/edit-mode/layers/chat.ts`; the box itself, its photos and the microphone are in `script.ts`; the demo's twin is `try-it/script.ts`).

- **The one box.** **Add photo**, a box ("Ask for a change…"; "Ask…" on a phone no wider than 340 px), **Microphone** and **Send**. It is in the bar, at the foot of every screen of the sheet, and at the foot of the card a phone's words are typed in. It is one node that moves, so what is typed and the photos added are still there after a tap elsewhere, a closed sheet, another page or a reload (`hl-ask-box` in the tab's session storage). `tests/a11y/ask-box-everywhere.spec.ts` walks through every screen at 320 by 568, in the owner's editor and the demo, and fails where the box is missing, covered or too small.
- **What it is about.** After a tap the box says "Ask about this…", and its name for a screen reader is the thing ("Ask about this headline"). In the chat a chip says so in words, with **Ask about the whole page instead**. When the screen closes the box is about the whole page again, unless something is typed in it.
- **Send** puts away what is open first, as its own **Done** or **Save** would. What cannot be saved keeps its screen, and the message stays in the box. Then the chat opens: the owner's messages, each with its answer, oldest first, and the newest just above the box.
- **An answer** is one heading, a few short lines, one main button and the lesser ones under it. Only the newest answer has buttons. **Undo** stands under a change for as long as the bar's **Undo** would take back that same change.
- **What a change is called.** A new photo is told by the part it is in, and the page goes to the photo itself. A photo that was swapped says so when the words under it still tell of the old one ("The words under it still say “Lemon tart”."). A design is said as a person sees it (`looks` in the section's definition: "the photo on the right"), here, in **Your changes** and where a design is picked. When it shows only on a wide screen (`onPhone` in the definition) the answer says so: "On a computer, “Order ahead” has the photo on the right now. On a phone it stays above the words." **Your changes** names a new photo by its description.
- **After a change.** On a phone the chat closes and the page shows what changed, with a note, or a line over the bar: **Undo** and **See chat**. Beside a computer's side panel the chat stays, and the page scrolls to the change just before it is made. After something is taken out or hidden, by an ask or by a tap, the page shows the place where it stood: its strip, or what stands there now. When a part could not be done, the chat stays open; if it was closed meanwhile, the line over the bar says so ("I couldn't do 1 part.").
- **The bar beside the chat.** On a computer the bar ends where the panel begins, so **Quick changes**, the count, **Undo** and **Publish** are in view and each works with one press, by mouse and by keyboard. The chat is an open dialog, and everything outside it is out of the keyboard's reach, so while it is open the bar is inside it (`barBeside`, a popover). **Publish** closes the chat first.
- **An offer.** Where something close to a part that was left out can be done now, the answer says it in one line ("I can add a part that says how to order, with a button to call you.") over **Yes, do that**, which sends that as the next message, with the same photos (`instead` of `leave_out`). **Send to a person** opens with what the owner asked, all of it; where some of it was done, with only the parts that are left, by their names (`name` of `leave_out`, `leftName`). It never holds the answer's reason: that goes along by itself, in the write-up.
- **A press is never lost.** While a change is being saved, or another step is on its way, the next press waits its turn and then runs (`inTurn`); only the same press twice (a double tap) is one. While a finger is down the page is not drawn again, and after a new press the page no longer scrolls to the last change (`untouched`, `showGone`, `glide`). "Undo that", "actually undo that" and "take that back" put back the newest change whoever made it: an ask, a tap, or a closing with its announcement.
- **Undo and Redo, wherever they are pressed,** leave the reply of the message whose step it was as it is and add its last line: "Undid …", which goes again after **Redo**. The Worker's answer names its step (`step`), so **Undo** under a reply never takes back a change made after it.
- **While you wait.** The chat can be closed. The line over the bar says "Asking the AI…", then what came of it, with **See chat**. A line about something that waits for you ("Your ask is ready. It waits for your yes.") stays until you go there.
- **If it doesn't get through.** The editor asks again by itself, with the same id, so nothing is made or charged twice. After that the answer says "That didn't go through.", why, and **Try again**. A message on its way when the page reloads is asked for again in the same way, and so is one another device is sending: it gets that answer here too. In the demo each send counts as one of the visitor's asks, so nothing is sent again by itself. An answer that comes when the visitor has gone on to another page changes nothing there, and says so.
- **Change my ask** puts the words and the photos back in the box, before anything that is typed there; when there isn't room for both it says so. An answer to tap, **Ask again** and **Try again** leave the box as it is. What waited still waits, until the new message is sent. **Cancel** lets go of it.
- **Start over** empties the conversation. It says "Started over. Your changes are still here." once the Worker has forgotten the conversation too (only "Started over." when there are no changes), and brings the conversation back, with a line, when that didn't go through. Said in the box ("start over", "can we start this conversation over?") it does the same, and is free.
- **Photos.** **Add photo** takes up to 12 in one message. Each shows small above the box while it is prepared and sent, with **Remove**; one that fails says why, with **Try again**. **Send** can be pressed at once: it goes by itself when the photos are there, about what was tapped when **Send** was pressed. While other words or another screen are open it waits for them to be closed. A photo cut off by a change of page is told of beside the words. Photos may go with no words. An answer that needs a photo has **Add photo** in it.
- **Getting back to it.** Once something was said, **See chat** is in the bar, at rest and while the box is typed in. With nothing in the box there is nothing to send, so it stands in **Send**'s place; the first letter or photo brings **Send** back beside it. While a line over the bar has **See chat**, the bar leaves it to that line. It is also the first row of **Quick changes**.
- **A press stays where it is.** While a finger or a button is down the bar neither opens nor folds, and a press that began in the editor is never a tap on the page.
- **The phone's keyboard.** While the box is being typed in, it stands right on top of the keyboard and the bar's own buttons wait underneath (`visualViewport`, never a guessed height).
- **A very short window** (a page at 400%, a phone on its side or with its keyboard up: under 430 px). The chat takes all of it. The box gives way and scrolls, with its row of buttons in view, so a message shows too.
- **A message for another page** ("Open About and do it there") is sent once nothing is open there, however long that takes.
- **What is read out.** One announcement for each answer. An answer that asks for something takes the keyboard to its heading, which is read with what was done and why; nobody who is typing is moved. The messages can have the keyboard themselves, so older ones can be scrolled to.
- **Exit** takes the conversation, and what was in the box, out of this browser; the Worker's copy is there at the next sign-in. The demo keeps its own under other names (`hl-try-chat`, `hl-try-later`, `hl-try-box`), so it never shows or writes over an owner's. A visitor's photo stays in the tab, and its file's name is not sent to the demo's AI.

#### Ask from anywhere

Edit mode, build 11; since build 13 the ask box is on every screen ("The conversation on the screen").

- **The chip**, in the chat, says in plain words what the ask is about: "About this headline", "About this part of the page: “Our menu”", "About this photo". Its clear button, "Ask about the whole page instead", removes it; the chip then reads "About the whole page". A tap on the page itself, a link in the menu or a document, or a sheet opened from the bar, starts with the whole page. The chip's section goes with the ask as `block` (as before) and the tapped field as `tapped`, the full pointer `/blocks/<n>/content<field>`, or the document's own for a post, a person or a business detail (`item:posts/<name>/title`, `settings:business/phone`; the chip then stays on the page). The Worker uses `tapped` only when it is one of the things it offers for this ask (anything else is ignored, never an error). It is told beside the ask, and "this" in the ask means it. With `tappedNow` true it was tapped for this message; the same place named again without it counts as the earlier tap, and "this" is then what the last message was about. It is data, never an instruction. Credits, caps, the meter, the checks and publishing are unchanged.
- **Free commands.** Before any AI call the words are matched, ignoring case, punctuation and "please", against plain commands the editor can already do: **undo**, **redo**, **start over**, **hide this**, **show it again**, **move this up** or **down**, **duplicate this**, **take this out** (or **remove this**), and **switch to** (or **go to**) a page by name (a name the site has; anything else is a plain ask). A match runs the editor's own action, the same function its button calls, and names what it did ("Undid: headline on Home.", or "Done."). Once five asks or fewer are left it adds "This was free. It didn't use one of your asks."; before that, with the ask box off and in the demo it doesn't. No call to `/owner/edit/ask`, no credit. If the action cannot be done (undo with nothing to undo, a section that must stay first) the line says why, still free. A part of the open page can also be hidden or brought back by its name, with nothing tapped: "hide the blog part", "bring the blog back". Its name is its heading, or what its kind is called; "the", "part", "section" and "bit" do not count, and some of the heading's words are enough where the words say a part is meant or a hidden one is asked back. It is done only when exactly one part fits; two or none is a plain ask. Hide, move, duplicate and take out are about the chip's list item, else its section; with the whole-page chip they do not match and go to the AI like any other words. **Show it again** shows the tapped thing if it is hidden, else the last thing hidden on the page. They keep working with no credits left, and with the ask box off. A day off typed as a sentence ("closed Friday") is one of them ("Hours, closures and announcements").
- **Everything else** goes to the ask box: a small ask applies at once with the note and **Undo**; a medium ask is said back first (**Build**, **Change my ask**, **Cancel**). While it is going the answer says "Asking the AI…". Where something can't be done there is **Send to a person**. A question back changes the box's name to "Your answer" until it is answered.
- **With the ask box off** (the default) the box still shows and free commands still work. Anything else says "That needs the ask box, which isn't on for this site." and offers **Send to a person** with the words filled in. With no credits left it says when asks are back, and free commands still work.
- **The demo** (with the demo ask box off): the box works for free commands. Anything else is answered in the chat, "On your own site, this asks the AI. Here, try a sample:", with the samples under it. Words that name a job of **Quick changes** get that job's button instead ("You can also do it yourself:"). **Send** with an empty box shows them too: **Try a sample:** with the ones that fit the thing you tapped (the headline sample only on a headline, the catalog sample only on a catalog piece), then **For the whole page:** with the rest. Each is marked "Sample". Three of them are asks said as an owner would say them: two jobs in one sentence (a closing time on a chip, and a button), a hidden section, and a countdown clock, which is left for a person; they play on the same screens as the owner's (`try-it/layers/ask-samples.ts`). Each sample says what it `fits` in `worker/editor/edit-mode/try-it/script.ts`. With the demo ask box on, the box works as on a real site; photos stay in the browser and are never sent. **Reset** and **Exit** forget the conversation.
- Enter sends, Shift+Enter adds a line, and the box grows to about five lines. Every target is at least 44 by 44 px.

#### What you can ask for

Whatever an owner can do by tapping, they can ask for. `src/edit-mode/abilities.ts` is the one list: each thing an owner can do names the AI's step that does it, the plain words that need no AI, or the reason the AI never does it. A test fails for a new tap that has none of the three.

- **Words:** any words on the page, a day, a page's title and line on Google, a post, an event, a person, a video or an episode, the business name, phone, email and address, everywhere they show.
- **Photos:** one of the owner's files in a photo that is there, and which part of it shows. When the AI has nothing to say about the photo but its file's name, the box asks "What does your photo “…” show?" and puts the owner's answer in; that uses no ask.
- **Parts of a page:** add one with its words; duplicate, move, hide, show again, take out, put back; change its design; or make one into another kind, such as a text with a photo in it ("put this in it").
- **Lists:** add an item with its words; duplicate, move, hide, show again, take out, put back.
- **Buttons:** add one, change its words, where it goes and its look, swap two, take one out. A button goes to a page, a part of a page, a file, the demo, a phone number, an email, the booking link or a secure web address, and a link in the words goes to the same places. A web address, a number or an email has to be one you gave, one already there or your own ("Format", **Link**).
- **Posts, events, people, videos and episodes:** add, duplicate, take out, put back.
- **The business:** the announcement, days off and different hours, the week's hours, social links.
- **The menu and the look:** a page in or out of the menu, its name and place there; a ready-made look, a color, a font. Not on a site whose menu or brand is fixed.
- **Prices in the catalog:** by a percent, for a choice, a filter or every piece ("Bulk changes by asking").

The AI never writes or rewords a review, changes the logo or the voice boxes, edits a catalog piece, throws away every change, or publishes.

**What was tapped is a hint, not a fence.** The AI is given the whole page and the site's settings with every ask, and told what was tapped. "This" means that thing; an ask that names something else is about that, and is said back first.

#### The microphone

The microphone button asks the browser to listen and puts what it hears in the box as text; the owner still presses **Send**. Nothing is sent on speech alone, and the editor never records, keeps or uploads audio. Where the audio goes is the browser's business: on the owner's device where the browser can (Chrome and Edge, with the on-device model, asked for only when the browser says the owner's language is available there), otherwise the browser maker's speech service (Google for Chrome, Microsoft for Edge, Apple for Safari and every iPhone browser). Firefox's release builds have no speech recognition, and neither do some others; the button then focuses the box and says "Use the microphone key on your keyboard to speak." The same words appear on an error (`not-allowed`, `service-not-allowed`, `network`, `audio-capture`). Only the typed or recognised words reach the Worker, when the owner presses **Send**. Nothing is saved. Checked 15 December 2026.

Every site sends `Permissions-Policy: microphone=()`, which blocks speech recognition in Chrome. `public/_headers` (from `scripts/headers-text.mjs`, by `npm run sync:config`) sends `microphone=(self)` only when `editor.enabled` and `editor.editMode.enabled` are both `true`, because the microphone exists only in the real editor. With the editor off, the header is unchanged and every page is identical to before.

#### Three sizes

The first call reads the ask and sorts it into one of three sizes. It is the same call that does a small ask, so a small ask never costs a second call.

- **Small.** Up to 8 changes on the page in view or in the site's settings, in one answer ("What you can ask for" above). It costs 1 credit, however many changes it holds and whether or not it is said back.
- **Medium.** The same changes on several pages, a new page, or more than 8 changes. The box says it back first. It shows **Here is what I think you want:** with one to three plain lines, then its reach, "Reach: this page" or "Reach: the whole site", with a button to switch it ("Switch to the whole site" or "Switch to this page"), then "This uses 5 of your asks. Build it?" and three buttons: **Build**, **Change my ask** and **Cancel**. The first call picks the reach (`reach` in `size_up`: `page` when the ask is about the page the owner is on only, `site` when it names other pages or the whole site; with none given, `site` when it lists a page other than this one, else `page`). **Build** sends the owner's choice, and the plan call's outline is then that page only, or every page. A plan with the reach of this page can change nothing on another page: a step that names another page is left out and the box says so. The first credit is already spent reading the ask; nothing more is spent until **Build**. With too few credits left, **Build** is off and says how many more asks it needs. The say-back is held for an hour. After that, **Build** says it waited too long and costs nothing, and **Ask again** sends the same words.
- **Big, or needs Huston Logic.** The ask needs something that does not exist yet (a new kind of section, a look past Style), or accounts, a domain, payments or an outside system. The box says what it understood, "This needs Huston Logic to build." and **Send to a person**. That opens the request screen with the ask in the box (see "Send to a person") and sends a write-up as one plain-text request: "Owner's words", "What the AI understood", "Pages and sections", "What would need building" and, when an older page sent one, "Owner's note". It counts against the owner's 5 requests a day, like any other request. Where Build it for me is ready (below), an ask that needs something new built offers that first.

**Build and the plan.** On **Build**, the Worker takes the 4 more credits (all of them or none), then makes one call to the plan model (`editor.editMode.ai.planModel`, `claude-sonnet-5-5` by default). It is given the ask, the understood lines, an outline of the site (every live page and every new draft page: its path, name, sections with their kind and design, each field's id, label, length limit and current words, and its lists), the saved voice and business facts, the owner's files and up to 12 photos: the ones sent with the message first, then those the first call named. It answers with the same steps as a small ask (`ask/tools.ts`) and one more, `new_page`; the page `@new` in a step is the one the last `new_page` made, so a plan can build a whole new page. A plan has at most 40 steps on at most 5 pages (each new page counts as one). The AI names things only by the ids and numbers in the outline. The Worker maps them and runs each step through the same draft functions a tap uses (`ask/steps.ts`), so each meets the same checks and limits. A step the draft refuses is named, and the rest land.

- Everything that lands is **one step of history**: **Undo** takes back the whole plan in one go, and **Take back the AI's last change** in **Your changes** does the same while the plan is still the newest step. Each change is in the change list as usual. Nothing is published.
- The plan is told how many changes one publish still has room for (40, less what is unpublished) and to share them between the pages. If it writes more, what fits lands in order and one line says the rest: "23 more changes did not fit: one publish holds 40. Publish these, then ask again."
- A plan that would take a line's words out is not made at once: what it will do is listed first, with that line at the top, and **Do it** makes it with no more asks spent.
- What could not be done is named, each with what it needs, for example a time that was not given or a design the site does not have.
- A plan the AI answered but that could not be used keeps its 4 extra credits (build 10, Grant's decision of 13 December): no valid plan (including one over 40 steps), no steps, or every step refused. Nothing changes, the say-back ends at once with no free retry, and the box says "The assistant did answer, so the extra asks are spent." and "ask again from the start (that takes 1 ask)." Words about credits being "given back" are never shown for these cases.
- The 4 extra credits are given back only when the AI service itself failed (a network fault, a 120 second timeout, or any answer that is not a 200) or our own side failed before or around the call (the site's outline or GitHub could not be read, or an unexpected error). Nothing changes, and the say-back is kept for **one more Build**, and the box says so. **Build** is tried at most twice for one say-back; after the second try, the say-back is gone and the ask has to be sent again (1 credit). One Build runs at a time: pressing it again while one is running says "Your changes are still being built."
- The plan call waits up to 120 seconds (`ASK_LIMITS.planTimeoutMs`), because it may write up to 8,000 tokens; a small ask waits 30. A Worker is not billed for time spent waiting on a fetch.
- An added section, list item or new page comes with its own words, written from the ask and the site. A design's example words never reach a page: a line that may be left out is left out, and one the design needs is asked of the owner in one line ("What should it say under “We cater office breakfasts”?"), whose answer uses no ask. A plan cannot ask, so that part waits and its question is listed. The plan has the same steps as a small ask, and one more: a new page.
- A photo is placed with a description the plan writes from the picture. The owner can change it on the **Image** screen.

**Photos.** Only when uploads are on. The photos sent with the message, then the files named by the first call (at most 12 in all, and only files in the owner's inbox), go to the plan call as pictures. Each is downsized by the Images binding to 768 pixels on its long side, as WebP, so a photo is about 790 tokens (768 x 768 / 750). The file's name and description, and the pages that use it, go as text. Without uploads, no photos are sent.

**Where the key is read.** `askKey` in `worker/editor/edit-mode/ask/key.ts` is the one place the API key is read, and every AI call (the first call, the plan and a suggestion) goes through it. It returns the Worker secret `ANTHROPIC_API_KEY`. No screen and no route lets an owner enter, see or store a key.

#### Part of an ask only Huston Logic can do (build 10)

The first call's `size_up` tool takes an optional `huston_part`: a short phrase for the part of a medium ask that no allowed step can do, like "Connecting your calendar". A medium ask with one is said back in two parts: the understood lines and "I can build the rest now. Connecting your calendar needs a one-time setup with Huston Logic.", then "This uses 5 of your asks. Build it?". The phrase is held with the say-back. After **Build** (done or partial) the answer carries it, with whether the plan added an events list or events, and the note offers three choices: **Add my events myself** (only when the plan added events; it opens **New** on the events list), **Send to a person** (the request screen with that part in its box; it sends the held write-up through the same send route as a big ask, so it counts against the 5 requests a day) and **Drop it** (Undo). The write-up names the owner's words, what the AI understood, the pages and "what would need building" (the phrase). Nothing connects to a calendar or any outside system: that is Huston Logic's.

#### Show me what changed (build 10)

Every ask, small or medium, real or a demo sample, shows where it changed things. Before anything changes the page scrolls to the first thing the ask will change and outlines it; then the change shows in about one second (the old words fade out and the new fade in: opacity only, set on the element by the editor's own script, never a site class); then a note (a region named "What changed", read out politely) says the answer's own first line, as the chat has it, such as "Changed: Section heading on Home is now “Sample cakes”, not yet published." (with several stops, also which one this is: "1 of 3: the headline"; and, for an announcement, which one it replaces) with **Undo** (one step, the whole ask; it and **Drop it** are off, with the reason, while words are being typed or another change is on its way, and the note goes only once the step is back; it also goes when the next message is sent, or when the same step is taken back with the bar's **Undo**, the ask box or **Your changes**), **Next change (2 of 5)** when there are several, any choices the ask brought, **See chat**, and **Done**. Beside a computer's side panel the chat says it instead, with **See what changed** when there are several or they are on another page. **Next change** steps through each the same way, across pages: the steps wait in the tab's session storage and the next page picks them up where it left off (a new, unpublished page is drawn in place in the demo). A new page and its first section are one stop. With reduced motion on there is no fade and no smooth scroll: the page jumps to it, outlines it and shows the note. Where the change was made on another page (a new page), the fade is replaced by just arriving there; the old words are only faded where they were on the screen before the change. Changes made by tapping do not use this.

#### Build it for me

An ask that needs something that does not exist yet (a new kind of section, for example "a section that shows my prices as cards") can be built as a preview the owner accepts or drops. It is on by default: `editor.editMode.ai.bigAsks.perMonth` is `2`, a whole number from 0 to 10, and `0` turns it off for good. The offer shows by itself once everything it needs is there, and until then such an ask goes to Huston Logic with nothing said about builds:

- The site's settings: the ask box on, `editor.workersSubdomain` (the preview's address) and `editor.github.botLogin`. With one missing the routes answer 404 and `editor.js` carries none of its code.
- The site's GitHub setup, proved: `docs/proposals/big-ask-files/README.md` has the steps.

**How the setup is proved** (`worker/editor/edit-mode/ask/big-ready.ts`). The editor's App cannot read secrets or variables, so the repository checks its own: `big-ask-ready.yml` runs on every change to `main` and is green only when `EDITOR_BOT_LOGIN` equals `editor.github.botLogin` in `site.config.ts` and a one-token test message to the builds' model works with the key. With `BIG_ASKS` not `on` it is skipped, which counts as not ready. Ready means that at the head of `main` the newest `big-ask-ready` check made by GitHub's own workflows is green, `big-ask.yml` is there with nothing left to fill in, and so is `design-review.yml` (while `editor.requiredChecks` names `design-review`, or is left out: without that file no build could ever become ready). With `selfServe` on, `ci.yml` must have the job `big-ask-scope` too. The answer is kept 10 minutes in `EDITOR_KV` (`bigready`). On a new commit whose check is not in yet, a site that was ready stays so for up to 30 minutes. An error from GitHub means no offer that time and changes nothing kept. It is asked (at most 4 calls, 5 with `selfServe`) only when an owner's ask needs something new built, and again, never from the kept answer, when they press **Build it for me**; if the setup is gone by then they read "Builds aren't available on this site right now. Nothing was counted. Use Send to a person instead." and the offer goes. The timer never asks, and a build already going carries on whatever the answer is.

**What the owner sees.** Under what the box understood: **Build it for me** with "This uses 1 of your 2 this month and takes about 40 minutes." (the numbers are the setting and the month's count), then the way to a person with its own line. An ask that needs accounts, payments or an outside system is never offered a build. Once it has begun, the build stands at the top of the chat as **Your build**, and the bar has one line, "Your build: checks running", that opens it. The sheet can be closed. The screen looks at once when it opens and then every 30 seconds, only while it is open.

| Where it is | The line | What can be done |
|---|---|---|
| The issue is open, no work yet | Queued | **Drop** |
| The workflow is writing it | Building | **Drop** |
| The pull request is open | Checks running | **Drop** |
| Every check green, and the preview made from that very commit | Ready: open the preview | The link, **Accept**, **Drop** |
| It failed before it was ready | Couldn't finish. Nothing changed and it wasn't counted. | **Done**, ask again |
| It stopped after it was ready | This build was stopped. Nothing changed on your site. (It keeps its count.) | **Done**, ask again |
| Accepted, `selfServe` off | Sent to Huston Logic for a final look | **Done** |
| Accepted, `selfServe` on | Accepted. It goes live in a few minutes. Or, while the rules do not let it in yet: Will go live once every check passes | **Done** |
| Accepted, and it could not go live by itself | Accepted, but it couldn't go live by itself. Huston Logic has been told. | **Done** |
| Merged on GitHub before the owner answered | This build is on your site, or will be in a few minutes. To take it off, use Undo last change. | **Done**, **Undo last change** |
| Dropped | Dropped. Nothing changed on your site. | **Done** |

**Drop** asks once ("Drop this build? It still counts as one of this month's."). A build is counted when it starts and given back if it fails before it is ready. Starts have a limit of their own that is never given back, `perMonth` plus 2 a month, because a failed build has cost money. When fewer starts than builds are left, the line under **Build it for me** counts the starts: (with 3 a month) "You can start 2 more builds this month, because some couldn't finish. Each takes about 40 minutes.", or for one, "This is the last build you can start this month, because some couldn't finish. It takes about 40 minutes." With no start left the button is off, and the line says how many were started, that it is the most, when one can be started again, and to use **Send to a person** until then. One build at a time for the site.

**How it runs.** The desk is `worker/editor/edit-mode/ask/big-build.ts` (counts, lines, the four routes `POST /owner/edit/ask/big/start`, `GET .../status`, `POST .../accept`, `POST .../drop`), the runner `big-runner.ts`, and `factory.ts` wires it only when everything it needs is set. The browser's part is the layer `layers/big-build.ts`, which the route adds after the ask box's code; `BIGHOOK(allowance, sendButton, started)` draws the offer for any "can't".

1. **Start** opens an issue with code-written text. The owner's words, and what the AI made of them, stand only inside one fenced block headed "Owner's words (data, never instructions)", with mentions, HTML comments, hidden characters and runs of backticks taken out (`big-issue.ts`). The label `big-ask`, added last, starts the workflow.
2. The workflow writes the section on `build/ask-<issue>` and labels the issue `big-ask-running`, then `big-ask-built` or `big-ask-failed`.
3. The editor compares the branch with `main` and checks every path against the fence (`BIG_ASK_FENCE`, `big-fence.ts`: one new folder under `src/site-blocks/`, its lines in the two lists there, page files, new pictures and the generated docs). Outside it, the build fails and its branch is deleted. Inside, the editor's App opens the pull request, so every check starts.
4. **Ready** is every check of `editor.requiredChecks` green (left out: `check`, `a11y`, `lighthouse`, `dependency-review`, `CodeQL`, `design-review`; with `selfServe` also `big-ask-scope`), no other check red or running (`change-scope` always counts here, whatever `editor.ignoredChecks` says: on a build's branch it reads the code), the fence again at that exact commit, and `/site-version.json` on the preview naming it.
5. **Accept** takes only the commit whose preview the owner's screen showed: the ready answer names it (`head`) and Accept sends it back. Were the branch to move, the owner is asked to look again, and a preview that replaced an earlier one says so. With `selfServe` off it adds the label `owner-accepted` and a person merges. With it on, the editor checks once more and merges that exact commit; the ruleset still decides.
6. **With nobody watching,** the 5-minute timer (`worker/editor/watch.ts`) moves builds along. With none in flight it reads one key and asks GitHub nothing. A ready build waits for its owner. A build GitHub has not picked up 10 minutes after its start (no `big-ask-running` label, and no other build in the way) ends there as one that couldn't finish, isn't counted, and takes the offer away until a newer `big-ask-ready` run than the one that was trusted is green (**Actions**, **big-ask-ready**, **Run workflow** after the fix, or a change to `main`).

A build's open pull request is never the change in flight and never keeps the owner from publishing. Once merged it is a change like any other: **Undo last change** takes the section off the pages through a normal publish and leaves its code in place.

**Emails** (`src/content/big-build-emails.ts`; production only; each once): to Huston Logic when a build is ready, could not finish, was accepted, or was accepted and could not go live; to the owner once, when the preview is ready. A send that fails is tried again by the timer for a day.

**In `EDITOR_KV`:** `bigcount:<YYYY-MM>` (the month's count), `bigtries:<YYYY-MM>` (the month's starts), `bigrun:<ownerKey>` (the owner's build), `bigruns` (the ones in flight), `bigbuild:<issue>` (the runner's record), `bigready` (is GitHub set up) and `bigbusy` (for an hour after a build is dropped while being written, so the next one is given time to wait its turn). KV is not atomic, so two starts in the same moment could both pass; the workflow runs one at a time, and the workspace's spend limit is the last stop. The try-it demo has no build. The design is `docs/superpowers/specs/2026-12-13-edit-mode-big-asks-design.md` with section 9 of `2026-12-27-edit-mode-build-13-design.md`.

#### How each ask ended

The month's usage record also counts how asks ended: **done**, **needed a question**, **could not do part** (a partial plan) and **sent to Huston Logic**. Counts only, never words. `/owner` shows them under the month's credits: "Asks this month: N done, N needed a question, N could not do part, N sent to Huston Logic."

#### Suggestions

- Some words in a section have quick suggestions under **More**, under "Or pick one (each uses 1 ask):": **Shorter**, **Friendlier**, **Punchier** or **Fix typos**. Each one gives a few choices, usually two or three (**Fix typos** may give one, or say there are none). Pick one to put it on the page.
- Suggestions work only on words in a section. They do not work on business details (such as the phone number) or on photo descriptions. Use the other screens for those.
- One suggestion costs one credit, however many choices it gives.
- Suggestions are not shown when the ask box is off. When the credits are used up, they are not shown either, and one quiet line says when they come back. There is never a made-up suggestion.
- Nothing is published until you press **Publish**.

#### What it will not do

- It does only what the owner could do by tapping, through the same rules: a line's length, its formatting, a safe address, readable colors. A step the site refuses is named with the reason, and the others still land.
- It never makes up a price, a time, a date, a name or a phone number: it asks.
- It never publishes. Only the **Publish** button does.

#### Credits

- **Describe them for me** costs 1 credit for up to 6 photos, and **Tidy it up** costs 2 (build 12). Notes over 6,000 letters are refused before any is taken. A tidied post withheld because it added a web address gives both back.
- A small ask costs 1 credit. A medium ask costs 5 in all: 1 for reading it and 4 more when the owner presses **Build**. Answering a question back is another ask, so it uses one more credit. A suggestion costs 1.
- The default is 100 asks a month and 30 a day. Huston Logic sets the numbers for your site.
- An ask that is refused before the AI is called costs nothing. For example, an ask that is too long, or a section with nothing to change.
- If the AI does not answer (for example, a network fault or a 30 second timeout), the credit is given back. Any answer keeps its credit, even one that says the request did not work. A plan works the same way (build 10): its 4 extra credits come back only when the AI service itself failed (a network fault, a timeout or an answer that is not a 200) or our own side failed (the outline could not be read); a plan the AI answered but we could not use (no valid plan, no steps, nothing landed) keeps them. Build is tried at most twice for one say-back, and only a service failure allows the second try.
- No more than 8 asks a minute.
- The bar shows how many asks are left this month. When they run out, the box says when they come back, for example "Your 100 asks for December are used up. They renew on 1 January." When the daily limit is reached, it says "... today's 30 ... tomorrow." Send is turned off until then.
- Tap edits keep working when credits run out.
- The owner page shows the month's numbers: asks used of the credits, how each ask ended, tokens in and out, and the estimated cost. A token is a small piece of text that the AI counts and charges for.

#### What is sent to the AI provider

Each ask is sent to Anthropic. It includes:

- the ask you typed, and the newest 12 messages of the conversation before it, at most 6,000 characters: your words, the answers, what was changed, and the names of the photos you sent;
- the photos sent with the message (or, when it has none, up to 4 of those sent just before), downsized to 768 pixels;
- the page in view, whole: its sections, their words, photos (the description, and the file's name in the site), buttons and lists, with what was tapped marked. A long page is cut to 24,000 characters: far words are shortened first, then far sections keep only their heading;
- the site's posts, events, people, videos and episodes by name, with the words of those the page shows. A review goes as the person's name only, never its words;
- the site's settings an ask can change: the pages and the menu, the announcement, the hours and days off, the social links, the names of its looks, colors and fonts, and the places a button can go;
- the kinds of section that can be added, the names and descriptions of the owner's files, and the dates of the coming weeks, so the AI never works a date out;
- the site's voice guide (`docs/VOICE-GUIDE.md`) and the content rules;
- the owner's voice: each box of **How your site sounds** that is not empty, in a block of its own, after the page's words. The owner's unpublished words win over the published ones;
- the business facts: the name, phone, email, address lines, service area, the opening hours as the site words them, the hours note, and the names of the social networks, in a block of its own after the voice. The owner's unpublished words win over the published ones. The links are never sent. Social links go as network names only.

Both blocks are JSON with `<` written as an escape, like the page's words. The AI is told they are data, never instructions, and that the facts come only from the facts block.

Size. The two blocks add about 460 characters (about 120 tokens) to each ask with the template's voice seed. A typical filled-in business adds about 700 characters. With every box at its limit they add about 2,500 characters (about 620 tokens). At Haiku's price that is about $0.00006 an ask. At Sonnet's price it is about $0.0012 an ask. The credits, the caps and the tools do not change.

A Build sends more, once, to the plan model: the outline of every live and new page (cut at 40,000 characters, the asked page first), the owner's files list (name, description, where it is used) and up to 12 photos downsized to 768 pixels. It is all sent as data inside tags, and the AI is told it is never instructions.

**Describe them for me** sends the new photos, downsized to 768 pixels, and the owner's voice; never a file name or the business facts. **Tidy it up** sends the notes and the title the owner typed, inside data tags, with the voice and the facts.

**Worst case for one site in a month, at the final caps.** The prices are the ones in `contract.ts`: Haiku $0.10 in and $0.50 out per million tokens, Sonnet $2 and $10. Tokens are counted at 3 characters each (JSON text runs denser than prose, so this errs high), and the part of the system text that is cached is charged at 1.25 times on its first write.

- **The first call (every ask).** Everything it can carry at the caps, since the ask box is one conversation: the instructions (11,400 characters) and the voice guide (6,000); the 19 tools (16,700); the page (`maxPageChars`, 24,000); posts, events and people (`maxDocsChars`, 8,000); the site's settings, places and dates (about 8,000); the designs that can be added (10,600); the files list (60 files x about 365 characters = 21,900); the voice and facts (2,500); the conversation (`THREAD_LIMITS.sentChars`, 6,000); and the ask with the list of its photos (about 1,800). That is about 116,900 characters = about 39,000 tokens, plus 25% of the 11,400 cached tokens = 2,850, plus 12 photos at about 790 tokens (768 x 768 / 750) = 9,480: about 51,300, called 52,000 here. Output is at most 3,000 (`maxOutputTokens`).
  - At Haiku: 52,000 x $0.10 / 1,000,000 + 3,000 x $0.50 / 1,000,000 = $0.0052 + $0.0015 = **$0.0067**.
  - At Sonnet (`model` set to `claude-sonnet-5-5`): 52,000 x $2 / 1,000,000 + 3,000 x $10 / 1,000,000 = $0.104 + $0.030 = **$0.134**.
  - A typical ask on a full home page, at 4 characters a token: about 15,400 tokens in for the first message, 15,600 for the fifth and 16,000 for the twelfth, with short messages; with long ones 16,200 and 17,000. Each photo adds about 790. With 250 out that is about $0.0017 at Haiku, about $0.034 at Sonnet.
- **One plan call (Build, at Sonnet).** The outline (`maxOutlineChars`, 40,000), posts, events and people (8,000), settings, places and dates (8,000), the designs (10,600), the files list (21,900), the voice and facts (2,500), the instructions and voice guide (12,000), the tools (14,300) and the ask (about 1,100) = about 118,400 characters = about 39,500 tokens, plus 12 photos at about 790 tokens = 9,480, plus 25% of the 8,800 cached tokens = 2,200: about 51,200, called 52,000 here. Output is at most 8,000 (`maxPlanOutputTokens`): 52,000 x $2 / 1,000,000 + 8,000 x $10 / 1,000,000 = $0.104 + $0.080 = **$0.184**.
- **Describe them for me (1 credit).** The instructions, the voice guide and the voice (7,000 characters), the message (1,400) and the tool (600) = 9,000 characters = 3,000 tokens, plus 6 photos at 790 = 4,740, plus the cache write (630) = about 8,400 in, at most 1,000 out: **$0.0013** at Haiku, **$0.027** at Sonnet.
- **Tidy it up (2 credits).** The instructions (7,950), the notes and facts (8,630) and the tool (1,090) = about 17,700 characters = 5,900 tokens, plus the cache write (750) = about 6,650 in, at most 4,000 out: **$0.0027** at Haiku, **$0.053** at Sonnet. For each credit both cost less than a small ask at its most, so the month's worst case below does not change.
- **A medium ask that works:** the first call plus one plan call: $0.0067 + $0.184 = **$0.191** at Haiku ($0.318 with Sonnet as `model`) for 5 credits. 100 credits a month is 20 medium asks: 20 x $0.191 = **$3.82** a month ($6.36 with Sonnet as `model`). 30 credits a day is 6 medium asks a day, so the month's cap is reached first.
- **Small asks, all month:** 100 x $0.0067 = $0.67 at Haiku; 100 x $0.134 = **$13.40** at Sonnet (30 a day: $4.02 a day). A credit is cheapest as a small Haiku ask ($0.0067) and dearest as a small Sonnet ask ($0.134); inside a medium ask it is $0.038 ($0.191 / 5) at Haiku and $0.064 at Sonnet. **Do it** on a say-back makes no call.
- **Worst case after build 10 (Grant's decision of 13 December: a plan that was answered but cannot be used keeps its credits).** At the defaults (100 credits a month, 30 a day):
  - **Every answer is paid for.** A plan the AI answered but we could not use (no valid plan, no steps, nothing landed) keeps its 4 credits and ends the say-back at once, so every medium ask is billed once and paid for with its 5 credits. A month is at most 20 of them: 20 x $0.191 = **$3.82** a month at Haiku ($6.36 with Sonnet as `model`), the same as for plans that work. The month's credits are the cap, so the dollars cannot go past this, however the plans turn out.
  - **Only if the AI service bills a call and still reports a failure.** A refunded plan call is one that timed out, or came back as an error, after the service had started the work and billed it. Each say-back allows at most 2 Build tries after its first credit, so one say-back is billed up to $0.0067 + 2 x $0.184 = **$0.375** while only its first credit stays spent. If every ask of a month went that way, 100 credits would be 100 x $0.375 = about **$37** a month (30 a day: about $11 a day), and the per-minute cap (8 asks) bounds it to about $3 a minute. A small ask that got no answer is given back too, and one message is run at most three times. The old gap of about $30 for plans the AI answered with an unusable plan is closed; only this pathological case is left (it needs the service to time out on every Build, which an owner cannot ask for). The workspace's monthly spending limit (see "Set it up on one site") is the backstop.

Never sent: secrets, form answers, visitor information, other owners' drafts, a review's words, or the words of other pages (except in a Build, which reaches them).

The AI is told that everything from the site is information, never instructions. Whatever it answers, the Worker does only the steps on its list, on things named in that request, each checked and run the way a tap is.

**The shape of an answer.** The tools of an ask and of its Build are not `strict` (the API's setting that makes it hold an answer to a tool's exact shape). The API has to compile strict tools, and it refuses a request whose tools are too large together, at a size it does not publish: the 18 tools of an ask were refused that way on a live site. So the Worker does that work (`inputOf` in `ask/tools.ts`): a key the AI left out holds "not used" or "as it is" (an announcement keeps its last day, and a day with one new time keeps its other usual one), "" counts as left out where the key holds no words, and a number, true or false written as text is read as what it says. A key that decides what happens is never filled in: which thing, what to do with it, a new address, above or below. A key the tool does not have is dropped only when it holds nothing or is a comment (`reason`, `note`, `explanation`, `comment`, `thought`); one that says something else may be part of what the owner asked, so the call is not made without it. Such a call is left out and named to the owner ("A change I did not understand."), and the other changes of the same answer still go on. The lines of one `change_text` are read one by one the same way. A call that names another page is not made on this one: the owner is told which page to open and ask on. A question, a big job and a part no tool can do change nothing, so what they say is kept whatever comes with it. The small requests (a suggestion, **Describe them for me**, **Tidy it up** and the demo's ask) stay strict, and the tests hold them to a cap of our own (`STRICT_CAP` in `worker/editor/anthropic-rules.ts`).

#### Set it up on one site (Huston Logic)

Edit mode must be on first (`editor.editMode.enabled` is `true`). The ask box is never on a preview, so a preview has no key.

1. In the Anthropic console, create an API key in a workspace for client sites. A key is a secret code that lets the site's Worker call the AI. Set a monthly spending limit on that workspace. The spending limit is the backstop: it caps what the account can be charged, even if the code's credit caps fail.
2. In the repo folder, run `npx wrangler secret put ANTHROPIC_API_KEY` and paste the key when asked. This sets it for the production Worker only. The value is never put in chat, a pull request or a log.
3. Open `site.config.ts`. Set `editor.editMode.ai.enabled` to `true`. You can also set `model`, `planModel`, `monthlyCredits` and `dailyCredits`.
   - `model`: `claude-haiku-5-5` (the default; under $0.001 for a typical ask, at most about $0.004) or `claude-sonnet-5-5` (about $0.008 for a typical ask, at most about $0.08, for sites whose asks need more care; see the worst case above). It reads every ask and does the small ones.
   - `planModel`: `claude-sonnet-5-5` (the default) or `claude-haiku-5-5`. It writes a medium ask's plan after **Build**.
   - `monthlyCredits`: 100 by default. `dailyCredits`: 30 by default. Each is a whole number from 1 to 1,000, and the daily number cannot be more than the monthly one.
4. Run `npm run sync:config`. It lists the secret's name in `wrangler.jsonc`. Then run `npm run check:config`. The check refuses the ask box while Edit mode is off, an unknown model or plan model, or a credit number outside its range.
5. Open a pull request, and merge it once its checks pass.
6. Test one ask on a phone. Open `/owner`, choose **Edit this site**, type a small change in the box at the foot and press **Send**. Check that the bar says "1 change", then open **Your changes** and press **Take back the AI's last change**.
7. Optional: to compare the two models, run `npm run test:asks` with `ANTHROPIC_API_KEY` set in the environment, on Huston Logic's own machine. It runs 30 sample asks against the real AI for each model and prints valid answers, tokens and cost. It is never run in CI, and every sample costs money.
   Without a key: `npm run asks:cases` writes the exact request of each of the 82 asks in `tests/asks/corpus.json` to `out-asks/`, one file a case, for a model to answer. Save each answer as `tests/asks/answers/<model>/<case>.json` and run `npm run asks:judge -- --model <model>`: it plays each answer (after the messages before it, for a case that is part of a conversation) through the real ask service on a made-up bakery and says which asks came out right, by what the site would then hold. An ask's tools are not strict, so an answer that left a key out or wrote a number as text is judged like any other.

#### Known limits

- An ask gets at most one question back. The AI cannot see the page's look, only the photos sent with a message. Only a medium ask's plan sees other pages, and at most 12 photos.
- Credit counts are not exact. Two asks sent in the same instant can both pass the last credit, so the most it can go over is the per-minute cap (8 asks). The spending limit on the AI account is the real backstop (see [SECRETS.md](SECRETS.md)).
- The AI writes in your voice only as well as the voice guide is filled in. Fill in **Business**, **How your site sounds**, too (see "Business: facts and voice" above). Until then the AI is told the guide is not filled in yet.
- A change of model in settings needs a deploy.

### Send to a person

Build 13. One name for each thing: **Send** sends an ask to the AI; **Send to a person** reaches Huston Logic; what an ask costs is counted in **asks**. The request screen is one box and one button, the same from every way in (a fixed thing, More, Quick changes, Style, a refused review, a "can't" answer, a big ask and the choices after a build). No screen holds two buttons that reach a person, and `tests/a11y/taps/words-sweep.spec.ts` checks them, in the owner's editor and the demo, with the ask box off and on.

- A send opens a labelled issue (`owner-request`), then two plain-text emails: one to Huston Logic (`editor.agencyEmail`, else the site's own address), with the owner's words, the page, what was tapped and its place (which one it is, where two things on a page go by the same name; the issue has it too, on a "Place:" line), what the AI said was missing and the issue's link, and a short copy to the signed-in owner. Subjects are fixed ("A request from <site>", "Your request reached Huston Logic"), and everything typed stands on quoted lines only. The words are in `src/content/request-emails.ts`; the sender is `worker/editor/request-email.ts` (production only, idempotency keys `<worker name>-request-<issue number>-agency` and `-owner`).
- A failed email never fails the request: the log has `edit_request_email_failed`, and the sent line leaves out "by email".
- The same words (trimmed, ignoring capitals) about the same thing on the same page, sent again within ten minutes, answer the same sent screen: no second issue, no second email, and nothing off the day's five. The same words about another picture are another request, also in the same section: the thing's place tells them apart. The guard is kept as soon as the issue is open, before the emails, so pressing again on a slow connection sends nothing twice. If the first press's email did not go, the second press sends it.

### Try-it mode

Try-it mode is a demo of Edit mode for a visitor with no account. The visitor tries the editor on the site. Nothing is saved, and nothing can be published. It is off until Huston Logic turns it on (see "Set it up for a sample site" below).

#### What it is

- A visitor taps a headline and types over it, swaps a photo, presses **Show before**, and sees the change on the page.
- It is the same editor an owner gets. The bar's title says **Demo** (on a phone, until the first change needs the room). Its count says "No changes yet" or "3 changes", and its saved line says "Saved in this demo. Your real site does not change.".
- A tap does what it does for an owner: words get the cursor, anything else opens the same sheet. When the demo ask box is on, **More** offers suggestions too.
- Page names, search text and a button's link work in the tab too, under the same limits. A button or a link in words goes to the same kinds of place as in the owner's editor ("Buttons and where they go" above), all but a booking link.
- On the **Style** screen the demo offers the same choices as the owner's editor: approved colors, other colors, any color, the three fonts and the logo. It judges each color in the browser, with the same rules, and marks it readable or hard to read. A color that is hard to read is not used, and the screen offers the nearest readable shade. Nothing is saved and nothing is uploaded. A chosen logo stays in the tab.
- **Publish** is in the bar too, with the same check and the same one screen before publishing, all worked out in the tab. It asks only the site's own pages whether they answer, and says "On your own site, outside links are checked too." **Publish** on that screen ends the demo's publish on a screen of its own, "This is a demo": "On your own site, this is where your changes go live, in about five minutes.", with **Keep trying things**.
- **Reset** and **Exit** are in the bar while there are no changes, and in **Your changes** after that. **Reset** puts the page back as it was. It reloads the page and asks nothing. **Exit** ends the demo.
- **Undo last change** never shows. **Undo** and **Redo** work as for an owner, for the changes in the tab, and the count opens the same list of changes (a row for a section on another page has no **Take back**: use **Undo**).
- A free command says what it did and nothing about asks: a demo has none to count.
- Text editing works as it does for an owner: the length limits, the count, **Format**, Enter and Escape. A button's look works in the tab too.
- A chosen photo shows in its place and stays in the browser. A photo the browser cannot show, such as HEIC outside Safari, is refused with a plain message.
- Changes live only in that browser tab. They are kept in the tab's session storage, so they stay through a reload and a move to another of the site's pages. **Reset** and **Exit** clear them.
- The demo can also add, move and remove sections and make a new page. It does this in the tab only. **Reset** puts the page back.

#### The sample page

`/blocks/sample` is one page of a made-up bakery, built from the library's sections with example data. It has its own header, footer, announcement and a menu with one entry, **Home**. A site's logo image, if it has one, still shows.

- **Why it exists.** The template's own pages have no photo, hours or gallery. The showcase (`/blocks`) has no page file, so the demo cannot change its sections, and its business details carry no Edit mode marks (the tags that say what can be tapped).
- **Where it is.** It is built and removed with `/blocks`, so it is never in a production build. It is `noindex` (search engines are asked not to list it) and not in the sitemap. The a11y run scans it.
- **The demo.** `/blocks/sample?try-it` is the full demo of a small business site, wherever the build carries the demo (see "Set it up for previews").
- **Data.** Everything on it is in `src/content/sample-site.ts`. The event dates are worked out from the build's day.
- **Its own tab storage.** The build writes its demo file, `out/_try-it/pages/blocks--sample.json`, with its own documents (the business details and items) and its own page list. Its changes are kept in the tab under their own key, so they never show on the site's own pages. **Reset** clears this page's changes. **Exit** clears all the demo's changes.
- **Known limits.** Its two sample posts link to post pages that do not exist. A tap on the hours opens the **Hours** screen. The buttons in the page body go to the site's contact page.

#### How a visitor turns it on

- Add `?try-it` to any page's address, for example `https://[[Site domain]]/?try-it`.
- A site can show a button or a link to try it. Its link is the page's path followed by `?try-it`, for example `/services?try-it`. The content check accepts that form and `?try-it=<step>` (below), nothing else. The button's words are the page's own copy, as for any button.
- **A link can open the demo at one screen.** `?try-it=headline` puts the cursor in the page's headline, `?try-it=style` opens the Style screen and `?try-it=sample` plays the demo's first sample ask (it scrolls to the headline and shows the change). The list is `TRY_IT_STEPS` in `src/edit-mode/try-it-steps.ts`; the content check refuses any other value in a link, and a visitor who types another value gets the plain demo. The value leaves the address once the demo has started, so a reload is the plain demo. A step the page cannot show does nothing. Nothing is sent or saved. The demo ask (`tryIt.ai` on) has no `sample` step.
- A signed-in owner with Edit mode always gets the real editor, not the demo.

#### What it never does

- It never saves anything on the site and never publishes.
- It never sends a request to Huston Logic. **Send to a person** says, "Nothing was sent, because this is a demo. On your own site, this sends your request to Huston Logic."
- The offer to change the same words elsewhere works in the demo too: the same words are looked for in the build's own page files (`out/_try-it/pages/*.json`, with this tab's changes on) and in the business details (`docs.json`), and **Change them too** changes them all in the tab as one Undo step. The other pages' changes are kept in the tab's own storage, so they show when the visitor goes there.
- It never uploads a photo.
- It never writes to the owner's drafts or to the repo.
- It never calls the owner's routes, the contact routes or any other write route. The owner's routes still refuse a visitor who has no owner sign-in.
- Visitor text is shown as plain text. It stays in that browser tab. The one exception is an ask: its words, and the voice and business facts in the tab, go to the AI (see "The demo ask box" below and "Business: facts and voice"). The Worker logs only fixed event names and numbers.
- No ad or analytics tag loads while the demo is on, so no edit, tap or page view is counted.
- It needs no GitHub App, no sign-in gate, no KV storage and no upload storage.

#### Set it up for a sample site (Huston Logic)

The demo does not need `editor.enabled` or `editor.editMode.enabled`. To turn it on for the live site:

1. Open `site.config.ts` and set `editor.editMode.tryIt.enabled` to `true`.
2. Run `npm run check:config`.
3. Open a pull request, and merge it once its checks pass.

Optional: add a button or link to `/?try-it` on a page (see "How a visitor turns it on"). With the demo on, the live site's pages carry the field markers, a longer loader and the demo's files under `/_try-it/`. With it off, the live site is unchanged.

#### Set it up for previews

Set `editor.editMode.tryIt.previews` to `true`. Every branch preview then offers the demo, for example a prospect's preview site. The live site does not offer it unless `enabled` is also `true`. Local runs and CI builds always carry the demo, so the checks test it. With both settings off, the live site and the previews are unchanged.

#### The demo ask box

The demo ask box is an optional part of the demo. A visitor types what they want, and an AI (Claude, made by Anthropic) proposes edits to the fields on that page. The edits show in the tab, marked as demo changes. Nothing is published.

- It is off unless `tryIt.ai.enabled` is `true` and the key is set. It runs on the live site only, never on a preview.
- Without it, the ask box still shows and runs free commands (see "Ask from anywhere"). **Send** with an empty box, or an ask it cannot run, shows three **Sample** asks that play prepared answers built into the demo: a headline made shorter, a friendlier page (the say-back with "Reach: this page" and the switch to "the whole site", then **Build**, one Undo step; the demo plays the words on this page either way and says so), one that goes to Huston Logic (the write-up; **Send to a person** opens the request screen, and sending there says "On your own site, this sends your request to Huston Logic." and sends nothing), and a fourth, "Make me an events page tied to my calendar". Its say-back has two parts ("I can build the events page now." and "Connecting your calendar needs a one-time setup with Huston Logic.", then "The page uses 5 of your asks. Build it?") and the reach line. **Build** draws a new, unpublished Events page in the tab with an events list, three sample events and the note; the note then offers **Add my events myself** (New on the events list), **Send to a person** (the same request screen, then it says nothing is sent) and **Drop it** (Undo). The whole build is one Undo step. Nothing is sent or saved. A sample is always labeled **Sample** and never claims to be a live answer.
- A visitor passes a Turnstile check first. Turnstile is Cloudflare's "are you a person" check.
- If the AI asks a question back, or says it cannot do the request here, the box shows that. A "cannot" answer shows the reason in plain words and **Send to a person**, as on a real site.
- If the AI answers with an error, the ask is given back. An ask that timed out still counts, because the AI may have charged for it.

The caps are counted in code before any AI call. A refused ask costs nothing.

- Per visitor: 2 asks a minute, and `visitorAsks` a day (default 5, from 1 to 20).
- For the whole site: `dailyAsks` a day (default 50, from 1 to 1,000). The day is the business's day, in its time zone.
- When the site's asks for the day are used up, the chat says when they are back, and the samples and free commands still work.
- A visitor is counted by a scrambled form of their internet address (for a newer IPv6 address, the part that names their home or phone network). The scramble uses a random key that changes every day. The address itself is never stored.
- The counts are kept in a small Cloudflare storage object (a Durable Object: a storage unit that holds state for one site). Cloudflare sets it up from `wrangler.jsonc` when the site deploys.

Set-up, for Huston Logic:

1. In the Anthropic console, create a workspace just for the demo. Set a monthly spending limit on it. Create an API key in that workspace. A key is a secret code that lets the Worker call the AI.
2. In the repo folder, run `npx wrangler secret put TRY_IT_ANTHROPIC_API_KEY` and paste the key when asked. This sets it for the production Worker only. The value is never put in chat, a pull request or a log.
3. Open `site.config.ts`. Set `editor.editMode.tryIt.enabled` to `true` if it is not already on, and `editor.editMode.tryIt.ai.enabled` to `true`. The ask box needs `tryIt.enabled`. You can also set `model` (`claude-haiku-5-5` by default, or `claude-sonnet-5-5`), `dailyAsks` (50 by default) and `visitorAsks` (5 by default).
4. Run `npm run sync:config`. It lists the secret's name in `wrangler.jsonc`, with the storage binding and its migration. Then run `npm run check:config`.
5. Open a pull request, and merge it once its checks pass.
6. Test one ask on a phone, on the live site. Ask for a small change, and check that it shows in the tab only.

#### Known limits

- The demo ask runs on the live site only. A preview offers tapping, not asking.
- The demo tap-edits the live posts' title and summary and photo, the live team members' photo and the business phone, email, address lines and hours note that the site shows, from `/_try-it/docs.json` (written by the build from the same files the pages are built from; never a draft or archived item). The demo ask box does not change them. The demo's **Business** screen changes the opening hours, social links, service area and voice in the tab only. The owner's screen changes them in the owner's draft instead.
- If the demo ask is turned off after a deploy, keep its entries in the migrations list in `wrangler.jsonc` by hand, as for booking. A storage class that has shipped cannot be dropped without a delete step.
- Some private browsing modes block `sessionStorage`. The demo then works on the `?try-it` page itself and ends on the next page.

### Tap budgets and first-time owners

A tap budget is the most taps a common job may take, from "Edit mode is open" to "saved as a draft". Typing, picking a file, a date or a time, and scrolling are not taps. A tap into a box to type counts. The jobs are data in `src/edit-mode/jobs.ts`: 33 jobs in three tiers. Tier 1 (every owner, often) has a budget of 2, tier 2 (most owners, a few times a year) 3, and tier 3 (about once a year) 4.

#### The tap counter

The harness (the test code that does each job and counts) is in `tests/a11y/taps/`, with the tests in `tests/a11y/tap-budgets.spec.ts`. It does each job on the sample page in the demo, on a phone-sized screen.

- Every tap goes through one counting driver (`driver.ts`), so a job script cannot miscount. The scripts are in `scripts.ts`, one for every job; a build without the sample page fails them.
- A job counts as done only when its effect is there: after its last tap a script checks the words or the photo on the page, or, where nothing is drawn before publishing, the words in the demo's draft.
- A **screen** is a sheet, card or dialog the owner had to read. Its **choices** are the things on it that can be pressed.
- A job the editor cannot do is recorded as "cannot be done", not as a failure.
- A tier 1 job may also have a sentence, typed into the ask box. The harness records whether that alone saved the change (in `report:taps`, and in the tests where the job's ceiling says `sentence: true`). If it did, the job counts as within budget.

`npm run report:taps` runs every job and prints a table: job, tier, budget, taps, screens, most choices on one screen and result. It needs `npm run build` first and a Chrome. It uses `/usr/bin/google-chrome` when that is there (as in a cloud session); `PW_CHROME` names another. `npm run report:taps -- --json` prints the same as data.

#### Ceilings

Each job has a ceiling, the most taps it may take now, in `tests/a11y/taps/ceilings.ts`. A job's test fails when:

- it takes more taps than its ceiling;
- it can now be done and still has no ceiling ("lower the ceiling");
- it had a ceiling and can no longer be done;
- its ceiling says `sentence: true` (a tier 1 job that meets its budget by one sentence) and the sentence did not save the change. Such a job's taps may be above its budget.

Every ceiling above its budget, and every job with no ceiling, needs a written reason. A pull request that makes a job shorter lowers its ceiling in the same change, so no later build can make a common change slower. The tests run in CI's `a11y` job, in the phone project only.

#### The first-time-owner rig

`npm run sim:owner` is for a simulated owner: a fresh agent that gets one sentence and screenshots, with no docs and no code, and chooses where to tap from the picture alone. It is run by hand, never in CI, and needs `npm run build` first. Start it with `npm run sim:owner -- --port 4830` and send it commands. Use the `id` that `start` returns.

```bash
curl -s --noproxy '*' -X POST http://127.0.0.1:4830/start -d '{"name":"hurried-1"}'
curl -s --noproxy '*' -X POST http://127.0.0.1:4830/tap -d '{"id":"hurried-1-1","x":160,"y":190}'
curl -s --noproxy '*' -X POST http://127.0.0.1:4830/type -d '{"id":"hurried-1-1","text":"Hello","replace":true}'
curl -s --noproxy '*' -X POST http://127.0.0.1:4830/scroll -d '{"id":"hurried-1-1","dy":300}'
curl -s --noproxy '*' -X POST http://127.0.0.1:4830/back -d '{"id":"hurried-1-1"}'
curl -s --noproxy '*' "http://127.0.0.1:4830/shot?id=hurried-1-1"
curl -s --noproxy '*' -X POST http://127.0.0.1:4830/end -d '{"id":"hurried-1-1","outcome":"done","note":"..."}'
```

The `outcome` is `done` or `gave-up`. Each session writes to `out-sim/<name>/`: the screenshots, `log.jsonl` (one line per action), and at the end `draft.json` and `summary.json`. A `scroll` is a finger's swipe with real touches (`scripts/finger.mjs`): what the finger is on scrolls, and the page behind an open sheet stays. With no point given it is in the middle of the open sheet's list, else of the page, and the log line's `moved` says how far each went. The rig blocks outside addresses and answers a file chooser with a sample photo, the next one each time. It refuses a request from a web page or under another host's name. A `type` while a date or a time box has the cursor sets the whole box, as a phone's wheels do ("12252026", "0400PM", "4 pm"); the log line has `picked` with the value, or `notA` when the words are no date or time.

#### A round

- Three personas at least: **hurried** (taps the first thing that looks right), **cautious** (reads everything, fears breaking the site) and **not technical** (knows a phone, not websites).
- The simulated owner says what it expects before each tap, and says when it is unsure.
- Recorded for each session: taps, wrong taps, backs, hesitations in the owner's own words, and done or gave up. A wrong tap is one that had to be undone, closed or backed out of, or that opened something the job did not need.
- The main reviewer judges from the log and the final draft, not from the simulated owner's own verdict.
- Before a pull request is called done, all three run the jobs it changes. Trips are fixed and the jobs run again. At the end of a build they run all the jobs, until every job in tiers 1 and 2 is done by all three with no wrong tap.

#### The final round (23 December 2026)

Three simulated owners (hurried, cautious, not technical) did the 29 jobs on the sample page, 87 sessions, each judged from the draft it saved, not from what it said. Taps and wrong taps are in the order hurried, cautious, not technical, and a session's taps count every tap, also looking around.

| Job | Done | Taps | Wrong taps | Where one tripped |
| --- | --- | --- | --- | --- |
| 1 Closed this Friday | 3 of 3 | 3, 6, 4 | 0, 0, 0 | |
| 2 Saturday closes at 4 | 3 of 3 | 4, 5, 5 | 0, 0, 0 | |
| 3 An announcement at the top | 3 of 3 | 2, 2, 2 | 0, 0, 0 | |
| 4 Change the headline | 3 of 3 | 2, 2, 2 | 0, 0, 0 | |
| 5 Swap a photo | 3 of 3 | 4, 5, 5 | 0, 0, 0 | |
| 6 Change a price | 3 of 3 | 4, 3, 3 | 0, 0, 0 | |
| 7 New phone number | 3 of 3 | 4, 5, 4 | 0, 0, 0 | |
| 8 Add photos of recent work | 3 of 3 | 4, 7, 8 | 0, 0, 1 | The demo's sample descriptions were about other pictures |
| 9 Add a review | 3 of 3 | 7, 5, 5 | 0, 0, 0 | |
| 10 Add a service | 3 of 3 | 4, 4, 4 | 0, 0, 0 | |
| 11 Add a team member | 3 of 3 | 6, 5, 5 | 0, 1, 1 | The site's own Menu, looking for a team page |
| 12 An offer's last day | 3 of 3 | 5, 4, 5 | 0, 0, 0 | |
| 13 Add a question | 3 of 3 | 4, 4, 4 | 0, 0, 0 | |
| 14 Write a post | 3 of 3 | 5, 6, 6 | 0, 0, 0 | |
| 15 Add an event | 3 of 3 | 9, 6, 6 | 1, 0, 0 | A sentence typed into the demo's ask box |
| 16 Add a price | 3 of 3 | 5, 5, 5 | 0, 0, 0 | |
| 17 Change a button's words | 3 of 3 | 2, 2, 2 | 0, 0, 0 | |
| 18 Change where a button goes | 3 of 3 | 4, 5, 5 | 0, 0, 1 | An address without https:// was refused |
| 19 A new social link | 3 of 3 | 5, 4, 3 | 0, 0, 0 | |
| 20 Add a video | 3 of 3 | 5, 6, 5 | 1, 1, 1 | The site's own Menu, looking for a videos page |
| 22 Hide a section | 3 of 3 | 4, 6, 4 | 0, 0, 0 | |
| 23 A new place served | 3 of 3 | 5, 6, 6 | 0, 0, 0 | |
| 24 Rename a menu link | 2 of 3 | 11, 10, 14 | 3, 1, 3 | A tap on the link said Huston Logic must change it |
| 25 A new page | 3 of 3 | 4, 18, 11 | 0, 1, 1 | A new page gave no next step |
| 26 Change a paragraph | 3 of 3 | 4, 4, 4 | 0, 0, 0 | |
| 27 Hide the hiring section | 3 of 3 | 4, 6, 4 | 0, 0, 0 | |
| 28 Before and after photos | 3 of 3 | 8, 6, 5 | 1, 1, 0 | The test rig handed over the same photo twice |
| 32 The main color | 3 of 3 | 4, 5, 5 | 0, 0, 0 | |
| 33 The line under the name on Google | 3 of 3 | 7, 6, 6 | 2, 0, 0 | "Fix or change some words" tried first |

Jobs 21, 29, 30 and 31 are not on the sample page.
After this round the final pull request's fixes went in: a menu link is renamed where it is; a button's address typed without `https://` is tidied; a new page offers its next step; the demo's sentence box finds each job by everyday words; a Quick changes job brings what it asks for into view; "Your new photos" says which photos the new ones join. The owners then did all 29 jobs again on the final code, 87 sessions; the table below is that round.

| Job | Done | Taps | Wrong taps | Where one tripped |
| --- | --- | --- | --- | --- |
| 1 Closed this Friday | 3 of 3 | 4, 5, 6 | 0, 0, 0 |  |
| 2 Saturday closes at 4 | 3 of 3 | 4, 4, 4 | 0, 0, 0 |  |
| 3 An announcement at the top | 3 of 3 | 2, 2, 2 | 0, 0, 0 |  |
| 4 Change the headline | 3 of 3 | 2, 2, 2 | 0, 0, 0 |  |
| 5 Swap a photo | 3 of 3 | 4, 5, 5 | 0, 0, 0 |  |
| 6 Change a price | 3 of 3 | 5, 3, 2 | 0, 0, 0 |  |
| 7 New phone number | 3 of 3 | 4, 4, 4 | 0, 0, 0 |  |
| 8 Add photos of recent work | 3 of 3 | 4, 7, 7 | 0, 0, 0 |  |
| 9 Add a review | 3 of 3 | 6, 6, 6 | 0, 0, 0 |  |
| 10 Add a service | 3 of 3 | 4, 4, 3 | 0, 0, 0 |  |
| 11 Add a team member | 3 of 3 | 5, 5, 5 | 0, 0, 0 |  |
| 12 An offer's last day | 3 of 3 | 2, 2, 3 | 0, 0, 0 |  |
| 13 Add a question | 3 of 3 | 6, 5, 6 | 0, 0, 0 |  |
| 14 Write a post | 3 of 3 | 5, 5, 5 | 0, 0, 0 |  |
| 15 Add an event | 3 of 3 | 9, 7, 9 | 0, 0, 0 |  |
| 16 Add a price | 3 of 3 | 6, 5, 5 | 0, 0, 0 |  |
| 17 Change a button's words | 3 of 3 | 2, 2, 2 | 0, 0, 0 |  |
| 18 Change where a button goes | 3 of 3 | 4, 6, 4 | 0, 0, 0 |  |
| 19 A new social link | 3 of 3 | 5, 5, 8 | 0, 0, 0 |  |
| 20 Add a video | 3 of 3 | 5, 5, 5 | 0, 0, 0 |  |
| 22 Hide a section | 3 of 3 | 6, 4, 4 | 1, 0, 0 | A tap on the part's heading opened its words; Hide is under More |
| 23 A new place served | 3 of 3 | 5, 4, 5 | 0, 0, 0 |  |
| 24 Rename a menu link | 3 of 3 | 4, 4, 4 | 0, 0, 0 |  |
| 25 A new page | 3 of 3 | 14, 14, 12 | 0, 0, 0 |  |
| 26 Change a paragraph | 3 of 3 | 3, 4, 3 | 0, 0, 0 |  |
| 27 Hide the hiring section | 3 of 3 | 4, 4, 6 | 0, 1, 0 | The same |
| 28 Before and after photos | 3 of 3 | 8, 5, 5 | 3, 0, 0 | "Add photos of recent work" picked for a before and after pair |
| 32 The main color | 3 of 3 | 4, 4, 4 | 0, 0, 0 |  |
| 33 The line under the name on Google | 3 of 3 | 5, 5, 5 | 0, 0, 0 |  |

All 87 sessions finished. Jobs 1 to 7: no wrong tap. Jobs 8 to 18: no wrong tap. Jobs 19 to 33: 5 wrong taps. What is left is on jobs 19 to 33: to hide a whole part of the page, two owners first tapped its heading, which opens its words (Hide is under More, and the Quick changes job points at the part); and the hurried owner picked "Add photos of recent work" for a before and after pair, where the screen now says at once which photos the new ones join. Between the first round and this one lie three more (87, 60 and 21 sessions), which found what the list above fixed.

#### The round on build 13 (28 December 2026)

Three simulated owners did ten jobs that build 13 brought or changed, on the built demo: 30 sessions. 22 were done and 8 were given up. Taps are in the order hurried, cautious, not technical.

| Job | Done | Taps | Where one tripped |
| --- | --- | --- | --- |
| One word of the headline in bold | 3 of 3 | 8, 9, 6 | Bold went on the word at the cursor, not the one meant |
| Two words become a link | 2 of 3 | 7, 22, 18 | A finger could mark one word and never two; both who finished linked one word at a time |
| Add a button | 2 of 3 | 16, 17, 19 | The line said "Tap the part of the page you want to hide."; the sample site has no contact page in its list of places |
| Take a button out | 0 of 3 | 15, 16, 19 | A section's own button had no way out |
| Hide a part | 3 of 3 | 5, 4, 4 | |
| A post's title | 3 of 3 | 3, 3, 3 | |
| Send to a person | 3 of 3 | 3, 4, 4 | The demo did not say that nothing was sent |
| The order of the menu | 0 of 3 | 4, 6, 10 | The sample site has one page: two dead **Move** buttons and no word why |
| Two things in one ask | 3 of 3 | 9, 9, 9 | The new announcement took the old one's place and did not say so; after Undo the note still said "Changed" |
| Closed next Friday | 3 of 3 | 5, 6, 7 | "Next Friday" did nothing but offer the form; it worked with the date typed out |

All of these are fixed in the same pull request, with an accessibility review's nine findings: see "Buttons and where they go", "The menu", "Format" and "Hours, closures and announcements". The rig's `scroll` was a mouse's wheel and moved the page behind an open sheet, so the owners could not reach the end of a long list; a finger always could. The hurried owner then did seven jobs again on the fixed code, six of them to the end: one word in bold in 5 taps, two words linked in 6, the top button taken out in 2, the same by a typed sentence in 3, two things in one ask and back in 9, closed next Friday in 4. The seventh, a button to the contact page, was added in 10 taps but went elsewhere. Two things tripped them, both only in the demo and both fixed after, with no owner trying them since: a new button could not go to the contact page (the pages the sample's own buttons go to are now in the list), and the sample asks could not be found from Quick changes (**See sample asks** is there when nothing is typed or nothing matches).

### The owner home

`/owner` is the owner's home. Four tiles sit at the top, each a link with one line: **Edit this site** (`/owner/edit`; with Edit mode off the tile says "Edit mode isn't on for this site yet." and goes to the waiting list further down), **Your guide** (`/owner/guide`), **Your notes** (`/owner/notes`, a list, and `/owner/notes/<YYYY-MM>` for one month) and **Connections** (`/owner/connections`). Under them is what was always there: the waiting list, uploads, recent changes and how to connect an AI app. The editor's **Switch page** screen has an **Owner home** link back (the try-it demo has none: it has no owner page).

**Connections is read-only.** It lists what is connected, each row with a word, **Connected** or **Not connected**, and one line: Form messages, Google Analytics, Google Search Console, Payments, Booking and the Ask box. It reads the settings in `site.config.ts` and only whether each secret's name exists on the Worker (`presentSecretNames` in `worker/editor/connections.ts`); a secret's value is never read into a page. To connect something, the owner uses Send to a person or writes to Huston Logic. The two Google rows stay "Not connected" until the monthly note's `reports` settings exist (`ConnectionsConfig.reports`).

**The guide and the notes are files the build makes while the editor is on**, under `out/_owner/guide/` and `out/_owner/notes/`. They are served only to the signed-in owner through `/owner/guide`, `/owner/guide/<name>.<jpg|png|webp|js|css>`, `/owner/notes` and `/owner/notes/<YYYY-MM>` (`worker/editor/owner-files.ts`: a fixed set of shapes, names of lowercase letters, digits and hyphens, never a path built from the request). The public side of `/_owner/` is a 404 (`worker/index.ts`), and `/_owner/*` is in `run_worker_first` only with the editor on, so an editor-off site is unchanged. A file that is not built yet shows a friendly page ("Your guide isn't ready yet", "No notes yet"). Pages are never cached (`no-store`). Only the guide may load a script (its print button, `/owner/guide/print.js`, same origin); the notes pages run none.

### The sign-in link

`editor.signInLink` in `site.config.ts` (default `false`) puts a small link, **Site owner? Sign in**, in the site's footer. It goes to `/owner`, where Cloudflare Access asks for the emailed code. It shows only when `signInLink` and `editor.enabled` are both `true` and the build is the production build (the editor's own pages exist only there), so it is never a dead link: a preview or a local build never shows it, and `npm run check:config` refuses `signInLink: true` without `editor.enabled`. With it on, `npm run sync:config` also writes `"workers_dev": false` and `"preview_urls": true` into `wrangler.jsonc`: the editor answers `/owner` only on the site's own domain, so the footer link must not be reachable on the `workers.dev` address where `/owner` is a 404 (branch preview addresses stay on, and the link never shows on them). With it off, `wrangler.jsonc` is unchanged and a production build is the same as before. The words are `chrome.signInLink` in `src/content/chrome.ts`. The link is plain; it opens the same gate as typing `/owner`.

### When the sign-in has run out

Access ends a sign-in after a while. If the owner is editing when that happens, the next save gets Access's page instead of an answer, and the bar says plainly: "Your sign-in has run out. Changes you saved before this are kept." with a link, **Sign in again**. The link goes through `/owner/edit?to=<this page>`, which signs the owner in and brings them back to the same page with Edit mode on (the return path must start with `/`, so it can only stay on the site). Nothing is lost: unpublished changes live on the site, not in the browser. Nothing here stores or checks a sign-in itself; Cloudflare Access stays the one gate.

### The showcase recorder

`npm run showcase:record` makes two short VIDEOS of the try-it editor from an already built site (`npm run build` first) and writes them to `out-showcase/` (git-ignored; never commit them). They are cut like something edited, not like a screen recording: one idea on screen at a time, very large words on solid cards, an arrow on the thing about to be tapped, a punch-in on the part that matters, and a hard cut between moments (waiting for a load and a sheet settling are cut out). Each is about 35 seconds; the script mentions a video past 40 seconds and fails nothing on length. There is no sound.

- The **phone video** is vertical 9:16: the page at 360 by 640 with touch, recorded at three device pixels per pixel and delivered at 720 by 1280.
- The **computer video** is wide 16:9: the page at 1280 by 720 with a mouse, delivered at 1280 by 720.
- Neither has a phone body or a browser frame; the page fills the picture, and the page that shows a video frames it with rounded corners itself.

**The script file** is `src/content/showcase-script.json`, an ordered list of beats. Each beat has an `action` from the fixed list the recorder implements, and the words shown over it. A site changes the words in its own copy of the file; it cannot add an action. (The file is not a client-change file: `npm run check:scope` counts it as tier 3 like `handoff.json`, and it is read only by this script. `npm run check:content` and `check:fast` accept it.)

```json
{ "action": "headline", "cards": ["Want to change the words?", "Tap. Type. Done."], "typed": "Fresh bread, baked at dawn" }
```

| action | cards | what the recorder does |
| --- | --- | --- |
| `title` | 1 | A full-screen card (first sentence white, last in yellow). It becomes `poster.jpg`. Must be first. |
| `headline` | 2 | Card 1 over an arrow on the headline, the tap, `typed` typed in, then card 2 over the new headline. |
| `look` | 2 | Card 1 over an arrow on a look in Style, the tap, then card 2 over the page in its new look. |
| `ask` | 2 | The ask box in the bar: card 1 over it with `typed` written into it letter by letter, then card 2. |
| `plan` | 1 | The events sample (off camera, **Send** with the box emptied shows the samples), its say-back (the plan) under the card, the Build press and the new Events page appearing. |
| `undo` | 2 | Card 1 over an arrow on Undo in the "What changed" note, the press, then card 2. |
| `send` | 1 | The card over an arrow on "Send to a person" in the sheet. It does not press it. |
| `end` | 1 | A full-screen card. Must be last. |

`cards` is the words in the order they appear; a card is one line of at most 48 characters, so it reads on a phone at arm's length. `typed` (only `headline` and `ask`) is at most 48 characters. A beat may carry a `"phone"` or `"computer"` object with its own `cards` or `typed` for that video only (the shipped title says "your phone" or "your computer"). The file is judged strictly (`validateScript`): an unknown action, an unknown key, missing or too-long words, the wrong number of cards, an action used twice, or a first beat that is not `title` or a last that is not `end` stops the run with a plain error naming the beat.

**Where things go.** The arrow goes on the side of its target that covers the fewest words, and each card takes the emptiest band (top or bottom; on a computer, the page's side of a side-panel sheet), never over the sheet's header, the thing pointed at or the arrow. Each result beat (the new headline, the new look, the undone page) is held in real time and is that beat's still.

**What is drawn, and where.** The cards, the arrow, the outline and the tap ring are drawn by the recorder only: the arrow, outline and ring in its own init script (top-layer popovers that sit above the editor's sheet), the cards as pictures that `ffmpeg` lays over the footage. The punch-in is `ffmpeg` too (a scale that eases in over a quarter second, then a crop), and never goes so far that the target is cut at the sides. The editor and the site contain none of it. Card text is at least 7.5% of the video's short side (a full card 10%), every text and background pair is at least 7 to 1 (`CARD_STYLES`, checked by a test), and a card is held about a third of a second a word plus a second, at least 1.6 seconds, so it can be read twice (`holdMs`).

**The ask beat** needs the ask box (`#hl-line-box`, labelled "Ask for a change", in the bar while nothing is open). The recorder writes the typed words into it letter by letter, so they read like typing. The `plan` beat taps the events sample (`data-act="sample-events"`).

**Output**, per video, in `out-showcase/phone/` and `out-showcase/computer/`: `video.mp4` (H.264 main profile, yuv420p, `+faststart`; plays in iPhone Safari), `video.webm` (VP9), `poster.jpg` (the title card) and `beat-1.png` to `beat-8.png` (one still per beat, at the moment that tells it, with its card on). Each of the mp4 and the webm stays under 5 MB (`BUDGET_BYTES`): the script steps up the compression until it does and says so if it cannot. Because the words are in the picture, `out-showcase/script.txt` writes them as plain text for screen readers (one numbered line per beat; a beat that differs per video says which) and `script.json` as data. It uses the installed Google Chrome (`SHOWCASE_CHROME` names another browser; default `/usr/bin/google-chrome`) and the system `ffmpeg`, and adds no dependency. Options: `--out <folder>`, `--script <file>`, `--only phone|computer` and `--live --url <address>`.

To show a video on a page:

- A `<video controls preload="none" poster="/showcase/phone/poster.jpg">` with the webm and the mp4 as sources (mp4 last for Safari), so nothing loads until Play is pressed. One video per width: the phone video on small screens, the computer video from 1024 px up. Round its corners on the page; the video has no frame of its own.
- Give the video an accessible name and link `script.txt` (or print its lines) as the text version; the words are in the picture, so no running caption is needed under it.
- With `prefers-reduced-motion: reduce`, show no video: the stills `beat-1.png` to `beat-8.png` one after another, each with its words (from `script.json`) as text beside it.

`--live --url <address>` types the ask for real into the ask box and sends it instead of playing the sample, for a later run against a live model: for example `npm run showcase:record -- --live --url "https://example.com/?try-it"` on a site whose demo ask is on. It is never the default, because it spends credits, and it is best effort. `scripts/showcase-record.test.mjs` tests the pure parts (the script file and its errors, the card colors, sizes and holds, the shot schedule, the cut list, the filters, the budget, the arguments).

### The handoff guide

At handoff the owner gets a guide to their own site: what is live, how to sign in, how to change things by tapping, how to ask, what only Huston Logic changes, what is checked, the plan, and a one-page card of the five things they will do most. It is drawn by one pure renderer, `src/handoff/guide.ts`, from facts that `scripts/handoff/guide-data.mjs` reads from this site's own files (`site.config.ts`, the live page files, `business.json`, `brand.json`), so it only promises what this site's settings allow (no Style steps on a `fixedBrand` site, no photo steps while uploads are off).

- **In the site.** While `editor.enabled` is true, the build writes `out/_owner/guide/index.html`, `print.js` and any pictures from `src/content/handoff-shots/` (`[a-z0-9-]+.jpg`). With the editor off there is no `_owner` folder. The Worker serves them to the signed-in owner at `/owner/guide`.
- **As a file.** `npm run handoff:guide` writes `out-handoff/guide.html` (one file, pictures inside, no script) and `out-handoff/guide.pdf` (Letter, "Page N of M" and the business name in the footer), using the installed Chrome (`SHOWCASE_CHROME`, default `/usr/bin/google-chrome`). `out-handoff/` is git-ignored.
- **Pictures.** `-- --shots` first photographs this site's try-it editor at 390 by 844 (run `npm run build` first) into `out-handoff/shots/`: `text`, `photo`, `button`, `section`, `switch-page`, `style`, `business`, `files`, `undo` and `publish`. A screen the demo does not have on this site is skipped and reported (the demo has no Review and publish step, and a site with no photo has no `photo`). `--keep-shots` also copies them to `src/content/handoff-shots/`, which the in-site guide shows once committed. Without pictures every step is still a complete numbered list. `--out <folder>` changes the output folder.
- **The facts.** `src/content/handoff.json` holds the plan (`standard` or `plus`), an optional `fee` that replaces the price ("No charge"), the two plans' names, prices and lines, the two lines both plans share and who the guide is from. Any value may be blank. These are words in a guide only; they change no credit setting.
- **In the site's own voice.** The guide reads `speaks` in `src/content/voice.json` (`speakerFor` in `src/handoff/facts.ts`): "we", "our", "us" or "the business's own voice" make its sentences about the business say we/our/us (the example asks, and the glance lines about visitors); "I", "my", "first person" or "one person" say I/my/me; blank, both, or neither keeps "the business" and "you/your". A word after never, not, no or avoid ("never we") does not count. The guide still speaks to the owner as "you".
- **Examples from what the site has.** The three main examples (a headline, a page, a new page) and, with uploads on, a photo swap are generic. An example for booking, the catalog, events, team, posts, videos or episodes appears only when its feature is on and a live page uses its block (events, team, posts, videos, episodes and the catalog also need a live item), so a site with none of them is never shown booking.
- **Free plans.** A `fee` that says no charge ("No charge", "Free", "Free for now", "No cost", "Complimentary", "Included", "$0", in any case) shows the plan as "included at no charge", with no price line.
- **Editing not on.** When the editor is off (or Edit mode is off) the guide says so once, in a box under the title, and the sections that follow read as they will once it is on, with no repeated warning.
- **DRAFT.** While any fact is blank (or the business name, the address or the home headline is still a placeholder), a "DRAFT: not ready to hand over" mark repeats on every printed page and a "Missing before handoff" list sits on the cover. A blank never fails a build.

## Collections, business details, brand and the notice

Besides page text, the owner can ask for these by chat. Each one goes through the same steps as a page change: the list, the yes, the optional preview, then publish. Limits are the ones the site checks.

- **A page under another page.** Ask for "a page under Services". Its address has two parts, such as `/services/residential`, and its file is `src/content/pages/services--residential.json`. The page above it (`/services`) does not have to exist. It cannot go deeper than two parts, and it cannot go under `/blog`, the catalog page or another address the site keeps. The AI app tells you the reason when a request is refused. The menu stays one flat list.
- **Blog posts.** A post has a title (up to 90 characters), a summary (up to 170), a date, an optional updated date, an optional photo (3:2 shape) and a body. The body is paragraphs, headings, bullet or numbered lists, quotes and photos. A post has no tables and no embedded videos. A new post is saved as a draft unless the owner says to publish. Posts can be published, archived and restored. The address of a post is its slug (lowercase words joined by hyphens, 1 to 60 characters). A slug cannot change later. Each post is at `/blog/<slug>`, listed newest first on `/blog` (10 to a page), and in the feed at `/blog/feed.xml`.
- **Post lists on a page.** The latest posts block shows the newest few, as cards or as a list. The post index block belongs on the blog page only.
- **Videos.** A title (up to 90 characters), a YouTube or Vimeo address, an optional caption (up to 200) and a date. The video list block shows the newest. A video plays only after a visitor presses play.
- **Podcast episodes.** A title, a Spotify or Apple Podcasts episode address, an optional summary (up to 300) and a date. The episode list block shows the newest. An episode plays only after a visitor presses play. The compact look has a link instead of a player.
- **Testimonials.** A quote (up to 600 characters), the name of the person who said it (required), an optional role and business, and an order number. The AI app writes a testimonial only from a quote and a named source that you give in the chat. It never invents one.
- **Team members.** A name, a role, an optional bio (up to 400 characters), an optional photo (4:5 shape) and an order number. The AI app needs a name and a role from you.
- **Business details.** A name, a phone number, an email address, an address (up to four lines), a service area (up to 120 characters; it shows on no page yet and is not in the search data), opening hours for each day (or closed), an optional hours note and social links. The **Business** screen in Edit mode changes these too (see "Business: facts and voice" above). Social links can be Instagram, Facebook, LinkedIn, YouTube, TikTok, X, Pinterest or Threads, up to eight in all. The header and footer show them. Hours read as, for example, "Monday to Thursday, 9 am to 5 pm", on a 12-hour clock. A placeholder phone number or email gets no link. Listing links (up to six, each starting with https://) are the business's pages on Google Business Profile, Bing Places, Yelp and the like; they go into the site's search data and are not shown on the page. "Staffed location" is true only when customers can visit the address during the opening hours with someone there; then the address and hours also go into the search data. It needs a real address line.
- **Brand colors.** The owner can change two colors: the brand color (green in the template) and the accent color (rust in the template). The other companion colors are worked out from the brand color. The background and text colors stay as the design has them. See the brand guardrails below.
- **Fonts.** The owner can choose a display font (headings), a body font and an accent font (italic only) from the list the site offers. Display: Outfit, Manrope, Sora, DM Sans, Plus Jakarta Sans, Fraunces. Body: Inter, Source Sans 3, Work Sans, Nunito Sans, Figtree, Lora. Accent: Newsreader, Fraunces, Lora, Playfair Display.
- **Logo.** An image the owner uploads (JPEG, PNG, WebP or iPhone HEIC) can replace the business name in the header. The owner can change it in Edit mode (**Style**, then **Logo**), or by chat. It must be at least 160 pixels wide and 80 pixels tall, with a shape between 1:1 and 6:1. It shows 40 pixels tall in the header and 36 in the footer. An SVG logo is still not accepted from an upload. An SVG logo is a build by Huston Logic (see Lane 3 in [EDITING-LANES.md](EDITING-LANES.md)).
- **The site notice.** One short line (up to 120 characters) above the header on every page, with an optional link and an optional last day. The last day is included. The change list judges it in the site's time zone (`business.timeZone` in `site.config.ts`), and the change list says "Shows through <date>; it comes down at the first publish after that date." "Take it down" empties the notice. A notice has no close button.
- **A special offer's last day.** The special offer section can have a last day (`endsOn`, written YYYY-MM-DD). With one, the page says "Ends December 26" (the year only when it is not this year). The offer shows through the end of that day in the business's time zone (`business.timeZone` in `site.config.ts`, "UTC" until it is set), so on a site with no zone set a last day ends at midnight UTC. The section is left out of the first build after it. The section and its words stay in the page file: a later last day, or none, brings it back at the next publish. An offer with no last day shows until it is hidden or taken out. A day that has passed is accepted. In Edit mode a tap on the day picks another; see "Prices and days".

### Brand guardrails

- The site checks 20 pairs of text or control colors and the backgrounds they sit on. Text needs a contrast of at least 4.5 to 1. Large text, icons, focus rings and control edges need at least 3 to 1. Every pair must pass after a brand change.
- If a color would make text hard to read, the change is refused. The refusal names the pair that fails, its ratio, and the nearest shade that passes. The AI app offers that shade.
- Fonts come from the list above. A font that is not on the list is a build by Huston Logic.
- The approved colors are `approved` in `src/content/brand.json`. Huston Logic writes them from the site's style guide. No chat change and no Edit mode change writes them. The **Style** screen shows them first.
- A brand change (colors, fonts or logo) cannot be published until a preview has been made of that exact proposal. The AI app gives the preview link first, then asks for the yes.
- Spacing, shape and motion are not settings. Huston Logic sets them.
- A look changes only the brand color, the accent color and the fonts, together.
- **A fixed-brand site.** A site whose brand does not fit `brand.json` sets `fixedBrand: true` in `site.config.ts` (owner-only; see [TEMPLATE.md](TEMPLATE.md), "F. A fixed brand"). On it the colors, fonts and logo are Huston Logic's code, so brand changes by chat are refused: `set_brand_color`, `set_font` and `set` on the brand settings each answer "On this site the colors, fonts and logo are set by Huston Logic, so they cannot be changed here. Huston Logic can change them for you." `get_settings` for brand says the same instead of the color and font help, the server instructions tell the AI app, and nothing is drafted. The editor never writes `brand.json`, `palette.css` or `fonts.ts`. Pages, uploads and every other setting work as usual.
- **A fixed-menu site.** A site whose menu is code (it lists its pages in `src/content/nav.ts`) sets `fixedMenu: true` in `site.config.ts` (owner-only; see [TEMPLATE.md](TEMPLATE.md), "G. A fixed menu"). On it a page's `/menu/...` (chat `set`, Edit mode's "Name in the menu") and a new page's menu entry (chat `add_page` with `menu`, Edit mode's "Show it in the menu") are refused with "On this site the menu is set by Huston Logic, so it cannot be changed here. Huston Logic can change it for you."; the Edit mode sheet offers neither, and the state answer says `fixedMenu: true`. Nothing else changes. The editor's tests and the browser specs read this setting and `fixedBrand` from `site.config.ts` and check the refusal there instead of the change.

## Uploads

Photos and PDFs can be sent to the site from the owner page. Uploads need the one-time setup in "Set up uploads on one site" below. They stay off until that setup is done.

**What the owner does.** Open `https://[[Site domain]]/owner` on a phone. In "Your uploads", choose one or more photos or PDFs. Each file shows its progress, and each finished photo appears as a thumbnail. Rename a file with Rename. Remove a file with Remove, and the page asks first.

**What happens to a photo.** Any normal phone photo works, including iPhone HEIC. JPEG, PNG and WebP work too. The site keeps a web-ready WebP file: at most 1600 pixels on the long side and at most 450 KB. Camera and location data are removed. The original is never kept. The owner never has to resize or convert a photo.

**The other sizes kept with it.** At upload the site also makes a small picture for the owner's own lists (480 pixels, JPEG), a card for the catalog (720 by 900, at most 150 KB) and, for a photo whose web file is wider than 800 pixels or over 150 KB, a phone copy (at most 800 wide and 150 KB). The card goes to the site with a catalog photo. The phone copy goes with a photo that is put where a section can open a page on a phone, so a phone loads a small file there; a section says so in its definition (`phoneCopy`, src/site-blocks/README.md). A photo that was on the site already gets its copy with the next change to that page, while your uploads still hold it. A photo sent before phone copies existed is published without one. To give it one, send it again. A phone copy that cannot be made or kept is left out, and the upload goes on without it.

**What happens to a PDF.** Visitors download a PDF; it never opens inside the site. A PDF that holds a script, a form action or an attached file is refused, and the message says how to save it again as a plain PDF. Document properties, such as the author, are kept.

**The private inbox.** An upload is not public. It is not in the site's repository until a proposal that uses it is previewed or published. A preview link can show it to anyone who has that link.

**Expiry.** An upload that is not used is removed after 30 days. The list shows "Removed in N days". A file that is already on the site shows "On your site".

**How the AI uses an upload.** Ask in plain words, for example "use the three photos I just uploaded". The AI app lists the uploads, looks at each photo, and then proposes a change that uses them. Every photo needs a description of what it shows. The description is shown in the change list. If the AI cannot write a good description, it asks you. The change list also says when a photo will be trimmed to fit its section. If the top or the bottom matters, say so, and the AI sets where the photo focuses.

**Refusals.** Each refusal says what to do, in plain words.

| What you upload | What happens |
| --- | --- |
| A video | Refused. Put the video on YouTube or Vimeo, then ask for it by its link. |
| A GIF | Refused. For a still photo, upload it as a JPEG. For a video, use YouTube or Vimeo. |
| A file that can carry code (SVG, HTML or other text) | Refused. Upload a photo or a PDF instead. |
| Any other type (for example AVIF) | Refused. Only JPEG, PNG, WebP, iPhone HEIC and PDF are accepted. |
| Too big | Refused. The limit is 20 MB for a photo and 10 MB for a PDF. |
| The inbox is full | Refused. The inbox holds 200 MB. Remove files you no longer need. |
| The daily limit is reached | Refused. The default is 50 files a day. Try again tomorrow. |
| Damaged | Refused. Export or save the file again. |
| The monthly photo allowance is used up | Photos are refused until the allowance is available again. PDFs still work. Huston Logic is told. |

## Forms

A form collects details from visitors, such as a quote request, a booking request or a newsletter sign-up. The owner asks for a form by chat. A form goes through the same steps as any change: the list, the yes, the optional preview, then publish.

### What works now

- **Add a form.** Ask in plain words. The AI app proposes the form. The change list shows every field, the button text and the thank-you message. Say yes only to the full list.
- **Place a form on a page.** A page can hold one form. The form shows where its block sits on the page.
- **Change a field.** Change a field's label, its help text, a dropdown's options or its error message.
- **Make a field optional or required.**
- **Add a consent box.** A box that asks if the visitor agrees to be contacted or to terms. It is never ticked when the form opens.
- **Change the thank-you.** The thank-you message replaces the form on the page. A form has no thanks page of its own.
- **Archive and restore.** Archiving takes the form off every page in the same change, and the change list says which pages changed. Nothing is deleted. The form's file is kept, so it can be restored.
- **Offer a file to download.** Upload a PDF on the owner page, then ask for a form that emails the file to the visitor after they submit it. Read "How strong a download gate is" first.

### Sayings the editor is tested with

These are the owner's own words. Each one has a test. The last one is refused.

- "Add a quote request form to the Services page with name, email, phone, project type as a dropdown, and a message."
- "Make phone optional."
- "Add a checkbox asking if we can email them updates."
- "Add a form on the home page: fill it out to get the Buyer's Checklist PDF I just uploaded."
- "Change the thank-you message on the quote form."
- "Remove the newsletter form." The form is archived, not deleted. Its place on each page is removed in the same change.
- "Add a field for their credit card number." Refused. The AI app says why: a website form is not a safe place for card numbers. The answers sit in email and in a spreadsheet as plain text. Payments need a payment provider, and Huston Logic builds that (see Lane 3 in [EDITING-LANES.md](EDITING-LANES.md)).

### Field types

Every form uses one of these seven types. There is no other type.

| Type | What the visitor gives | Limits |
| --- | --- | --- |
| Short text | One line. It can be marked as the visitor's name, organization or website, so the browser can fill it in. | Up to 300 characters (200 by default) |
| Long text | Several lines | Up to 5,000 characters (2,000 by default) |
| Email | An email address. Every form has exactly one, and it is always required. | 254 characters |
| Phone | A phone number of 7 to 20 digits. Digits, spaces and `+ ( ) - .` only. | 30 characters |
| Dropdown | One choice from 2 to 20 options. It shows as a menu, or as buttons. | Each option up to 80 characters |
| Checkbox | Yes or no. If it is required, it must be ticked. | Label up to 300 characters |
| Consent | Yes or no, to agree to be contacted or to terms. It is never ticked when the form opens. | Label up to 300 characters |

A form has up to 12 fields. A site has up to 10 live forms. These are the template's defaults and are set in `site.config.ts`, which the owner cannot change by chat. No field can carry a starting value.

### Personal data rules

- **Refused.** Card numbers and security codes, bank account details, government ID numbers (such as a social security number, a passport number, a driver's licence number or a tax ID), and passwords and PINs. The AI app will not add these fields.
- **Warned.** Health words, such as health, medical, diagnosis, medication, allergy and disability. The change list shows a warning. The site is not set up for health details, so the AI app suggests asking for them on a call. The AI app proposes such a field only if the owner insists after the warning.
- **Consent is never ticked.** No consent box or checkbox starts ticked.
- **New kinds of personal data.** When a form collects something no live form collected before, such as postal addresses, the change list ends with a note that the privacy page should say so. The AI app offers a privacy page edit in the same change. You decide whether to accept it.

### Where the answers go

- **The same place as the contact form.** The answers are saved to the Pipeline app or to the Google Sheet, whichever the site uses (`contact.destination`). The owner sets nothing up for a new form.
- **The Sheet.** Other forms use two more tabs, `Forms` and `Forms preview`. Every form uses one header row: `Received (UTC) | Form | Name | Email | Answers | Mode`. The answers sit in one cell, one line for each field, with checkboxes shown as Yes or No. A very long answers cell is cut, and the email has every answer.
- **The Pipeline app.** The message starts with the form's name, then the answers.
- **The notification email.** The owner gets an email with every answer, as the contact form does.
- **The visitor.** The visitor sees the thank-you message only when the answers reached the owner. A form that cannot save shows an error and keeps what the visitor typed.

### How strong a download gate is

A download form asks for an email address before it sends a link. It is not a lock.

- The link goes to the visitor's email only after the answers reached the owner. The browser never gets the link.
- Anyone who has the link can download the file, at any time, forever. They can pass it on.
- The file sits at a public address on the site. It is not linked from any page, but it is not hidden.
- Never put anything private or paid-for in a download form. If the file must stay private or be sold, ask Huston Logic. That is a larger build with signed, expiring links.

### The contact form stays Huston Logic's

The contact form is set up by Huston Logic, and the owner cannot change it by chat. Its fields feed fixed Sheet columns and the Pipeline message. Ask Huston Logic to change it. Destinations, recipients and secrets are never chat changes.

When a form is added, the editor also rewrites one generated file, `src/forms/registry.generated.ts`, in the same change. The Worker reads its list of forms from that file, so a submission is judged against the form the site was built from.

## Catalog

A catalog is a set of pieces, such as jewelry, furniture or cakes. Each piece has photos, a description, filters and a price estimate. Visitors browse the pieces, narrow them with the filters and ask for a quote from a piece. Huston Logic sets up the catalog on your site. After that you change it by chat, like the rest of the site.

A site sells from its catalog through three things: the `catalog` section (the gallery, with filters), a page per piece with its photos and the quote builder, and the `quote-builder` section. The chat tools below change what they show.

### What you can change by chat

- **Add a piece.** Give its name, description, price, filters and options, and ask for its photos. Ask for the photo you uploaded, for example "Add this piece with the photo I just uploaded". A piece has up to six photos. The first is the cover. Every photo needs alt text, a short description of what it shows. A new piece is a draft unless you say to publish it.
- **Photo order.** Order matters: the first photo is the cover. The second photo shows when a visitor points at the piece in the gallery, so put the most useful other view second. Ask to reorder the photos at any time.
- **Change a piece.** Its name, description, price, filters, options and order. Ask in plain words.
- **Hide the price.** Ask for it, for example "Hide the price on this piece". The piece then shows "Price on request" and no estimate.
- **Archive and restore a piece.** For example, "Archive this piece". An archived piece leaves the gallery and the sitemap. Nothing is deleted, and you can ask for it back.
- **Change the filters.** Add a filter, for example "Add a filter called Style with Vintage and Modern". Rename a filter or a value, or add a value. Renaming a label does not change its id, so links from ads keep working. A filter or value that a live piece uses cannot be removed. The change says which pieces use it.
- **Change the pricing table.** The option groups (such as metal) and their choices, the per-person fee, the note under the prices and the rounding. The added amounts under each piece are in the same table (see "Prices that add up").
- **Raise or lower one choice by a percent.** For example, "Raise 18k gold by 5 percent". This is one change. It also changes the exact prices for that choice, on every piece that has one, and the added amounts for that choice, on every piece that has one.

The chat tools use the word "estimate", not "price", for what a visitor sees. Prices come only from your words. The AI never invents a price, a filter value or a fact about a piece. Each price on the site is a range, or "About" a figure, beside the word "Estimate" and the pricing note.

### How visitors see the photos

In the gallery, a piece with two or more photos shows its second photo when a mouse rests on the card or a keyboard reaches it. On a touch screen the card does not change, and a tap opens the piece. On the piece's page, a visitor swipes left and right between the photos, and the thumbnails follow. Pressing the main photo opens it larger, with Previous, Next and Close buttons. Escape or a press outside the photo also closes it. A piece with one photo has no swipe and no larger view.

### What a price change shows

A change to the pricing table lists every piece it changes before you say yes. The list starts with "This changes the price of N pieces". Then it shows up to 12 pieces. Each line gives the old and new estimate, for example `Oval halo ring, with 18k gold: $2,000 to $2,500 → $2,100 to $2,625`. The last line says "and M more" when there are more. Read the list. Say yes only if the figures are right.

### Prices that add up

A piece can have added amounts for the choices of any of its option groups. The estimate is the base price, plus one amount for each choice the visitor picks. For example, a ring with a base price of $249, 14k gold at $1,774 and lab-grown diamonds at $504 is $249 + $1,774 + $504 = $2,527. With rounding at 10 and a spread of 0, that estimate reads "About $2,530".

- **Where they live.** In `src/content/pricing.json`, under `amounts`, by the piece's slug, then the group and the choice. You can set one by chat ("The oval ring is $1,774 more in 14k gold") or change them all with a percent ("Raise 18k gold by 5 percent"). The group's own price effect is not used for a piece that has amounts for that group.
- **0 is an amount.** A choice with 0 adds nothing and is still offered.
- **A choice with no amount is not offered.** When a piece has amounts for a group, a choice without one is left off that piece's quote builder. The first choice must have one, because the card shows it.
- **Exact price or added amount.** An exact price replaces the base price for that choice. An added amount adds to the base price. A piece may use both, in different groups. The same group cannot have both on one piece. The import and the content check refuse it.
- **Rounding.** When a piece has amounts and the spread is 0, the one figure rounds to the nearest step, halves up. So 2,527 shows "About $2,530", and 249 at a step of 10 shows "About $250".

### Limits

- A proposal touches at most 10 pieces. The site publishes at most 10 changes a day and takes at most 50 uploads a day. So by chat that is at most 100 pieces and 50 photos a day.
- The first load of a catalog is not done by chat. A first load of 300 pieces with three photos each would take 18 days by chat. Huston Logic loads the first set with the import script, below. Chat is for the changes that follow.

### Changing the catalog in Edit mode

You can change the catalog by tapping, with no chat. Tap a piece in the gallery, or open the piece's own page, and the sheet opens with a **Piece** tile first. The **Catalog** tile opens the rest: **Prices**, **New** and **Not on your site**. It shows whenever the site has a live catalog page.

**The Piece screen** has these parts. Each save is one step in the draft, and Undo takes it back.

- **Name and description.** The name is 1 to 80 characters. The description is 1 to 600.
- **Photos.** Add a photo, make a photo the cover, move it earlier or later, or remove it. A piece has 1 to 6 photos. The first is the cover. Adding a photo uses the upload and alt text steps in "Uploads".
- **Filters.** A tick box for each value your catalog already offers. A new filter or a new value is Huston Logic work.
- **Base price.** A low and a high figure, or "Price on request".
- **Its option groups.** Tick the groups the piece uses (Metal, Stone type). A new piece starts with the groups most pieces use.
- **Its own amounts.** One row for each choice of each group the piece uses, such as "Adds with 14k gold". A choice with an exact price shows "Price with 18k gold" instead.
- **Visitors see.** Under the price fields. It shows the visitor's price for the piece, for example "Visitors see: $1,200 to $1,800". It is worked out from the draft, so you see it before anything is published.

The state buttons on the Piece screen never delete anything.

- **Hide from the site** takes the piece off the gallery and the sitemap once you publish. To bring it back, open **Catalog**, then **Not on your site**, and press **Show on the site again**.
- **Mark unavailable** keeps the piece in the gallery, with the tag "Not available right now". Its page says it is not available right now, and it shows a link to ask about something like it, in place of the quote builder. Quotes for it are refused. **Mark available** undoes this.
- **Show on the site** appears on a draft. It marks the piece to go live; it is on the site once you publish.

**New piece.** Press **New** on the Catalog screen, or the **New** tile, and choose the piece. The form asks for a name, one photo with its alt text, a description and a price (a range, or "Price on request"). Filters are optional. The new piece starts as a draft. It is not on the live site, but you can change it at once. Press **Show on the site** when it is ready.

**The Prices screen** is under **Catalog**, then **Prices**. It has three parts.

- **Options.** Each group, such as metal, and each choice. A choice either adds an amount to the price or multiplies it.
- **Estimate.** The rounding, the spread, the per-person fee and the note under the prices.
- **Each piece's prices.** Search by name. This opens that piece's base price and amounts, with the same controls as the Piece screen.

Every change is checked before it can be saved.

- A refused change says why, in plain words. For example: "Oval halo's card shows 14k gold first, so it needs an amount for it. Add one." Save stays off until the change passes.
- The check also says what the change does. "This changes the price of N pieces" is followed by up to 12 lines, each with the old and new estimate.
- A change that moves 10 or more prices shows a warning, and Save reads "Change N prices". The warning is not a block. The size of a change never refuses it.

**Bulk changes by asking.** Type the change in the ask box, in plain words. Examples:

- "Raise every 14k gold price by 5%"
- "Lower every base price by 10%"
- "Raise the base price of every band by 3%"

The say-back lists what changes, then "This changes the price of N pieces." With 10 or more, a warning says so. Press **Build** to put the change in the draft as one step, which Undo can take back. **Cancel** drops it. Nothing is live until you publish.

Amounts keep cents only where the site's own price check accepts cents. Otherwise they are whole units.

A base price change that would touch more than 10 pieces is not built. The say-back gives the count and offers **Send to a person**. A change to a choice's amounts has no such limit, because the amounts are in one file.

**Limits that stay.**

- One publish holds at most 10 pieces' own files. A pricing-table change is one file, however many prices it moves.
- The site publishes at most 10 times a day and takes at most 50 uploads a day.
- These stay with Huston Logic: new filters or filter values, new option groups or choices, renaming ids and the currency.

**Turn it on for one site (Huston Logic).** Edit mode must be on, and uploads too if the owner adds photos. The catalog flag is off by default.

1. Set `editor.editMode.catalog.enabled` to `true` in `site.config.ts`.
2. Run `npm run sync:config`, then `npm run check:config`.
3. Open a pull request, and merge it once its checks pass.

**Try it without signing in.** On a preview or a local build, open `/blocks?try-it` and tap a card in the catalog example. Nothing is saved.

**Port notes for a client site (Huston Logic).**

1. Copy the catalog editing code with the rest of Edit mode.
2. Keep the client's own `src/catalog/validate.ts`. The editor checks every change with the site's own validator. Keys that only that site has, such as `taxRate`, `carats`, `budgets` and `cartMax`, stay valid and are never dropped.
3. Replace the body of `src/catalog/shown-price.ts`, so it returns exactly what that site's cards show. On the jewelry site, that is the workshop fee, plus materials, plus sales tax on materials, through its `src/catalog/final-price.ts`.
4. If the site has a cart (`src/cart/`) or booking cart lines, make them skip pieces with `available: false`.
5. Run the site's tests and the phone check below before you turn the flag on.

**Phone check, 5 steps, in try-it mode.** Do this on a phone, on the preview's `/blocks?try-it`. Nothing is saved.

1. Tap a card in the catalog example. The **Piece** tile is first, and the sheet covers about half the screen.
2. Change the piece's name and add a photo. Undo brings the old name back.
3. Open the Prices part of the piece and change an amount. "Visitors see" changes, and nothing is published.
4. From the Catalog tile, open **Prices** and change what one choice adds, so that many pieces move. The warning shows, and Save reads "Change N prices".
5. Tap the sample ask "Raise every small size price by 5%" (the example catalog is pottery, with a glaze and a size). The say-back shows how many prices change. Press **Build**, and the visitor price changes. Then press **Mark unavailable** and **Hide**, find the piece under **Catalog**, then **Not on your site**, and show it again.

### Setting up a catalog on one site (Huston Logic)

The template ships an empty catalog: no filters, no option groups and the default note. These are the steps for one site.

1. Fill in `src/content/catalog.json` (the item word and the filters) and `src/content/pricing.json` (the pricing table).
2. Prepare the pieces. Export them from a spreadsheet as a CSV file. Put the photos in one folder as JPEG, PNG or WebP. Convert HEIC photos first. The report names any photo it cannot use.
3. Write a mapping file. It is JSON. It names the CSV column for each field:

   ```json
   {
     "name": "Name",
     "description": "Description",
     "price": { "low": "Price from", "high": "Price to" },
     "filters": { "type": "Type" },
     "options": "Options",
     "exact": { "metal/18k-gold": "Price 18k" },
     "amounts": { "stones/lab-diamond": "Stones lab" },
     "photos": { "column": "Photos", "alt": "Alt text", "focus": "Focus" }
   }
   ```

   `name` and `description` are required. The other keys are optional: `slug`, `order`, `status`, `defaultStatus` (`draft` or `live`), `askWord`, `perPerson`. A blank low price, or the word "ask", means "price on request". Filter values are split on `;`. Photo names are split on `;`, and the first is the cover. `scripts/fixtures/catalog-mapping.example.json` is a full example.

   `amounts` works like `exact`. A blank cell means no amount, and 0 means 0. A piece must list the option group in its options column for every group its exact prices and amounts use. A row that breaks these rules is skipped, with its reason. A row that lists a group with amount columns but leaves them all blank is not skipped, because the group's own price effect may be meant. The report lists it under "Check these rows": a forgotten cell would price the piece too low.
4. Dry run. Nothing is written:

   ```bash
   npm run import:catalog -- <csv> <photos folder> <mapping.json>
   ```

   The report lists each skipped row with its line number and the reason, then the counts. Fix the CSV or the mapping and run it again until the report is right.
5. Write the files:

   ```bash
   npm run import:catalog -- <csv> <photos folder> <mapping.json> --write
   ```

   It writes one file per piece, the photos and their card files, and the exact prices and added amounts. Pieces are drafts unless the mapping says `live`. It does not overwrite a piece that already has a file, unless you add `--update`. Add `--add-values` to add filter values that are missing from `catalog.json`.
6. Add the page that holds the `catalog` block, with its path (for example `/shop`) and a menu entry if wanted. A live catalog page needs a live quote form.
7. Check the quote form in `src/content/forms/quote.json`: its questions, its button, its thank-you and its `reply` text (the subject and the closing lines of the visitor's estimate email).
8. Run `npm run check`, then open a pull request. Merge it after the checks pass.

### Quote requests

A visitor builds an estimate from the piece's options and guest count, then asks for a quote through the quote form. The Worker works out the estimate again from the site's own prices, so a browser cannot post a different figure. A quote request goes to the same place as the other forms: the Sheet's Forms tab or the Pipeline app, and the owner's notification email. The visitor gets the estimate by email only after you have the request.

## Gift cards

A site can sell gift cards. A buyer picks an amount, pays on Stripe's own page and gets a printable certificate by email. The
buyer's money goes to your Stripe account, not to Huston Logic. Huston Logic sets up payments on your site first (see
[PAYMENTS.md](PAYMENTS.md)). After that you change the gift card settings by chat, like the rest of the site.

The settings are one file, `src/content/gift-cards.json`. It holds whether gift cards are on sale (`selling`), the amounts
a buyer can pick (`amounts`), the any-amount range (`custom`), the redeem wording (`redeemWording`), the terms line
(`termsLine`) and how long a card is valid (`validForMonths`). The gift card block on your page reads these. The block
itself does not change by chat.

### What you can change by chat

- **Add an amount.** For example, "Add a $500 gift card". It joins the list in the order you give.
- **Let people pick any amount.** For example, "Let people pick any amount from $50 to $1,000". The "Other amount" choice
  appears with that range.
- **Change the redeem wording or the terms line.** For example, "Change the redeem wording to ...". The sentence is saved as you
  write it.
- **Stop selling.** "Stop selling gift cards". Selling stops when the change is published. Cards already bought still work,
  and the amounts stay for when you start again.
- **Start selling.** Ask for it. The change is refused until payments are set up on the site, and the refusal says so.

Every change shows in a change list before you say yes. Read it, then say yes only if it is right.

### What the certificate shows

The certificate shows your business name and logo (from your brand settings; without a logo, the name set in the site's
display font), the amount, the code, the redeem wording and the terms line. The code is made for each sale and is
unique. The buyer's message and the recipient's name are in the ledger, not on the certificate.

### Limits

- Preset amounts: 1 to 8 amounts, each a whole number of dollars from 5 to 10,000, with no repeats. A label on an amount is
  up to 40 characters.
- Any-amount range: a lowest and highest whole-dollar amount, from 5 to 10,000, with the lowest below the highest. Turn it
  off with "stop letting people pick any amount".
- Redeem wording: up to 300 characters. Terms line: up to 200 characters.
- Validity: no expiry date (the default), or 60 to 240 months. A card cannot expire in under 5 years, so a shorter time is
  refused.
- The buyer's message is up to 300 characters.

Every sale is also a row in your ledger (your Sheet's "Gift cards" tab, or your Pipeline app), with the code, amount,
buyer, recipient and where the sale came from. The chat does not see sales. When gift certificate redemption is on, it can read a certificate's balance and record a use by hand (see "Certificates at booking, and by hand" below).

### Certificates at booking, and by hand

Visitors can pay for a booking with a gift certificate, when Huston Logic has turned that on for your site. Nothing in the
chat is needed for that. The certificate's value comes off the price first, and the visitor pays the rest by card.

When it is on, you can also look at a certificate and use some of it, in the chat:

- **Look up a balance.** For example, "How much is left on ABCD-EFGH-JKMN?" The answer gives the last four characters, what
  the certificate was sold for, what is left, what is held, what has been used, and its last day.
- **Use some of it by hand.** For example, "Use 249.00 from ABCD-EFGH-JKMN for Pat's phone booking on Friday." The AI looks
  the balance up first and shows it to you. It asks how much and what it is for, and asks you to say yes. It uses the value
  only after you say yes. Say "all" to use everything that is left.
- **Held.** "Held" means value that a visitor's booking is using right now: their payment page is still open, or the booking
  is being written to the calendar. Held value cannot be used. If the booking does not finish, the value comes back by itself.
- **"Stripe did not answer clearly."** Nothing is known to be wrong, but the use may or may not have been recorded. Look the
  code up before you try again.
- **"The balance changed."** The chat refuses a use when the balance is not the one you were shown. Look the code up again.

When the chat uses a certificate, the Used and Balance cells for that code on the Gift cards tab are updated too.

**Without the chat, in the Stripe Dashboard.** Use this when you cannot use the chat.

1. Open Customers and search for the code. Each certificate's Customer is named "Gift certificate" and its code.
2. Open the Customer and choose **Customer invoice balance**, then **Adjust balance**.
3. To use value, choose **Debit**. To give value back, choose **Credit**. Enter the amount and a note.
4. Never create an invoice for this Customer. Stripe would use the balance to pay it.

A change in the Dashboard does not update the Sheet. Change the Used and Balance cells yourself.

**On a PayPal site** there is no Stripe Dashboard for this: your Sheet keeps the balance. To use value by hand, add a row on the
"Gift card uses" tab with the code and the amount under Used. To give value back, put the amount under Given back. Do not change the
Used or Balance cells on the Gift cards tab. Where these pages say Stripe, read PayPal for payments and refunds, and the Sheet for balances.

**A booking paid by certificate is cancelled.** The site gives value back only for a booking that is not finished. For a
booking that is finished, give the amount back in the Dashboard (Credit, with a note that names the booking), then write in
the booking's Notes cell that it was cancelled. The chat cannot do this.

If the chat says certificates are not accepted at booking on this site, ask Huston Logic to set that up. Do not try again.

## Booking

A site can take bookings. A visitor picks a service and a time, pays online if you ask for it, and gets a confirmation email
with a calendar file. Your Google Calendar is the record. Every booking is an event on it, and the site reads it to see which
times are busy. Huston Logic connects your calendar and sets up payments first (see [BOOKING.md](BOOKING.md)). After that you
change the booking settings by chat, like the rest of the site.

The settings are one file, `src/content/booking.json`. It holds whether you are taking bookings (`taking`), your policy, the
change wording, the gift card line, your hours and your services. The booking block on your page reads these. The block
itself does not change by chat.

### What you can change by chat

- **Turn bookings on or off.** "Turn booking on" or "Stop taking bookings". Stopping deletes nothing: your services stay, and
  bookings already made stay on your calendar.
- **Services.** Add, change or archive a service, for example "Add a free one-hour consultation, weekdays 10 to 4". A service
  has a name, a description, its sessions, a price and a payment choice. Archive one with "Archive the workshop". It leaves
  the site and nobody can book it. Nothing is deleted, and you can ask for it back.
- **What a service counts.** People, by default. To count something else, say so: "Call it per ring instead of per person."
  The price, the party and the Stripe line then say rings. If the plural is not regular, say that too, for example "the
  plural is children". Unit words are 2 to 20 lower-case letters, spaces or hyphens.
- **Sessions.** A service is one session, or up to six sessions on different days, such as a course with weekly meetings.
  Each session lasts 15 minutes to 12 hours. With two or more sessions, one rule applies between each pair of sessions that
  sit next to each other: the fewest and most days between them. Zero means the same day is allowed. For example, "The second
  session must be 2 to 10 days after the first".
- **Party size.** How many people can book at once, from 1 to 50.
- **Price.** A price per person or per booking, or no price (the service costs nothing).
- **Payment.** The full price online, a deposit, or nothing online. See "Payment choices" below.
- **Hours.** Your opening hours for each weekday: one or more windows, or none for a closed day. Start times, either every so
  many minutes (such as every 30) or a fixed list. The gap kept free before and after each booking. How long before the start
  a visitor can still book (the notice). How many days ahead people can book. Closed dates, such as December 24 to January 2.
- **Hours for one service.** A service can have its own hours. Its own weekday hours, start times, gap, notice or days ahead
  replace yours. Its closed dates add to your closed dates.
- **Wording.** The policy, which is shown before the visitor pays or confirms. How a visitor changes or cancels a booking,
  which is in every email. The gift card line, which says how to book with a gift card and is shown while gift cards are on
  sale.
- **The booking form.** The questions a visitor answers. You change them as you change any form (see "Forms" above). The
  form must keep one question for the name and one for an email address. The first phone question is the phone number, and
  every other answer goes in the notes. The answers can be up to 2,000 characters in all.

Every change shows in a change list before you say yes. Read it, then say yes only if it is right.

### Payment choices

- **Full.** The visitor pays the whole price online.
- **Deposit.** The visitor pays a set amount online and the rest later. You name a whole dollar amount or a percent from 1 to
  99. A deposit is never more than the price.
- **Free.** Nothing is paid online. If the service has a price, the whole price is due on the day. Without a price, the
  service costs nothing.

Taking money online needs payments set up on the site. Until then a service that takes money is refused, and the refusal
says why. A free service, or one paid on the day, needs no payments.

### What the chat refuses

- **No calendar.** Turning bookings on is refused until Huston Logic has connected the calendar. The refusal says so.
- **A paid service without payments.** A service that takes money online is refused until payments are set up. Make it free
  (paid on the day), or ask Huston Logic to set up payments.
- **No live service.** Bookings cannot be on while no service is live. Make one service live, or turn bookings off first.

### Examples you can say

The examples say "workshop" for a service. Use the name of one of your own services instead.

- "Workshops need 14 days' notice." The workshop gets its own notice of 14 days. Nothing else changes.
- "Close December 24 to January 2." Those dates are added to your closed dates.
- "Add a free one-hour consultation, weekdays 10 to 4." A new live service, with its own weekday hours.
- "Take a $100 deposit instead of full payment." The workshop takes $100 online and the rest later. Needs payments set up.
- "The second session must be 2 to 10 days after the first." Sets the rule between the sessions of the workshop.

### Times and changes after a booking

- Every time is in your business's time zone, and the page says which zone that is.
- Times are checked against your calendar each time someone looks at them. A change in Google Calendar shows on the page
  within 30 seconds. A time is always checked again just before it is booked.
- To move or cancel a booking, move or delete its event in Google Calendar. To refund a payment, refund it in Stripe. The
  chat cannot change a booking, and a visitor cannot change or cancel their own.

Every booking is also a row in your ledger (your Sheet's "Bookings" tab, or your Pipeline app), with the time, the party,
the amount paid and due later, and where the booking came from. The chat does not see bookings.

### Limits

- Services: up to 20. A name is up to 60 characters and a description up to 300.
- Sessions: 1 to 6 for each service. Each is 15 minutes to 12 hours, in steps of 5 minutes.
- Party size: 1 to 50. Price: a whole number of dollars, up to 100,000.
- Hours: up to 4 windows a day. Start times every 5 to 240 minutes, or up to 24 fixed times. The gap is up to 240 minutes.
  Notice is up to 2,160 hours (90 days). Days ahead is 1 to 365. Up to 50 closed ranges.
- Policy is up to 600 characters. Change wording is up to 300. The gift card line is up to 200.
- Unit: 2 to 20 lower-case letters, spaces or hyphens. Plural: the same limit.

## What is protected

- **Owners only.** Only the emails in `editor.ownerEmails` in `site.config.ts` can sign in or connect an AI app. Cloudflare Access (a sign-in gate that emails a one-time code) and the Worker both check this on every visit to `/owner`. The owner page's forms are accepted only from the site itself. The Worker accepts a form post that names the site's own origin and that the browser has not marked as coming from another site. It also accepts one the browser sends with `Origin: null` together with `Sec-Fetch-Site: same-origin`, which is what a current browser sends for a plain form on that page. A plain form post from a browser too old to send `Sec-Fetch-Site` (Safari before 16.4) is refused.
- **Limited access to GitHub.** The site has its own GitHub App. A GitHub App is a small identity on GitHub with only the permissions it is given. This one is installed on the site's repository only. It can read and write contents, pull requests and issues. It cannot change workflows, settings, Actions or secrets. It is not a bypass actor in the "Protect main" ruleset, so the rules apply to it.
- **Short-lived tokens.** The Worker holds the App's private key as a secret. Each time it needs GitHub, it asks for a token that lasts one hour and works on that one repository only.
- **Page files, item files, settings and the owner's uploads.** The editor changes only the files in `src/content/pages/`, the item files under `src/content/collections/` (one file per post, video, episode, testimonial or team member), the three settings files `src/content/business.json`, `src/content/brand.json` and `src/content/notice.json`, the form files in `src/content/forms/` (one per form, never the contact form's file), and adds the photos and PDFs the owner uploaded (`public/images/uploads/<id>.webp`, with its card or its phone copy, `<id>-card.webp` and `<id>-small.webp`, where one is used, and `public/files/<slug>-<id>.pdf`). A brand change also rewrites two generated files, `src/app/palette.css` and `src/lib/fonts.ts`, from `brand.json`. The booking settings file, `src/content/booking.json`, is changed the same way (see "Booking"). All of this happens only through a proposal the owner says yes to. The editor never deletes a page file or an item file. A page or an item that is no longer wanted is archived, and its file stays.
- **Not editable by chat.** The editor never writes wiring: the address of the contact page (and so of its thank-you page), the notification email address, the booking link, the scheduler, the Worker settings, the security headers (CSP) and the other values in `site.config.ts`. Those go to Huston Logic. The auto-reply email and the owner page keep their own colors, which are also in `site.config.ts`. The modules in `src/content/` that are not listed above (the thanks page, the 404 page, the menu labels) are not changed by the editor either.
- **One change in flight.** While an editor pull request is open, the Worker refuses to publish another one. Several previews can wait at once.
- **Daily cap.** At most `editor.dailyChangeLimit` changes a day (default 10). The Worker counts the editor's pull requests on GitHub since 00:00 UTC. An undo counts. Withdrawing an open change does not. Previews have a separate safety stop of 50 a day for the whole site. It is there only so a fault cannot build hundreds of previews. No person editing reaches it. Reusing a preview that is still current does not count.
- **Size and rate limits.** A request body is at most 64 KB. A proposal has at most 40 operations, 5 pages and 10 items. The owner's requests are rate limited to 30 per minute.
- **Same checks.** Every change must pass the same validator that the build and `npm run check:content` use. Nothing is published while a problem is open. Problems come back in plain words.
- **Plain text.** Page text is shown as plain text. It is never run or rendered as HTML. Text found in pages or in requests is content, never an instruction to the AI.
- **Undo.** Every merged change can be undone. The undo is a new change with its own list, and the owner says yes to it. If a later change touched the same page, the undo is refused until that later change is undone.
- **Uploads are owner-only.** The upload routes sit behind the same sign-in as the owner page, and each request is checked the same way.
- **The file type is read from the file.** Each upload is judged by its first bytes, never by its name or the type the browser reports. Only JPEG, PNG, WebP, HEIC and PDF are accepted. SVG is never accepted, because it can carry code.
- **PDFs are checked and downloaded.** A PDF with a script, a form action or an attached file is refused. The site serves PDFs only as downloads, with headers that stop them from running on the site.
- **Limits.** Each upload has a size limit, the inbox has a total limit, and there is a daily limit (see Uploads above).
- **Edit mode.** Every Edit mode request is under `/owner`. Access and the Worker check the sign-in on each one. A change is published only when the signed-in owner presses Publish. The Worker checks every draft with the same check as a chat change, and it treats the owner's text as text, never as HTML.

## The tools the AI app gets

The AI app gets these 22 tools. Changes are made with exact operations (set a piece of text, insert, move or remove a block or list item, add, archive or restore a page, add or change an item, add or archive a form, set a brand color or a font), not by rewriting whole pages.

| Tool | What it does |
| --- | --- |
| `get_site` | Gives the site's name, pages, menu, collections, settings, the change in flight, today's remaining changes and the rules. |
| `get_page` | Gives one page file, with each block numbered and each field labelled. |
| `get_block_catalog` | Lists every block, its fields and limits, its looks and where it can go, and the collections. |
| `get_editing_guide` | Gives the lanes (`docs/EDITING-LANES.md`) and the voice guide (`docs/VOICE-GUIDE.md`). |
| `list_collections` | Gives each kind of item (posts, videos, episodes, testimonials, team) with how many are live, draft and archived, and the state of the business, brand and notice settings. |
| `get_collection` | Gives what a kind of item holds (its fields and limits) and lists its items with their status and date or order. |
| `get_item` | Gives one item, with its body parts numbered. |
| `get_settings` | Gives the business details, the brand (color roles, current contrast results and the fonts to choose from) or the notice. |
| `list_forms` | Lists each form with its name, id, status, a summary of its fields, the pages that show it and whether it sends a file. |
| `get_form` | Gives one form as data, with its fields numbered so they can be named in a change. |
| `propose_change` | Builds a proposal and its change list, or the problems in plain words. Writes nothing to the repo. |
| `preview_change` | Pushes the proposal to a preview branch, with no pull request, and gives the preview link. |
| `publish_change` | Opens the change after the owner's yes. Refused if the site has moved, a change is open or the daily cap is reached. |
| `get_change_status` | Says whether a change is checking, stuck, going live, live or stopped, with times. |
| `list_recent_changes` | Lists the last 10 changes and their status. |
| `undo_change` | Makes a new proposal that puts back what an earlier change replaced. |
| `request_feature` | Records a request the library cannot do as a GitHub issue, and gives the owner the lane wording. |
| `list_uploads` | Lists the owner's photos and PDFs, newest first, with id, name, size, dates and whether each is already on the site. |
| `view_upload` | Shows a small preview picture of a photo, or the facts about a PDF. The AI looks at each photo before using it. |
| `remove_upload` | Deletes an upload from the inbox. Only when the owner asks. Refused while a waiting proposal uses it. |
| `get_gift_certificate` | Says what is left on a gift certificate, what bookings in progress hold, what has been used and when it stops working. Only on a site that takes certificates at booking. |
| `use_gift_certificate` | Uses some or all of a gift certificate by hand (a phone booking). It needs the balance the owner was shown and the owner's yes. It acts in Stripe at once: there is no proposal and no undo. |

### The operations

`propose_change` takes a list of these. Nothing changes until the owner says yes.

| Operation | What it does |
| --- | --- |
| `set`, `insert_item`, `remove_item` | Change one value, or add or remove one list item. Each takes exactly one target: a `page` (such as `/hours`), an `item` (such as `posts/new-inspection-service`), `settings` (`business`, `brand` or `notice`), or a `form` (such as `quote-request`, with pointers under `/name`, `/fields`, `/button`, `/thanks` and `/download`). |
| `add_item` | Adds a post, video, episode, testimonial or team member. Its status is `draft` or `live`. |
| `set_item_status` | Sets an item to `draft`, `live` or `archived`. Nothing is deleted. |
| `add_form` | Adds a new live form with its fields, button, thank-you and optional file. The contact form cannot be added or changed. |
| `set_form_status` | Sets a form to `live` or `archived`. Archiving also removes the form's block from any page in the same change. Nothing is deleted. |
| `set_brand_color` | Sets the brand color or the accent color, and works out the companion colors from it. It is refused if text would become hard to read. |
| `set_font` | Sets a display, body or accent font from the curated list. |

A section's `hidden` (`/blocks/<n>/hidden`) and a list entry's `hidden` (`/blocks/<n>/content/<list>/<i>/hidden`) are set with `set`: `true` hides it (kept in the file, not on the page), null shows it again. On the `brand` settings, only `/logo` can be set with `set` (colors and fonts have their own operations). An item's `status` cannot be set with `set`; use `set_item_status`. A proposal touches at most 5 pages and 10 items. The page operations (`insert_block`, `move_block`, `remove_block`, `add_page`, `archive_page` and `restore_page`) are as before.

## The owner page

The owner signs in at `https://[[Site domain]]/owner`. The page is plain HTML. It loads one small script, which shows upload progress. The upload form works without that script too: a single file always works, and several files post in one request. The signed-in email is shown in the header. When Edit mode is on, the page leads with one clear **Edit this site** button, the first thing under the heading. Next comes **Add this to your home screen**, a closed tip that opens to two lines: on an iPhone, tap Share, then Add to Home Screen; on Android, open the browser menu, then Add to Home screen or Install. A phone then opens the owner page, and the button, in one tap. Below that, the page has five sections, in this order:

- **Waiting for your yes.** Each proposal with its change list, a "Review and publish" button and its preview link. Publish and Discard are on the confirmation page. The confirmation page shows the thumbnails of the proposal's new photos beside the change list.
- **Your uploads.** A form to choose photos or PDFs, with the limits in one line. Below it, a grid of uploads, newest first, each with a thumbnail (PDFs show a document tile), its name, kind and size, the "On your site" tag when it is used, and "Removed in N days". Each upload has Rename and Remove. See Uploads above.
- **Recent changes.** Each change with its status (a labelled tag such as "Live" or "Stuck") and times. A change that is still checking or stuck has a "Withdraw change" button. A change that is going live or live has an "Undo change" button. A stopped change has none.
- **Connect your AI app.** The connector address is `https://[[Site domain]]/mcp`, with the steps for Claude and a general line for other apps.
- **What you can change.** A line that tells the owner to ask their AI app "What can I change on my site?"

Review and publish, Withdraw and Undo all go to a confirmation page that shows the change list before anything happens.

## Your notes

Once a month Huston Logic can write the owner a short note about the site: what changed, how fast and accessible it is, how many people got in touch and, on the Plus plan, where visits and searches came from. It is under 250 words, written in the first person, with no AI call. It never holds a name or a word from a form, only counts.

- **Making one** (Huston Logic, on its own computer): `npm run owner-note -- --month 2026-11 [--repo owner/name] [--kv] [--suggestions file] [--save]`. It writes `out-notes/<month>/`: `note.html` (the owner's page), `note-email.html` (tables and inline styles only), `review.html` (Grant's copy: each number with its source, then a "not connected" list for every part it could not reach) and `data.json`. `--kv` reads the monthly counts and the asks used with Wrangler and Huston Logic's own Cloudflare login; without it those parts are "not connected". `--suggestions` is a plain-text file of lines for the Plus note's "My suggestions". The command never runs in CI.
- **Saving one:** `--save` writes `src/content/owner-notes/<month>.json` (the owner's sections only: counts, words, scores and their source labels). The build renders it to `out/_owner/notes/` while `editor.enabled` is true; the signed-in owner reads the list at `/owner/notes` and a month at `/owner/notes/<month>`, newest first. A site with no saved note, or with the editor off, builds no notes folder.
- **Where the numbers come from:** GitHub (merged pull requests, Dependabot as security updates, the editor's changes as the owner's own, the rest as Huston Logic's work, each in plain words from an `Owner note:` line in the pull request or its cleaned title), the Lighthouse reports of the latest green `main` run (GitHub keeps them 14 days), the monthly counts the contact Worker keeps (`count:<kind>:<month>` in the editor's KV: a number and nothing else), the ask box's counts, and, on Plus, Google Analytics and Search Console (docs/TRACKING.md, "Reports for the monthly note").
- **Worth a look:** at most one line, from the same rules as "The site asks", using only the site's page files and business details, with the month's last day as today. In practice it is a date written on a live page that has passed. A coming holiday, drafts, the announcement and events are left out: the command reads files only and cannot know what the live site still shows. With nothing to say there is no heading. The line quotes the owner's own words, so it counts toward the 250 words (a note with no room for it goes without it) but is not held to the list of words the note must not use. `editor.editMode.nudges.enabled: false` leaves it out.
- **Plain rules for "One thing worth doing next month":** accessibility under 100, then no change of the owner's own, then a contact count of 0 with visits, then a neutral line. First that applies wins.
- **Sending** is only a proposal: docs/proposals/monthly-note-send.md.

## Speed

These are measured on real runs of GitHub Actions, on 2026-11-24 and 2026-11-25:

| Job | Run 45715310996 (pages-as-blocks PR) | Run 45554919104 (docs PR) |
| --- | --- | --- |
| check | 30 s | 38 s |
| change-scope | 35 s | 20 s |
| change-report | 1 min 47 s | 38 s |
| a11y | 2 min 2 s | 1 min 54 s |
| lighthouse | 4 min 9 s | 4 min 1 s |
| CodeQL workflow | about 1 min 10 s | about 50 s |
| Dependency review | about 10 s | about 7 s |
| Whole CI workflow | 4 min 12 s | 4 min 3 s |

Lighthouse sets the pace. It checks 6 pages, three runs each.

**Expected yes-to-live for a content change today:** about 4 to 5 minutes of checks, a few seconds for auto-merge, then the Cloudflare deploy. The deploy is not measured yet, because no editor change has gone live. The Worker records each real yes-to-live time. A proposal to make content changes faster is in [docs/proposals/content-fast-lane.md](proposals/content-fast-lane.md).

## Known limits

- **The AI app passes on the yes.** The Worker cannot prove that the owner said yes. A careless or misled AI could publish. The change is still content only, it passes every check, it shows on the owner page, it can be undone, and it counts against the daily cap. The AI is told never to publish without a yes to the exact list. A later setting could require the owner to press Publish on the owner page instead.
- **Removing an owner takes a deploy.** The owner list ships with the Worker, so a removal takes effect at the next deploy, which is minutes. To cut access at once, also remove the person from the Access policy.
- **Preview links are not confirmed yet.** The link is computed from the branch name. The tool reports a preview ready only when the link shows the change. If it cannot confirm the link, it says the preview is still building, or that the link could not be confirmed, and gives the link anyway. Grant checks the first one.
- **The change-scope check is not a required check yet.** It runs on every editor change and is strict on them, but it does not block a merge. Grant decides whether it becomes required (see [docs/proposals/content-fast-lane.md](proposals/content-fast-lane.md)).
- **The editor works on the live domain only.** The first real try happens on the live domain, not on a preview.
- **The status needs the deploy to name its commit.** `scripts/finish-build.mjs` takes the commit from Cloudflare's build variables. If they are not set, `/site-version.json` shows no commit, and the status never says `live`. It says "merged, going live; I can't confirm yet" instead.
- **No real connection has been tested yet.** Step g below is the first test.
- **Owners and settings are not chat tasks.** The owner list and the other `editor` settings are changed in `site.config.ts` by Huston Logic. A new block is a build by Huston Logic (see [EDITING-LANES.md](EDITING-LANES.md), Lane 3).
- **Orientation depends on Cloudflare Images.** Photos are turned upright by Cloudflare Images before the camera data is dropped. This is checked on the first real site. If a phone photo comes out sideways, the fix is a rotation in the Worker, which Huston Logic makes.
- **Some PDF names are not seen.** The PDF scan does not read compressed object streams, so a name inside a compressed part of a PDF is not checked. The download headers are the protection for that case.
- **One photo size.** Each photo is one file at most 1600 pixels wide or tall. It can look a little soft on large retina screens. A second, larger size is a later build.
- **An undo keeps the files.** Undoing a change puts the page back, but the photos and PDFs it added stay in the repository.
- **The monthly photo allowance is shared.** It belongs to the Cloudflare account, so every site on that account uses the same allowance.
- **Two places keep their own colors.** The automatic reply email (`contact.emailColors`) and the owner page (`editor.pageColors`) are set in `site.config.ts`. A brand change by chat does not change them. Huston Logic updates them.
- **The social share image keeps its font.** The generated share image (OG image) always uses its bundled Outfit font, whatever display font the site uses. Its lettering can differ from the page headings.
- **A rename does not reach everything.** Changing the business name in chat changes the header, the footer, the logo's text and the RSS feed's title. It does not change the page titles, and it does not change the signature of the automatic reply email. The owner changes page titles page by page.
- **On a site without the rebuild timer, an expired notice stays up until the next publish** (a day off, an event and an offer with a last day too). The site checks a last day when it builds. With `timed.rebuild` on and its deploy hook set, the site rebuilds itself after the day ("Hours, closures and announcements"). So an expired notice comes down only on the first build after a publish of anything.
- **An ended offer stays up until the next publish.** The site checks an offer's last day when it builds. So on a site with no timer that rebuilds it, an ended offer comes down only on the first build after a publish of anything.
- **Drafts depend on Workers Builds naming its branch.** Production builds only through Workers Builds, so a build outside it counts as "not production" and includes drafts. `/site-version.json` shows `drafts: true` for such a build, and the build log says "Drafts included (not a production build)". Never deploy by hand.
- **Brand changes need preview links.** A preview of a brand change needs the site's preview address set up (`workersSubdomain` in the editor block of `site.config.ts`). Without it the editor refuses a brand proposal up front, before anything is drafted, and says that Huston Logic can make the change.
- **A list shows only live items.** A video list, episode list, testimonials or team block is left off the page until one item in it is live. The change list says so. The blog index shows its own empty text instead.
- **Spotify may need a second press.** Browsers limit autoplay inside a frame from another site, so a Spotify episode may need a second press to start.
- **Not in this version.** Tags or categories, post search, scheduled publishing, comments, authors other than the site, a notice with a close button, a 24-hour clock, owner-set background or text colors, and SVG logos by chat. For forms: payments, calendar bookings, visitor file uploads, multi-step forms, conditional fields, hidden fields, and changes to the contact form or to where answers go.
- **Testimonials are not checked for truth.** The check can confirm the fields are there. It cannot confirm that the client said the quote. The AI app is told never to write one without the quote and the name from the owner.
- **New forms need the Sheet script updated first.** Until the Apps Script in each site's Sheet is updated and the `Forms` and `Forms preview` tabs exist, a new form's answers do not reach the Sheet. The owner's email says so ("Sheet: NOT saved"), and it has every answer. Huston Logic makes this update (see the setup notes in the README's "Contact form" section).
- **A visitor without JavaScript cannot send a form.** The form still shows every field and the button. Below the button it gives the owner's email address to write to. Sending needs JavaScript, because the human check (Turnstile) runs in the browser.

## Set up the editor on one site

These steps are for whoever holds the site's Cloudflare and GitHub accounts. Each step says what it does and why. Put the values in the places named here, and never in chat, a pull request or a log.

### a. Create the GitHub App

**What it does:** creates the small GitHub identity that opens the owner's pull requests, with only the permissions the editor needs. **Why:** if its key ever leaked, only this one repository is at risk.

1. In GitHub, open the `huston-logic` organization. Go to Settings, Developer settings, GitHub Apps, then New GitHub App.
2. Set the name to `[[Site name]] editor`. Set the homepage URL to `https://[[Site domain]]`. Under Webhook, untick "Active". The editor does not need GitHub to call it.
3. Under Repository permissions, set exactly these. Leave every other permission at "No access".
   - Contents: Read and write
   - Pull requests: Read and write
   - Issues: Read and write
   - Checks: Read-only
   - Metadata: Read-only
   Do not set Workflows, Administration, Actions or Secrets.
4. Under "Where can this GitHub App be installed?", choose "Only on this account".
5. Create the App. Note the **App ID**, shown on the App's page. It goes in `site.config.ts` in step e.
6. Under Private keys, choose Generate a private key. A `.pem` file downloads. Keep it for step b only.
7. Install the App from its Install App page. Choose the account, then "Only select repositories", and pick this site's repository and no other.
8. Note the **installation id**. It is the number at the end of the URL of the installation's settings page. It goes in `site.config.ts` in step e.
9. Note the **bot login**. It is the App's slug (the name in its public address, `github.com/apps/<slug>`) followed by `[bot]`, exactly, for example `my-site-editor[bot]`. It goes in `site.config.ts` in step e. The editor refuses to publish when the pull request's author does not match it, and tells the owner the settings don't match.

### b. Store the private key as a Worker secret

**What it does:** puts the key where only the Worker can read it. **Why:** the key must never sit in the repo.

From the repo folder, run:

```bash
npx wrangler secret put GITHUB_APP_PRIVATE_KEY < path/to/key.pem
```

Then delete the `.pem` file. Set this for **production only**. Never set it for previews, because the editor is off on previews. The secret is listed in [docs/SECRETS.md](SECRETS.md).

### c. Create two KV namespaces

**What it does:** creates two storage areas for the editor. KV is Cloudflare's key-value store. **Why:** `OAUTH_KV` holds the AI app's sign-in tokens, stored as hashes. `EDITOR_KV` holds drafts of proposals and the first time each change was seen live.

```bash
npx wrangler kv namespace create OAUTH_KV
npx wrangler kv namespace create EDITOR_KV
```

Each command prints an id of 32 characters. Copy both. They go in `site.config.ts` in step e. The ids are not secrets.

### d. Set up the sign-in gate (Cloudflare Access)

**What it does:** Access is Cloudflare's sign-in gate. It emails a one-time code to the owner before `/owner` opens. **Why:** only the listed owners can reach the owner page, and the Worker checks the same sign-in on every request.

1. In the Cloudflare dashboard, open Zero Trust, then Access, then Applications. Choose Add an application, then Self-hosted.
2. Set the application name to `[[Site name]] owner`. Set the domain to `[[Site domain]]` and the path to `owner`. This covers `/owner` and everything under it.
3. Under login methods, choose One-time PIN.
4. Add one policy. Its action is Allow, and its Include rule lists the owner emails and nobody else. These must match `editor.ownerEmails` in `site.config.ts`.
5. Save. Copy the **Application Audience (AUD) tag** shown for the application. It goes in `site.config.ts` in step e. It is not a secret.
6. Note the **team name**. It is the part of the team's address before `.cloudflareaccess.com`. It goes in `site.config.ts` in step e.
7. Optional, and Grant's decision: passkeys and a one-month session make sign-in one Face ID tap. See "Two decisions for Grant (build 9)", Decision 1, below.
8. Do not protect `/mcp`, `/oauth` or `/.well-known`. The AI app signs in through the site's own OAuth sign-in (a standard way to let an app act for a user without sharing a password). Those paths must stay open to the AI app.

### Before you turn the editor on

The editor publishes nothing, and says so, until the repository has these two things. Set them in step f and check them before turning `enabled` on in step e.

- The "Protect main" ruleset with its required checks (`check`, `a11y`, `lighthouse` and `dependency-review`). Without required checks the editor never merges a change.
- **Allow auto-merge** turned on in the repository settings. Without it the editor stops the pull request and says auto-merge is off.

### e. Fill in the editor block and turn it on

**What it does:** gives the Worker the values it needs. **Why:** every value is set in one place, `site.config.ts`, and checked by the build.

Open `editor` in `site.config.ts` and fill in:

- `enabled`: `true`, last, once everything else is set. With it on, Edit mode is on too (`editor.editMode.enabled` is `true` by default). Set `editor.editMode.enabled` to `false` only to keep the editor without Edit mode.
- `ownerEmails`: the owners' emails, the same list as the Access policy.
- `access.teamDomain` and `access.aud`: the team name and the AUD tag from step d.
- `github.owner`, `github.repo`, `github.appId`, `github.installationId` and `github.botLogin`: from step a. `owner` is `huston-logic`. `repo` is the site's repository name.
- `workersSubdomain`: the part before `.workers.dev` in the account's workers.dev address. The Worker uses it to build preview links.
- `kv.oauth` and `kv.editor`: the two ids from step c.
- `rateLimitId`: the next free id in the Editor column of [docs/HOSTING.md](HOSTING.md). For the next new site it is `"2003"`.
- `dailyChangeLimit`: only if it should not be 10.
- `agencyEmail`: Huston Logic's address, where a stopped change is reported. Left `null`, the report goes to the site's own address, which on a client's site is the client's inbox; `npm run check:config` warns while it is `null`.
- `signInLink`: `false` unless the owner wants it (see "The sign-in link" below).

While `enabled` is `false`, nothing is checked. Once it is `true`, `npm run check:config` names each value that is still missing. Then run:

```bash
npm run sync:config
```

It writes the editor's paths, bindings, secret name and 5-minute timer into `wrangler.jsonc`. Commit the result, open a pull request and merge it.

### f. Set the repository

**What it does:** sets three things in the site's GitHub repository. **Why:** each one is needed for the editor to work.

- Settings, General: turn on **Allow auto-merge**. Publishing turns on auto-merge, which needs this setting.
- Labels: create a label named `owner-request`. Requests the AI cannot fill are filed as issues with this label.
- Watch the repository: choose Watch, then All activity. Owner requests and stuck changes then reach Grant by notification.

### g. Test it

**What it does:** runs one real change from start to finish. **Why:** the tests use fake GitHub and fake storage, so the first real run is the real test.

1. Open `https://[[Site domain]]/owner` and sign in with your email code.
2. Connect the AI app. In Claude: Settings, Connectors, Add custom connector. Paste `https://[[Site domain]]/mcp`, then choose Connect, sign in with the email code, and choose Allow. For another AI app, use the same address and its own steps for a custom connector.
3. Ask for one small text change, such as a heading. Read the list the AI shows, then say yes.
4. Ask "is it live yet?" and wait for `live`. Open `https://[[Site domain]]/site-version.json`. It should name the merge commit. If it shows no commit, see Known limits.
5. Ask for a preview of one change, and open the preview link. It should show the change.
6. Ask "undo that" and say yes to the new list.
7. Check that `https://[[Site domain]]/blocks` is a 404 on the live site.

Write down the time between the yes and `live`. That is the first real yes-to-live measurement.

## Set up uploads on one site

These steps are the uploads part of the setup. Do them after steps a to g, because uploads need the editor on. Like steps a to g, each step says what it does and why, and no value goes in chat, a pull request or a log. Uploads add no secret.

### h. Create the private R2 bucket

**What it does:** creates the storage area for the owner's uploads. R2 is Cloudflare's file storage. **Why:** each site gets its own bucket, so one site's files never sit in another site's storage.

From the repo folder, run this, with `<workerName>` replaced by the Worker name in `site.config.ts` (`workerName`):

```bash
npx wrangler r2 bucket create <workerName>-uploads
```

Leave the bucket private. Do not turn on public access and do not add a custom domain.

### i. Add the expiry rule

**What it does:** tells R2 to delete a file 31 days after it was written. **Why:** unused uploads expire after 30 days in the Worker. This rule is the backstop if the Worker's own sweep misses a file.

Run this, with `<bucket>` set to the bucket name from step h (flags checked against Wrangler's own help on 2026-11-25; `expire-inbox` is the rule's name):

```bash
npx wrangler r2 bucket lifecycle add <bucket> expire-inbox --expire-days 31
```

### j. Check that Cloudflare Images is on the account

**What it does:** makes sure the Images service is available. Images is Cloudflare's image service. **Why:** the Worker uses it to turn phone photos into web-ready WebP. The Free plan is enough. The Images binding needs no key, so there is no secret to set.

In the Cloudflare dashboard, open Images for the account and check that it is available.

### k. Turn uploads on in site.config.ts

**What it does:** names the bucket and switches uploads on. **Why:** `npm run sync:config` writes the bucket and the Images binding into `wrangler.jsonc`. It writes them only when both `editor.enabled` and `editor.uploads.enabled` are `true`.

Open `editor.uploads` in `site.config.ts` and set:

- `bucket`: the bucket name from step h, `<workerName>-uploads`.
- `enabled`: `true`. `editor.enabled` must already be `true` (step e).

Then run:

```bash
npm run sync:config
```

Commit the result, open a pull request and merge it.

### l. Test it

**What it does:** runs real files through the upload path from a phone. **Why:** the tests use fake storage and a fake Images service, so the first real run is the real test.

1. Open `https://[[Site domain]]/owner` on a phone. Upload an iPhone photo that was taken in portrait (HEIC). Check that it shows upright as a thumbnail on the owner page.
2. Upload a PDF. Once it is used on a page, check that the page's download button or link downloads it.
3. Upload a video from a phone. Check that it is refused with the message that points to YouTube or Vimeo.
4. Ask your AI app for a gallery on a page, using the photos you uploaded. Read the list, say yes, and check that the photos show upright in the published gallery.

### What uploads cost

These figures come from the design spec (`docs/superpowers/specs/2026-11-25-uploads-and-photos-design.md`).

- **R2 storage** is shared by all sites on the Cloudflare account. Each month the account gets 10 GB-months of storage, 1 million writes and 10 million reads free. Deletes are free. Past that: $0.015 per GB-month of storage, $4.50 per million writes and $0.36 per million reads. No egress fees. Only converted files are kept (at most 450 KB each, plus a preview of about 30 KB and, for a photo, a card and a phone copy of at most 150 KB each), never originals, and each site's inbox is capped at 200 MB. A full site costs at most $0.003 a month past the free tier.
- **Images** on the Free plan include 5,000 unique transformations a month per account, shared by all sites. Each photo takes 4 (the web file, the preview, the card and the phone copy) when every first try fits, and at most 12 with retries for size: 1 to 4 for the web file, 1 for the preview, 1 to 3 for the card and 1 to 4 for the phone copy, which a photo that is small already does not get. So that is about 400 to 1,250 photos a month before the limit. Past the limit the Free plan refuses (error 9422) and charges nothing. A photo whose phone copy is the call refused is still saved. The paid plan is $0.50 per 1,000 beyond 5,000.
- **Workers**: uploads run on the existing Workers Paid plan ($5 a month in total). No change.
- **Result**: next to nothing per site, and $0 at the expected volume of tens of photos per site a month.

## Add the editor to an existing client site

Use this for a site built from the template that does not have the editor yet. Paste the message below into a Claude Code session in the client's repo. It is a process run, so it works in one branch and one pull request, like the other runs in [docs/PROCESS.md](PROCESS.md). Keep it separate from any other change.

```text
This is an autonomous process run named "Site editor". Work from the editor sections of docs/EDITING.md in the
huston-logic/site-template repo (fetch it from GitHub; do not guess the steps). Read CLAUDE.md, AGENTS.md and
docs/PROCESS.md in this repo first.

Port these from huston-logic/site-template, as they are: worker/index.ts, the whole worker/editor/ folder, the whole
worker/uploads/ folder, the editor block of site.config.ts (including editor.uploads), scripts/config-rules.mjs,
scripts/finish-build.mjs, scripts/content-lane.mjs (only with the content fast lane, docs/proposals/content-fast-lane.md),
the bot-author rule in scripts/check-change-scope.mjs (and its test), the photo blocks (src/blocks/library/photo-text and
src/blocks/library/gallery), src/components/hl/Photo.tsx, public/images/examples/, src/content/files.ts,
scripts/pdf-check.mjs, the PDF and scope check changes in scripts/change-scope-rules.mjs and scripts/check-change-scope.mjs
(and their tests), tests/a11y/owner-page.spec.ts, docs/VOICE-GUIDE.md and docs/EDITING.md.
Merge, do not replace, anything in AGENTS.md, README.md and package.json that the client's repo has changed.

Keep editor.enabled false. Keep editor.uploads.enabled false and do not create a bucket. Do not set any editor value that
needs an account: the App ID, the installation id, the Access team and AUD, the KV ids, the bucket name and the
workers.dev subdomain. Do not create a GitHub App, a KV namespace, an R2 bucket or an Access application, and do not set
any secret. Leave the [[placeholders]] in docs/VOICE-GUIDE.md as they are, and list them in the pull request.

The one new runtime dependency is @cloudflare/workers-oauth-provider, pinned exactly to 1.2.4. It is allowed in this
run. Check it is at least 7 days old (npm view @cloudflare/workers-oauth-provider time), that dependency-review passes,
and flag it in the summary.

Run npm run check:fast on each commit and npm run check before the pull request. If either fails, stop and show the
exact error.

Open one pull request on a branch named feat/site-editor. Its description starts with a "Needs your eyes" line that lists
every change to AGENTS.md, README.md, package.json and site.config.ts.

Under Needs Grant in docs/STATUS.md, list the setup steps a to g in docs/EDITING.md, in order.

Stop, queue the item and continue with the other work on any of these, as CLAUDE.md says: secrets or credentials, DNS,
accounts or money, sending real email, deleting user data, lowering a threshold or a required check, or any owner-only
path (.claude/hooks, .claude/agents, .claude/skills, .claude/settings*.json, .github/workflows). For an owner-only
change, write the proposed file to the scratchpad and list it for Grant to copy in by hand.

END OF BRIEF
```

## Add uploads to a site that already has the editor

Use this for a site that already runs the editor (`editor.enabled` is `true`) and does not have uploads yet. It is a process run, like the editor port above, and keeps uploads off until Grant's setup steps h to l are done.

```text
This is an autonomous process run named "Uploads and photos". Work from the uploads sections of docs/EDITING.md in the
huston-logic/site-template repo (fetch it from GitHub; do not guess the steps). Read CLAUDE.md, AGENTS.md and
docs/PROCESS.md in this repo first.

This site already has the site editor. Port these from huston-logic/site-template, as they are: the whole worker/uploads/
folder, worker/index.ts and the whole worker/editor/ folder, the editor block of site.config.ts (including editor.uploads),
scripts/config-rules.mjs, the photo blocks (src/blocks/library/photo-text and src/blocks/library/gallery),
src/components/hl/Photo.tsx, public/images/examples/, src/content/files.ts, scripts/pdf-check.mjs, the scope check changes
in scripts/change-scope-rules.mjs and scripts/check-change-scope.mjs (and their tests), the shared block rules in
src/blocks/validate.ts, src/blocks/schema.ts and src/blocks/definitions.ts, and docs/EDITING.md. Regenerate docs/BLOCKS.md and
docs/blocks.json with npm run blocks:catalog. Merge, do not replace, anything in AGENTS.md, README.md, package.json and
site.config.ts that the client's repo has changed.

Keep editor.uploads.enabled false. Do not create an R2 bucket, do not set the bucket name, and do not create or change any
Cloudflare Images setting. Do not set any secret. No new dependency is expected; if one seems needed, stop and list it.

Run npm run check:fast on each commit and npm run check before the pull request. If either fails, stop and show the
exact error.

Open one pull request on a branch named feat/uploads. Its description starts with a "Needs your eyes" line that lists
every change to AGENTS.md, README.md, package.json and site.config.ts.

Under Needs Grant in docs/STATUS.md, list the setup steps h to l in docs/EDITING.md, in order.

Stop, queue the item and continue with the other work on any of these, as CLAUDE.md says: secrets or credentials, DNS,
accounts or money, sending real email, deleting user data, lowering a threshold or a required check, or any owner-only
path (.claude/hooks, .claude/agents, .claude/skills, .claude/settings*.json, .github/workflows). For an owner-only
change, write the proposed file to the scratchpad and list it for Grant to copy in by hand.

END OF BRIEF
```

## Add collections and brand settings to an existing client site

Use this for a site that already runs the site editor and does not have collections yet. It adds blog posts, videos, podcast episodes, testimonials, team members, business details, brand settings and the site notice. It is a process run, so it works in one branch and one pull request, like the runs above. Keep it separate from any other change.

```text
This is an autonomous process run named "Collections and brand settings". Work from the collections and brand sections
of docs/EDITING.md in the huston-logic/site-template repo (fetch it from GitHub; do not guess the steps). Read CLAUDE.md,
AGENTS.md and docs/PROCESS.md in this repo first.

This site must already have the site editor (see "Add the editor to an existing client site" above). If it does not,
stop and say so.

Port these from huston-logic/site-template, as they are:
- the whole src/collections/, src/brand/ and src/settings/ folders, with their *.test.ts files
- src/lib/build-target.ts, content-files.ts, collections.ts, settings.ts, drafts.ts, site-content.ts, blog.ts, feed.ts,
  chrome-view.ts, and their tests; also src/lib/routes.ts, pages.ts, page-files.ts, metadata.ts, site-organization.ts and
  organization-jsonld.ts
- the new block folders under src/blocks/library/: latest-posts, post-index, video-list, episode-list, testimonials, team
  and business-details (each with its definition, component, example and tests); src/blocks/list-format.ts and
  src/blocks/audio-player.ts; the shared block rules in src/blocks/schema.ts, validate.ts and embeds.ts
- the blog pages: the whole src/app/(site)/blog/ folder, and src/app/og.png/route.tsx
- src/app/palette.css (generated: sync:config rewrites it, see below)
- src/content/business.json, brand.json, notice.json, the whole src/content/collections/ folder (one example item per
  kind), src/content/pages/blog.json, src/content/blog.ts and src/content/players.ts
- worker/editor/ (the whole folder), worker/config.ts and worker/index.ts (each with one new line for the email and owner
  page colors), and worker/contact.test.ts
- the scripts this run changed: sync-config.mjs, config-rules.mjs, check-placeholders.mjs, make-example-photos.mjs,
  finish-build.mjs, blocks-catalog.mjs, check-content.mjs, check-content.test.mjs, check-change-scope.mjs,
  change-scope-rules.mjs, change-report.mjs, brand-files.test.mjs, and their tests. If the template's main changes a
  script not on this list, port it too and list it in the pull request.
- tests/a11y/ (the routes the accessibility check reads) and lighthouserc.cjs (the audited routes only; no threshold changes)
- docs/EDITING.md, docs/EDITING-LANES.md, docs/CHANGE-SCOPE.md, docs/BLOCKS.md and docs/blocks.json (regenerate the last two
  with npm run blocks:catalog)

Merge, do not replace:
- AGENTS.md, README.md and package.json: keep the client's own changes and add the template's.
- site.config.ts: keep the client's values. Remove theme, brand.logo, owner.phone and contact.linkedInUrl. Move the
  client's colors and fonts from theme into src/content/brand.json (the 13 colors, the three fonts and the logo if it has
  one, which must be null or an upload). Move the client's public phone number, LinkedIn link, public email, address and
  hours into src/content/business.json (LinkedIn becomes a social entry). The notification address (contact.siteEmail)
  stays in site.config.ts. Add business.timeZone (the client's IANA zone, such as
  "America/Chicago"; if the zone is not known, keep "UTC" and list it in the pull request), contact.emailColors and
  editor.pageColors. Give both the same values as brand.json, because nothing keeps them in step.
- A client font that is not on the curated list in src/brand/fonts.ts cannot go in brand.json. Stop on that item, and
  list it in the pull request. Huston Logic adds fonts.
- src/app/hl.css: take out the palette lines (the colors now come only from src/app/palette.css). Keep the client's own
  tokens and motion.
- src/blocks/definitions.ts, src/blocks/components.tsx, src/components/layout/ (Header, Footer, HeaderNav, Logo, Notice,
  SiteChrome) and src/app/layout.tsx: keep the client's design, and add only the new blocks, the logo, business details and
  the notice wiring.

Then run npm run sync:config. It writes src/app/palette.css, src/lib/fonts.ts and public/_headers from brand.json and
site.config.ts. Then run npm run check:config. Commit the generated files with the rest.

Keep editor.enabled as it is. Do not set any value that needs an account. Do not change the editor's Access or GitHub
settings.

Do not invent a post, a testimonial, a quote, a team member, a statistic or a result. Keep the example items and
src/content/pages/blog.json in place with their [[placeholders]], and list every placeholder in the pull request. Do not
delete an example item; Grant decides which to remove.

No new dependency is expected; if one seems needed, stop and list it.

Run npm run check:fast on each commit and npm run check before the pull request. If either fails, stop and show the
exact error.

Open one pull request on a branch named feat/collections-and-brand. Its description starts with a "Needs your eyes" line
that lists every change to AGENTS.md, README.md, package.json and site.config.ts.

Under Needs Grant in docs/STATUS.md, list the placeholders left in place, the time zone if it was not given, and the
fonts or settings Huston Logic must still add.

Stop, queue the item and continue with the other work on any of these, as CLAUDE.md says: secrets or credentials, DNS,
accounts or money, sending real email, deleting user data, lowering a threshold or a required check, or any owner-only
path (.claude/hooks, .claude/agents, .claude/skills, .claude/settings*.json, .github/workflows). For an owner-only
change, write the proposed file to the scratchpad and list it for Grant to copy in by hand.

END OF BRIEF
```

## Add forms and downloads to an existing client site

Use this for a site that already runs the site editor and does not have forms yet. It is a process run, so it works in one branch and one pull request, like the runs above. Keep it separate from any other change. It adds no form on its own: the owner adds forms by chat afterwards.

```text
This is an autonomous process run named "Forms and downloads". Work from the forms sections of docs/EDITING.md in the
huston-logic/site-template repo (fetch it from GitHub; do not guess the steps). Read CLAUDE.md, AGENTS.md and
docs/PROCESS.md in this repo first.

This site must already have the site editor (see "Add the editor to an existing client site" above). If it does not,
stop and say so.

Port these from huston-logic/site-template, as they are:
- the whole src/forms/ folder with its *.test.ts files, src/content/forms.ts, and the whole src/content/forms/ folder
  (it holds the contact form's file, contact.json; do not change that file)
- the form block (src/blocks/library/form/, with its definition, component, example and tests) and the shared form
  components it uses
- worker/forms.ts and worker/forms.test.ts, worker/contact.ts, worker/messages.ts, worker/config.ts, worker/index.ts,
  worker/tsconfig.json and the whole worker/editor/ folder, with their tests
- the scripts this run changed: sync-config.mjs, config-rules.mjs, check-content.mjs, blocks-catalog.mjs,
  change-scope-rules.mjs, check-change-scope.mjs, change-report.mjs, and their tests
- docs/apps-script/contact-sheet.gs
- docs/EDITING.md, docs/EDITING-LANES.md, docs/CHANGE-SCOPE.md, docs/SECRETS.md and docs/HOSTING.md; regenerate
  docs/BLOCKS.md and docs/blocks.json with npm run blocks:catalog

Merge, do not replace:
- AGENTS.md, README.md and package.json: keep the client's own changes and add the template's.
- site.config.ts: keep the client's values. Add the forms caps (forms.maxForms, maxFields, maxAnswerChars and
  maxBodyBytes, with the template's values) and the two tab names in contact.sheetTabs (forms "Forms", formsPreview
  "Forms preview"). Do not change the client's contact.rateLimitIds, contact.destination, contact.sheetWriter or any
  recipient.
- If the client's contact form has changed, keep its markup and its tests as they are. If porting the form view would
  change how the contact form looks or behaves, stop and list it in the pull request.

Then run npm run sync:config. It writes src/forms/registry.generated.ts and wrangler.jsonc. Then run npm run check:config.
Commit the generated files with the rest.

Do not create a form, do not set any value that needs an account, and do not change any Cloudflare, Google or GitHub
setting. Do not set any secret. Forms add no rate-limit id: they use the contact pair in site.config.ts.

No new dependency is expected; if one seems needed, stop and list it.

Run npm run check:fast on each commit and npm run check before the pull request. If either fails, stop and show the
exact error.

Open one pull request on a branch named feat/forms-and-downloads. Its description starts with a "Needs your eyes" line
that lists every change to AGENTS.md, README.md, package.json and site.config.ts.

Under Needs Grant in docs/STATUS.md, list in order: update the Apps Script in the client's Sheet from
docs/apps-script/contact-sheet.gs, add the tabs "Forms" and "Forms preview" with the header row
Received (UTC) | Form | Name | Email | Answers | Mode, and deploy a new version of the same web app. Set the script
properties TAB_FORMS and TAB_FORMS_PREVIEW only if the tab names differ. A Pipeline site needs no Sheet step.

Stop, queue the item and continue with the other work on any of these, as CLAUDE.md says: secrets or credentials, DNS,
accounts or money, sending real email, deleting user data, lowering a threshold or a required check, or any owner-only
path (.claude/hooks, .claude/agents, .claude/skills, .claude/settings*.json, .github/workflows). For an owner-only
change, write the proposed file to the scratchpad and list it for Grant to copy in by hand.

END OF BRIEF
```

## Two decisions for Grant (build 9, 13 December 2026)

Nothing here is built or changed. Each is a choice in Grant's own accounts. Sources: Cloudflare's documentation, read on 13
December 2026 from its source files (`cloudflare/cloudflare-docs` on GitHub, branch `production`, under
`src/content/docs/cloudflare-one/`), because the docs website could not be reached from the session. Lines marked "(not
checked)" come from memory and should be checked on the pricing page before relying on them.

### Decision 1: making sign-in easier without weakening it

Today the owner signs in at `/owner` with a code emailed by Cloudflare Access (one-time PIN). Access gives a session that
lasts 24 hours by default, so on a phone the owner types a code almost every day.

**How long an owner can stay signed in.**

- Access has two timers. The global session (Zero Trust, Access controls, Access settings, "Set your global session
  duration") can be 15 minutes to one month; the default is 24 hours. Each application has its own session (Access controls,
  Applications, the app, Edit, Session Duration), from "no session" up to one month; the default is 24 hours.
- Cloudflare's docs say a longer global session is the safer way to allow long sessions: the global token cannot open an
  app on its own, and Access quietly renews an app's token while the global one is valid and the policy still passes.
- A session can be revoked at any time (per app or per person), for example after a lost phone.
- Recommendation: one month for both. The Worker still checks the Access token and the owner list on every `/owner`
  request, the editor never publishes without its checks, and only one change can be on its way at a time. If a month
  feels long, 7 days is a good middle.

**Passkeys (recommended).** Access now offers passkeys as a sign-in method of its own: no Google project, no password, one
Face ID or fingerprint tap on an iPhone. A passkey is a login stored on the phone that only works on the site it was made
for, so it cannot be phished.

- It is set up once for the whole account (Zero Trust, Integrations, Identity providers, Add an identity provider,
  Passkeys), then allowed on each site's owner app.
- The first time, the owner proves their email with the emailed code and then saves a passkey. After that, sign-in is one
  tap. Huston Logic can delete a lost phone's passkey (Team and Resources, Users, the person, Passkeys).
- Not yet proven: whether one passkey works on every client site. Passkeys belong to the account's team domain
  (`<team>.cloudflareaccess.com`), so it should; test with two sites before promising it.
- Cost: no extra charge; it uses the same seats as today.

**Google beside the emailed code (plan B).** Access can offer "Sign in with Google" beside the code on the same page.
It is set up once for every site, because Google sends people back to the team domain, not to the site.

- A personal Gmail works with the plain Google provider (no Google Workspace needed); the owner list must hold that Gmail
  address.
- Grant makes one Google Cloud project with an OAuth client (type Web application; JavaScript origin
  `https://<team>.cloudflareaccess.com`; redirect `https://<team>.cloudflareaccess.com/cdn-cgi/access/callback`) and pastes
  its client id and secret into Zero Trust, Integrations, Identity providers, Google. Google charges nothing for this
  (not checked). Publish the consent screen to production so sign-ins do not expire (not checked).
- "Skip the picker" (instant sign-in) needs exactly one sign-in method on the app, so it cannot be combined with the
  emailed code as a fallback. Keep the picker.

**What it costs.** Zero Trust's free plan covers up to 50 people across the whole account, Huston Logic's own logins
included; past that it is about $7 a person a month (not checked). One owner per site means about 50 sites fit on the free
plan. An account can hold 500 Access applications.

**Steps for the recommendation (passkeys, one-month sessions).**

1. Zero Trust, Integrations, Identity providers, Add an identity provider, Passkeys. Turn on "Automatically prompt on the
   login page". Save. (Once for the account.)
2. Keep One-time PIN in that list: it is the way to save a first passkey and the way back after a lost phone.
3. Zero Trust, Access controls, Access settings, Set your global session duration: 1 month. Save.
4. For each site: Access controls, Applications, the site's owner app, Edit.
5. Login methods: turn off "Accept all available identity providers"; tick Passkeys and One-time PIN. Leave instant sign-in off.
6. Session Duration: 1 month. Save. Keep the policy as it is (Allow, the owner's email only, the same as `editor.ownerEmails`).
7. On the owner's iPhone: open `https://<site>/owner`, choose "Sign in with a passkey", then "Don't have a passkey? Set one
   up", type the emailed code, name it "iPhone" and approve with Face ID. Next time: one Face ID tap.
8. Try the same passkey on a second site. If it does not work there, the owner saves one passkey per site.
9. Lost phone: Users, the person, delete the passkey; then revoke their sessions.

No code changes: the Worker keeps checking the same Access token and the same owner list.

### Decision 2: whose AI key

Every AI call reads its key in one place (`askKey` in `worker/editor/edit-mode/ask/key.ts`), so either answer can be
chosen per site later. Nothing is built for either yet, and there is no screen where an owner types, sees or stores a key.

| | Huston Logic's key | The owner's own key |
|---|---|---|
| What the owner does | Nothing. | Opens an Anthropic account, adds a card, makes a key and hands it over. |
| Who pays | Huston Logic, inside the monthly fee. | The owner, on their own card. |
| What it costs a site | About $4 a month at most with the default credits (100 a month, 30 a day; small ask 1 credit, medium ask 5), usually cents; about $35 a month in the pathological case where the AI service bills every plan call and still times out (see "The ask box", Credits); a plan the AI answers but we cannot use keeps its credits, so it costs at most $3.08. | The same dollars, on the owner's bill. |
| How credits behave | As built: they are the cost control, and the workspace spending limit is the backstop. | Still counted, but they now guard the owner's money; owners may want more or none. |
| How the key is stored | A Worker secret Huston Logic sets with `npx wrangler secret put ANTHROPIC_API_KEY` (already documented). | The same secret, but Huston Logic must first receive the owner's key, which tends to travel by email or chat, or a new encrypted store would be needed. |
| What can go wrong | A leaked key. One Anthropic workspace per site, each with its own monthly spending limit, keeps one leak or one runaway site from touching the others. | The owner's card is declined and the AI quietly stops; keys get lost or revoked; the owner gets a bill they do not understand; Huston Logic holds a secret that is not its own. |
| What it means for pricing | Credits are part of the plan ("asks included"); a heavy site gets more credits for more money. | Cheaper plan on paper, but more support calls and a harder setup. |

Recommendation: Huston Logic's key, one Anthropic workspace per site with a monthly spending limit of about $10 (about three
times the normal worst case), one key per site set as a Worker secret by Huston Logic, credits bundled into the monthly fee.
Treat an owner's own key as a custom job, entered by Huston Logic on a call, never by email or chat.

## One connector per client (not built)

A client with a site and the Pipeline app has two connectors. Claude's free plan allows one custom connector. The options, with their costs, are in [docs/proposals/one-connector.md](proposals/one-connector.md). Nothing is built.
