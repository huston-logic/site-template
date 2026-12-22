# Edit mode build 12: code map for builders

This is a map of the code that build 12 changes, condensed from nine code reading passes on 2026-12-22. It is a reference for builders, to be read beside `2026-12-22-edit-mode-build-12-design.md`. Line numbers are for main at commit `b20826d`. They drift after PR 2, so search by function name. Where this file and the code differ, the code wins. Most runtime behaviour here was read from code, not run.

Short names used below:

| Name | File |
| --- | --- |
| ES | `worker/editor/edit-mode/script.ts` (owner editor, about 7,650 lines) |
| TS | `worker/editor/edit-mode/try-it/script.ts` (demo layer, about 2,850 lines) |
| ASK | `worker/editor/edit-mode/ask-script.ts` |
| D | `worker/editor/edit-mode/drafts.ts` |
| R | `worker/editor/edit-mode/routes.ts` |
| L | `worker/editor/edit-mode/lists.ts` |
| EM/ | `worker/editor/edit-mode/` |
| WE/ | `worker/editor/` |
| SUP | `tests/a11y/edit-sheet-support.ts` |

## 1 The editor script

### Shape and splicing

- ES is `RAW_SCRIPT`, a `String.raw` template (ES:11). No backticks and no dollar-brace may appear inside it. Plain ES2020. DOM is built with `el` (ES:76) and `textContent`, never HTML.
- `EDIT_SCRIPT` (ES:7650) is `RAW_SCRIPT` with `FREE_SCRIPT` (`EM/free-commands.ts`) put in at `/*HL_FREE*/` (ES:2591).
- `/*HL_ASK*/` (ES:7571, `ASK_MARKER` in `EM/ask/contract.ts:110`) is replaced by `ASK_SCRIPT` or nothing by the `editor.js` route (R:236). The demo replaces it with `ASK_SCRIPT` (AI on) plus `TRY_IT_SCRIPT` (`EM/try-it/editor-js.ts:45`).
- A layer runs inside the base function, before `start`, and reassigns function declarations: `buildUi, ingest, update, noEdit, announce, exitEdit, askDiscard, askRowsOk, suggestOk, askAbout`. Keep these as plain `function` declarations.
- Hooks: `ASKHOOK` (ES:72, filled at ASK:37: `on, credits, view(aim), suggest(slot,style), live, go`), `EXTRA` (ES:74: `nodes(), leave(), fileOnly, ownerHome, filesLine`), `SAMPLES` (ES:2606), `tourChoicesFor` (ES:751).
- The new layer files (`EM/layers/`, `EM/try-it/layers/`, design section 12) do not exist yet. Splice them the same way, with a function as the `replace` value.
- The script exposes no `window.HL...` API of its own. Its boot data is the variable `HL_EDIT_BOOT`; its guard is `window.__hlEditLoaded` (ES:13).

### Boot

1. The server sends `var HL_EDIT_BOOT = {...};` then the script. `bootLine` R:52: `colors, uploadsOn, photoBytes, altMax, fixedMenu?, catalog?, ask?{maxAskChars, big?}`. The GET of `/owner/edit` sets cookie `hl_edit=1` (R:37).
2. `afterHydration(start, 0)` (ES:7594, called ES:7645) waits for `load`, then for React fibers on `[data-hl-b],[data-hl-f]` (up to 100 tries of 100 ms).
3. `start` (ES:7602): `buildUi()`, `docKeys()` (ES:820, up to 20 `data-hl-doc` keys), GET `/owner/edit/state?path=&docs=`, `ingest`. No page and no docs gives `noEdit()` (ES:7574, "This page can't be edited here."). No page file (a post) hides the ask slot. Loads section pieces if `res.layout`, then `begin`.
4. `begin` (ES:7623): new page, `applyLayout`, `applyLists`, `collect`, `paintAll`, `update`, a note from sessionStorage `hl-edit-note` or `publishedDone`, polling if a publish is in flight, `showFirstHint()`, `hl-edit-show` target, `tourResume` after 250 ms.
- Client storage: cookie `hl_edit`; sessionStorage `hl-edit-note`, `hl-edit-show` (`{path,target}`), `hl-edit-tour`; localStorage `hl-edit-hint`.
- Globals near the top: `BOOT` ES:15, `noAskHere` ES:49, `dead` ES:50, `st` ES:51, `edits` ES:53, `pubs` ES:54, `session` (typing) ES:58, `ui` ES:70, `sh` (sheet state) ES:1809.

### State in the script and slots

- `ingest(res)` (ES:836) carries over keys a status answer omits and rebuilds `edits, pubs, brandEdits, brandPubs`. `shown(slot)` (ES:327) is draft, else publishing, else live (`before` under Show before).
- A slot is one editable element: `{node, field, full, target, ptr, orig, painted, arrow, hrefOrig, lookOrig, lookSet, lookClass}`, made by `addSlot` (ES:753). `full` is the client key into `edits` (page: `/blocks/<n>/content<pointer>`; document: `<docKey><pointer>`). `ptr` is what is POSTed.
- `collect()` (ES:770) matches `[data-hl-f]` marks to state fields. A mark inside `[data-hl-doc]` is a document field. Else it needs a `[data-hl-b]` wrap with matching `data-block` inside `[data-hl-page]`. No server field means no slot.
- Text slots go to `makeEditable` (ES:1315), images to `makePhotoSlot` (ES:6156). `room(slot)` (ES:102) is `max`, or `max - 2` when the page draws an arrow.
- Attributes the editor sets on site nodes: `data-hl-editable, -photo, -changed, -empty, -editing, -target, -hover, -found, -pop, -shown, -sect, -item, -off, -docout, -remapped`, plus `tabindex, role, aria-label, aria-describedby`.

### Where the editor draws

- Editor chrome is one shadow root on `div#hl-edit-host` appended to body (ES:1133 to 1136). Its CSS is `css()` (ES:860). Page nodes are styled only through `data-hl-*` selectors in one `<style id="hl-edit-style">` in head.
- Tokens: `C` ES:17, `TILE` ES:19. Font `system-ui`. Buttons at least 44 px. Reduced motion stops all animation.
- In-page widgets (strips, hide bars, section marks) each have a small shadow root: `barHost` ES:6474, `itemHost` ES:6740, `addStyles` ES:6464. Their hosts carry `data-hl-strip`, which `onTap` (ES:2384), `onHover` (ES:2366) and the hint keys ignore. Reuse this for on-page Add buttons and item handles.
- A host is light DOM: site layout selectors still hit it (grid cell, `space-y`, `:last-child`). Insert only after hydration. Re-create after every `applyLists`; hide under Show before and `lay.frozen`.

### The bar

`buildUi()` (ES:1089), a `.bar` region "Edit mode". Elements in order: heading "Editing", count text or "N unpublished change(s)" button (`openChanges` ES:6001), status (`statusText` ES:1223), ask slot ("Drop last ask", ASK:49), "Show before", "Undo", "Redo", "Undo last change" (only with no draft and `st.undoable`), "Discard", "Review and publish" (disabled at count 0 or while typing), "Exit". `update()` ES:1229 sets visibility. `fitBody()` ES:1199 pads the body. `say(text,good)` ES:1209 is the status line. `signedOut()` ES:1214. `announce` ES:1530.

Constants: `EVERY_LINE` ES:39, `FILES_ON` ES:41 (always true), `FOCUS` ES:42, `STATUS` ES:43, `CHANGED` ES:48, `NETWORK` ES:68, `LIMIT` ES:69, `LOOK_NAMES` ES:390, `FROZEN` ES:2405.

### First visit hint

`showFirstHint()` ES:1265: a pill "Tap anything to change it." (`.hintpill`, `role=status`, `pointer-events:none`) above the bar. It points at nothing. `localStorage["hl-edit-hint"]="1"` is set the moment it is shown. It goes on the first pointerdown, or Enter or Space on a field. The demo uses the same one and Reset does not clear it.

### Tap path

- `document` click in capture runs `onTap` (ES:2381). `pointerover` runs `onHover` (ES:2363, mouse only). Enter or Space on a focused field runs `openFor` (ES:2353).
- `onTap`: ignores editor nodes. `dead || !st` navigates. While typing, a tap elsewhere does nothing (no blur save). Else `ctx = ctxFor(node)` and `openSheet(ctx)`. A mouse click also opens the sheet; there is no click to type today.
- `ctxFor0` (ES:2245) picks, in order: taken-out collection item (`outdoc`), slot (`text` or `photo`), `<summary>` (null), same-site link (`link`), section (`fixed` photo or words, or `section`), else `page`. `ctxFor` (ES:2341) adds catalog `piece`.
- `ctx = {node, mark, kind, slot, heading, note, sectionKey, sectionName, href, outDoc, alts, piece?}`.
- Names: `typeName` ES:2158, `fieldName(slot)` ES:2170 (returns `{name, kind}`), `sectionName` ES:2192, `altName` ES:2234, `headWord` ES:2466 (sheet h2), `aimFor` ES:2457, `whatOf` ES:2473, `quoted` ES:3140, `lineAim` ES:2742 (chip).

### The typing card and in place editing

