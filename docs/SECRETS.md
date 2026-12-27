# Secrets and settings for the contact form and the site editor

Every secret and public setting the contact form uses, in one place. **Names and places only, never values.** The site owner sets
every secret personally, in their own Terminal or in the Cloudflare and Google dashboards (two exceptions: `ANTHROPIC_API_KEY`, the ask box's key, and
`TRY_IT_ANTHROPIC_API_KEY`, the demo ask's key, are Huston Logic's own, because Huston Logic pays for the AI). Claude, CI and the repo never see them,
and nothing here should be pasted into chat, a pull request, an issue or a log.

The destination decides which Worker secrets you need, first. It is one setting, `contact.destination` in `site.config.ts`:

- `"sheet"` (the default): each submission is saved as a row in the Google Sheet. The Sheet writer decides which secrets
  that needs. It is `contact.sheetWriter` in `site.config.ts`:
  - `"apps-script"` (the default writer): the Worker posts each row to a small Google Apps Script web app that you own
    (`docs/apps-script/contact-sheet.gs`). No Google Cloud project is needed.
  - `"service-account"`: the Worker signs in to Google as a service account and writes through the Sheets API.
- `"pipeline"`: each submission is saved as a lead in the client's Pipeline app copy. `contact.pipelineUrl` is that copy's
  `https` address (no path). The Sheet writer is not used.

After changing `destination` or `sheetWriter`, run `npm run sync:config` and commit the result. It rewrites the
`secrets.required` list in `wrangler.jsonc` to match, and a deploy fails while a listed secret is missing.

## Worker secrets

| Name | What it is | Needed by | Production | Preview |
| --- | --- | --- | --- | --- |
| `RESEND_API_KEY` | Resend API key, "Sending access" for the site's domain only. Sends the notification and the automatic reply. | Every destination | `npx wrangler secret put RESEND_API_KEY` | `npx wrangler preview base-config secret put RESEND_API_KEY` |
| `TURNSTILE_SECRET_KEY` | The secret key of the site's Cloudflare Turnstile widget. | Every destination | `npx wrangler secret put TURNSTILE_SECRET_KEY` | `npx wrangler preview base-config secret put TURNSTILE_SECRET_KEY` |
| `INTAKE_SECRET` | The shared secret the Worker sends to the Pipeline app in the `X-Intake-Secret` header. Make it long and random. Must be the same value as the app's copy of it. | `pipeline` | `npx wrangler secret put INTAKE_SECRET` | `npx wrangler preview base-config secret put INTAKE_SECRET` |
| `SHEET_WEBHOOK_URL` | The Apps Script web-app URL (starts with `https://script.google.com/`). | `sheet` with `apps-script` | `npx wrangler secret put SHEET_WEBHOOK_URL` | `npx wrangler preview base-config secret put SHEET_WEBHOOK_URL` |
| `SHEET_WEBHOOK_SECRET` | The shared secret the Worker sends and the Apps Script checks. Make it long and random. Must equal the Script Property `SHEET_SECRET`. | `sheet` with `apps-script` | `npx wrangler secret put SHEET_WEBHOOK_SECRET` | `npx wrangler preview base-config secret put SHEET_WEBHOOK_SECRET` |
| `GOOGLE_SERVICE_ACCOUNT_KEY` | The whole service-account JSON key file. | `sheet` with `service-account`; and `booking` set in `site.config.ts`, whatever the Sheet writer is | `npx wrangler secret put GOOGLE_SERVICE_ACCOUNT_KEY < path/to/key.json` | `npx wrangler preview base-config secret put GOOGLE_SERVICE_ACCOUNT_KEY < path/to/key.json` |
| `GOOGLE_SHEET_ID` | The Sheet ID (between `/d/` and `/edit` in its URL). | `sheet` with `service-account` | `npx wrangler secret put GOOGLE_SHEET_ID` | `npx wrangler preview base-config secret put GOOGLE_SHEET_ID` |
| `GITHUB_APP_PRIVATE_KEY` | The private key file (`.pem`) of the site's GitHub App, for the site editor. | Only when `editor.enabled` is true | `npx wrangler secret put GITHUB_APP_PRIVATE_KEY < path/to/key.pem` | Never: the editor is off on previews |
| `ANTHROPIC_API_KEY` | The Anthropic API key the ask box uses, from a workspace with a monthly spend limit. Set by Huston Logic. With it missing the ask box does not appear. | Only when `editor.editMode.ai.enabled` is true in `site.config.ts` | `npx wrangler secret put ANTHROPIC_API_KEY` | Never: the ask box is off on previews |
| `TRY_IT_ANTHROPIC_API_KEY` | The Anthropic API key the demo ask box in try-it mode uses, from its own workspace with its own monthly spend limit, separate from the owner's ask box key. Set by Huston Logic. With it missing the demo has no Ask button. | Only when `editor.editMode.tryIt.ai.enabled` is true in `site.config.ts` | `npx wrangler secret put TRY_IT_ANTHROPIC_API_KEY` | Never: the demo ask runs on the live site only |
| `STRIPE_SECRET_KEY` | The Stripe restricted key (`rk_live_...` in production, `rk_test_...` in previews), with only Checkout Sessions write, PaymentIntents write and Charges read, plus Customers write and Products write while `giftCardRedemption` is `true` (see [PAYMENTS.md](PAYMENTS.md), "Permissions the restricted key needs"). The Worker refuses a key whose mode does not match the site. | Only when `payments.provider` is `"stripe"` in `site.config.ts` | `npx wrangler secret put STRIPE_SECRET_KEY` | `npx wrangler preview base-config secret put STRIPE_SECRET_KEY` (a test key) |
| `STRIPE_WEBHOOK_SECRET` | The signing secret of the site's Stripe webhook endpoint (`whsec_...`), for `https://<site domain>/api/payments/stripe`. Test mode has its own endpoint and secret. | Only when `payments.provider` is `"stripe"` in `site.config.ts` | `npx wrangler secret put STRIPE_WEBHOOK_SECRET` | `npx wrangler preview base-config secret put STRIPE_WEBHOOK_SECRET` (the test endpoint's secret) |
| `PAYPAL_CLIENT_ID` | The client ID of the client's PayPal REST app: the Live app's in production, the Sandbox app's in previews. The Worker talks to live PayPal only in production and to the sandbox only in previews, so keys of the wrong kind are refused and nothing is made. | Only when `payments.provider` is `"paypal"` (then neither Stripe secret is used) | `npx wrangler secret put PAYPAL_CLIENT_ID` | `npx wrangler preview base-config secret put PAYPAL_CLIENT_ID` (the sandbox one) |
| `PAYPAL_CLIENT_SECRET` | The same app's secret. | As above | `npx wrangler secret put PAYPAL_CLIENT_SECRET` | `npx wrangler preview base-config secret put PAYPAL_CLIENT_SECRET` (the sandbox one) |
| `REBUILD_HOOK_URL` | **Optional.** The address of a Cloudflare Workers Builds deploy hook for the production branch (`https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/<id>`). Anyone who has it can start a build, so it is kept as a secret. The timer posts to it when an announcement, a day off or an event has ended, so it comes off the site on its own. | Only when `timed.rebuild` is true in `site.config.ts`; with it missing, ended things come down at the next publish | `npx wrangler secret put REBUILD_HOOK_URL` | Never: previews do not rebuild themselves |

