/**
 * The Connections rows for the two Google readers (owner home, spec A2). A row is Connected only when the site's setting is
 * filled in and the Worker holds the service account secret (checked by name, never read out). No id is shown.
 */

export interface ReportsSettings {
  ga4PropertyId: string | null;
  searchConsoleSite: string | null;
}
export interface ConnectionRow {
  name: string;
  connected: boolean;
  line: string;
}

/** The one existing secret the Worker would use for a scheduled send; the monthly command reads a key file on Huston Logic's computer instead. */
export const REPORTS_SECRET_NAME = "GOOGLE_SERVICE_ACCOUNT_KEY";

export function reportsConnections(reports: ReportsSettings, presentSecrets: Iterable<string>): ConnectionRow[] {
  const present = new Set(presentSecrets);
  const hasKey = present.has(REPORTS_SECRET_NAME);
  const row = (name: string, id: string | null, what: string): ConnectionRow => {
    if (id !== null && id !== "" && hasKey) return { name, connected: true, line: `${what}` };
    return {
      name,
      connected: false,
      line: id !== null && id !== "" ? `${what} Waiting for Huston Logic to finish the Google sign-in.` : `${what} Huston Logic can connect it for you.`,
    };
  };
  return [
    row("Google Analytics", reports.ga4PropertyId, "Gives the monthly note your visits and where they came from."),
    row("Google Search Console", reports.searchConsoleSite, "Gives the monthly note the searches that found you."),
  ];
}