- `changeWords(slot)` (ES:5703): `useCard()` (ES:1574: coarse pointer, or the last pointer was touch or pen) picks `openCard` (ES:1578) or `startEdit` (ES:1384). It must run inside the tap so the keyboard can open.
- Card: `dialog.card` fixed to the top, `p.fld` label is `slot.field.label` (ES:1584), contenteditable `div.ed`, counter, error, "Format" (bold only; group holds "Bold"), "Done", "Cancel". Caret at end, nothing selected. `cardPaint` ES:1707 previews live, `cardPlace` ES:1724 follows `visualViewport.offsetTop`, `cardDone` ES:1785, `cardCancel` ES:1762.
- In place: contenteditable on the element, toolbar `openToolbar` ES:1481 (counter, "Bold", "Done", "Cancel"; docked above the bar at 640 px or less), `finishEdit` ES:1449.
- Save: `commitText` (ES:5689) calls `askSame` (ES:5655, "Change it everywhere?", at most `SAME_MAX` 40), then `commitTextOne` (ES:1427, POST `draft`) or `saveEverywhere` (ES:5680). `checkWords` ES:1442.

### Limits in the card

- Counter appears at 80 percent of room: `updateCounter` ES:1541, `cardCount` ES:1697 ("N of MAX").
- No `maxlength` (contenteditable). Blocking: `beforeinput` handlers in place (about ES:1337) and in the card (about ES:1652); `input` handlers revert and move the caret to the end; `insertPlain` ES:277 cuts pastes; drop is blocked. The card skips composition input; the in place handler does not.
- Likely cause of "cannot type over a selection at the limit": `offsets()` (ES:181) returns null when `selRange()` (ES:157) rejects the range, and the handlers then assume an empty selection. Seen on browsers without `Selection.getComposedRanges` (shadow root) and on triple click or Select all. Not reproduced.
- `e.data` is null for spellcheck replacements, so only the `input` revert catches those.

### Where a definition label reaches the owner

Block definition label, then `editableFields`, then state `fields[].label`, then `slot.field.label`. Replace these with the owner word:

- ES: in place `aria-label` (about ES:1397); card label (ES:1584, also the textbox name); image screen subtitle (ES:3065); `quoted()` fallback (ES:3142); "Pick from your files" and "Describe the photo" subs; photo `aria-label` "Change photo: <label>" (about ES:6162); subs of "Swap photo", "Choose what shows", "Change its description"; labels put into client `edits` (look, link, `savePhoto`), which `everyPageLine()` (ES:5837) prints.
- Worker: change rows (`editText` D:1413), undo and redo names (`editLabel` D:2122, `layoutLabel` D:2139), refusals (`checkShape` D:802, `checkedText` D:872, `locate*`), "Change it everywhere?" list (`placesHolding` D:2997), ask tour notes (`EM/ask/plan.ts:404`), review `changeList` text (`WE/change-list.ts`).
- List `label` and `itemLabel` are definition labels too (`listViews` L:232).
- Not affected: sheet heading, chip, "Something else here?" rows (code written words).

### The sheet

- `buildSheet` ES:1829: one `dialog.sheet`. Head: grab handle, "Back", h2 `#hl-sheet-title`, ask chip, "Close". Then peekbar, sub line, ask line, body, live region. Backdrop tap is `retarget` (ES:1989). Swipe down closes (not in panel mode).
- `openSheet(ctx)` ES:1916 refuses during typing, pushes history `{hlSheet:1}`, `showModal()`, always `renderMain()`. `teardown` ES:1945, `onPop` ES:1969 (any other popstate reloads), `focusBack` ES:1979, `leaveTo` ES:2375.
- `showView(spec)` ES:2131: `{id, title, sub, nodes, focus, onLeave}`. Replaces the body in the same dialog and shows Back. `backToMain` ES:2126 always returns to the tiles (two levels only). A screen that needs Back to Quick changes needs new plumbing.
- Panel mode `panelMode()` ES:66, `PANEL_QUERY` ES:64 (1024 px up, hover, fine pointer): right side panel 24 rem. Otherwise a bottom sheet `min(52dvh, 640px)`. `reveal` ES:1997 scrolls the tapped thing above it.
- Peek for style changes: `showChange` ES:2096, `endPeek` ES:2112.
- Other dialogs: `dialog(title, body, buttons)` ES:5779, `dialog.m`; a button is `{label, cls, first?, run(ctl)}`; `ctl` has `error, busy, close, then, focusAfter`.
- `addAct(parent,label,run,reason,key)` ES:2407: full width row; a `reason` makes it `aria-disabled` with the reason shown. Disable with a reason rather than hide. `addTile(parent,label,kind,key,run,hero)` ES:2423. `screenNodes(host,ctx,askLabel)` ES:3039 (`askLabel` is ignored).

### First sheet: `renderMain` ES:2500

In order: title `headWord(ctx)`; `SAMPLES()` (demo without AI); `ctx.note`; `EVERY_LINE` for `settings:business`; a note for unmarked section photos; hero control (text: "Button" tile to `buttonView`, or "Text" tile to `textView` when `askRowsOk() && !isDoc(slot)` else `changeWords`; photo: "Image"; link: "Go to this page"; outdoc: "Take back this <word>"); tiles "Piece" (catalog), "Section", "Switch page", "New", "Files", "Style", "Business", "Catalog"; `altRow` "Something else here?" (ES:2485); "Send this to Huston Logic" when `unchangeable(ctx)` (ES:2477); `creditNote` (ES:2480).

- `askRowsOk()` (ES:2438) = ask box on, credits left this month and day, and a page file that is not a new page. `askOn` ES:2432, `askLeft` ES:2434.
- Headline taps today: tap, "Text", "Change the words" (only when `askRowsOk()`), "Done". The demo redefines `askRowsOk` (TS:2764), so the demo always shows the Text screen.

### Screens

| Screen | Function | Notes |
| --- | --- | --- |
| Text | `textView` ES:3046 | "Change the words"; suggestion chips if `suggestOk` (ES:2439); "Rewrite it for me" (`askAbout` ES:2584, only focuses the ask line) |
| Button | `buttonView` ES:3070 | words; "Change where it goes" if `linkable` (ES:3067); `lookGroup` ES:3084 (saves at once); chips |
| Where it goes | `linkView` ES:3149 | live pages (`st.pages`, not new ones) or an https address up to 300; no anchor, tel or mailto choices |
| Image | `imageView` ES:3054 | four rows, see Photos below |
| Section | `sectionView(ctx, focusKey)` ES:3217 | item rows, collection rows, "Design", "Move up/down", "Hide this section", "Remove" |
| New | `newView` ES:3249 | "Section", "Page", "Add a <word>", piece, "Item in this list" or "New <item> in <list>" |
| Switch page | `pageView` ES:4341, `pageList` ES:4335 | pages, "This page" meta rows, "Owner home" |
| This page | `metaView(ctx, focusPtr)` ES:4387 | title, description, menu name; one Save; the only screen with a field focus argument |
| Business | `businessView(ctx)` ES:4525 | no focus argument; see below |
| Style | `styleView(ctx, focusKey)` ES:5131 | `looksGroup` ES:5071, `colorGroup` ES:4913, `fontsView` ES:5176, `logoView` ES:5249 |
| Files | `filesView(ctx, pickSlot)` ES:5453 | `chooseFile` ES:5367, `fillFiles` ES:5419 |
| Send to Huston Logic | `sendView` ES:5594, `noteStep` ES:5541 | POST `request`; the note step names "Grant" |
| Suggestions | `suggestView` ES:5721, `suggestChips` ES:2564 | "Punchier", "Shorter", "Friendlier", "Fix typos" |
| Catalog | `catalogView` ES:3591, `pieceView` ES:3364, `piecePrices` ES:4020, `pricesView` ES:4133, `priceForm` ES:3845 | prices: `readNumber` ES:3803, `priceField` ES:3814 |

Strings live in these functions, plus: the bar in `buildUi` and `update`; changes and publish in ES:5779 to 6150; free commands in ES:2886 to 3035; sections, lists, items, pages in ES:6359 to 7600; the ask screen in ASK; the ask line in ES:2592 to 2602.

Opening a screen without a tap: call `openSheet({node: ui.changesBtn, mark:null, kind:"page", slot:null, heading:"...", note:"", sectionKey:null, sectionName:"", href:""})` then the view. Precedents: `openChanges` ES:6001, `tourAddEvents` ES:724, `tryStepRun` TS:2796. `lineCtx()` is ES:2656. There is no owner URL for a screen (`/owner/edit?to=<path>` only sets the cookie and redirects, `sameSitePath` R:46, query up to 200 characters). A `?job=` deep link is new work. `hl-edit-show` is the pattern for carrying an instruction across a page change.

Business screen: facts name, phone, email, address (4 lines), service area, opening hours, hours note, social (one input per network), "Save facts"; then Voice, "Save voice". Ids are sequential `hl-biz-<n>` except hours: `#hl-biz-nohours`, `#hl-biz-open-<day>`, `#hl-biz-opens-<day>`, `#hl-biz-closes-<day>`. `normHours` ES:4516, `showNear` ES:4513, `FACT_MAX` ES:4488. `runSaves` sends one POST per changed field to `settings:business` or `settings:voice`; the sheet stays open. No copy to all days, split shifts or closures. `paintHours` ES:423 previews hours on the page. Business needs `st.business` and no tap context.