`REBUILD_HOOK_URL` is never in the `secrets.required` list in `wrangler.jsonc`, so a site without it still deploys. To make the hook: Cloudflare dashboard, Workers & Pages, the site's Worker, Settings, Builds, Deploy Hooks; name it "Ended things" and pick the production branch. Then set the secret, set `timed: { rebuild: true }` in `site.config.ts` (it needs the business's own time zone), run `npm run sync:config` and open a pull request. The Connections page says "Connected" only when the timer would really use it (the setting is on and the address is a deploy hook, with nothing after the id), and never shows its value.

The email that reports a stopped change (docs/EDITING.md, "If a change is stopped") adds no secret: it is sent with `RESEND_API_KEY`. Where it goes, `editor.agencyEmail` in `site.config.ts`, is a setting, not a secret.

`ANTHROPIC_API_KEY` is the one secret the ask box adds (see [docs/EDITING.md](EDITING.md), "The ask box"). Set a monthly spending limit on the Anthropic workspace that holds it. That limit is the backstop to the code's credit caps.

`TRY_IT_ANTHROPIC_API_KEY` is the key for the demo ask box in try-it mode (see [docs/EDITING.md](EDITING.md), "Try-it mode"). It is a separate key in its own workspace, with its own monthly spending limit, so the demo has its own spend limit. Set that limit too.

Setup for payments is in [docs/PAYMENTS.md](PAYMENTS.md). Setup for booking, including its calendar, is in [docs/BOOKING.md](BOOKING.md).

`INTAKE_SECRET` is also set on the Pipeline app copy, with the same value. The Worker never sends it to a browser.

