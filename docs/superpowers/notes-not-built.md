# Not built in the monthly note (for STATUS.md)

- **Meta ad spend:** needs a Meta Marketing API system user token (a secret and an account step, Grant's) and the ad account id; the reader would be a third file beside `ga4.ts`. Owner-only: the token.
- **A direct Google Ads connection:** needs a Google Ads developer token (approval by Google, days to weeks), OAuth for the client's account and a customer id; until then, cost comes only through the GA4 link (`advertiserAdCost`). Owner-only: the token and the account link.
- **Uptime from an outside monitor:** needs a monitor service (an account, Grant's choice) and either its API key or a status page to read; the note would show only the month's uptime figure. Owner-only: the account and the key.
- **Sending the note by email:** see docs/proposals/monthly-note-send.md (cron trigger, Resend sender: owner-only).