### Lists and items (on the page)

- `st.lists` comes from `listViews` (L:232): top level object lists in sections of the live page file, never collection blocks. New sections and new pages have none (`listsOf` ES:6687 needs a numeric key).
- There is no list or item mark in the HTML. `itemEls(wrap, listPtr)` (ES:6707) infers items from `data-hl-f="/items/2/..."`: common ancestor of the item's marks, climbing while the parent holds no other marked field. With one item and no other mark it climbs to the section's top child. `itemOf(slot)` ES:6696.
- `applyLists` ES:6982 draws removed (strip), hidden (thin bar) and added items (clones, `makeClone` ES:6798, `fillClone` ES:6782). `placeInOrder` ES:6940. No item on the page means no clone can be drawn. `remapHidden` ES:6839 renumbers around hidden items (`data-hl-hid`).
- Actions: `addItem` ES:7051 (focuses the first field, does not open typing), `removeItem` ES:7065, `restoreItem` ES:7076, `moveItem` ES:6958, `toggleItem` ES:6927.
- There is no on page Add button today. Adding is New tile then "Item in this list". Item move and remove: tap a field, "Section" tile.
- Lists in blocks today: faq items 1 to 12, gallery photos 2 to 12, highlights items 2 to 9, legal-sections 1 to 20, photo-text paragraphs 1 to 4, prose paragraphs 1 to 8, steps 2 to 6, video-grid videos 2 to 6.

### Sections and pages (on the page)

- `st.layout.entries`: `{key, type, variant, title, isNew, hidden, fileHidden, removed, moved, keep, up, down}`. `keep, up, down` are refusal sentences or null. `key` is the file index or `@xxxxxx`. Refusals come from `src/edit-mode/sections.ts` (`mustKeep` :21, `moveLimits` :32) and `entryViews` (`EM/layout.ts:323`).
- `layoutCall(body, done, fail)` ES:6645 POSTs `layout` with `{page}` then `refresh()` ES:6631. One at a time (`lay.busy`). `applyLayout` ES:6573, `drawMarks` ES:6531 (marks are invisible until keyboard focus), `makeStrip` ES:6488, `makeHideBar` ES:6887, `moveSection` ES:6655, `removeSection` ES:6663, `toggleSection` ES:6893.
- Add a section: `openPickerView` ES:7323, `addSection` ES:7370, previews from `/_sections/pieces.json` (`loadPieces` ES:6391, `newWrap` ES:6440). Design: `designView` ES:7210. New page: `newPageView` ES:7404, `gotoNewPage` ES:7491, `showNewPage` ES:7496.

### Collection items

- `st.collections` = `{block, kind, word, canAdd, why?, out[], fields[]}` (`collectionsOf` ES:7090). Items carry `data-hl-doc="item:<kind>/<slug>"`.
- `addDocView` ES:7145 builds a form from the Worker's fields and POSTs `layout` `add-doc`. The new item is not drawn before publish. The bad field is matched by `"Label"` in the message. `takeOutDoc` ES:7125, `restoreDoc` ES:7132, `docLinkView` ES:7262.
- The offer is only in "New" when the tapped section shows that collection.

### Photos today

- `imageView` rows: "Take or choose a photo" (`swapPhoto` ES:6232: hidden input `accept="image/*"`, no `multiple`, no `capture`; disabled with a reason when uploads are off), "Pick from your files", "Choose what shows" (`focusView` ES:6277: radios, no visual preview), "Change its description" (`altView` ES:6302).
- `swapView` ES:6247 uploads at once and fills the alt box with the OLD photo's alt. Save: `savePhoto` ES:6202 POSTs `{src:"upload:<id>", alt, focus}`.
- `upload()` ES:6325: XHR multipart `file` to `POST /owner/uploads`; only a size check (`BOOT.photoBytes`, PDF exempt); a non JSON reply is treated as signed out. `noteUpload` ES:6320 adds `{id,name,kind,onSite:false}` with no size.
- From Files: saves at once keeping the alt and focus, or `pickDescribe` ES:5510 when alt is empty.
- No client resize, rotate, crop or canvas. The only decode is `createImageBitmap` for logo size (ES:5222 area).
- `altBlock` ES:6176 (max `ALT_MAX` 200), `needAlt` ES:6193, `paintImage` ES:305 (previews `objectPosition`).

### Changes, review, publish

- `openChanges` ES:6001 and `changesView` ES:5987; `renderChangeList` ES:5891; "Take back" is `takeBackRow` ES:5964 (POST `row.back.route` with `row.back.body`). `showRow` ES:5949 and `showFound` ES:5931.
- `reviewDraft` ES:6048 POSTs `review`, then `openReview` ES:5853: intro (`res.summary`), `everyPageLine`, brand preview link, rows, a `<pre>` of `res.changeList`, "Publish" and "Keep editing". Review also creates the proposal Publish needs.
- `publish` ES:6063 POSTs `{proposal}`, moves `edits` to `pubs`, clears draft and history, freezes layout. `startPolling` ES:6112 (15 s), `poll` ES:6120. `celebrate` ES:1291 then reload.
- `stepHistory` ES:6020 (history), `undoLast` ES:6056 (reverts the last PUBLISHED change), `askDiscard` ES:6092, `exitEdit` ES:6105, `reloadSoon` ES:118.

## 2 The ask box and free commands

### The ask line

`buildAskLine` ES:2608: chip and close X in the sheet head; then a textarea, mic ("Speak your ask", browser speech recognition only, ES:2825), "Send", hint, counter, status, hidden "Send this to Huston Logic". Always built, ask box or not.

`lineSend` ES:2886: empty says so; else `freeMatch(text, pageList())` then `freeRun`; else ask box: off says it isn't on and shows the send button, no credits says when they return, else `ASKHOOK.view(aim)` then `spec.go()`.

### Free commands (no AI, no credit)

- `freeMatch(text, pages)` in `EM/free-commands.ts`: lower case, punctuation and "please/thanks" stripped, whole string regexes: undo, redo, hide, show, up, down, remove, switch to a named page. Nothing for hours, closures, phone, prices, photos, style or business. Closures (design 6.3) go here.
- `freeTarget` ES:2920 needs the chip on. `freeRun` ES:2955, `freeShow` ES:3010, `freeDone` ES:2930 (adds "Done. That one didn't use a credit."), `freeAct` ES:2940.

### Ask screen (ASK)

- Spliced only when the ask box is on. Wraps `buildUi` (ASK:14), `ingest` (ASK:19), `update` (ASK:27), `noEdit` (ASK:32).
- `askSuggest` ASK:60 POSTs `ask/suggest` `{page, pointer: slot.full, style}`. `askView(aim)` ASK:69 handles done, say-back (`showSay` ASK:159, `doBuild` ASK:203), big (`showBig` ASK:262), question, needs-us, refused. It POSTs `ask` `{page, block, ask, answering, tapped?}`.

### Worker side of asks (`EM/ask/`)

- `contract.ts`: models haiku 5.5 and sonnet 5.5, `DEFAULT_ASK_SETTINGS` :28, `ASK_LIMITS` :31 (ask 2 to 500 chars, page data 20,000, 4 asks a minute, 20 changes, plan 40 steps and 5 pages, `maxPlanPhotos` 6 at 768 px, timeouts 30 s and 120 s), `ASK_COSTS` :69 (small 1, medium 5), tool names :72 to :98, `PLAN_STEPS` :81, `PLAN_DOC_KINDS` :83 (no testimonials), suggest styles :234, 3 options :238.
- `service.ts`: `createSession` :190, `ask` :209, `suggest` :293, `build` :604, `flush` :776, `createAsk` :783, `within` :787 (every public method runs inside it).
- `provider.ts` `callAsk` :217: one `fetch`, one billed call. Results `no-answer` (refund), `tool`, `unusable`. `askBody` :174 takes optional base64 webp `images`.
- `meter.ts` `createMeter` :81: `credits(), take(owner, cost), refund, recordEnd, addUsage, commit, usage`. `take` writes `askmin, askmonth, askday` at once; `commit` writes `askuse, askdayback` once.
- `suggest.ts`: instructions :18, `buildSuggestPrompt` :43, `suggestTools` :51, `checkedOptions` :76 (drops over max, under min, multi line, `[[`, `<`, unchanged, duplicate).
- Suggest rules: pointer must match `/blocks/<n|@id>/content/...` (service.ts:299), so no post titles, bios or business facts; text only; it reads the SAVED draft or live words, not what is typed in the card; 1 credit; cannot and unusable keep the credit. Nothing is saved until the owner picks (a normal `draft` POST). The client filters again against `room(slot)`.
- AI context for every call: `src/edit-mode/ai-context.ts` (`aiVoice` :14, `aiFacts` :32, cut at 1,200) as `<owner_voice>` and `<business_facts>` (`ask/prompt.ts` `contextParts` :83).
- Key: `askKey(env)` (`ask/key.ts`) reads `ANTHROPIC_API_KEY` only.
- Vision today: only the plan call, photo ids from `size_up`, resized by `editor.planPhoto(id, 768)` (`WE/service.ts:817`). `filesBlock` in `plan.ts` lists id, name, description, used_on.

