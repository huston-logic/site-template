# Review findings for PR 3 (confirmed or unsure after a second reader tried to refute them)

## 1. [important] (code-worker) src/edit-mode/capabilities.ts:139

**What:** Jobs whose only destination is the ask line (announcement, booking-days, gift-card-amounts; jobs.ts lines 62, 88, 90) are listed whether or not the ask box is on. SiteView and capabilities() have no ask flag. Turning the ask box on does not help: the notice, booking.json and gift-cards.json are not draft targets (only business, voice, pricing and brand settings are), so the ask cannot make any of these changes. The plan specifies the ask fill-ins, but also says a job is never shown when the site cannot do it and is never a dead end.

**Scenario:** Template default (editor.editMode.ai.enabled false): the owner home card or Quick changes offers 'Put an announcement at the top of the site'. The owner taps it, finishes the prefilled sentence and presses Send, and gets 'That needs the ask box, which isn't on for this site.' 'Announcement' is tier 1, so it is near the top of the list on every site.

**Suggested fix:** Leave a job whose go is {ask} out of the list (and out of 'doable') until something can carry it out: at minimum when the ask box is off (pass an ask flag through SiteFlags and filter in jobsFor, with the Worker, owner page and finish-build supplying it). Since the ask cannot edit these three settings even when on, either drop them until their screens land (PR 4 and later) or have the user accept this gap explicitly.

**Second reader (confirmed):** Traced. capabilities() sets announcement: true always, and neither SiteFlags nor jobsOf (drafts.ts ~2422) carries an ask flag, so jobsFor lists the job on every site. The owner home card also shows it, because it takes the first 4 jobs and announcement is third. quickAsk (layers/quick.ts) only fills the box. Send then reaches `!ASKHOOK` in script.ts (~3533) and says NO_ASKBOX. The document keys in doc-keys.ts are business, voice and pricing, with no notice, booking or gift-cards target, so I found no path for the ask to make these changes even when it is on. Two mitigations: with the ask box off, the same branch also shows 'Send this to Huston Logic' (line.us.hidden = false), so it is not a complete dead end. The plan's Task 1 also explicitly prescribes these {ask} destinations until later PRs, and the screens report lists this as concern 4. It still conflicts with the plan's own rule that a job is never shown when the site cannot do it. Fixing it is therefore partly a scope decision.

## 2. [minor] (code-worker) worker/editor/edit-mode/drafts.ts:2429

**What:** The Worker treats a job left out by quick-changes.json as doable and passes #hl-job=<id> on (tested in edit-mode-quick.test.ts), but the browser looks the id up only in the ordered, filtered state.jobs (quickArrive in layers/quick.ts, `quickJob(wanted.id)`), so the job is silently dropped.

**Scenario:** quick-changes.json is {"jobs":["closed-day"]} and the owner opens a bookmarked /owner/edit?job=new-page. The redirect is /#hl-job=new-page, quickJob returns null, and Edit mode opens with no New page screen and no message.

**Suggested fix:** Choose one rule: either make `doable` use the ordered list (so the Worker drops the job and its test changes), or send the browser the omitted-but-doable jobs so it can run them.

**Second reader (confirmed):** Traced. jobsOf in drafts.ts returns `doable` without the order file, and routes.ts jobFor checks against `doable`, so /owner/edit?job=new-page redirects to /#hl-job=new-page. edit-mode-quick.test.ts asserts this on purpose ('A job the order file leaves out can still be linked to'). In the browser, quickArrive calls quickJob(id), which searches only st.jobs, the ordered and filtered list. It gets null and hits `if (!job) return;` with no message. The closure, list and changes targets are handled separately and are not affected. Impact is small: it needs an order file that omits the job, plus a bookmarked or handwritten link, because the owner home card links only listed jobs.

## 3. [important] (code-script) worker/editor/edit-mode/layers/quick.ts:177

**What:** A pointing job about one kind of section only goes to that section's page when the current page has nothing at all of the generic kind. quickThings limits only 'hiring' (section) and 'replace-pdf' (button). So 'special-offer' (point words) counts every text field, 'price-list-item' counts every price, and 'catalog-piece' counts every price field as well as catalog cards.

