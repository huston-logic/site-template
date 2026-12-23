# Review findings for pr6be (confirmed or unsure after a second reader tried to refute them)

## 1. [important] (code) worker/editor/service.ts:137

**What:** Publishing a `/body` edit to a long post can exceed GitHub's 65,536-character limit on a pull request body. The change list writes the whole old body and the whole new one (change-list-documents.ts:187-189), and pullBody() puts it in the PR body with no cap. Chat edits could already reach this; this branch opens the same path to Edit mode, with posts allowed up to 40,000 letters.

**Scenario:** A live post has 35,000 letters. The owner fixes one typo: POST /owner/edit/draft with pointer /body is accepted, and review shows the change. On publish, openPull sends more than 70,000 characters, GitHub answers 422, and the change is not opened. Every retry fails the same way until the owner discards the edit.

**Suggested fix:** In pullBody(), cut the change list to fit under the limit and add a line saying it was shortened (the full list stays on the proposal). Alternatively, have the body change list show only the parts that differ. Add a publish test with a 40,000-letter body.

**Second reader (confirmed):** Traced end to end. locateBody (drafts.ts ~1035) accepts a whole /body up to 40,000 letters, and the 64 KB request cap (routes.ts:38) only bounds the new body. itemSection (change-list-documents.ts:187-189) prints every part of the old body and every part of the new one. pullBody (service.ts:137) puts proposal.changeList in whole, and github.openPull (github.ts:445) posts it as is. I found no truncation or length check, and no 65,536 limit is mentioned in worker/, src/ or docs/EDITING.md. Two 35,000-letter bodies exceed 65,536 characters. The proposal is deleted only after success, so a retry sends the same oversized body. The one thing not provable from the repo is GitHub's 65,536-character limit and its 422 answer; that is from general knowledge of GitHub. As the finding says, chat edits could already reach this.

## 2. [minor] (code) worker/editor/edit-mode/ask/tidy.ts:75

**What:** The address pattern stops at `)` and `]`, so an address that contains a closing bracket becomes a link to a truncated URL. It also keeps a trailing curly quote or ellipsis as part of the address.

**Scenario:** Notes hold https://en.wikipedia.org/wiki/Bread_(food). Both the notes and the answer are cut to https://en.wikipedia.org/wiki/Bread_(food, so the check passes and the post links to that broken address, followed by a stray ")". Notes holding “https://example.com” in curly quotes record the address with the closing quote. A post that writes the address without it is refused whole, and the 2 credits are kept.

**Suggested fix:** Let the match include brackets, then strip trailing punctuation, curly quotes, the ellipsis, and any closing bracket that has no opening one inside the address. Add both cases to the tidy tests.

**Second reader (confirmed):** ADDRESS in tidy.ts is /https:\/\/[^\s<>"'`*\])}]+/gi, and addressesIn strips only trailing [.,;:!?]. For https://en.wikipedia.org/wiki/Bread_(food) both the notes and the answer give '...Bread_(food', so the 'given' check passes. linked() then makes a link to the truncated address and leaves ')' as text, and linkProblem (validate.ts:135) accepts it as a valid https URL. Curly quotes and the ellipsis are not excluded or stripped, so notes with a curly-quoted address record it with the closing quote. An answer that writes the plain address is not in 'given', so readPost returns null. The paid() helper's comment (ask/service.ts:410) says credits go back only when no answer came, so an unfit answer keeps them. No test in ask-photos-post.test.ts covers either case.

## 3. [minor] (code) AGENTS.md:

**What:** The list of src modules the Worker may import was not updated: drafts.ts and tidy.ts now import src/edit-mode/post-body.ts, and item-forms.ts imports it too. AGENTS.md says to update it when a rule changes. The implementer's report defers this to Task 5.

**Scenario:** A later change checks post-body.ts against the listed modules, finds it missing, and treats the import as a rule break, or adds a non-import-free dependency to it because nothing marks it as Worker code.

**Suggested fix:** Add edit-mode/post-body.ts to the list in the Architecture section, in this PR or before the build 12 docs task is closed.

**Second reader (confirmed):** The Worker import list in the worktree's AGENTS.md ends its edit-mode entries at ai-context.ts, business-state.ts and item-forms.ts. A search for 'post-body' finds no match in AGENTS.md. worker/editor/edit-mode/drafts.ts:11 and ask/tidy.ts:7 import src/edit-mode/post-body.ts directly, and item-forms.ts:6 imports it too. It is a documentation gap with no runtime effect: post-body.ts has only a type import, so it meets the rule's intent. The implementer's report (item 8) knowingly defers it to Task 5, but the plan's Task 5 text names only AGENTS.md's ask-box lines, so the import list could be missed.

## 4. [minor] (security) /home/user/site-template/.claude/worktrees/agent-a64358127f9248aea/worker/editor/edit-mode/ask/tidy.ts:121

**What:** Tidy's rule that an address becomes a link only when the notes hold it can be bypassed. readPost checks addresses in the AI's raw text (line 121), where an asterisk ends the match (ADDRESS, line 75). readPart then removes stray ** marks (line 106) and `linked` finds addresses again in the cleaned text, with no second check. The linked address can differ from the one that was checked.

**Scenario:** The owner pastes notes that contain https://good.example, perhaps with an outsider's email that tries to steer the AI. The AI returns a paragraph with "https://good.example**.other.example/pay". The check sees only https://good.example, which is in the notes, and passes. The unpaired ** is removed, and the post comes back with a live link to https://good.example.other.example/pay, an address the owner never wrote. Nothing is saved until the owner presses Save, and the link's words show the address, so the harm depends on the owner missing it.

**Suggested fix:** Check the finished post as well: after bodyFromNodes, return null if any link href in `body` is not in `given`. Add a test with an unpaired ** inside an address.

**Second reader (confirmed):** I traced this by reading worker/editor/edit-mode/ask/tidy.ts; I did not run it. ADDRESS (line 75) excludes '*', so for "https://good.example**.other.example/pay" the only address check (line 121) sees just https://good.example. That address is in the notes, so it passes. In readPart, nodesFromBody splits only on paired **...** (BODY_MARKS, src/edit-mode/post-body.ts line 19), so the lone ** stays inside one plain run. Line 106 then removes the ** and calls linked(), which matches https://good.example.other.example/pay and makes it an href (line 91). Nothing checks it against `given` again: bodyFromNodes copies the href, and validateFields/linkProblem in src/blocks/validate.ts accepts any valid https:// address with a hostname. The tidy handler in ask/service.ts (lines 484-487) returns the post with no further check. It needs a steered or odd AI answer, and nothing is saved until the owner saves the post, so minor severity fits.