### Adding a metered AI path

1. Method on `AskService`, run inside `within()`; add the route to `ASK_POSTS` (R:43) and `postAsk` (R:106). Gate on the ask service, else 404.
2. Do every free check and build the prompt before `meter.take`.
3. `meter.take(await ownerKey(owner.email), cost)`, 429 wording as `suggest`.
4. `callAsk` with `askKey`; on `no-answer` refund; after any answer never refund; `addUsage`; `recordEnd` if it should count.
5. Other keys go through the session's buffered `kv`. Put page words in data tags with `safe()` (`prompt.ts`). Fixed log events only. Mind the 16 KB body cap.
6. 4 asks a minute rules out one call per photo.
7. Test with `makeOwnerRig(pages, { ai: {}, strictKv: true })`; add a branch in `scripted()`.

Notes for the three new ones. Shorten it for me: reuse suggest with `shorter`, but it must send the typed words (new optional field, checked like `checkedOptions`), the card refuses over-limit text today, and document fields are refused. Describe them for me: reuse `planPhoto`, `callAsk({images, forceTool})`, new strict tool; do not reuse `make_plan`; `altProblem` in `src/blocks/validate.ts` is not exported. Tidy it up: no call writes a post body today; `add_doc` takes one first paragraph; the 16 KB cap and timeouts need raising.

## 3 The demo (try-it)

### Assembly and serving

- `tryItEditorJs(opts)` (`EM/try-it/editor-js.ts:44`) = prelude + boot line + `EDIT_SCRIPT` with the marker replaced. Boot: `colors, uploadsOn:true, photoBytes (20,000,000), altMax, fixedMenu?, ask?{maxAskChars}, tryIt:{ai, turnstileSiteKey}`. `tryItOptionsFor` :49 turns AI on only for a production build with `tryIt.enabled` and `tryIt.ai.enabled`.
- TS is also a `String.raw` template. It must not name the owner routes' address (`worker/editor/try-it.test.ts:67`). `TRY_STEPS` must equal `TRY_IT_STEPS` (test at :22).
- Ships: `src/edit-mode/try-it-build.ts` `tryItFor` (local and CI always; preview and production by config). Editor markers: `src/edit-mode/build.ts` `editMarkersFor`.
- Loader `src/edit-mode/loader.ts` `TRY_IT_LOADER`: cookie `hl_edit=1` wins; else `?try-it` sets sessionStorage `hl-try` and loads `/_try-it/editor.js`.
- Prelude globals from `scripts/brand-judge.mjs`: `window.HLJudge` (:34), `HLFacts` (:42), `HLItems` (:50), `HLCatalog` (:61). The real editor does not use `HLItems`.

### `out/_try-it/`

Written by `writeTryItFiles` (`scripts/finish-build.mjs:74`).

| File | Builder | Shape |
| --- | --- | --- |
| `editor.js` | `tryItEditorJs` | about 600 KB raw, 156 KB gzip (measured); no size budget test |
| `pages/<name>.json` (`home.json`, `a--b.json`) | `src/edit-mode/try-it-pages.ts` `tryItPage` :22 | `{path, blocks:[{index,type,fields}], layout?, lists?, collections?}` (types in `EM/try-it/contract.ts`) |
| `docs.json` | `try-it-docs.ts` `tryItDocs` :40 | `{key, fields, link?, order?, business?}`; keys `item:*`, `settings:business` (name, phone, email only, non empty), `settings:voice`, `facts:business` |
| `site.json` | `try-it-site.ts` `tryItSite` :28 | `{pages}`: path, name, title, description, menuLabel |
| `brand.json` | `tryItBrand` :31 | colors, palette, fonts, logo, rules, approved, swatches, looks |
| `catalog.json` | `tryItCatalog` finish-build:112 | the EXAMPLE catalog |
| `sections.json` | `writeSectionPieces` finish-build:153 | pieces cut from `out/blocks/sections.html`; list blocks left out unless `showsWhenEmpty`; business-details left out |

- `docs.json` includes an item only if its block type is on a live page (posts always). The template has no team, testimonial, video or event docs.
- `out/_edit-fonts/` is written for the Style screen.

### How the demo answers routes

`api` is replaced (TS:2038) around `tryApi` (TS:1983), which answers from memory. It pushes Undo for `TRY_TRACKED` (TS:1559), saves to sessionStorage after every POST, and adds `history`. The route name is what follows `/edit/`.

| Route | Demo handler |
| --- | --- |
| GET `state` | `tryState` TS:716 (with `tryPage` :194, `tryDocs` :205, `trySections` :432, `trySite` :563, `tryBrandFile` :580) |
| POST `draft` | by shape: `trySaveGroup` :1135, `trySaveBrand` :939, `trySaveMeta` :897, `trySaveVariant` :419, `trySaveHref` :915, `trySaveStyle` :928, `tryCatSave` :1734, `trySaveDoc` :877 (`trySaveFact` :831, `trySaveVoice` :864), `tryHide` :1020, else `trySave` :1052 |
| POST `layout` | `tryLayout` :451 (`tryAdd` :502), `tryListAction` :1276, `tryDocAction` :355 |
| POST `page`, `page/drop` | `tryNewPage` :522, `tryDropPage` :554 |
| POST `same`, `request`, `history` | `trySame` :1126, `tryRequest` :1012 (sends nothing), `tryHistory` :1574 |
| `discard`, `revert` | inline; `tryLookBack` :1002 |
| `review`, `publish`, `undo`, `ask/send` | `tryDemo()` TS:222, the `DEMO` line (TS:14) |
| `ask` | AI on: `tryAskSend` :2296 to `POST /api/try-it/ask`; off: `trySampleApply` :2413, `trySampleEvents` :2428 |
| `ask/suggest`, `ask/drop` | `tryAskSuggest` :2317 (AI on only), `tryDrop` :2392 |
| `catalog*` | `tryCatList` :1624, `tryPriceCheck` :1941, `tryCatNew` :1754, `tryCatStatus` :1786 |
| upload | not a route: `upload` itself is replaced, TS:2063 |
| anything else | rejects `Error("demo")` |

A new route or state field needs a demo answer too. `tryCheck` (TS:760) mirrors field checks. `tryRows` TS:1398 builds change rows.

### Other demo overrides

`pageHref` (TS:46, keeps `?try-it`), `previewUrl` :2054, `gotoNewPage` :2116, `exitEdit` :2136, `askDiscard` :2147 (Reset, no confirmation), `buildUi` :2155 and :2746, `noEdit` :2176, `announce` :2182, `update` :2186, `tourChoicesFor` :2454, `begin` :2810, `EXTRA` :2774. `lay.inPlace = true` (TS:26).

Demo bar (TS:2154 to 2197): heading "Demo", region "Edit mode demo", "No changes yet" or "N change(s), only in this tab", a `DEMO` note, "Reset"; Review and Undo last change hidden.

State: `T` (TS:22). sessionStorage `hl-try`, `hl-try-draft` = `{edits, photos, nextPhoto, lay, pages, order, nextId, files, items, dx, cat, pr, look, hist, stamps}`. Edits are keyed `"<page>|<pointer>"` with `{page,pointer,value,before,label}`. Photos are `data:` URLs `tN`. Over quota, photos and history stay in memory only. `trySaveDraft` TS:49, `tryLoadDraft` TS:165.

### Demo steps and samples

- `?try-it=headline|style|sample`: `TRY_IT_STEPS` (`src/edit-mode/try-it-steps.ts:7`) and `TRY_STEPS` TS:2779. `tryStepName` :2780, `tryStepRun` :2796, run 450 ms after `begin`. A new step needs both lists; the content check allows only listed values in links.
- Samples exist only with AI off (`if (!BOOT.ask)`, TS:2464). `samplesNode` :2712 sits at the top of the first sheet for EVERY kind of tap, because it never reads `sh.ctx`; its builders (`sampleSmall` :2511, `sampleMedium` :2518, `samplePrices` :2544, `sampleEvents` :2596, `sampleUs` :2603) read the page's headline, paragraph and button. That is the "headline sample on a photo" fault.
- The ask line is disabled in this mode, so free commands cannot be typed. `suggestOk` returns false (TS:2765): no chips at all. `askAbout` returns to the samples (TS:2767).
- New build 12 flows need their own prepared answers marked "Sample" (pattern `sampleUs`). Demo uploads never leave the tab, so AI descriptions there must be canned.
- With AI on, the Worker side is `worker/try-it/ask.ts` and the `TryItMeter` Durable Object.

### Where things can be tried

- `/blocks?try-it` does not make sections editable: no `data-hl-page`, no `pages/blocks.json`. Only footer and logo business fields and catalog cards are editable there.
- Specs build a page from `/blocks` sections instead: `openTryDemo` (SUP:541) keeps chosen blocks, routes a fake `pages/try-demo.json` and `site.json`, then adds `editor.js`.
- Template pages: `/` (hero, highlights, closing-cta), `/about` (hero, prose, closing-cta), `/blog`, `/contact` (contact-form, steps), `/privacy` (legal-sections), `/services` (highlights, faq). One post `/blog/example`. No photo field on any of them. `business.json` has `hours: null`, empty email, address and social.
- `/blocks` (`src/app/(site)/blocks/showcase-blocks.tsx`) draws every block and variant from `example`, with `exampleBusiness` (has hours) and no doc marks for it. No notice, no price list, no PDF link there.
- The demo's Files list starts empty (site photos are not offered).