**Scenario:** The offer block is on /services and the owner is on / (also the usual landing page of the owner home's ?job= link). They choose 'Run a special offer with a last day'. quickThings returns all the home page's words, so quickAway does not navigate. Every word on / is ringed with 'Tap the words you want to change.', and the offer is not on the page. 'Change a piece for sale or its price' on a page with a price list likewise rings the price list and never goes to the catalog.

**Suggested fix:** In quickThings, limit these jobs to their own section, as 'hiring' already is: special-offer to fields inside [data-block="offer"], price-list-item to [data-block="price-list"], and catalog-piece to the catalog item nodes and catalog section. quickAway then goes to job.where.page. Add a spec that chooses special-offer from a page without the offer.

**Second reader (confirmed):** quickThings (layers/quick.ts:154-169) narrows only hiring and replace-pdf; special-offer (point words) returns every text slot on the page, and price-list-item and catalog-piece return every slot whose pointer ends in /price. quickAway (177) uses job.where.page only when quickThings is empty. So from / with the offer block on /services, it stays on / and quickPoint rings all the words. catalog-piece on a page with a price list likewise rings the price list and never goes to the catalog. The price-list-item part is weaker: price-list is the only library block with a price field, so it goes wrong only on a page whose catalog item marks carry /price.

## 4. [minor] (code-script) worker/editor/edit-mode/layers/quick.ts:255

**What:** When an add job's section has no list and no collection that can show an Add (testimonials only, or a single 'video' section), quickAdd returns early. The section's own screen then has no Back to Quick changes and no way to add. capabilities also takes the first of video, video-grid or video-list in page order, so a single video can be chosen over a video list that can be added to.

**Scenario:** A page has a 'video' section and a later one (or another page) has a 'video-list'. 'Add a video by its link' opens the single video's section screen: no add, Back hidden. In the demo's sample page, 'Add a review' ends the same way.

**Suggested fix:** Before the early return, set sh.quickChild = sh.view and show Back (or open newView, which lists the reason and Send). For video, have capabilities prefer a video-list block for 'where'.

**Second reader (confirmed):** quickAdd calls openSheet(sectionCtx) (246), which clears sh.quickChild, and renderMain hides Back. For testimonials (its only collection kind, no list field) or a single video block (url, title, caption and poster only: no list or collection), the code takes the bare `else return` (255), before quickChild is set and Back is shown. The section screen offers only Move, Hide, Remove, Ask and More. capabilities picks the first block among video, video-grid and video-list in page order, so a single video wins over a later video-list. The owner can still get back through More, then Quick changes, and landing on the part's own screen was a deliberate fallback, so minor is right.

## 5. [minor] (code-script) worker/editor/edit-mode/layers/quick.ts:73

**What:** sh.lastJob is never cleared when the owner then opens a tile under 'Everything else', and the job wins over the tile when focus is restored. Back from the tile's screen moves focus (and the scroll) to an earlier job instead of the tile that was used.

**Scenario:** Open Quick changes, choose 'Change our phone, email or address', tap Back, tap the Style tile, tap Back. Focus lands on the phone job, not on Style. A keyboard user at 1280 loses their place. The existing spec only tests a tile before any job was chosen.

**Suggested fix:** Clear sh.lastJob when a tile is used, for example in the quickView or showView wrapper when sh.tile is set, or prefer sh.tile over sh.lastJob when both exist.

**Second reader (confirmed):** sh.lastJob is cleared only in openSheet (122). addTile (script.ts:2793) sets sh.tile but not lastJob. Back from the tile's screen runs quickView, which sets chosen to the lastJob button (46) and uses sh.tile only when chosen is empty (73). After job, Back, Style tile, Back, focus therefore lands on the earlier job and not on Style. Nothing else resets it.

## 6. [important] (a11y) worker/editor/edit-mode/layers/quick.ts:167

**What:** Keyboard alone (WCAG 2.1.1): the 'Change a piece for sale or its price' job rings catalog cards that cannot be focused or activated. The card `li[data-hl-doc]` has no tabindex and no `data-hl-f` (src/components/hl/CatalogCard.tsx:56-93). Its only focusable is the name link.

**Scenario:** Catalog editing is on. On the catalog grid, a keyboard user picks the job. The list closes and 'Tap the price you want to change.' appears. quickPoint finds no tabindex on the first card, so focus goes to the hidden 'Editing' heading in the bar, after the cards. Tabbing to a card's link and pressing Enter runs fullNavigation (script.ts onTap: detail 0, link, no data-hl-f), which leaves the page instead of opening the piece's screen. The path through the Catalog tile still works.

**Suggested fix:** For catalog-piece, open the existing Catalog screen (catalogView) instead of pointing. This also gives screen reader users a list rather than visual rings.

**Second reader (confirmed):** quickThings (quick.ts:167) returns the li[data-hl-doc^='item:catalog/'] cards. CatalogCard.tsx:56-93 gives the li no tabindex and no data-hl-f; tabindex is only added to slots by makeEditable/makePhotoSlot, and collect() builds slots only from [data-hl-f]. So quickPoint (quick.ts:305) falls back to ui.heading in the bar, whose host is appended at the end of body. Enter on the card's name link gives a click with detail 0 and no data-hl-f ancestor, so onTap (script.ts:2760) calls fullNavigation and leaves for the piece's page instead of opening the piece screen. No spec covers it: the sample site has no catalog. The Catalog tile under 'Everything else' still works by keyboard, so there is another route.

## 7. [minor] (a11y) worker/editor/edit-mode/layers/quick.ts:294

**What:** The pointing line stays above the bar until the next click, but the scroll padding ignores it (WCAG 2.4.11 Focus Not Obscured). fitBody (script.ts:1301-1305) counts only ui.bar.offsetHeight, and .over is absolutely positioned above the bar. Confirm in a rendered page.

**Scenario:** A keyboard user at 320 px or 200% zoom picks 'Fix or change some words' and Tabs down the page. A one-line editable field scrolled into view just above the bar can sit completely behind the 'Tap the words you want to change.' pill, which wraps to about two lines.

**Suggested fix:** While quick.point is set, add ui.over.offsetHeight to documentElement scrollPaddingBottom in fitBody.

**Second reader (confirmed):** fitBody (script.ts:1301-1305) sets scrollPaddingBottom to bar + dock only. ui.over is position:absolute; bottom:100% (script.ts:899), so its height is not in ui.bar.offsetHeight, and ui.point is an opaque pill inside it. Tab does not call quickEnd (only a click, or opening a sheet or thing, does), and there is no focus handler that scrolls page fields clear. A short one-line field just above the bar can therefore be focused behind the pill. Traced in code only, not rendered: how often it is fully hidden depends on field width and position, and at 320px the text may fit on one line rather than two.

## 8. [minor] (a11y) worker/editor/edit-mode/layers/quick.ts:90

**What:** On the Quick changes screen the ask box shows 'Say it in a sentence…' but its accessible name is still 'Ask for a change' (WCAG 2.5.3 Label in Name; the placeholder is the only visible label).

**Scenario:** A voice control user says 'click Say it in a sentence' and nothing is selected.

**Suggested fix:** In the showView wrapper, set line.label.textContent along with the placeholder so the name contains the visible words on this screen, and restore LINE_LABEL elsewhere. Update the spec's getByRole name to match.

**Second reader (confirmed):** The showView wrapper (quick.ts:90) changes only the placeholder to 'Say it in a sentence…'. line.label stays LINE_LABEL 'Ask for a change' (script.ts:3230, 3256); only lineLabel() changes it, and that is not called here. The label has class 'sr' (visually hidden), so the only visible words are not in the accessible name. Minor: whether a placeholder counts as a visible label under 2.5.3 is debatable, but the mismatch is real.

## 9. [minor] (a11y) worker/editor/owner-page.ts:507

**What:** The owner home card's last link is named only 'More' (repo rule: descriptive link text). WCAG 2.4.4 is still met through the card heading.

**Scenario:** A screen reader user opening the list of links hears 'More' with no idea that it opens the whole list of jobs.

**Suggested fix:** Give the link words that name its destination. COPY IDEA (not for code): 'More things you can do', which the editor already uses.

**Second reader (confirmed):** owner-page.ts:507 renders link('/owner/edit?job=list', 'More'), and link() (line 497) adds no aria-label or hidden text, so the accessible name is just 'More'. The repo rule in AGENTS.md asks for descriptive link text. Note that the PR 3 plan (line 72) specifies the word 'More', so this is a wording choice made in the plan, not an implementer slip; the card heading gives context.