The monthly note (docs/TRACKING.md, "Reports for the monthly note") adds **no new secret name**. `npm run owner-note` reads a service account key from a file on Grant's Mac, named by the environment variable `GOOGLE_REPORTS_KEY_FILE`; the file stays outside every repo and is never printed. The Connections page checks the existing name `GOOGLE_SERVICE_ACCOUNT_KEY` by name only. The monthly counts use the editor's existing `EDITOR_KV` binding.

## Bindings (not secrets)

A binding is a resource that Cloudflare attaches to the Worker by name. Nothing is typed in for a binding, so it is not a secret.
The owner's uploads (docs/EDITING.md, "Uploads") add no secret. They add these two bindings, and `npm run sync:config` writes
both into `wrangler.jsonc` only when `editor.enabled` and `editor.uploads.enabled` are both `true`.

| Name | What it is | Needed by | Set by |
| --- | --- | --- | --- |
| `UPLOADS` | The site's private R2 bucket for the owner's upload inbox, named `<workerName>-uploads`. Not public, no custom domain. | `editor.uploads.enabled` | `npx wrangler r2 bucket create <workerName>-uploads`, then `npm run sync:config` (docs/EDITING.md, steps h and k) |
| `IMAGES` | The Cloudflare Images binding. The Worker uses it to turn uploaded photos into WebP, and to turn the logo into a PNG for the gift card certificate. It has no key. | `editor.uploads.enabled`, or `payments` set in `site.config.ts` (docs/PAYMENTS.md) | `npm run sync:config`. Images must be available on the account. |

Run each command from the repo folder. It asks for the value with hidden input, so the value never appears on screen or in your
shell history.

- **Previews do not share production secrets.** Set the same names for previews with the `preview base-config` commands, with the
  same values. A preview copies the base secrets **when it is created**, so set them before pushing a branch; later changes do not
  reach existing previews.
- To fix one existing preview, also set the secret on it: `npx wrangler preview secret put <NAME> --name <branch-name>` (this
  creates a new deployment of that preview).
- List names only, never values: `npx wrangler secret list` (production), `npx wrangler preview base-config secret list` (new
  previews), `npx wrangler preview secret list --name <branch-name>` (one preview).
- Each `secret put` creates a new production version (a row in Deployments). If it fails with "latest version of your Worker isn't
  currently deployed", use the dashboard instead: Workers & Pages, your Worker, Settings, Variables and Secrets.
- Previews write to the Sheet's `Preview` tab and email only the site's own address, so preview secrets can be the same as
  production ones. With `"pipeline"`, a preview never posts to the Pipeline app.

## Apps Script Script Properties (`apps-script` writer only)

Set in the Apps Script editor: Project Settings, Script properties. These are not Worker secrets and they live in Google, not in
this repo.

| Property | Required | What it is |
| --- | --- | --- |
| `SHEET_SECRET` | Yes | The shared secret. Must equal the Worker secret `SHEET_WEBHOOK_SECRET`. While it is unset the script refuses every request. |
| `TAB_PRODUCTION` | No | Tab for live submissions. Defaults to `Submissions`, which is `contact.sheetTabs.production` in `site.config.ts`. |
| `TAB_PREVIEW` | No | Tab for branch previews. Defaults to `Preview`, which is `contact.sheetTabs.preview` in `site.config.ts`. |
| `TAB_FORMS` | No | Tab for live submissions of every other form (not the contact form). Defaults to `Forms`, which is `contact.sheetTabs.forms` in `site.config.ts`. |
| `TAB_FORMS_PREVIEW` | No | Tab for branch previews of the other forms. Defaults to `Forms preview`, which is `contact.sheetTabs.formsPreview` in `site.config.ts`. |
| `TAB_GIFT_CARDS` | No | Tab for live gift card sales (the ledger). Defaults to `Gift cards`, which is `contact.sheetTabs.giftCards` in `site.config.ts`. |
| `TAB_GIFT_CARDS_PREVIEW` | No | Tab for branch previews of gift card sales. Defaults to `Gift cards preview`, which is `contact.sheetTabs.giftCardsPreview` in `site.config.ts`. |
| `TAB_BOOKINGS` | No | Tab for live bookings (the booking ledger). Defaults to `Bookings`, which is `contact.sheetTabs.bookings` in `site.config.ts`. |
| `TAB_BOOKINGS_PREVIEW` | No | Tab for branch previews of bookings. Defaults to `Bookings preview`, which is `contact.sheetTabs.bookingsPreview` in `site.config.ts`. |
| `TAB_PAYPAL_ORDERS` | No | PayPal sites: tab of the live PayPal orders. Defaults to `PayPal orders`, which is `contact.paypalTabs.orders` in `site.config.ts`. |
| `TAB_PAYPAL_ORDERS_PREVIEW` | No | The same for branch previews. Defaults to `PayPal orders preview` (`contact.paypalTabs.ordersPreview`). |
| `TAB_GIFT_CARD_USES` | No | PayPal sites: tab of the live gift card uses. Defaults to `Gift card uses` (`contact.paypalTabs.uses`). |
| `TAB_GIFT_CARD_USES_PREVIEW` | No | The same for branch previews. Defaults to `Gift card uses preview` (`contact.paypalTabs.usesPreview`). |