## 4 The Worker

### Owner request path

`WE/owner-routes.ts`: owner check, then rate limit (:118, 30 per 60 s per owner, `scripts/config-rules.mjs:386`), then the Edit mode routes. `handle` of R is at about R:222. Edit mode off is 404; `HEAD` is `GET`.

POST guard `readJson` (R:73): same origin (403), JSON content type (415), `MAX_BODY` 16 KB (R:34; 512 KB for `catalog/check` and `catalog/save`), 413, 400. `answer()` (R:65): `{ok:true,...}` or 400 `{ok:false, message, problems?, nearest?}`.

Route sets: `POSTS` R:41, `BIG_ROUTES` R:42, `ASK_POSTS` R:43, `HISTORY_ROUTES` R:132 (adds `history` to the answer).

### Routes under `/owner/edit`

| Method, path | Body | Answer |
| --- | --- | --- |
| GET `?to=` | | 303, sets cookie |
| GET `editor.js` | | boot line and script |
| GET `status` | | state without the site read, plus `ask` |
| GET `sections` | | `/_sections/pieces.json` or 404 |
| GET `state?path&docs` | | full state (max 20 doc keys) |
| POST `draft` | `{page,pointer,value}` or `{targets:[{page,pointer}], value, was}` | `{count, history}`; brand refusals may carry `nearest` |
| POST `same` | `{value,page,pointer}` | `{places:[{page,pointer,label,where}], total}` |
| POST `revert` | `{page,pointer}` (`/look` on `settings:brand`) | `{count, history}` |
| POST `history` | `{action:"undo"or"redo", expect?}` | `{count,label,history}`; stale stamp 409 |
| POST `discard` | `{}` | `{ok}` |
| POST `layout` sections | `{page, action:"add", after, type, variant?}`, `move` (`block`, `direction` or `to`), `remove`, `restore` | `{count, layout, id?, position?, total?}` |
| POST `layout` lists | `{page, action, block, list, index?, direction?}`; actions `add-item, remove-item, restore-item, move-item, reset-order` | `{count, layout, list, id?}` |
| POST `layout` docs | `{action:"add-doc", kind, values}`, `{action:"remove-doc"or"restore-doc", item}` | `{count, item, word}` |
| POST `page`, `page/drop` | `{name,title,description,menu}`, `{path}` | `{count, path, first}` |
| POST `request` | `{words, page, what?, note?}` | `{message, left}`; 429 at 5 a day |
| POST `review` | `{}` | `{proposal, changeList, summary, brand, changes, preview?}` |
| POST `publish` | `{proposal}` | `{message, change}` |
| POST `undo` | `{}` | proposal reverting the newest published change |
| GET `catalog`, POST `catalog/new`, `status`, `check`, `save` | see `R` :172 to :185 | |
| POST `ask`, `ask/suggest`, `ask/build`, `ask/cancel`, `ask/drop`, `ask/send` | see section 2 | |
| `ask/big/*` | 404 unless a runner is injected (never in production) | |

Uploading is `POST /owner/uploads`, not under `/owner/edit`.

### Draft in `EDITOR_KV`

Key `editdraft:<ownerKey>`, TTL 30 days (`DRAFT_TTL` D:91), deleted when empty. History in `edithist:<ownerKey>`.

`Draft` (D:130, parsed by `parseDraft` D:620):

```
edits:   {page, pointer, value, before, label}[]
layouts: {[page]: ({from, removed?} | {id, type, variant?, content, removed?})[]}
base:    {[page]: string[]}
pages:   {[path]: {name, title, description, menu}}
lists:   {[page]: {"<block>|/<field>": {removed, added:[{id,content}], base, order?}}}
items:   {"<kind>/<slug>": {added, status?} | {out:true} | {status}}
review?, published?: {change, edits}, lastAsk?, look?, top?, stamps?
```

History `{undo, redo}` of `{label, page, at, snapshot}`, `snapshot` = `SNAP_KEYS` (D:1376). `HISTORY_CAP` 40 each way (`EM/history.ts:5`), trimmed under 1,000,000 chars. Cleared on publish and discard. A value equal to the start drops the edit (`withEdit` D:1190). An emptied optional text becomes null at operation time.

Caps: `MAX_OPERATIONS` 40, `MAX_PAGES` 5, `MAX_ITEMS` 10 (`WE/operations.ts:19`; refusals in `problemsWith` D:1695; the cap is on operations, not the shown count), `MAX_PRICE_EDITS` 20, `CATALOG_WARN_PIECES` 10 (D:425), `SAME_MAX` 40 (D:454), proposal TTL 3 days.

While `published` exists, structural actions refuse with `PUBLISHING` (D:94); text edits work. `editState` clears it when the change ends, so a GET can write.

### Targets, pointers, `locate`

A target (`isTarget`, D:660 area) is a page path, `settings:brand` (D:657), or a doc key (`parseDocKey`, `src/edit-mode/doc-fields.ts:67`: `settings:business`, `settings:voice`, `settings:pricing`, `item:<kind>/<slug>`). `locate()` (D:1137) is the real allow-list.

| Pointers | Function |
| --- | --- |
| `/title` (1 to 60), `/description` (50 to 160), `/menu/label` | `locateMeta` D:884, `META_FIELDS` D:663 |
| `.../href` (max 300), `.../style` | `locateHref` D:893, `locateStyle` D:901 |
| `/blocks/<n>/variant` | `locateVariant` D:998 |
| `/blocks/<n>/hidden`, `/blocks/<n>/content/<list>/<i>/hidden` | `locateHidden` D:1096 |
| `/blocks/<n>/content<field>`, `/blocks/@<id>/content<field>`, `.../<list>/@<id><field>` | `pageField` D:851, `addedItemField` D:828 |
| brand `/colors/*`, `/fonts/*`, `/logo`, `/look` | `BRAND_FIELDS` D:685, `locateBrand` D:935, `locateLogo` D:910 |
| business facts `/hours, /social, /address, /serviceArea, /hoursNote` | `FACT_FIELDS` D:743, `locateFact` D:966 |
| voice `/tone /speaks /use /avoid /example` | `locateVoice` D:954 |
| pricing, catalog piece | `locatePricing` D:1059, `locatePiece` D:1025 |

- `ITEM_FIELDS` (doc-fields.ts:18): posts `title, description, image`; testimonials `quote, name, role, organization`; videos `title, caption`; episodes `title, summary`; team `name, role, bio, photo`; events `name, place, description`; catalog `name, description`. Only live items (catalog any). Plus `/url` for videos and episodes, and catalog whole fields `/photos /filters /available /price /options` (:30).
- Business tap fields (`BUSINESS_FIELDS` :40): name, phone, email, address lines, hoursNote. `listings` and `staffedLocation` are not editable.
- `settings:notice` is NOT a target. The operation layer already supports `set` on settings `notice`.

### Draft to operations and wording

`operationsFor` (D:1291), in order: `set` for live edits (`setOperation` D:1272; brand becomes `set_font`, `set`, `set_brand_color`); list ops (`listOperations` L:372: `remove_item` highest first, `insert_item`, moves); item ops (`EM/items.ts:45`: `add_item` then `set_item_status`); structure (`structuralOperations` `EM/layout.ts:238`). `applyOperations` is `WE/operations.ts:173`.

Review (`editReview` D:2901): stale check, ops, the editor's `build` (`buildForDrafts` `WE/service.ts:548`), store proposal. Publish: PR plus auto merge, one in flight, daily limit (`WE/service.ts`, message at :475). `editPublished` D:2927.

Change rows `rowsOf` (D:2019): `{id,text,where,href,target,back:{route,body}|null,at}`, newest first. Row text: `editText` D:1413; `where`: `whereWords` D:1404; `quote` (`EM/history.ts:104`) cuts at 50. Summary (PR title, `summaryFor` D:1258): "Edit mode: N changes on ...".

### Checks on save

Order: `locate`, brand checks, stale check, `withEdit`, whole draft build, write (`saveAs` D:1981). Nothing is stored unless the whole draft builds.

- `checkShape` D:802: text type, required text, image keys `src/alt/focus`, upload src form (`UPLOAD_SRC_RE` D:95), focus in `IMAGE_FOCUS`. `focus:"center"` is dropped if there was none (`normalizeImage` D:795).
- It does NOT check length for section or document text. The site validator does, with developer wording (`src/blocks/validate.ts`: `"title" is 95 characters; this block takes at most 90.`).
- `checkedText` D:872 (meta, href, facts, voice, catalog) has owner wording and `why`.
- `textProblem` (`src/blocks/validate.ts:78`): no HTML, entities, markdown links or control characters. One line per field. Only `**bold**` and `[[placeholder]]`.
- Alt rules `altProblem` (validate.ts, about :101): no generic words, camera or file names, at least 3 letters.
- Vague button text and new placeholders are refused.
- `staleProblems` D:1643: ONE stale edit blocks every later save until Discard.
- Everywhere save: `editSame` D:3062, `editSaveGroup` D:3069, `placesHolding` D:2997: exact trimmed matches (1 to 200 chars) in live page text and business details only; 2 to 40 targets; one history step.

