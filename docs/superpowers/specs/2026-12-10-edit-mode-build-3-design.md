# Edit mode, build 3 (FR-26): try-it mode, design

Date: 2026-12-11. Status: built in this run, off by default (`editor.editMode.tryIt.enabled: false`, `previews: false`).

## Goal

A person with no account opens a site, turns on Edit mode and tries it: taps a headline and types over it, swaps a photo,
and sees the change on the page. Nothing is saved on the site, nothing can publish, and a reload, Reset or Exit puts
everything back. It is the owner's editor (build 1's script, and build 2's ask box when its own setting is on) with the
publishing parts replaced by "This is a demo. On your own site, this is where you publish." Builds 1 and 2 hold unchanged
for the real editor (docs/superpowers/specs/2026-12-10-edit-mode-build-1-design.md, ...-build-2-design.md).

## Decisions

**T1. Settings.** `editor.editMode.tryIt` in `site.config.ts`:
`{ enabled: false, previews: false, ai: { enabled: false, model: "claude-haiku-5-5", dailyAsks: 50, visitorAsks: 5 } }`.
`enabled` turns it on for the production build, `previews` for Workers Builds branch previews. It needs neither
`editor.enabled` nor `editMode.enabled`: no GitHub App, Access, KV or uploads storage. `npm run check:config` refuses
non-boolean switches, `ai.enabled` while `enabled` is false (the demo ask runs in production only, T9), an unknown model,
`dailyAsks` outside 1 to 1,000, `visitorAsks` outside 1 to 20 or above `dailyAsks`, and unknown keys.

**T2. Which builds carry it (`src/edit-mode/build.ts`, `tryItFor`).** Production: `tryIt.enabled`. A Workers Builds build
that is not production (a preview): `tryIt.previews`. Every other build (local, and GitHub CI, which is how the `a11y`
job tests it): on. A build that carries it also carries the field markers (build 1's E3 rule gains "or try-it"), the
longer loader (T3) and the files in `out/_try-it/` (T4). A production or preview build with it off is byte-identical to
`main`, so visitors get nothing.

**T3. The way in.** The share link is any page with `?try-it` (for example `https://example.com/?try-it`). The control a
site shows is an ordinary button or link in a page file whose link is `<page path>?try-it` (the content check accepts
exactly that suffix); its words are the page's copy. In a try-it build the inline loader: (1) if the `hl_edit=1` cookie
is set, loads the owner's editor exactly as before, so a signed-in owner always gets the real editor; (2) otherwise, if
the address has `?try-it`, stores `hl-try=1` in `sessionStorage` (this tab only) and (3) loads `/_try-it/editor.js` when
that flag is set; (4) catches a click on a same-site `?try-it` link before the site's client router, so the page loads
whole and the loader runs. Exit removes the flag and loads the page without `?try-it`.

**T4. Static files, no server.** `scripts/finish-build.mjs` writes, only in a try-it build: `out/_try-it/editor.js` (a
boot line, then build 1's `EDIT_SCRIPT` with its ask marker replaced by the ask box (only with `tryIt.ai.enabled`) and
the try-it layer), and `out/_try-it/pages/<page file>.json` for every live page: `{ path, blocks: [{ index, type,
fields }] }`, the same shape build 1's state answer has, each field with its value from the page file. These are the
page's own visible words, photo paths and descriptions plus the public block limits: nothing a visitor cannot see.
`EDIT_SCRIPT` itself is not changed, so the owner's `editor.js` stays byte-identical.

**T5. The try-it layer (`worker/editor/edit-mode/try-it/script.ts`).** Runs inside build 1's function at the ask marker
and reassigns build 1's functions, as build 2 does. `api` answers locally: the state comes from the page's JSON file;
a text or photo save is checked against the field (limit, required, no line breaks, the photo description required and
at most 200 characters, a focus from the list) and kept in memory; discard, review, publish, undo and send are never
sent anywhere. Every `fetch` it makes is a GET of `/_try-it/pages/*`, plus, for the demo ask only, `GET` and `POST`
`/api/try-it/ask`. A chosen photo is read with `FileReader` into a `data:` URL (the CSP's `img-src` already allows
`data:`) and shown in its slot; it never leaves the browser. A photo the browser cannot show (HEIC outside Safari) is
refused in plain words.

**T6. The demo bar.** Build 1's bar with: the title **Demo** (`aria-label` "Edit mode demo"); the count "No changes yet"
or "N changes, only in this tab"; **Show before** as in build 1; in place of **Review and publish**, the text "This is a
demo. On your own site, this is where you publish."; **Reset** (in place of Discard: reloads the page, no question,
because nothing of value is lost); **Exit**. **Undo last change** never shows. A polite announcement on start says how
to use it. Text editing (limits, counter from 80%, bold, Enter and Escape) and the photo dialog are build 1's own code.