If you rename a tab in `site.config.ts`, set the matching property here and rename the tab in the Sheet.

Forms add no new secret. The gift card, booking and PayPal tab names are the only later Script Properties, and they are in the table above. The Apps Script must be updated (a new version of the same web app) before new forms' answers reach the Sheet, before gift card sales reach the ledger (docs/PAYMENTS.md, step 6), before bookings reach the ledger (docs/BOOKING.md, step 8), and before a PayPal site takes a payment (docs/PAYMENTS.md, "PayPal").

## Public settings (not secrets)

| Name | What it is | Where |
| --- | --- | --- |
| `contact.turnstileSiteKey` | The Turnstile widget's **site key**. It ships in the page, so it is public by design. The matching secret key is the Worker secret above. | `site.config.ts` |
| `NEXT_PUBLIC_SITE_URL` | The site's public address, used for canonical URLs, Open Graph, the sitemap and JSON-LD. A build variable, not a secret. | `.env.example` shows the name; set it in the Cloudflare build settings. Falls back to `domain.url` in `site.config.ts`. |
| `contact.rateLimitIds` | `{ production, preview }`, two whole numbers written as strings, unique per site in its Cloudflare account. Register them in `docs/HOSTING.md`. | `site.config.ts`, then `npm run sync:config` |
| `contact.destination`, `contact.pipelineUrl` | Where a submission is saved: `"sheet"` (default) or `"pipeline"`. `pipelineUrl` is the Pipeline app copy's `https` address, needed for `"pipeline"`. | `site.config.ts` |

The site editor's other settings are not secrets. The App ID, the installation id, the Access team name and AUD tag, the KV namespace ids, the rate-limit id and the upload bucket name (`editor.uploads.bucket`) live in the `editor` block of `site.config.ts`. Setup is in [docs/EDITING.md](EDITING.md).

`NEXT_PUBLIC_*` variables are readable by anyone who visits the site. Never put a secret in one.

## Local testing values (published by Cloudflare, not secrets)

Cloudflare publishes Turnstile test keys. They are safe to use locally and to write in docs:

| Value | Meaning |
| --- | --- |
| Site key `1x00000000000000000000AA` | Always passes. The form uses it on localhost. |
| Secret key `1x0000000000000000000000000000000AA` | Always passes. Use as `TURNSTILE_SECRET_KEY` for `wrangler dev`. |
| Secret key `2x0000000000000000000000000000000AA` | Always fails. Use it to see the "couldn't verify" error. |

The README's "Local test of the Worker" section has the full `wrangler dev` command. In development mode the Worker sends no email
and writes no row, so the other secrets can be dummy values such as `x`.

## Never commit

- `.dev.vars` and `.dev.vars.*` (wrangler's local secrets file) and every `.env*` file except `.env.example`. They are git-ignored.
  If a command would stage one, stop.
- Service-account key files (`*.json` downloaded from Google Cloud), API keys, the Apps Script web-app URL, or the shared secret.
  The web-app URL is treated as a secret because anyone holding it and the shared secret can write rows.
- The GitHub App private key file (`*.pem`) downloaded from GitHub. Delete it once `GITHUB_APP_PRIVATE_KEY` is set.
- Real values in any doc, test, comment or pull request. Tests use obviously fake values and a mocked `fetch`.
- Anything sensitive in a `NEXT_PUBLIC_*` variable.

## GitHub Actions secret (not a Worker secret)

Only for "Build it for me" (docs/EDITING.md, that part; steps in `docs/proposals/big-ask-files/README.md`). It is on by default and stays hidden until this secret and the two variables beside it, `BIG_ASKS` and `EDITOR_BOT_LOGIN` (neither is secret), are there: `ANTHROPIC_API_KEY` as a repository secret on GitHub (Settings, Secrets and variables, Actions), from an Anthropic workspace of its own with a monthly spend limit. It has the same name as the ask box's Worker secret and is another key. The Worker never has it, and builds use no other new secret.
