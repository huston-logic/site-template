# Ask from anywhere (Edit mode, build 11, PR 1)

Grant's brief of 15 December 2026, stage 1. Today an owner reaches the ask box by tapping through tiles (Text, then
Rewrite it for me). This puts one line at the top of every sheet: "Ask for a change…", with a microphone.

## What the owner sees

- **A1. The line.** The first sheet after any tap starts with one row: a text box with the placeholder "Ask for a
  change…", a microphone button and a Send button. The tiles stay underneath, unchanged. The box is one row tall and
  grows (up to about five lines) only once the owner types, so the sheet's height rules are unchanged.
- **A2. The chip.** Above the box, a small chip says what was tapped in plain words: "About: this headline", "About:
  this section", "About: this photo". A clear button on the chip ("Ask about the whole page instead") removes it; the
  line then reads "About: the whole page". A tap on a page link, or a sheet opened from the bar, starts with the whole page.
- **A3. Always there.** The line stays at the top of every screen of the sheet (Text, Section, Style, Business and the
  rest). It steps aside (hidden) while the typing card is open for editing words by hand, and comes back when it closes.
- **A4. Free first.** Before any AI call the words are matched against plain commands the editor can already do:
  undo, redo, hide this, show it again, move this up or down, take this out, switch to (a named page). A match runs the
  editor's own action (the same functions the buttons call) and says "Done. That one didn't use a credit." Anything else
  goes to the existing one-call router (POST /owner/edit/ask), unchanged.
- **A5. Small asks apply at once.** A small ask has no confirm step (as today): the change shows with the tour's note
  and Undo. Medium and big asks say back first, exactly as now.
- **A6. With the ask box off** (`editor.editMode.ai.enabled` false, the default) the line still shows and the free
  commands still work; anything else offers "Send this to Huston Logic" with the words filled in. With no credits left
  the free commands still work and the line says when credits come back.
- **A7. The microphone** (below). Spoken words appear in the box as text; the owner still presses Send. Nothing is sent
  on speech alone.
- **A8. The demo** (try-it, demo AI off): the line is there, the box and the microphone are greyed out (disabled box,
  `aria-disabled` microphone) with "On your own site you type or speak anything here.", and the sample asks sit right
  under it as compact buttons. With the demo AI on, the line works as on a real site.

## Context sent with an ask

- **C1.** The chip's target goes with the ask: `page` (as now), `block` (the section, as now) and a new optional
  `tapped`, the full pointer of the tapped field (`/blocks/<n>/content<field>`). Cleared chip: `block: null`, no `tapped`.
- **C2.** The Worker accepts `tapped` only when it is one of the fields it offers for this ask (else it is ignored, never
  an error). In `<page_data>` that field carries `"tapped": true`, and the system text gains one line: the field marked
  tapped is the one the owner tapped, and "this" in the ask means it. It stays data, never instructions. No change to
  credits, caps, the meter, checks or publishing.

## The microphone

Checked 15 December 2026 (PROCESS rule 19 asks for current facts; sources in the PR): Chrome and Edge have
`SpeechRecognition` (unprefixed since Chrome 139) and can keep audio on the device (`processLocally`, with
`SpeechRecognition.available()`); Safari 14.1+ on Mac and 14.5+ on iPhone have `webkitSpeechRecognition` (every iPhone
browser is Safari underneath); Firefox has none in its release builds (one unconfirmed report says Firefox 160 turned it
on; the code feature-detects, so it would just work).

- **M1.** Where `SpeechRecognition.available` exists and says the owner's language is available on the device, the
  editor asks for on-device recognition (`processLocally = true`). Otherwise it uses the browser's own recognition.
- **M2.** Where there is no recognition, or it fails (`not-allowed`, `service-not-allowed`, `network`), the button
  focuses the box and shows one line: "Use the microphone key on your keyboard to speak." No audio reaches the Worker.
- **M3. Where the audio goes (for the privacy page).** The editor never records or sends audio. The browser does the
  recognition: on the owner's device where the browser can (Chrome and Edge with the on-device model), otherwise the
  browser maker's speech service (Google for Chrome, Microsoft for Edge, Apple for Safari and every iPhone browser).
  Only the typed or recognised words reach the site's Worker, when the owner presses Send. Nothing is saved.
- **M4. The header.** Every site sends `Permissions-Policy: microphone=()`, which blocks recognition in Chrome. The
  header becomes `microphone=(self)` only when `editor.editMode.enabled` is true (the microphone exists only in the real
  editor). With Edit mode off, the default and hustonlogic.com today, `public/_headers` is unchanged. Judgment call,
  listed for Grant.

## Keyboard, screen reader, size

- The box has a real label ("Ask for a change"); the chip's clear button and the microphone have names; Enter sends,
  Shift+Enter adds a line; results are read from one `role="status"` line. Every target is at least 44 by 44 px.
- With Edit mode off every page is pixel-identical to `main` (the editor never loads).

## Tests

New specs at 390 and 1280 wide (`tests/a11y/edit-mode-askline.spec.ts`, `try-it-askline.spec.ts`): a tap then an ask
about the tapped thing (the fake AI sees `tapped`); a free command costs nothing (credits unchanged, no AI call); a small
ask applies at once and Undo takes it back; a medium ask says back first; the line persists across screens and steps
aside for the typing card; the demo shows it greyed out with the samples under it. Unit tests: the free-command matcher,
`tapped` in the prompt and its validation, the header text with Edit mode on and off.
