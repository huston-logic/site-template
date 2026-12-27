# Plan: build 13, pull request 3: Format

Design: `docs/superpowers/specs/2026-12-27-edit-mode-build-13-design.md`, section 7 and section 11 (it wins over
this file). Reading report: `recon/ux-words.md`, "F2" (where the bar is built, how bold is stored and drawn, every
place marks are stripped, what each new mark would take). Two builders side by side on one contract; the main
session merges and opens the pull request.

Rules for both: a failing test first; `npm run check:fast` before every commit; no new dependency; never raw HTML and
never `dangerouslySetInnerHTML`; every existing page pixel-identical and its HTML unchanged where no new mark is
used (`npm run report:changes -- --all` against a build of `main`, and a file-by-file comparison of a production
build); never a style class name in a doc, a comment or a test; every new owner word listed in the report.

## The contract (fixed; change it only through the main session)

- **Marks in a stored string.** `**bold**` (unchanged), `*italic*`, `[words](where)`, `==accent==`. In a field whose
  preset is `paragraph`, a line break is a new line, and a run of lines that each start with "- " is one bulleted
  list. Marks do not nest, except bold or italic inside a link's words. An unpaired or unknown mark is plain text, as
  an unpaired `**` is today. `[[placeholder]]` is unchanged and wins over a link.
- **Before anything else:** search the content of all four repos (`/home/user/site-template`,
  `/home/user/huston-tech-website`, `/home/user/structural-integrity-engineering`,
  `/home/user/jewelry-creation-studios`, read only) for existing text that the new grammar would read as a mark (a
  pair of single asterisks around words, `==`, a line starting "- "). If any exists, adjust the grammar so it stays
  plain (and say what you found); existing content must draw exactly as before.
- **One tokenizer,** import-free, in `src/lib/marks.ts`: `tokenize(text, allowed)`, `plainText(text)` (what a visitor
  reads), `visibleLength(text)`, `markProblems(text, allowed, linkCheck)`. `src/lib/placeholders.ts` keeps its
  exports and uses it. Every place that strips `**` by hand today uses `plainText`.
- **What a field allows** (`src/edit-mode/fields.ts`): a text field's `format` preset is `heading` (bold; accent
  where the site has a second voice), `line` (bold, italic), `paragraph` (bold, italic, link, list, new line) or
  `none`. Without one: a button's words and anything `editInPlace: false` are `none`; a field named for a heading
  (`title`, `heading`, `headline`) is `heading`; everything else is `line`. `paragraph` is only ever set explicitly
  in a definition, because its component must draw through `RichText`. Whether the site has a second voice is one
  exported constant beside the fonts (`true` where the brand has an accent font).
- **Limits** count `visibleLength`; a link's address has its own limit of 300 and the link check of buttons.
- **Drawing.** `Text` draws bold, italic, links and the accent inline (`strong`, `em`, `a`, a span in the second
  voice). `RichText` (new, `src/components/ui/RichText.tsx`) draws a `paragraph` field: with no list and no new line
  it gives exactly the element and HTML the component gives today; with them, paragraphs, `br` and `ul` as siblings.
  An outside link gets `target="_blank" rel="noopener noreferrer"`.
- The state answer's field carries `format: ["bold", "italic", ...]`, the allowed marks in the order the row shows
  them, and nothing when none is allowed.

## Builder F-a: the marks (the site's side)

Owns: `src/lib/marks.ts`, `placeholders.ts`, `src/components/ui/Text.tsx`, `RichText.tsx`, `src/blocks/validate.ts`
(text rules only), `src/blocks/schema.ts` (the preset), the library definitions that set `paragraph` and their
components (prose, photo and text, the FAQ's answers, the steps' bodies, the policy sections, and any other field
of 400 characters or more that is drawn as a paragraph), `src/edit-mode/fields.ts`, `doc-fields.ts`,
`src/pristine/words.ts`, `src/lib/feed.ts`, `src/nudges/rules.ts`, `src/app/hl.css` (the list's and the accent's
rules, tokens only), `scripts/shared-rules.mjs` (so the browser gets the tokenizer), their tests, `docs/BLOCKS.md`
(generated), AGENTS.md "Content rules" (the one sentence on what `Text` supports).

1. The search of the contract's second point; write the result down.
2. `marks.ts` with tests: every mark, nesting, unpaired marks, placeholders, a hostile address (`javascript:`), a
   link's words with brackets, `visibleLength`, `plainText`, round trips.
3. `Text`, `RichText`, the validator (a mark the field does not allow is refused in the owner's words: "This line
   can't hold a link. Use plain words here."), the presets, the definitions and components above.
4. Replace every hand-written strip with `plainText` (the list is in the reading report), including the Worker's.
5. The showcase gains one prose example that uses every mark, so the marks test, the dark palette and the
   accessibility scan cover them. Screenshots at 1440 and 390 for the main session.
6. The pixel and file comparisons of the rules above, on this repo.

## Builder F-b: the Format row (the editor)

Owns: `worker/editor/edit-mode/script.ts` (the typing card, the in-place toolbar, `renderText`, `readRaw`, the cell
model, paste), `layers/format.ts` (new) and `try-it/layers/format.ts`, `try-it/script.ts` where it twins those,
`worker/editor/edit-mode/drafts.ts` (only the length count and the mark check on save), `ask/prompt.ts`, `plan.ts`,
`suggest.ts`, `tidy.ts` (only the sentence that says which formatting is allowed, now per field),
`src/edit-mode/owner-words.ts`, `tests/a11y/**` for the row, their Worker tests.

1. The bar says **Format** where it said Bold. It opens one row with only what the field allows: **Bold**,
   **Italic**, **Link**, **Accent**, **List**, **New line**. One allowed mark shows that one button and no Format
   step. Nothing greyed out. Each button says its state to a screen reader ("Bold on.").
2. The cell model holds a set of marks per character and a link's address per run; `readRaw` and `renderText` round
   trip every mark through the shared tokenizer (the generated shared rules), never through HTML. Paste stays plain.
3. **Link** opens **Where it goes** (the screen of pull request 2 if it has merged; until then the screen that
   exists) with a save function for the selected words; no selection means the word at the caret, as Bold does.
4. In a `paragraph` field Enter makes a new line and **List** turns the current lines into list items and back;
   elsewhere Enter still means Done. Shift and Enter is a new line where one is allowed.
5. With a mouse, selecting words shows the same row beside the selection (inside the editor's own shadow root, never
   over the selection, gone when the selection goes). Cmd or Ctrl with B, I and K.
6. The demo's twin; the words sweep's list of editor words; the button order test (`build10-tap-cases.ts`).
7. The letter counter counts what a visitor reads. The AI's prompts say, per field, which marks it may use, and what
   it returns passes the same check.
8. Browser specs, few: the row on a heading, a line and a paragraph at 390; the selection row and the three
   shortcuts at 1280; a link to a page; a list of three lines; axe on the open row; a tap edit makes no ask request.

## The main session, after both report

Merge (F-a first); `npm run check`; the suite with a trace and under load; the comparisons again on the merged
branch; the three reviews, the security review on links in words in particular; the pull request with every new
owner word and the grammar's one paragraph for AGENTS.md.
