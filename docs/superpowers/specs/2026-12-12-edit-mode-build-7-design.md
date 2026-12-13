# Edit mode, build 7 (FR-26): empower and warn, design

Date: 2026-12-12 (built 2026-12-13). Status: built in this run, off by default (part of Edit mode,
`editor.editMode.enabled: false`). Builds 1 to 6 (docs/superpowers/specs/2026-12-10-edit-mode-build-1-design.md to
...-2026-12-12-edit-mode-build-6-design.md) still hold except where this file says otherwise.

## The rule (Grant, 2026-12-12)

The editor empowers and warns; it does not restrict. An owner who can follow simple instructions may change anything,
with a plain warning where a change is risky, and can always send a request to Huston Logic. A limit stays only where it
costs AI money, protects visitors (contrast, accessibility, a broken page) or protects security. Build 7 applies the rule
to build 6's five judgment calls (STATUS, Needs Grant 47) and to every other refusal in Edit mode (R1 below).

## Decisions

**E1. The logo, by tapping.** Style > **Logo** opens one screen: the logo as it is now (or "Your business name, as
text"), short instructions, **Choose a logo file**, and, when a logo is set, **Use my business name instead**. The
instructions (`LOGO_TIPS`, `src/edit-mode/logo-rules.ts`): SVG is the best kind of logo file, but an SVG can carry hidden
code, so the site never takes one from an upload (AGENTS.md, Uploads): send it to Huston Logic with the button on the
screen and they add it; to change it yourself now, use a PNG with a clear background (JPEG and WebP work too). Wide and
short like a sign: at least 160 by 80 pixels, about 600 by 200 is best; it shows 40 pixels tall at the top of every page.
Two versions help: one with the name (upload it here) and one with only the mark (send it to Huston Logic, for the browser
tab icon). Checks, each with one plain sentence that says what is wrong and how to fix it (`LOGO_WORDS`):

- in the browser, before uploading: the first bytes (SVG or XML text, anything that is not JPEG, PNG, WebP or HEIC), the
  file size (the uploads limit), and for JPEG, PNG and WebP the size in pixels and the shape;
- after uploading, from the upload's record: the size and shape again (HEIC is measured only here);
- in the Worker's draft route: the same rules on the upload's record, so no route skips them; then the review's build
  (`finishLogo`) as today.

Rules: at least 160 wide and 80 tall, no taller than wide, at most 6 times wider than tall (`LOGO_MIN_WIDTH`,
`LOGO_MIN_HEIGHT`, `LOGO_MAX_RATIO`, unchanged). A description is required (prefilled with the business name; up to 200
characters; it is the home link's label). The draft edit is `settings:brand` `/logo` with `{ src: "upload:<id>", alt }`
or `null`, which becomes the existing `set` on the brand settings' `/logo` (no new operation). The header's and footer's
logo show it at once (40 and 36 pixels tall); Show before and Discard put the page back. The screen carries the
every-page line, and the review's "Shows on every page" line names the logo. A logo change is a brand change, so it needs a
preview before publishing (the review's `brand` flag now also counts `set` on the brand settings). A fixed-brand site
still says "Your brand is set by Huston Logic." In the demo the file is read in the browser as a `data:` URL (the demo's
photo rule), with the same checks; nothing is uploaded.

**E2. Fonts show at once.** Picking a font changes the page at once, for each role (Headings, Body, Accent). The
editor-only files: one latin woff2 per curated font and role (display and body 400 to 700, accent italic 400), fetched once
by `node scripts/fetch-font-files.mjs` into `src/brand/edit-fonts/` (committed, listed in `src/brand/edit-font-files.ts`,
about 490 KB in all) and copied by `scripts/finish-build.mjs` to `out/_edit-fonts/` only in a build that carries Edit mode
markers or try-it mode (`editMarkersFor` or `tryItFor`). A production build with both off ships none. The state's
`fontOptions` give each option its `file` and each role its CSS variable; the editor loads only the picked file
(`FontFace`, `font-src 'self'`, no CSP change) and sets that role's variable (`--hl-outfit`, `--font-inter`,
`--font-newsreader`) on the page. Show before and Discard take it off. Visitors never load these files: no page or CSS names
them. The published site still self-hosts only its chosen fonts through `next/font`.

**E3. Colors: approved first, then anything, with a warning.** The Style screen shows, per role, **Approved colors**
first, labeled "From your brand's style guide": the published color, then `approved` in `src/content/brand.json` (new,
optional, written by Huston Logic from the site's style guide, `docs/STYLE-GUIDE.md` §2; no operation writes it). Then
**Other colors**: the eight fixed swatches not already approved, and **Any color** (a color input and **Use this color**),
in the owner's editor and the demo alike. Every swatch is judged against the draft's palette with the operation's own
functions (`judgeSwatch`) and drawn with its state. Outcomes:

- an approved color: changes the page at once, as in build 6;
- any other readable color: changes the page at once, and while the brand or accent color is outside the approved set
  the screen shows one warning: "This color isn't one of your brand's approved colors. It moves your site away from your
  brand, and it changes every page.";
- an unreadable color (the existing contrast check, the one hard stop): refused, the reason in plain words, and one tap
  **Use <word> (<hex>) instead** for the nearest readable shade (`nearestPassing`). The draft route answers
  `{ ok: false, problems, nearest }`. When no shade of that hue works, the screen says so and offers the approved colors.

The demo judges any color in the browser with the same code: `scripts/finish-build.mjs` writes the judge (src/brand's
`color.ts`, `contrast-pairs.ts`, `derive.ts` and `judgeSwatch`, type-stripped with Node's `stripTypeScriptTypes`) into the
demo's script; a test runs the bundled judge against the TypeScript one. Nothing is saved.

**E4. No preview limit an owner can hit.** Previews used `editor.dailyChangeLimit` (10 a day, `worker/editor/service.ts`,
`preview`). They now have their own safety cap, `PREVIEW_SAFETY_CAP = 50` a day per site in the same file, there only so a
bug cannot build hundreds of previews; it is not a CLAUDE.md threshold (no check, no CI gate, no owner-only file) and
costs no AI money. Its words: "Previews are paused for today as a safety stop. Huston Logic has been told and can look into
it." No wording tells an owner that previews are limited. The publish cap (`dailyChangeLimit`) is unchanged.

**E5. Search text.** Title for search 1 to 60, description 50 to 160 (unchanged). Over the limit, the reason is said:
"Search results show about 60 characters of a title, so a longer one gets cut off." and "Search results show about 160
characters of a description, so a longer one gets cut off. Under 50 doesn't tell searchers enough about the page."
(`why` on the meta fields, in the Worker's refusal and on the form, demo included.)

## R1. Every other refusal

The full inventory, one line each, is the table below: whether a limit costs AI money (AI), protects visitors (V) or
protects security (S); "none" items become a warning plus the action with existing operations, or are queued.

<!-- filled in from the inventory -->

## What does not change

The top typing card. The AI credit meter, the ask caps, publishing, undo and the Worker's security checks (uploads judged by
their first bytes, no SVG, the owner check, same-origin, the daily publish cap, one change in flight). Visitors: with Edit
mode off a production build is byte-identical to `main`; with it on, visitors' pages gain nothing.

## Tests

Worker: draft tests for E1 (logo accepted, refused for size, shape, missing upload, PDF, fixed brand; operation produced;
`brand` flag), E3 (approved and judged swatches in the state, `nearest` on refusal), E4 (the cap and its words), E5 (the
why). Build: `finish-build.test.mjs` (edit fonts copied only with markers or try-it; the judge bundle), the judge
equivalence test. Browser (Chromium at 390 wide, owner and demo): a good logo shows on the page; an SVG and a too-small PNG
are refused with their reasons; a font shows at once; an approved color; an outside color and its warning; an unreadable
color and the one-tap shade; axe on every new screen.
