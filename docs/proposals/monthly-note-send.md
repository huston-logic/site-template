# Sending the monthly note (proposal, not built)

Write-up only. The note is made and saved by `npm run owner-note` on Grant's computer today (docs/EDITING.md, "Your notes"); nothing here sends mail.

## How a monthly send would work

1. **A cron on the 2nd of the month.** A Worker cron trigger builds the review copy for the month before: it reads the same sources as the command, from inside the Worker (the Google readers in `worker/reports/` already run there; GitHub and the Lighthouse reports need a GitHub App token the editor already has; the counts are read straight from `EDITOR_KV`).
2. **Grant only first.** The review copy goes by Resend to Grant alone, with every number and its source, and the "not connected" list.
3. **Grant approves on a page.** A signed-in page on the owner area shows the review copy and one **Send to the owner** button, with the owner's copy beside it. Nothing goes to the owner until that tap.
4. **The owner's copy goes by Resend.** The email-safe HTML (`renderNoteEmail`) is sent from the site's own address, with an idempotency key `note-<month>`, and the same month is saved to `src/content/owner-notes/` through a proposal so `/owner/notes` keeps it.

## What is owner-only (Grant does it)

- The cron trigger in `wrangler.jsonc` and the workflow or hook changes it needs.
- Any new secret: none is planned (the existing `RESEND_API_KEY` and `GOOGLE_SERVICE_ACCOUNT_KEY` serve), and the Search Console and Analytics properties must still be shared with the service account.
- The Resend sender and domain for the owner's copy.
- Deciding the plan (Standard or Plus) per site.

## Open points

- A Worker has no `gh` and no `unzip`: reading the Lighthouse artifact would need the GitHub API's zip download and a small unzip in the Worker, or the scores could be kept as a number by CI instead. That is a CI change, so a proposal.
- The note must stay under 250 words and never carry a name or a word from a form, as now.
