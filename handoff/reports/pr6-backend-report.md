# Build 12, PR 6: back-end report

Status: DONE, with concerns (listed at the end).
Worktree: `/home/user/site-template/.claude/worktrees/agent-a64358127f9248aea`
Branch: `worktree-agent-a64358127f9248aea`, based on 84d3b64 (#126). Not pushed.

| Commit | What |
| --- | --- |
| 5b18b45 | Photo rules (`src/pristine/photo.ts`, `focus.ts`), and `"src/pristine/*.test.ts"` in `test:worker` |
| 9701792 | JSON slow-down answer past the owner rate limit |
| 1836122 | Post body: rules, document field, draft route, 64 KB cap, page mark, demo global |
| e6ffa52 | `ask/describe` and `ask/tidy` |

## What I built

- **Photo rules**, with the plan's signatures. In `pickFocus`, `energy` is rows from the top, and `face` is in fractions of the photo (0 to 1), not pixels. A side must hold 2% more energy than the middle to be chosen, so a photo with no clear subject stays centered.
- **`src/edit-mode/post-body.ts`**: `bodyFromNodes`, `nodesFromBody`, `bodyProblems`, plus `sameBody`.
- **`/body` as a document field** of a live post: kind `body`, changed whole, one `set`, one row, one Undo step.
- **The body mark** (`field("/body")`) on the post body's own element in `PostBody.tsx`.
- **The JSON slow-down** and **two metered AI routes**.
- **`window.HLPristine`** in the demo's `editor.js`: `scaleFor, tooSmall, shapeRatio, pickFocus, energyOf, bodyFromNodes, nodesFromBody, bodyProblems` (`pristineScript()` in `scripts/brand-judge.mjs`).
- `script.ts`, `ask-script.ts` and `try-it/script.ts` are unchanged.

## Shapes, for the screens' builder

### State answer
`GET /owner/edit/state?path=/blog/<slug>&docs=item:posts/<slug>`: the body is in `docs[n].body`, NOT in `docs[n].fields`:

    { "key": "item:posts/<slug>", "fields": [ ... ],
      "body": { "pointer": "/body", "kind": "body", "label": "Post body", "required": true,
                "maxParts": 200, "maxChars": 40000, "value": BodyPart[] } }

- `value` is the live value. Overlay `draft.edits` as for other fields.
- The demo's `/_try-it/docs.json` entries carry the same `body` key.
- Why it is apart: today's script treats every field that is not text as a photo. In `fields`, the whole body would have become a button named "Change photo: Post body".

### A `/body` edit
`POST /owner/edit/draft { "page": "item:posts/<slug>", "pointer": "/body", "value": BodyPart[] }`

- 200: `{ ok: true, count, history }`. 400: `{ ok: false, message, problems: string[] }`. 413 over 64 KB.
- Row text "Post body changed". Take back: `revert { page, pointer: "/body" }`. Undo label: "post body on posts/<slug>".
- Saving the same words written another way (`["Words."]` and `"Words."`) counts as no change.

### A new post
`POST /owner/edit/layout { action: "add-doc", kind: "posts", values: { title, description, body, image? } }`

- `body` may be the old first-paragraph string or a `BodyPart[]`. `image` is `{ src, alt, focus? }`. Up to 64 KB.
- `description` is still required. See concern 1.

### Nodes
- A level 3 heading in an older post comes back as `{ kind: "h", level: 3, runs }`. Keep `level` on the node, or saving turns it into a level 2 heading. A new heading needs no `level`.
- `p` and `h` hold one line in `runs`; lists hold one entry per item.
- Empty paragraphs and empty list lines are dropped. An empty heading or empty list is kept, so `bodyProblems` can name it.
- Non-breaking spaces from an editable box are not converted. The screen should do that.

### Describe
`POST /owner/edit/ask/describe { "uploads": ["<id>", ...] }`, 1 to 6 ids, 1 credit.
200: `{ ok: true, outcome: "done", message, descriptions: [{ id, alt }], credits }`, in the order asked. A photo missing from `descriptions` keeps its empty box.

### Tidy
`POST /owner/edit/ask/tidy { "title"?: string, "notes": string }`, 2 credits.
200: `{ ok: true, outcome: "done", message, post: { title, summary, body }, credits }`

### Failures, both routes: `{ ok: false, outcome, message, credits? }`

| HTTP | outcome | Credits |
| --- | --- | --- |
| 200 | `unusable` | kept (the AI answered) |
| 400 | `refused` | none taken (`credits` is absent for a malformed body) |
| 429 | `no-credits` or `too-fast` | none taken |
| 502 | `unavailable` | given back |

### Slow-down
Any `/owner/**` request whose `accept` includes `application/json`: 429 `{ ok: false, wait: 1..60, message }` plus `retry-after`. The editor's `api()` and its upload request both send that header. Tell it from the ask routes' 429 by `wait`; those have `outcome` instead.

## Worst-case cost per call, at the prices in contract.ts

Counted as docs/EDITING.md does: 3 characters a token, about 790 tokens a photo, 25% extra on the cached part. Text sizes were measured with a 6,000-character voice guide.

- **Describe**: system 7,000 + message 1,400 + tool 600 = 9,000 characters = 3,000 tokens; + 6 x 790 = 4,740; + 630 for the cache write = about 8,400 in, 1,000 out.
  - Haiku: 8,400 x $0.10/1M + 1,000 x $0.50/1M = $0.00084 + $0.0005 = **$0.0013** (1 credit).
  - Sonnet: 8,400 x $2/1M + 1,000 x $10/1M = $0.0168 + $0.010 = **$0.027**.
- **Tidy**: system 7,950 + message 8,630 + tool 1,090 = 17,700 characters = 5,900 tokens; + 750 for the cache write = about 6,650 in, 4,000 out.
  - Haiku: $0.00067 + $0.0020 = **$0.0027** (2 credits).
  - Sonnet: $0.0133 + $0.040 = **$0.053**.

Per credit, both are below a worst-case small ask ($0.0041 Haiku, $0.082 Sonnet), so the month's worst case does not rise.

## Every owner-facing sentence

From the brief, verbatim:
- "A post needs some words." / "A heading can't be empty." / "A list needs at least one line."
- "This post is too long: it has 41,200 letters and fits 40,000."
- "Post body changed"
- "The assistant couldn't describe these photos. Write a few words for each."
- "That's too long to tidy in one go. Tidy it in two parts."
- "The assistant's post didn't fit your site's rules. Try again, or write it by hand."

Mine, for "Needs your eyes":
- "Say which photos to describe."
- "Up to 6 photos can be described at once."
- "One of those photos isn't in your uploads any more. Add it again."
- "Type your notes first, then tidy them up."
- "A title can have at most 90 letters."
- "Read these, and change any that aren't right."
- "Here is your post. Read it through before you save it."
- "This uses 2 asks and you have 1 left this month. Nothing was spent."
- "This uses 2 asks and you have 1 left today. They renew tomorrow. Nothing was spent."
- Labels: "Post body", "A quote", "A photo"

Reused as they were: the used-up, too-fast and could-not-be-reached sentences, "That wasn't understood.", and "Slow down for a minute, then try again."

## Tests

- `npm run check`: exit 0. 2,626 worker and src tests and 1,059 script tests pass.
- Browser, the five spec files asked for: 104 passed, 4 skipped, 0 failed, no re-runs.
- `npm run report:marks`: no mark wraps another.
- Call budget (limit 25, cold cache): describe with 6 photos 9 calls, tidy 9, a `/body` draft 5. Describe and tidy each make exactly one AI call.
- Test-first evidence:
  - Photo rules, `post-body.ts` and the slow-down: tests written first and seen failing.
  - Post body through the Worker: the test file was written after the field and draft code and before the 64 KB cap and the new-post change. The tests for those two failed first.
  - **Describe and tidy: tests were written AFTER the code**, not first as asked. They passed on their first run, so I never saw them fail.
  - The mark-report, demo-documents and `HLPristine` tests were written together with their code.

## Production-build comparison

- Against my own base the build is identical: all four lists empty (`head-out-pr1`, and main at b20826d).
- `prodcmp.sh` itself reports a style sheet difference, 58,738 bytes in main and 57,433 in mine. PR 4b (#127, 42397e9) merged to main while I worked and the script rebuilt its baseline from it. The larger sheet is the same file as PR 4b's own build.
- I did not merge 42397e9. A dry-run merge has no conflicts. Run the comparison again after merging.

## Decisions

1. **Slow-down `message`**: added to the brief's shape. Several places in today's script show `res.message` directly and would have had nothing to say.
2. **Slow-down `wait`** is the time to the next clock minute. Cloudflare's limiter does not say when its window resets, so a retry may get a second 429; the screen should wait again.
3. **New post with a whole body and photo** (`src/edit-mode/item-forms.ts`): not named in my scope. The plan's 64 KB for `add-doc` has no use without it, and an unpublished post can't be edited afterwards.
4. **Usage**: a usable describe or tidy counts as "done". A new ending kind would not show in the owner page's sentence, which lists four fixed kinds. (A suggestion records no ending today.)
5. **Links from tidy**: an https address becomes a link only if the notes hold exactly that address. A post naming any other https address is refused whole.
6. **Describe sends the voice, not the business facts**, to avoid guessed names. File names are never sent.
7. **Credits are checked before photos are resized**, so an owner without credits costs nothing.
8. **Notes too big for the 16 KB request limit** get the "too long to tidy" sentence, not the generic one.
9. **Commit attribution** names Claude Opus 5.6, the model that wrote this, as my session's instructions say. The brief said Fable 5.2.

## Concerns

1. **No Summary box in the plan's post screen, but a post needs a summary.** Tidy returns one. A post written by hand has none, and `add-doc` answers `Fill in "Summary".` The screens need a box or a rule for filling it.
2. **The owner's real editor has no copy of the photo and body rules.** `HLPristine` is only in the demo's script, because the Worker can't read files to build it. The layer builder must get these functions into the owner's `editor.js`.
3. **Some body problems still come back in the site check's own wording** (a heading over 120 letters, a list item over 500, a link to a missing page). Only the four sentences above are owner-worded.
4. **"Add no facts" is only an instruction to the AI**, apart from web addresses, which are checked in code. The owner has to read the post.
5. **Neither AI call has been tried on the real service.** Only the fake AI was used, so wording quality and schema acceptance are unproven.
6. **40,000 letters in a non-Latin script can pass 64 KB**, and 6,000 letters of notes can pass 16 KB. Both are refused as too big.
7. **`/_try-it/docs.json` now holds every live post's body**, so it grows with the blog. Only the demo loads it.
8. **Docs are not updated** (Task 5): AGENTS.md's list of modules the Worker may import needs `edit-mode/post-body.ts`; docs/EDITING.md needs both asks, their costs and the log events `describe_no_answer`, `describe_unusable`, `describe_failed`, `tidy_no_answer`, `tidy_unusable`, `tidy_failed`.

The batch form of `add-item` is not built, as instructed.

# Fix round 1

Main (42397e9) merged without conflicts in b098d7e. All four findings are fixed. This section replaces what the report above says about the change list, tidy's address rule (decision 5), and AGENTS.md in concern 8.

| Commit | What |
| --- | --- |
| b098d7e | Merge of main |
| debf1ec | Finding 1 |
| 1e4c84f | Findings 2 and 4 |
| b23ec8a | Finding 3 |

## Finding 1: a long post could not be published

- **Change list** (`change-list-documents.ts`, `bodyChanges`): a changed body lists only the parts taken out, added or changed, in order. A part over 300 letters is cut with "…" around the change, not from its start, so a typo deep in a paragraph is visible. If some changed words are still cut off, one line says so. A new post is still listed whole.
- **Pull request body** (new file `worker/editor/pull-body.ts`): capped at 60,000 UTF-16 code units for every change, chat edits included. A longer list is cut at a whole row and says so.
- Tests:
  - `edit-mode-post-body.test.ts`: "one typo fixed deep in a 40,000-letter post publishes with a short list that shows the typo".
  - `change-list-body.test.ts`: 5 tests (order, moves, links, cutting, no change in words).
  - `pull-body.test.ts`: 4 tests (fits whole, cut at a row and counted in code units, longest "yes" and fence, exactly the cap).
  - `collections-acceptance.test.ts`: the chat test that expected the whole old and new body now expects only the changed part.

## Findings 2 and 4: tidy's address rule

- One function (`addressesIn`) reads addresses in the notes and in the post. It allows brackets, and drops trailing punctuation, quotes, the ellipsis, bold marks and a closing bracket the address did not open.
- The FINISHED post is judged, after the words are cleaned: every link, and any address written out in the title, summary or a heading, must be one the notes hold.
- `readPost` returns `"stray-address"` for this case, not null as the ruling said, so the route can tell it from a post that breaks a rule.
- **Credits: yes, both go back** when the answer is withheld for this reason. The meter could already do it on this path. The month's tokens and dollars still count the call, and the 4-a-minute cap still applies. A post that breaks one of the site's other rules keeps its 2 credits, as before.
- Tests in `ask-photos-post.test.ts`: "an address with brackets links whole, and one in curly quotes or before an ellipsis is the plain address", and "a post with an address the notes do not hold is refused whole, however it is written, and both credits come back".

## Finding 3: AGENTS.md

`edit-mode/post-body.ts` is in the Worker import list. **AGENTS.md belongs on the PR's "Needs your eyes" line.** `package.json` does too (the new test folder).

## New or changed sentences

- Tidy, withheld answer: "The assistant added a web address that isn't in your notes, so its post wasn't used and no asks were spent. Try again, or write it by hand."
- Change list rows: "Takes out part 3 (quote): …", "Adds part 4 (numbered list): …", "Part 2 (paragraph), was: …", "Part 2 (paragraph), now: …". They sit under "Post:", which replaces "Post, was:" and "Post, now:".
- Change list, when changed words are cut off: "Some changed words are cut short here with "…": offer the owner the preview link."
- Change list, when a body is only written another way: "No words change."
- Pull request (seen on GitHub, not in the editor): "This list was shortened to fit. The full change is on this pull request's page, under Files changed."

The last one differs from the ruling's "the full list is on the change's page": the stored list is deleted after publishing, so GitHub's Files changed tab is where the whole change can be read.

## Checks

- Every new test was written first and seen failing, then passing.
- `npm run check` on b23ec8a: exit 0, 2,659 + 1,059 tests pass. Run once, before the cut-off; the worktree has not changed since, so I did not repeat it.
- Browser, `edit-docs.spec.ts`: 10 passed, on the same commit.
- `prodcmp.sh` was not run again after the merge.

## Concerns

1. **An owner can approve changed words the list cuts off.** When that happens the list says so, but "offer the owner the preview link" is written for the AI app, and Edit mode's review makes a preview only for brand changes. The screens' builder may want to show the whole post there.
2. **A withheld tidy answer is billed to us but free to the owner.** Repeats are limited by the 4-a-minute cap and the workspace's spend limit, not by credits (at most about $0.003 a call on Haiku, $0.053 on Sonnet).
3. GitHub's 65,536 limit comes from the finding and general knowledge; it was not tested against GitHub.