**T7. Nothing is written or stored.** No try-it code calls `/owner/*`, the contact routes or any write route. The owner
routes keep their own guards (Access JWT, owner list, same origin), so a try-it visitor, who has no Access sign-in,
gets 401/403 from every one of them, and 404 where the editor is off. Tests prove it (T12). Visitor text goes only into
the page in that tab, and, for an ask, into the one AI request; the Worker logs fixed event names and numbers only.

**T8. Tags.** While the flag is set, `TrackingTags` loads no ad or analytics tag, as for the owner's `hl_edit` cookie, so
no try-it edit, tap or page view is counted.

**T9. The demo ask box.** Only with `tryIt.ai.enabled`, only on the production build, and only while the Worker has the
secret `TRY_IT_ANTHROPIC_API_KEY` (its own key, so the demo has its own spend limit) and the `TRY_IT_METER` binding.
Otherwise `GET` and `POST /api/try-it/ask` answer 404 and the Ask button never shows. No scripted or fake answer, ever.
The browser code is build 2's ask box; the try-it layer sends its asks to `POST /api/try-it/ask` with a Turnstile token
(action `try-it-ask`, widget slotted into the ask dialog) and the visitor's current words for the page's fields, and
applies the answer's changes in memory. `cannot_do_here` shows its reason with no Send button. Order of checks, all
before any AI call: same origin, JSON, at most 32 KB; the ask and the edits against the page's JSON file (read through
`ASSETS`); the contact rate limit binding under the key `try-it:<ip>`; Turnstile (hostname and action); then the meter
takes one ask. Only an HTTP error reply from the AI gives it back (Anthropic does not bill those); a timeout or a
dropped connection may still be billed, so that ask stays counted and the daily cap holds. The earlier ask and the
question back come from the visitor's tab, so they go in as part of the visitor's own words, never as the AI's turn. `GET`
is under the same rate limit (key `try-it-status:<visitor>`), so a flood never reaches the meter. The prompt is build 2's `buildPrompt` (no voice guide: "match the
page's voice"); the reply is build 2's provider parsing; each change is checked against its field (limit, no line
breaks, no `[[`, no `<`) before it is returned.

**T10. The meter (`TryItMeter`, a Durable Object, one per site).** Counts, in this order, inside one call so two asks
cannot both take the last one: asks per visitor per minute (2), asks per visitor per day (`visitorAsks`, default 5), and
asks for the whole site per day (`dailyAsks`, default 50), the day in `business.timeZone`. A visitor is a SHA-256 of the
IP (an IPv6 address cut to its /64, which one home or phone network holds) and a random salt that the meter makes each day and never shares; the salt and every count are dropped when the day
changes. No IP is stored. When the site's cap is hit the Ask button reads "Demo asks used up today". KV cannot do this
(not atomic, eventually consistent), so a Durable Object is used. `wrangler.jsonc` then lists the binding and the
migrations `booking-lock-v1`, `try-it-meter-v1` (booking's first, so a booking site appends and a try-it site that adds
booking keeps the same list); both classes are always exported by `worker/index.ts`.

**T11. Accessibility.** Phone first (390 wide); everything is build 1's and build 2's controls (44 px targets, native
`dialog`, labelled textbox, live regions); the demo text is in the bar, not a toast.

**T12. Tests.** `worker/editor/try-it.test.ts`: the try-it script is build 1's script plus the layer; it names no
`/owner/` URL and no write route; its local saves follow the limits. `worker/try-it-ask.test.ts` (fake ASSETS,
Turnstile, meter and AI): every refusal before the AI costs nothing; the caps; a refund; outside-text attacks; off means
404. A request shaped like a try-it visitor's (no Access JWT) to `/owner/edit/draft`, `/owner/edit/publish`,
`/owner/edit/review`, `/owner/edit/discard` and `/owner/uploads` is refused, with the editor on and off.
`tests/a11y/try-it.spec.ts` at 390 and 1280: open with `?try-it`, change a headline, swap a photo, Show before, the demo
message in place of publishing, Reset, and the page back to its original; no request leaves for anything but
`/_try-it/` and the site's pages; axe clean. `report:changes -- --all` and a production build's HTML: identical to `main`.

## Known limits

- The demo ask runs in production only; a preview offers tapping, not asking.
- Turning the demo ask off after it has been deployed: keep the `migrations` list by hand (as for booking), because a
  shipped Durable Object class cannot be dropped without a delete migration.
- Collection items and business details are not editable, as in build 1.
- `sessionStorage` blocked (some private modes): the demo works on the `?try-it` page itself and ends on the next page.