### add-doc

`itemSave` D:2637; forms `ITEM_ADD` (`src/edit-mode/item-forms.ts:20`), shared with the demo.

| Kind | Form | Item (`newItemFor` :99) |
| --- | --- | --- |
| posts | Title 90, Summary 170, First paragraph 600 | live, date today, one paragraph body |
| team | Name 80, Role 60 | with order |
| videos, episodes | Title 90, address 300 or 400 | with url, date |
| events | Name 90, Starts, Place 120, Description 300 | |

All required. `ITEM_WORD` :62, `TESTIMONIAL_WHY` :64 (testimonials cannot be added), `ITEM_LINK` :70, `slugFrom` :85. An unpublished added item is just dropped on remove; a live one becomes `{out:true}`, archived.

### Post body

Schema `body: {kind:"body", maxParts:200, maxChars:40000}` (`src/collections/definitions.ts:17`), parts in `src/blocks/schema.ts` (about :145 to :157): heading (2 or 3, 120), paragraph (string or with `{text,href}`, 5000), list (bullet or number, 30 items of 500), quote, photo.

Missing for Edit mode: `body` in `ITEM_FIELDS.posts`; a `locate` handler and a `staleProblems` exemption (like `locateFact`); any part editing; a larger body cap; better row text. No new operation is needed (`set` with `item` and `pointer:"/body"` works).

### List rules in the Worker

`listSpecs` L:76 (top level object lists, not collection blocks). `applyListAction` L:302; `listSave` D:1880. `add-item` copies the LAST shown item (picture and caption included), else `example[0]`; returns `id:"@n"`. No add at position and no add with content: words are saved afterwards at `.../@<id><field>`. `ListView` L:44: `{block, pointer, label, itemLabel, min, max, live, removed, added, refs, moved, hidden, fileHidden, canAdd, canRemove}`.

### The state answer

`EditStateData` D:211, assembled by `editState` (D:2350); R adds `ok` and `ask:{credits,lastAsk}`.

- Always (also `status`): `newPages, draft{edits,count,review,published,lastAsk,changes?}, history{undo,redo,undoAt,redoAt}, publishedDone, change{change,state,title}, undoable, uploadsOn, fixedMenu`.
- State only: `page{path, blocks:[{index, type, fields}]}|null` (blocks without fields omitted), `docs[{key,fields,link?,piece?}]`, `business{facts,hoursRows,networks,every,voice,voiceFields}` (`src/edit-mode/business-state.ts:54`), `collections, lists, uploads, pages[{path,name}], meta{fields}, brand{...}` (D:190), `layout{page,isNew,entries}`, `newPage`.
- No notice key.
- A text field: `{pointer, kind:"text", label, max, min, required, format?, value}`. Image: `{pointer, kind:"image", label, shape, required, altMax, value:{src,alt,focus?}}` (`src/edit-mode/fields.ts:8`). No `help`; `why` only on meta.
- `value` in `page.blocks` and `docs` is the LIVE value; the browser overlays `draft.edits`.
- `uploads`: `{id,name,kind,onSite?,usedOn?,description?,width?,height?}` (D:249, `withUsage` D:264, `EM/upload-usage.ts:73`), null when off.

### Call budget and new routes

- `WE/call-budget.test.ts:84`: no editor request makes more than 25 outgoing `fetch` calls (`BUDGET`, `call-budget-support.ts:28`), cold cache, on a 40 page site. KV, R2, Images and ASSETS are not counted.
- Routes are a hand written list `scenarios` (`call-budget-routes.ts:111`: `{name, world?, prep?, run, ok}`). Nothing checks that every route is listed, so add each new one. New GitHub call shapes must be served by the fake. `CALL_TABLE=1` prints the table.
- New route: `POSTS`, `HISTORY_ROUTES` if it changes the draft, a scenario, a demo answer. Read the site once via the request's shared reader; never `fileAt` in a loop. The link check (design 8.3) counts inside the 25.

### One KV write per key per request

- `BufferedKv` (D:1563) holds writes and flushes once; `tracked()` (about D:2080) and `applyAsOne` (about D:2970) use it. Asks use `RequestKv` (`EM/ask/request-kv.ts`).
- A new draft method goes in the inner object and is wrapped with `tracked(...)` in `methods` (D:3098 onward) with a label, and added to `DraftMethods` (D:521). It then gets Undo and stamps.
- Anything new stored in the draft must be added to: `Draft`, `parseDraft`, `SNAP_KEYS`, `contentKey`, `restoreSnap` (D:1388), the empty test in `write` (D:1626), `editDiscard` (D:2883), `editPublished`, the change counts, `operationsFor`, `rowSigs` (D:1529), `rowsOf`, `staleProblems`.
- `FakeKv.strict` (`WE/test-support.ts:52`) throws on a second write. `editReview` writes twice today (noted in call budget support).

### Price helpers

`EM/price-change.ts` plans bulk price asks (percent, at most 10 base pieces). `EM/catalog-pieces.ts` holds owner worded catalog checks and `visitorPrice`. Today's only price warning is by count (10 or more pieces), never by size of change. No block field uses the `price` kind (`{low,high}` or "ask"); prices typed in block words are plain text.

## 5 Content and settings

### Settings files

`SETTINGS_NAMES` (`src/settings/names.ts:2`): business, brand, notice, catalog, pricing, gift-cards, booking, voice. Read by fixed name (`src/lib/content-files.ts`). A new settings file needs: the names list, `readSettingsFiles`, `SiteInput`, a `validate...` branch in `src/collections/site-validate.ts`, `scripts/check-content.mjs`, `WE/site-reader.ts`, operations; then `call-budget.test.ts:32` expects a new count (8 today). Any other `src/content/*.json` (such as `quick-changes.json`) is validated by nothing and is change scope tier 3.

### business.json

- Type `BusinessData` `src/settings/business.ts:11`; allowed keys `KEYS` :28 (name, phone, email, address, serviceArea, hours, hoursNote, social, listings, staffedLocation). Unknown keys are refused, so `specialHours` needs the type, `KEYS`, `BUSINESS_LABELS` :34 and a rule. `validateBusiness` :95. phone, email, hours are required keys.
- Hours: `Record<Weekday, "closed"|{opens,closes}>` or null (`business-facts.ts:4`), one range per day. `formatHours` :60 groups equal days. `checkHours` :85, `checkSocial` :107, `checkAddress` :128. The file is import free and ships to the demo.
- `timeZone` is `site.config.ts:24` (default "UTC").
- No special hours, holidays or closures exist. Only booking has closed date ranges (`src/booking/`), which show on no page.

### Where hours and contact show

