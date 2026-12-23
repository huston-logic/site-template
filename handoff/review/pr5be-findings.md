# Review findings for pr5be (confirmed or unsure after a second reader tried to refute them)

## 1. [important] (code) /home/user/site-template/.claude/worktrees/agent-ab6ebcd94cb145cf5/worker/try-it/ask.ts:128

**What:** The demo ask box and demo suggestions fail on any page that has a filled date field. `editableFields` now emits `date` fields, `tryItPage` (src/edit-mode/try-it-pages.ts, via `blockFields`) writes them into the demo's page files, but `readPage` accepts only `text` and `image` and returns null for the whole page on anything else (line 130).

**Scenario:** A live page has an `offer` section with `endsOn: "2026-12-26"`, and the demo ask is on in production. Any ask or suggestion on that page, about the headline or any other section, answers 400 "That page can't be changed here." Before this branch it worked.

**Suggested fix:** In `readPage`, skip `date` and `datetime` fields (`continue`) instead of returning null. Add a `worker/try-it` test with a page file that holds a date field.

**Second reader (confirmed):** Traced from build to answer. src/edit-mode/fields.ts walk() now pushes `date`/`datetime` fields that hold a string (lines 55-57), and the offer block's `endsOn` is a `date` (src/blocks/library/offer/definition.ts:14). tryItPage maps blockFields with no kind filter, and scripts/finish-build.mjs writes that JSON to _try-it/pages. In worker/try-it/ask.ts, readPage accepts only `text` and `image` and otherwise returns null for the whole page. loadPage then returns null, and both the ask (line 367) and the suggestion (line 465) paths answer 400 noPage, before any section is looked at. The isAskable filter exists only in the later prompt.ts and plan.ts, so it does not help. The main checkout's fields.ts has no date handling, so this is new on this branch. It needs a live page with a filled date field and the demo ask on.

## 2. [minor] (code) /home/user/site-template/.claude/worktrees/agent-ab6ebcd94cb145cf5/worker/editor/edit-mode/drafts.ts:2084

**What:** `change-doc` on an added review needs no consent tick, so the words and the name the owner vouched for can be replaced without one. `consent` is checked only in the `add-doc` branch; the routes pass it for `change-doc`, but `changeDoc` ignores it.

**Scenario:** Reviews are on. `add-doc` a review with `consent: true` (quote "Great bread.", name "Jo Park"), then `change-doc` with a different quote and a different name and no `consent`. It is accepted and publishes a review nobody ticked for. The implementer's report records this as a decision, but design 7.7 says Save needs the ticked box and the form is reopened by the same flow.

**Suggested fix:** In `changeDoc`, for `testimonials`, refuse with `CONSENT_WHY` unless `input.consent === true` whenever `quote` or `name` differs from the added item (or on every change).

**Second reader (confirmed):** The scenario holds in the code. routes.ts:164 passes `consent`, but itemSave sends `change-doc` straight to changeDoc (drafts.ts 2071-2099), which never reads input.consent. The only CONSENT_WHY check is in the add-doc branch (drafts.ts:2786). changedItem replaces quote and name with whatever is sent, so a fully different review is saved in the draft without a tick. edit-mode-pr5.test.ts:291 changes a review's name with no consent and expects 200. Caveat on severity: this is a recorded decision (report line 22), and the plan's change-doc interface lists no `consent`; the plan requires it only for add-doc. Design 7.7 ('Save needs a ticked box') and the plan's reopened form with Save off until ticked support the finding, but the server rule for changes is not stated outright. Minor is the right level.

## 3. [important] (security) /home/user/site-template/.claude/worktrees/agent-ab6ebcd94cb145cf5/worker/try-it/ask.ts:130

**What:** The demo ask route now rejects every page that has a date field. This branch makes `editableFields` return `date` and `datetime` fields. `tryItPage` (src/edit-mode/try-it-pages.ts:69) writes them unfiltered into /_try-it/pages/<file>.json. `readPage` accepts only `text` and `image` fields and returns null for the whole page on anything else. This is an availability regression, not a security hole, and it fails closed. Found by reading the code; I ran nothing.

**Scenario:** A site has `tryIt.ai` on and a live page with an offer section that has a last day (`endsOn`). A visitor opens that page with ?try-it and asks for a shorter headline, or taps a suggestion. `loadPage` returns null, so every ask and suggestion on that page answers 400 "That page can't be changed here.", even when it is about a different section. Before this branch the date field was not in the file and the ask worked.

**Suggested fix:** In `readPage`, accept `date` and `datetime` fields; `buildPrompt` already leaves them out through `isAskable`. In `draftEditsOf`, skip an edit on a date field instead of refusing the request, because `editFits` returns false for dates and one changed day in the tab would make every later ask a 400. Add a try-it ask test with an offer that has `endsOn`.

**Second reader (confirmed):** Traced by reading. editableFields (src/edit-mode/fields.ts, case date/datetime) now emits date fields. tryItPage (src/edit-mode/try-it-pages.ts) maps blockFields unfiltered, and scripts/finish-build.mjs writes that page JSON as is. The offer block has endsOn as a date field, so a live page with a last day carries kind "date". readPage in worker/try-it/ask.ts accepts only text and image and returns null for the whole page otherwise. loadPage then returns null, and both the ask path (lines 366-367) and the suggest path (464-465) answer 400 "That page can't be changed here." The isAskable filters are only in prompt.ts and plan.ts, which run after readPage, so nothing prevents it. The copy of fields.ts in the main checkout has no date case, which supports this being a regression from this branch. The report's list of demo gaps does not mention it. The second part also holds: editFits returns false for dates, so draftEditsOf would refuse a changed day even once readPage is fixed.

## 4. [minor] (security) /home/user/site-template/.claude/worktrees/agent-ab6ebcd94cb145cf5/src/pristine/price.ts:26

**What:** `parsePrice` misreads an amount that starts with a decimal point when the currency sign comes after it or there is no sign. `AMOUNT_RE` starts at the first digit, so the point ends up in `before` and the cents are read as whole units. `$.50` is correctly refused (null), but `.50 €` and `.50 each` are not.

**Scenario:** A price-list item holds ".50 €". That field's word is always Price because of its name. `parsePrice` returns before ".", number 50, after " €". When the planned price card uses it, the box shows 50. The owner types 45, and `formatPrice` writes ".45 €", so the site shows 45 cents instead of 45 euros. No screen calls `formatPrice` yet, so nothing is wrong on a live site today.

**Suggested fix:** Return null when `before` ends with a full stop or comma directly against the digits, and add ".50 €" and ".50 each" to the null table in price.test.ts.

**Second reader (confirmed):** I ran the module on these inputs. parsePrice(".50 €") returns before ".", number 50, after " €", and formatPrice with 45 gives ".45 €". ".50 each" and a bare ".50" misparse the same way, while "$.50" returns null. No guard checks for a point directly before the digits, and price.test.ts has no such case. The field named price gets the word Price by name (owner-words.ts line 62), so isPrice's stricter PRICE_BEFORE_RE does not protect it. Impact is latent: formatPrice has no caller outside its own module and test, so minor is the right severity.
