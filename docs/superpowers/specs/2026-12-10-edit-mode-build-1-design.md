# Edit mode, build 1 (FR-26): design

Date: 2026-12-10. Status: built in this run, off by default (`editor.editMode.enabled: false`).

## Goal

A signed-in owner opens their own site, taps a piece of text and types over it, or taps a photo and swaps it, sees the
change on the page, and publishes with one button. No AI. It is a new front door on the editor that exists: the same
operations (`set`), the same code-built change list, the same validator, the same publish path (`editor.publish`), the
same status words and the same undo (`editor.undo`). The chat tools do not change. Build 2 (an ask box with AI) hangs off
the bar's empty `slot` element (E12) and is not built.

## Decisions

Each says what was picked and why; "pick" names the brief's suggestion where the code agreed.

**E1. How a public page knows a signed-in owner (the brief's pick).** `GET /owner/edit` sits behind Cloudflare Access and
the Worker's own owner check (`ownerFromRequest`, as every `/owner` route). It sets the first-party cookie
`hl_edit=1; Path=/; Secure; SameSite=Lax; Max-Age=28800` and redirects (303) to `/` or to a same-site path given as
`?to=`. The cookie holds no secret and is readable by script on purpose. A loader of about 150 bytes, inline in `<head>`,
checks for it and only then adds `<script src="/owner/edit/editor.js">`. That path and every editor request are under
`/owner/`, so Access and the Worker check the sign-in on each one. A flag without a valid sign-in gets Access's redirect
(the script never loads) or the Worker's 401/403: nothing. Exit clears the cookie in the browser.

**E2. Mapping a tapped element to the page file (the brief's pick).** One helper, `field(pointer)` in
`src/edit-mode/markers.ts`, returns `{ "data-hl-f": pointer }` when the build carries markers and `{}` otherwise. Blocks
spread it on the element that holds exactly one field's text (`<h2 {...field("/heading")}>`), or pass it to a primitive
(`HeroContent`, `Button`, `Photo`) that does. Pointers are relative to the block's `content` (RFC 6901). The block
wrapper (`BlockView`) adds `data-hl-b="<index in the page file>"` (not the rendered index: an empty list block is left
out of the page), and `BlockRenderer` adds `data-hl-page="<path>"` on its root. The full pointer is
`/blocks/<b>/content<f>`, the `set` operation's own form. A site's own blocks use the same helper (src/site-blocks/README.md).

**E3. Which builds carry markers and the loader.** A build carries them when it is not production, or when
`editor.enabled` and `editor.editMode.enabled` are both true (`src/edit-mode/build.ts`, from `isProductionBuild`, the rule
drafts and `/blocks` already follow). So a production build with Edit mode off is byte-identical to `main`: visitors get
nothing. CI and previews carry them, so the required `a11y` and `lighthouse` jobs run with markers and the loader present
(the loader does nothing without the cookie). Markers are attributes and, for a button label, one plain `span`: they never
change a pixel (`report:changes -- --all`).

**E4. What can be edited.** The fields that `src/edit-mode/fields.ts` lists for a block, from the block registry: every
`text` field, the label of every `action` field, and every `image` field (its `src`, `alt` and `focus`), inside objects
and lists, where the content holds a value. Nothing else: links, videos, lists' length, variants, page titles. The
Worker re-lists the fields from the page file and the registry for every save and refuses any other pointer. Collection
items and business details are queued (E14).

**E5. Drafts (the brief's pick, adapted).** A draft is a list of edits, not a proposal: proposals in KV expire in 3 days
and must not change after the change list is shown. One draft per owner in `EDITOR_KV` at `editdraft:<ownerKey>`
(30 days, renewed on each save): `{ edits: [{ page, pointer, value, before, label }], review?: proposalId, published?:
{ change, edits } }`. Each save merges one edit (same page and pointer replaces), drops an edit whose value equals
`before`, then runs the same build as `propose_change` without storing (E6). A refused save stores nothing and returns
the problems in plain words. Drafts survive closing the browser and changing device.

**E6. One build path.** `propose` is split into `build(summary, operations, owner)` and `store`. Edit mode's save, review
and the chat tool's propose all call `build`: same operations, upload resolution, placeholder rule, `validateSet` and
change list. Review stores the result as an ordinary proposal (it also shows on `/owner` under "Waiting for your yes").
Before building, each edit's `before` must still equal the page file at that pointer; if a chat change moved it, the
problem says which text changed and to discard that edit.

**E7. Publish.** Only `POST /owner/edit/publish` with a proposal id, from this site's page (Origin and Sec-Fetch-Site,
as the owner page's forms), by the signed-in owner. It calls `editor.publish(id, "Published from Edit mode by the
signed-in owner.", owner)`, so one change in flight, the daily cap and every check hold. When it publishes the draft's
reviewed proposal, the draft's edits move to `published` and the page keeps showing them, marked "Publishing", until the
change is live, stopped or stuck. A refusal (a change already checking, the cap) is shown as the editor's own words.

**E8. Status and undo.** `GET /owner/edit/state` returns the latest editor change with its status word (`checking`,
`stuck`, `going live`, `live`, `stopped`) from `editor.recent()`; the bar polls it every 15 seconds while a change is
checking or going live (4 requests a minute, under the owner rate limit of 30). Undo is `editor.undo(latest change)`:
a withdrawal while it is checking, otherwise the undo proposal; the bar shows its change list and publishes it on the
owner's press, through E7.

**E9. Text rules in the browser (a convenience only).** The tapped element becomes `contenteditable="plaintext-only"`
(falling back to `true`, reading only `textContent`) holding the raw text with `**` around bold words, and a Bold button
wraps the selection. Enter finishes; line breaks and pasted formatting never get in. The field's `max` is enforced as
they type (`beforeinput`, and paste is cut to fit), with a counter from 80% of the limit; an empty required field cannot
be saved. Everything is checked again by the Worker.

**E10. Photos.** Tapping a photo's "Change photo" button opens a dialog: choose a photo (the existing multipart
`POST /owner/uploads`, JSON reply), see it in the dialog and in its slot (its preview, `/owner/uploads/<id>/preview`),
write what it shows (required, prefilled with the current description, 200 characters), and choose which part to keep
when it is cropped (`center`, `top`, `bottom`, `left`, `right`). The edit is `set` on the image pointer with
`{ src: "upload:<id>", alt, focus }`; the existing upload resolution turns it into `/images/uploads/<id>.webp`. Changing
only the description or focus keeps `src`. Without uploads set up, the dialog says so and offers the description only.

**E11. Owner text is text.** The editor script builds every node with `createElement` and `textContent`; bold is a
`strong` element made from `**` runs; nothing from the server or the owner is parsed as HTML. The change list is shown
with `textContent` in a `pre`.

**E12. The editor UI.** Served by the Worker from `worker/editor/edit-mode/script.ts` (plain ES2020 in a string, like
`uploads-script.ts`); none of it is in the site's bundle. It draws the bar and the dialogs in a shadow root, so the site's
CSS (and a fixed-brand palette) cannot change them, in the owner page's colors (`editor.pageColors`). The bar is fixed to
the bottom: "Editing", the count of unpublished changes (a polite live region), Before/After (`aria-pressed`), Review and
publish, Discard, Exit; Undo shows when there is no draft and the last change is undoable. Targets are at least 44 px; the
body gets bottom padding the height of the bar. Every editable text gets `tabindex="0"` and is opened with a tap, Enter
or Space; while editing it is `role="textbox"` named by its field label. Dialogs are native `dialog` elements opened with
`showModal`. No animation; transitions are off under reduced motion. An empty `div` named `slot` in the bar is where
build 2's ask box goes.

**E13. Setting.** `editor.editMode: { enabled: false }` in `site.config.ts`. `npm run check:config` refuses it on while
`editor.enabled` is false. Photos also need `editor.uploads.enabled`. Nothing in `wrangler.jsonc` changes: the routes are
under `/owner`, which the editor already runs first.

**E14. Queued, not built.** Collection items (a post's title, summary and photo; team photos) and business details (in
the header and footer): the protocol already names its target, but each needs its own marking and a Worker target, so
they are queued in STATUS.md. Removing an optional line and editing link addresses stay chat tasks.

## Routes

All under `/owner/edit`, after the existing owner check and rate limit in `handleOwner`. JSON in and out, `no-store`.
POSTs need `content-type: application/json`, at most 16 KB, from this site's own page. All answer 404 while Edit mode is
off.

| Route | Does |
| --- | --- |
| `GET /owner/edit` | Sets the flag (E1), 303 to `/` or `?to=`. |
| `GET /owner/edit/editor.js` | The editor script (E12) with its boot values (colors, upload limits, whether uploads are on). |
| `GET /owner/edit/state?path=` | The page's editable fields per block (type, index, fields with current values and limits), the draft, the latest change and its status. |
| `POST /owner/edit/draft` | `{ page, pointer, value }`: one edit, saved only if the build passes (E5, E6). |
| `POST /owner/edit/discard` | Deletes the draft (and its reviewed proposal). |
| `POST /owner/edit/review` | Builds and stores the proposal; returns its id and change list. |
| `POST /owner/edit/publish` | `{ proposal }` (E7). |
| `POST /owner/edit/undo` | Makes the undo (or withdrawal) proposal for the latest change; returns id and change list. |

## Tests

- `src/edit-mode/fields.test.ts`: the field list for every registered block's example; pointers resolve.
- `worker/editor/edit-mode.test.ts` and an acceptance test through `handleOwner` with fake Access, GitHub, KV and uploads:
  change a headline and a photo, reload the draft, review, publish, reach live, undo; refusals (bad pointer, over the
  limit, HTML, placeholder, a change in flight, a moved page, Edit mode off, a wrong origin).
- `tests/a11y/edit-mode.spec.ts` (the required `a11y` job): axe on the bar, an open text field, the photo dialog and the
  review dialog at 390 and 1280 wide; keyboard only; the real Worker routes over the fakes. The photo case uses the
  showcase's real photo-with-text markup on a three-block page. Every marker in the showcase maps to a listed field.
- `npm run report:changes -- --all` with Edit mode off: every screen pixel-identical to `main`; and a production build's
  HTML byte-identical to `main`'s.

## Known limits

- Access's session ends after its set time; the script then cannot load and the page stays as visitors see it. Open
  `/owner/edit` again.
- One draft per owner; two owners each have their own, and the first to publish wins (the other's review then fails
  on the moved page, E6).
- A change made by chat while a draft is open can make some edits stale (E6).
- `contenteditable="plaintext-only"` is in every current browser; an older one gets `true` and the text is read back as
  plain text.
