# Edit mode build 12, PR 6: many photos at once, and a whole post

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]` boxes.

**Goal:** A gallery takes many photos in one go, each turned upright, scaled, cropped around its subject and described.
A whole blog post is written in the editor: title, photo and a body with headings, bold, lists and links, with "Tidy it
up" for rough notes.

**Architecture:** What can be judged without a browser is import-free (`src/pristine/photo.ts`, `focus.ts`, the post
body's rules in `src/edit-mode/post-body.ts`); the browser's part is two editor layer files with demo twins. The Worker
gains a batch form of `add-item`, a JSON slow-down answer, `/body` as a document field, and two metered AI routes.

**Spec:** `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md`, sections 7.3, 7.4, 8.3 (photo rows) and 9, and
the code map (uploads and photos; the ask box; traps).

## Global constraints

- AI only by a button the owner presses, through the meter: **Describe them for me** costs 1 ask per call of up to 6
  photos; **Tidy it up** costs 2. `take` before the call, `refund` only when no answer came; `askKey`; the 4-a-minute
  cap; one KV write per key per request (`within`, `RequestKv`). Both use the site's `model`. Typing, choosing photos and
  saving never call AI.
- What the AI returns is data: a description passes the alt rules (`src/blocks/validate.ts`) or is dropped and its box
  left empty; a tidied post passes the posts collection's rules or the whole answer is refused in plain words. The
  owner's notes are sent inside a data tag and the AI is told never to add facts.
- Photos: the upload route, its limits and its checks are unchanged; SVG is never taken; the 30-a-minute owner limit
  stays. Nothing new is stored: a scaled copy replaces the original only in the upload.
- The demo uploads nothing and calls no AI: prepared answers marked "Sample".
- The 25-call budget holds for every new route. A production build with Edit mode off is unchanged.
- Exact owner words are in this plan; list them in the PR under "Needs your eyes".

## Review focus

- 12 photos into a gallery that has room for 4: the first 4 are added and one line says so.
- A photo the browser cannot read (HEIC in Chrome): uploaded as it is, cropped at the middle, no small-photo check.
- A slow-down answer in the middle of a batch: the batch waits and goes on; the owner never sees "sign-in has run out".
- A post written by chat with a quote and a photo in its body: opening and saving it keeps both.
- Notes longer than 6,000 letters; a tidy answer that fails the rules; no credits left; the AI not answering.

---

### Task 1: Photo rules

**Files:** Create `src/pristine/photo.ts`, `photo.test.ts`, `src/pristine/focus.ts`, `focus.test.ts`.

**Interfaces (produces):** `scaleFor(width: number, height: number, longest = 2000): { width: number; height: number } |
null` (null when already small enough); `tooSmall(photo: { width; height }, slot: { width; height }): boolean` (after
covering the slot's shape, fewer pixels than the slot's size on the page); `shapeRatio(shape: ImageShape): number`;
`pickFocus(energy: readonly number[][], photoRatio: number, slotRatio: number, face?: { x; y; w; h }): ImageFocus` (the
one of center, top, bottom, left, right whose crop window holds the most energy, or the face's centre when given;
center when the shapes match within 5%); `energyOf(pixels: Uint8ClampedArray, width: number, height: number, cells =
12): number[][]` (edge strength per cell).

- [ ] Tests first: a subject at the top of a tall photo in a wide slot gives `top`; at the right of a wide photo in a
  tall slot gives `right`; a flat picture gives `center`; a face wins over energy; `scaleFor(6000, 4000)` is 2000 by
  1333; `tooSmall` at the edge. Then implement. Commit.

### Task 2: The Worker

**Files:** Modify `worker/editor/edit-mode/lists.ts` and `drafts.ts` (`add-item` takes `items: content[]` as one step:
"Added 5 photos to Gallery"; more than fit: the first that fit, and the answer says how many), `worker/editor/owner-routes.ts`
(a request with `accept: application/json` past the limit gets `429 { ok: false, wait: <seconds> }`), `src/edit-mode/doc-fields.ts`
and `drafts.ts` (`/body` on a post: a whole value, checked by the collection's rules, rows "Post body changed"; the
draft route takes up to 64 KB for this pointer and for `add-doc` of a post), `worker/editor/edit-mode/routes.ts`. Create
`worker/editor/edit-mode/ask/describe.ts`, `tidy.ts` and tests; modify `ask/contract.ts`, `service.ts`, the rig's fake
AI, `worker/editor/call-budget-routes.ts`.

**Interfaces (produces):** `POST /owner/edit/ask/describe { uploads: string[] }` (1 to 6 ids from the owner's inbox;
each sent at 768 px or less as the plan call sends photos) answers `{ ok: true, descriptions: { id: string; alt: string
}[], credits }`; strict tool `describe_photos`. `POST /owner/edit/ask/tidy { title?: string; notes: string }` (notes 1
to 6,000 letters, else "That's too long to tidy in one go. Tidy it in two parts." before any charge) answers `{ ok:
true, post: { title: string; summary: string; body: BodyPart[] }, credits }`; strict tool `write_post`; about 4,000
tokens out; a 60 second wait.

- [ ] Tests first on the rig: credits taken and refunded as the constraints say; a bad description dropped; a bad post
  refused with the credits kept (the AI answered) and the sentence "The assistant's post didn't fit your site's rules.
  Try again, or write it by hand."; the batch add as one Undo step; the JSON slow-down; budget scenarios. Implement.
  Commit.

### Task 3: Many photos

**Files:** Create `worker/editor/edit-mode/layers/photos.ts` (spliced at `/*HL_PHOTOS*/`),
`worker/editor/edit-mode/try-it/layers/photos.ts`, `tests/a11y/edit-mode-photos.spec.ts`, `try-it-photos.spec.ts`.
Modify `script.ts` (the marker; Choose a photo and a gallery's Add go through the layer; `upload` waits on a JSON
slow-down), `scripts/brand-judge.mjs` (flatten `src/pristine/photo.ts` and `focus.ts`), `routes.ts`, `editor-js.ts`.

**Behaviour and words:** a gallery's Add is "Add photos" and its chooser takes many. For each photo: read it upright
(`createImageBitmap` with `imageOrientation: "from-image"`), scale a file over 2 MB with `scaleFor` (JPEG, quality
0.85) where the browser can read it, measure `energyOf` on a small copy and `pickFocus` for the slot's shape. Uploads
go one at a time under "Adding photo 5 of 12". Then one screen, "Your new photos": each photo cropped as it will show,
with "What does this photo show?" and a box (200 letters); a small photo carries "This photo is small and will look
blurry here." with **Leave it out**; with the ask box on, **Describe them for me** and "uses 1 ask for up to 6
photos"; **Save** (off, with its reason, until every box has words: "Each photo needs a few words for people who can't
see it."). Too many: "This gallery holds 12 photos. The first 4 were added." One photo through **Choose a photo** uses
the same steps; a small one is not saved at once: the sheet says the line with **Use it anyway** and **Choose
another**. In the demo nothing is uploaded and **Describe them for me** fills "Sample: a photo of our recent work" for
each, marked "Sample".

- [ ] Specs first (owner rig and demo; phone, and 1280 by keyboard): six photos in three taps; the crop follows the
  subject (a test photo with its subject at the top); a small photo's line; too many; a slow-down; Describe them for me
  costs one credit and Save none; axe clean. Then implement. Commit.

### Task 4: A whole post

**Files:** Create `src/edit-mode/post-body.ts`, `post-body.test.ts`, `worker/editor/edit-mode/layers/post.ts` (spliced
at `/*HL_POST*/`), `worker/editor/edit-mode/try-it/layers/post.ts`, `tests/a11y/edit-mode-post.spec.ts`,
`try-it-post.spec.ts`. Modify `src/components/hl/PostBody.tsx` (`field("/body")` on the body's own element),
`src/edit-mode/item-forms.ts` (the post form's help line goes), `script.ts` (the marker; a tap on a post's body, "Add a
post" and the Quick changes job open the screen), `src/edit-mode/jobs.ts` (`write-post` goes to `{ screen: "post" }`).

**Interfaces (produces):** `bodyFromNodes(nodes: readonly BodyNode[]): BodyPart[]` and `nodesFromBody(body: readonly
BodyPart[]): BodyNode[]`, `type BodyNode = { kind: "p" | "h" | "ul" | "ol"; runs: { text: string; bold?: boolean;
href?: string }[][] } | { kind: "fixed"; part: BodyPart; label: string }` (a quote or a photo is `fixed` and round-trips
untouched); `bodyProblems(body): string[]` in owner words.

**Behaviour and words:** the screen "Write a post" (or "Change this post") fills the sheet's full height: **Title**
(90 letters), **Photo** ("Choose a photo", optional), then the body, a box that shows the words as they will look, with
four buttons above it: **Heading**, **Bold**, **List**, **Link** (Link asks "Where should it go?" with the site's pages
and an https box). Enter starts a paragraph. Pasted words come in plain. The microphone types into the body. A quote or
a photo from an older post shows as a grey row ("A quote", "A photo") with **Move up**, **Move down**, **Remove**. With
the ask box on: **Tidy it up** and "uses 2 asks: turns your notes into a post in your site's voice"; after it, the post
is in the boxes with **Put my notes back**. **Save** makes one change ("New post: <title>", or "Post body changed"). In
the demo **Tidy it up** gives a prepared post marked "Sample".

- [ ] Tests first for `post-body.ts` (round trips, the fixed parts, the problems), then specs (owner rig and demo): a
  post with a heading, bold, a list and a link saved as the right parts; an old post's quote kept; Tidy it up costs two
  credits, Put my notes back; by keyboard at 1280; axe clean. Then implement. Commit.

### Task 5: The numbers, the docs, the pull request

- [ ] Job scripts and ceilings for jobs 8 and 14; `npm run report:taps`; first-time owners on both with three personas.
- [ ] Docs (`docs/EDITING.md`: "Photos" with every automatic step, "Writing a post", the two new asks under "Credits"
  and "What is sent to the AI provider" with the worst-case cost of each; `docs/EDITING-LANES.md`; AGENTS.md's ask-box
  lines), `npm run check`, the whole a11y suite, the production-build proof, one review pass (review-security reads the
  two AI routes and the 64 KB limit) and a design critique at 390 and 1440, then the PR ("Needs your eyes": the words
  above, the two prices; `Owner note:` "You can add many photos at once, and write a whole blog post, right on your
  site."), auto-merge, the required checks.
