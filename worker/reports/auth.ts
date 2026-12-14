import { googleAccessToken } from "../google-auth.ts";

/**
 * The two read-only scopes the monthly note's readers use. The service account signs in through worker/google-auth.ts, the
 * same way the booking calendar does.
 * https://developers.google.com/analytics/devguides/reporting/data/v1/rest (analytics.readonly)
 * https://developers.google.com/webmaster-tools/v1/how-tos/authorizing (webmasters.readonly)
 */
export const ANALYTICS_SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
export const SEARCH_CONSOLE_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";

/** An access token for one scope, or null when the key is missing, invalid or refused. */
export function reportsToken(keyJson: string | undefined, scope: string): Promise<string | null> {
  return googleAccessToken(keyJson, scope);
}