Only the `business-details` block shows hours (`BusinessDetailsBlock.tsx`; `docMark(BUSINESS_KEY)` :38; `mark` is real only for the site's own data :22; no list element when `hours` is null). Footer: phone and email marked, social not. Logo: name marked. Header has no contact. `src/lib/chrome-view.ts`: `contactLines` :24, `businessDetailsView` :46, `noticeToShow` :58. Search data: `src/lib/organization-jsonld.ts` (address and hours only when `staffedLocation`; no `specialOpeningHoursSpecification` anywhere), home page only, fed by `src/lib/site-organization.ts`.

### Notice

`src/content/notice.json` `{text, endsOn}` plus optional `link`. Rules `src/settings/notice.ts`: `validateNotice` :32 (text max 120), `todayIn` :56, `noticeShows` :63. Drawn by `src/components/layout/Notice.tsx` (build time), above the header on every page and the 404. No marks and no Edit mode path; chat `set` only. An expired notice stays until the next publish (`docs/EDITING.md`).

### Events, posts, offers

- Events: `name, start, end?, place, description, link?` with `status` draft, live, archived. Past events drop at build (`EventListBlock.tsx` with `src/blocks/event-time.ts` `nowIn` :5, `upcomingEvents` :19). Date, time and link are not marked. No event search data.
- Posts: `title, description, date, updated?, image?, body`. Drawn by the blog route through `PostArticle.tsx` (docMark) and `PostBody.tsx`, which has NO field marks.
- No offer, price list, before and after or hiring block exists. No block field expires.
- There is no shared "now in the site zone" helper: `todayIn`, `nowIn`, `src/booking/zone.ts`, ask `meter.ts`, TS `tryToday` (:337) each have their own.

### Blocks, fields, marks

- Field kinds `src/blocks/schema.ts` (about :66 to :120): `{label, help?, required?}`; `editInPlace:false` on text. `IMAGE_SHAPES` :60, `IMAGE_FOCUS` :63, `ACTION_STYLES` :85. A `word` or `itemWord` property (design 5.3) does not exist yet.
- Registry `src/blocks/definitions.ts` (25 library blocks), `components.tsx`, `validate.ts` (`validateRegistry` :545). `src/site-blocks/` ships empty.
- `editableFields` (`src/edit-mode/fields.ts:70`, walk :32): text unless `editInPlace:false`; action label only (`"<label>: button text"`); image when it has src and alt; objects `"Parent: child"`; lists `"<label> N"`. `FORMAT_ALLOWED` bold, not on `/buttonLabel` or action labels; `docEditableFields` (doc-fields.ts:88) removes format.
- Empty optional fields are NOT offered (fields.ts:64): an absent eyebrow, caption or button has no element and no tap.
- Not offered: link, video, number, choice, boolean, date, datetime, form, catalog-item, body, price.
- Known gaps: steps `emailLabel` has no mark; testimonial with both role and organization marks neither; no first photo can be added by tapping where there is none.
- Template labels that are not owner words include "Small line above the headline", "Introduction" and "Intro", "Bold opening words", "Ideas" and "Idea", "Booking heading", "Cover picture", "How many", "Service to start with (its id in the booking settings)". "Headline, line 1" is not in this repo (a client site's label).
- `fieldName` today: video and episode titles read "This post title"; event and catalog descriptions "This summary"; team names and quotes "These words"; list item titles "This headline".
- Marks (`src/edit-mode/markers.ts`): `field(pointer)` :12 `data-hl-f`, `pageMark` :27 `data-hl-page`, `blockMark` :41 `data-hl-b` (page file index), `docMark` :46 `data-hl-doc`, `hidMark` :32, `goneMark` :37, `arrowMark` :22, `lookMark` :58, `logoMark` :51. They return nothing unless the build carries markers. Mark the innermost element holding exactly the field.
- `BlockView` (`src/blocks/BlockRenderer.tsx:56`), `BlockRenderer` :77. A hidden block is not built (marker builds leave a stand in); hidden entries are stripped (`src/blocks/hidden.ts:15`). A list block with no items is left out unless post-index or `showsWhenEmpty`. Button look examples at :129.
- Photo shape comes from the block definition, not content; `src/components/hl/Photo.tsx` maps shape and focus to classes. Content holds only `{src, alt, focus?}`.

### New block checklist (PROCESS rule 16, `docs/PROCESS.md:120`)

`definition.ts` (with `example`, no placeholders) and component under `src/blocks/library/<type>/`; register in `definitions.ts` and `components.tsx`; showcase is automatic; `npm run blocks:catalog`; `check:content`, `check:design` (tokens, motion); critique at 1440 and 390; `report:marks`, `report:lists`. Client code only with an `interactive` reason through `src/components/hl/on-demand.tsx`. No padding on the section (rhythm does it). Smallest example: prose. Picker rules `pickable` (`sections.ts:10`).

## 6 Build, config and serving

- `npm run build` = `next build` then `scripts/finish-build.mjs` (`finishBuild` :230): refuses browser files naming a `CONFIG_ONLY_KEYS` setting (:200), writes `out/site-version.json` `{commit, builtAt, drafts}`, `_sections/pieces.json`, `_edit-fonts/`, `_try-it/`, `_owner/guide` and `notes`, removes `/blocks` in production. It writes nothing date dependent besides `builtAt`; `out/_timed.json` is new work.
- `/blocks/sample` must follow `/blocks`: removed in production, noindex, out of the sitemap, scanned by a11y. Routes list `src/lib/routes.ts` (`auditRoutes` :80, `showcaseRoute` :83), used by Lighthouse and a11y.
- `npm run sync:config` (`scripts/sync-config.mjs`) writes `wrangler.jsonc`, `public/_headers`, palette, fonts, forms registry, contact path; `--check` in `check:fast`. After `wrangler.jsonc` changes, regenerate worker types (AGENTS.md).
- `wranglerText` (`scripts/config-rules.mjs:302`): `run_worker_first` = `/api/*` plus `EDITOR_PATHS` (:50) with the editor on; secrets list :313; crons `*/15` only with booking (:372) or PayPal without booking (:379). The two branches are exclusive, so a third cron user must merge into one `triggers` key.
- `worker/index.ts`: `scheduled` :116 goes to the contact Worker; `fetch` :121 sends `/api/*` there, 404s `/_sections/*` and `/_owner/*`, then editor paths, else plain 404. Visitor pages never run the Worker. `env.ASSETS.fetch` reads build files (the pattern for `_timed.json`).
- `worker/contact.ts` `scheduled` (:364) RETURNS EARLY unless payments with booking or PayPal, and unless production. A rebuild timer must be placed before or around that.
- No deploy hook code exists. Deploys happen only by Workers Builds on a push to `main`.
- `site.config.ts`: `editor` :119, `editMode` :164 (`enabled, catalog, ai{..., bigAsks}, tryIt`), `uploads` :217 (off by default; 20 MB photo, 10 MB PDF, 50 a day), `fixedMenu` :268. It is change scope tier 3.

### Adding a switch such as `editor.editMode.reviews`

Follow `catalog`: `site.config.ts` next to :171; a `reviewsProblems` beside `catalogEditingProblems` (`config-rules.mjs:235`, list at :231); `worker/config.ts` types and `buildEditorConfig`; test fixtures that build `EditorConfig` (`test-support.ts`, `call-budget-support.ts`); route gate and boot object; demo `tryItOptionsFor`; `scripts/config-rules-<name>.test.mjs`; docs.

## 7 Uploads and photos

### Routes and limits

`POST /owner/uploads` (multipart `file`, may hold several; JSON answer `{ok,message,upload,results}` where `upload` is the first only; `WE/owner-uploads.ts`), GET `/owner/uploads/<id>/preview`, rename, remove, GET `/owner/uploads.js`. Id is 8 characters `[a-z0-9]`. Request cap is the biggest file plus 1,000,000. Daily counter `uploads:<day>` (50). Types judged by first bytes (`worker/uploads/kinds.ts`); refusals in `worker/uploads/messages.ts`. Unused uploads expire after 30 days. Store: `worker/uploads/store.ts`.

### Conversion: `convertPhoto` (`worker/uploads/convert.ts:44`)

- Web file: long side 1600, then smaller, WebP, at most 450 KB (`MAX_WEB_BYTES` :4), then EXIF and XMP stripped.
- Preview 480 px JPEG. Card 720 by 900 `fit:"cover", gravity:"center"` for EVERY photo.
- No `rotate` or orientation option: it relies on the Images binding. Page photos are never cropped on upload; CSS crops them.
- The binding types offer gravity `face, auto, entropy` and x,y, but only `center` is used and it returns no crop coordinates, so a server crop cannot become a `focus`. The test fake only records options (`fake-images.ts`).
- R2 keys `inbox/<id>/{file,preview,card}`; width and height are of the scaled file.

### Into the repo

Draft holds `upload:<id>` in `src` (PDF in `href`). `resolveUploads` (`WE/uploads.ts:69`) swaps in `/images/uploads/<id>.webp` or `/files/<slug>-<id>.pdf`, needs 3 days left. Bytes are committed at publish (`filesToCommit` `WE/service.ts:173`). `-card.webp` only for catalog items (`markCardUploads` `uploads.ts:41`).

### Gallery notes (PR 6)

Gallery: 2 to 12 photos (3:2), caption optional, 2 galleries a page (`src/blocks/library/gallery/definition.ts`). No batch add route: a multi add is `add-item` N times then set each `/content/photos/@<id>/image`, and only `applyAsOne` or `editSaveGroup` make one history step. A crop warning rule exists on the chat side: `fitNote` in `WE/change-list.ts` (about :48 to :62, over 25 percent trimmed). Edit mode shows none. `src/lib/image-size.ts` reads JPEG, PNG and WebP sizes.

## 8 Owner home and the monthly note

### Owner home

- `renderOwnerHome` (`WE/owner-page.ts:481`), pure HTML, `escapeHtml`, no inline script or style attributes; one inline `<style>` from `styles(theme)` :131 with `editor.pageColors`.
- Order: `h1` "Your site", tiles (`homeTiles` :471: Edit this site, Your guide, Your notes, Connections), `HOME_SCREEN_TIP` :464, then two columns (waiting, uploads, recent changes; ask usage, connect AI app, what you can change).
- `home()` (`WE/owner-routes.ts:156`) reads proposals, recent PRs, uploads, ask usage. It does NOT read the draft or site content, so nudges and job links need new reads and `HomeData` fields (:49).
- Natural places: a nudge card between tiles and the tip; job links as a section or tile.
- CSP `BASE_CSP` :79, `HOME_CSP` :82 (adds `script-src 'self'`). POSTs need same origin. Spec `tests/a11y/owner-page.spec.ts`.

### Monthly note

- `scripts/owner-note.mjs`: `buildData` gathers sources, `data.next = nextThing(data)` (`owner-note/rules.mjs`: four first match rules). `ownerCopyOf` (about :66) is an ALLOW-LIST (month, plan, from, facts, lists work/sources/queries, next, suggestions); add any new key there or `--save` drops it.
- `owner-note/render.mjs`: under 250 words, forbidden words and "!"; `buildNote` :20 holds the sections ("One thing worth doing next month" near :69). A "Worth a look" section pushed there reaches all renderers. The script reads the local checkout, runs by hand, never in CI, and can import `.ts`.
- No nudge or reminder exists anywhere today.
- Handoff guide "five things": `card()` in `src/handoff/guide.ts` (about :297), includes "Press Review and publish" (rename with the button).

### EDITOR_KV keys

`editdraft, edithist` (30 d), `editrequest:<k>:<day>`, `askq, askout, asksize, askbuild, askbuilt`, `askmin, askmonth, askuse, askday, askdayback`, `bigcount, bigrun`, `proposal:<id>`, `previews:<day>`, `live:<pr>`, `blob:<sha>`, `uploads:<day>`, `count:*`. New `nudge:` keys are build 12 work.

## 9 Tests, CI and process caps

### Scripts

- `check:fast` = check:config, check:process, lint, typecheck, test:worker, test:scripts, check:content, check:design. `check` adds build. Neither runs a browser.
- `test:worker` globs are one level deep and listed one by one (`package.json:36`): `worker/*`, `worker/{payments,gift-cards,booking,reports,editor,uploads}`, `src/{handoff,lib,blocks,collections,forms,catalog,brand,settings,tracking,gift-cards,payments,booking,edit-mode}`. NOT covered: `worker/editor/edit-mode/**`, `worker/try-it/`, and the new `src/pristine`, `src/nudges`, `src/timed` (add globs).
- `test:scripts` = `scripts/*.test.mjs`. In CI it runs only in the non required `change-scope` job; check:process, check:content and check:design do not run in the `check` job either. Run `check:fast` locally.
- New import free modules the Worker reads must be added to the allowed list in AGENTS.md (Architecture) and use `.ts` extensions.

### Playwright

- `playwright.config.ts`: preview server `localhost:4822`, projects `desktop` (1280 by 720, mouse), `mobile` (375 by 812, touch), `desktop-dark` (booking, catalog, gift card only). `retries: 0`, 3 workers on CI, `globalTimeout` 13 min, 30 s per test, `reducedMotion: "reduce"`. `isMobile` is set nowhere.
- `playwright.sheet.config.ts`: chromium and webkit at 390, two sheet specs, not in CI.
- A new `tests/a11y/*.spec.ts` runs in desktop and mobile. CI `a11y` is three shards of about 4 minutes, one file per shard per project; split big suites. For phone only tests `test.skip(testInfo.project.name !== "mobile")`, then `setViewportSize({width:390,height:844})`. `.tap()` throws on `desktop`.

### Opening the editor in specs

Owner editor = real route code over fakes, no hand mocks.

| Helper (SUP) | Does |
| --- | --- |
| `ownerSession(page, context, browserName, pages?, options?)` :131 | rig, `hl_edit` cookie, `routeOwner` :98 |
| `makeRig` :128 | `WE/edit-mode-rig.ts` `makeOwnerRig` :223 |
| `openOwnerDemo(page, browserName, types, options)` :527 | page `/edit-demo` of showcase blocks, adds `/owner/edit/editor.js` |
| `openTryDemo(page, browserName, types)` :541 | same for the demo |
| `openSheet(page, thing, touch, name?)` :326 | waits for the dialog and its late focus |
| `openScreen` :340, `tile(dlg,name)` :337, `sheet(page,name?)` :163 | |
| `startWords` :355, `changeWords` :376 | tile Text or Button, then "Change the words" if shown |
| `press` :148 (tap or click), `activate` :154 (tap, or focus and Enter), `isTouch` :145 | use `press` to count taps |
| `watch`, `expectNoWrites` :391 | demo writes nothing |
| `axeClean` :139, `headline` :299, `showcaseBlocksOf` :493, `blocksHydrated` :16 | |

- Ready signals: owner region "Edit mode" with "No unpublished changes"; demo region "Edit mode demo" with "No changes yet" (then "1 change, only in this tab"). Tap nothing before it.
- Specs never hard code template words (derive with `HEADLINE`, `OTHER_PAGE` and friends).
- Shared owner and demo cases: `registerCases` in `build10-tap-cases.ts` and `build9-tapping-cases.ts`.
- Turn the ask on with `{ ai: {} }`. Demo with AI: serve `tryItEditorJs({..., ai:true, turnstileSiteKey})`, stub Turnstile and `**/api/try-it/ask` (`try-it.spec.ts`, `try-it-sheet.spec.ts`).
- Fake AI `scripted()` (`edit-mode-rig.ts:167`) answers by keyword; `suggestionReply` :109, `planReply` :133, `toolReply` :48, `queue` overrides, `strictKv` option.

### Running browsers in the cloud session (`docs/CLOUD-RUNS.md`)

`npm ci` first. The repo's Playwright wants a newer Chromium than the preinstalled one. Put a throwaway config in the repo root that spreads `playwright.config` and sets `use.launchOptions.executablePath: "/usr/bin/google-chrome"` on each project; run `npm run build`, then `npx playwright test -c <that file> [spec] [--project=mobile]`; DELETE it before committing (it is linted, type checked, not ignored). Never install a browser. WebKit is not available.

### Report script pattern (for `report:taps` and the owner rig)

- Closest model `scripts/handoff-guide.mjs`: `chromium.launch({executablePath: process.env.SHOWCASE_CHROME || "/usr/bin/google-chrome"})`, `startPreviewServer({port:0})` from `scripts/preview.mjs`, a phone context (`hasTouch, isMobile, reducedMotion`), drives `/?try-it` and taps.
- Pure report shape: `marks-report.mjs` (exported `run(outDir)`, "Run npm run build first." and exit 1, main guard) with a `node:test` file.
- A plain `.mjs` cannot import SUP (extensionless TS imports). Put the job flows where both can load them, or let the spec emit numbers. A script test runs without a build or browser.
- Budget tests that need a browser go in `tests/a11y/`. No tap counter exists today.

### Proving visitors get nothing new

`docs/CLOUD-RUNS.md`: build a worktree of main and the branch, build both with `WORKERS_CI=1 WORKERS_CI_BRANCH=main`, compare `out/**/*.html` after replacing the build id and chunk names; `npm run report:changes -- --all --base-out <before>` then `npm run compare:screens`. Lighthouse thresholds (`lighthouserc.cjs`) do not change.

### check:process (`scripts/check-process.mjs`)

- `docs/STATUS.md` at most 150 lines. It is exactly 150 now: move older text to `docs/history/STATUS-history.md` before adding.
- The last plan by file name sort in `docs/superpowers/plans/` at most 150 lines. With names `...build-12-pr<N>.md` only the alphabetically last is checked; keep all under 150. Specs are not capped.
- "For the master" at most 12 non blank lines, no PR numbers.
- Also: `.claude/agents` name a model; PROCESS rules have a Why line; the pre-commit hook runs `check:fast`.

### PRs

Template `.github/pull_request_template.md`: "Needs your eyes:" (AGENTS.md, CLAUDE.md, package.json, README, and here new owner words), "Owner note:" (one sentence). `gh pr` fails in cloud: use `gh api`; queue with `gh api -X PUT repos/huston-logic/site-template/pulls/<n>/ccr/auto_merge -f merge_method=squash`; read checks at `commits/<sha>/check-runs`. `package.json` changes such as `report:taps` go on the eyes line.

## 10 Traps

1. Every `/owner` request shares a limit of 30 a minute per owner, including thumbnails, state, drafts and uploads. A 12 photo batch passes it.
2. A rate limited upload answers HTML, which `upload()` reads as signed out.
3. Suggestions read the saved draft or live words, not the words typed in the open card.
4. Workers KV allows one write per key per second: one write per key per request, or `FakeKv.strict` fails.
5. With the ask box off, the served script must equal `EDIT_SCRIPT` minus the marker (`WE/ask-acceptance.test.ts:453`). A new layer marker must keep this true or the test must be updated on purpose.
6. Tests expect the "Change the words" step: SUP:353, `edit-mode-sheet.spec.ts:79`, `try-it-sheet.spec.ts:79`, `try-it-steps.spec.ts:22`, `edit-mode-askline.spec.ts:231`, `edit-mode-computer.spec.ts:154` and :282, `sheet-screens.spec.ts:270`, `build10-tap-cases.ts:99`, `edit-mode.spec.ts:47`.
7. Tailwind scans test files and `docs/` too, so a utility class name written in a test, a plan or a spec reaches visitors' CSS (`build9-tapping-support.ts`; on 22 December a plan that named a no-wrap class added a 38-byte rule to the production style sheet). Describe a class in words in docs, and compare the style sheet in every production-build proof. `tests/**` is also type checked and linted.
8. A post's body cannot be edited, although the add form says "You can add the rest by tapping the post once it is published."
9. A new gallery item (any new list item) is a copy of the last one, photo and words included.
10. Empty optional fields are not offered, so there is no tap path to add a caption, eyebrow or button.
11. Length refusals for ordinary text come back developer worded.
12. One stale edit blocks all later saves until Discard.
13. While a change publishes, sections, lists, items and pages refuse; text and photos still work.
14. A replaced photo keeps the old alt without saying so.
15. State field `value`s are live values, not draft values (except meta, new sections, added items).
16. The demo defines its own `askRowsOk`, sample box and bar; a change to the first sheet must be checked in both.
17. The rebuild timer needs to get past the early return in `worker/contact.ts` `scheduled`.
18. New `src/` test folders are not picked up by `test:worker`.
19. STATUS.md has no spare lines.
20. Wait for hydration before adding nodes to the page, in the editor and in specs.
