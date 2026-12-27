# Plan: build 13, pull request 4: a request reaches a person, and one name for each thing

Design: `docs/superpowers/specs/2026-12-27-edit-mode-build-13-design.md`, sections 6 and 8 (it wins over this file).
Reading report: `recon/ux-words.md`, "F3", "F4", "F6" and "Part E" (every button, string and test that names the AI
or a person, with file and line). One builder; the main session reviews and opens the pull request.

Rules: a failing test first, one per fault (F3: the answer screen after a "can't" holds exactly one way to a person;
F4: a second send of the same words opens nothing; F6: the undo line); `npm run check:fast` before every commit; no
new dependency; no real email (the sender is mocked in every test); never a style class name in a doc, a comment or
a test; every new or changed owner word listed in the report, old words beside new.

## The words (fixed)

| Where | Now |
| --- | --- |
| The button that sends an ask | **Ask AI** |
| While it works | "Asking the AI…" |
| When it has changed something | "Changed: <what>" and the tour that shows it |
| Every way to a person | **Send to a person** |
| Under Ask AI, when both show | "The AI changes your draft. Nothing is live until you publish." |
| Under Send to a person, when both show | "Goes to Grant at Huston Logic. He replies by email within two business days." |
| The request box's label | "What do you need? Say it in your own words." |
| After sending | "Sent to Huston Logic. Grant replies within two business days, by email to <address>." |
| After sending, when no email could go | "Sent to Huston Logic. Grant replies within two business days." |
| A repeat inside ten minutes | the same sent screen; nothing more is sent |
| Asks, credits, AI asks | one word, "asks": "This uses 1 of your asks. 96 left this month." |
| Undo of one change from an ask | "Undid: headline on Home." (that change's own name) |
| Undo of several | "Undid: 3 changes you asked for." |

Retired, everywhere an owner can read them: "Send this to Huston Logic", "Send to Huston Logic", "Ask for a new
look", "Ask Huston Logic to do the rest", "Ask Huston Logic to connect my calendar", the note step and its "Send" and
"Skip", "credits", "Build needs N more asks" stays as a sentence but says asks. The medium ask's **Build** keeps its
name ("This uses 5 of your asks. Build it?").

## Steps

1. **The request screen is one screen.** A box with the words (the ask, or the part that was left) and one button,
   **Send to a person**, with its line. No note step: `noteStep` goes, and the routes still accept a `note` from an
   old page for one release. Every entry point (a fixed thing, More, Quick changes, Style, the testimonials refusal,
   the answer screen, the tour's choices) opens this one screen; none sends by itself.
2. **The answer screen never holds two ways to a person.** After a "can't" it shows the reason and the one button;
   the standing second button is gone. The ask line's button is **Ask AI** with its line; the person button has its
   line. A unit test reads the three scripts and their layers and fails on a retired name; a browser test counts the
   person buttons on the answer screen.
3. **After sending:** the box and the button are replaced by the sent line; focus moves to it; a live region says it
   once. The screen is the same from every entry point and in the demo (which still sends nothing and says so).
4. **The Worker (`request.ts`, `service.ts` `requestFeature`, `ask/service.ts` `ask/send`):**
   - the issue as today, with a body written for a sheet send (no "owner's AI app" wording);
   - then two plain-text emails through `sendEmail`: to Huston Logic (`editor.agencyEmail`, else the site's own
     address) with the owner's words quoted as data, the page, what was tapped, what the AI said was missing and the
     issue's link; and a short copy to the signed-in owner. Fixed subjects ("A request from <site>", "Your request
     reached Huston Logic"), idempotency keys from the issue's number, production only. The words live in
     `src/content/request-emails.ts`. If pull request 1 has not merged yet, add the `agencyEmail` setting exactly as
     its plan describes so the two join without a conflict.
   - a failed email never fails the request: log a fixed event name; the answer says whether an email went, so the
     screen picks its line;
   - the answer carries the owner's address for the sent line (it is the signed-in address, never from the request);
   - **never twice in ten minutes:** a fingerprint of the trimmed, lower-cased words under
     `editrequest-last:<ownerKey>` for 600 seconds; a repeat answers the stored sent answer and opens no issue, sends
     no email and takes nothing from the five a day. One write per key per request.
   - tests: each email's exact text against a fixture; the repeat; an email failure; the cap unchanged; a preview
     sends nothing; the call budget (two more outgoing calls) with a scenario.
5. **Names.** Sweep every string in `recon/ux-words.md` "Part E" and "F3" and the demo's twins; "asks" everywhere;
   `owner-words.ts` and the words sweep's lists; the handoff guide's and `docs/EDITING.md`'s sentences that quote a
   button. Update every spec that names a button (the report lists them) without weakening what it checks.
6. **F6.** `askLabel` no longer quotes the ask. A step made by an ask is named by the editor from what changed: one
   change keeps that change's own label; several are "N changes you asked for". The line builder adds exactly one
   full stop and never follows "…" with one. The demo's `tryLabelFor` uses the same function through the shared
   rules. Tests: the reported line can no longer be produced; every label in the report's table still reads well.
7. **While it works and after:** the status says "Asking the AI…" from the tap until the answer; a change says
   "Changed: <what>" and runs the existing tour.
8. Tap budgets: "Send a request to a person" is a job with a ceiling of 3 (tap the thing, Send to a person, send).
9. One real test for Grant, written into the report for STATUS: what to tap on the live site and which two emails to
   expect.

## The main session, after the report

`npm run check`; the suite with a trace and under load; the three reviews (the security review on the two emails:
nothing an owner typed reaches a subject or an unquoted line); the pull request with the old and new words side by
side.
