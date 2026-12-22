// What is connected to the site, for the owner's Connections page. Reads the settings and only the NAMES of the secrets the Worker
// holds (a Set of names that exist and are not empty); a value never reaches this file.
import type { WorkerConfig } from "../config.ts";
import { reportsConnections } from "../reports/connections.ts";

export interface ConnectionRow {
  name: string;
  connected: boolean;
  line: string;
}

/** Settings for the monthly note's Google reports (`reports` in site.config.ts). */
export interface ReportsSettings {
  ga4PropertyId: string | null;
  searchConsoleSite: string | null;
}

export type ConnectionsConfig = Pick<WorkerConfig, "destination" | "sheetWriter" | "payments" | "booking" | "timed"> & {
  editor: { ask: { enabled: boolean } };
  reports?: ReportsSettings | null;
};

/** The names of the secrets the Worker checks, in the order the owner would not care about: only whether each exists. */
export const WATCHED_SECRETS = [
  "RESEND_API_KEY",
  "TURNSTILE_SECRET_KEY",
  "INTAKE_SECRET",
  "SHEET_WEBHOOK_URL",
  "SHEET_WEBHOOK_SECRET",
  "GOOGLE_SERVICE_ACCOUNT_KEY",
  "GOOGLE_SHEET_ID",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "PAYPAL_CLIENT_ID",
  "PAYPAL_CLIENT_SECRET",
  "ANTHROPIC_API_KEY",
] as const;

/** Builds the set of secret names that exist and are non-empty strings. Never reads a value out of this function. */
export function presentSecretNames(env: object): Set<string> {
  const bag = env as Record<string, unknown>;
  return new Set(WATCHED_SECRETS.filter((name) => typeof bag[name] === "string" && (bag[name] as string).length > 0));
}

function formSecrets(config: ConnectionsConfig): string[] {
  const always = ["RESEND_API_KEY", "TURNSTILE_SECRET_KEY"];
  if (config.destination === "pipeline") return [...always, "INTAKE_SECRET"];
  if (config.sheetWriter === "service-account") return [...always, "GOOGLE_SERVICE_ACCOUNT_KEY", "GOOGLE_SHEET_ID"];
  return [...always, "SHEET_WEBHOOK_URL", "SHEET_WEBHOOK_SECRET"];
}

function paymentSecrets(config: ConnectionsConfig): string[] {
  return config.payments?.provider === "paypal" ? ["PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET"] : ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"];
}

const has = (present: Set<string>, names: string[]): boolean => names.every((name) => present.has(name));

const NOT_SET_UP = "Not set up yet. Huston Logic connects it.";

/** `timedAuto` is the timer's own test of the deploy hook (`comesDownOnItsOwn`, worker/timed.ts), so the row never promises what the timer would refuse. */
export function connectionRows(config: ConnectionsConfig, present: Set<string>, timedAuto = false): ConnectionRow[] {
  const forms = has(present, formSecrets(config));
  const payments = config.payments !== null && has(present, paymentSecrets(config));
  const booking = config.booking !== null && present.has("GOOGLE_SERVICE_ACCOUNT_KEY");
  const ask = config.editor.ask.enabled && present.has("ANTHROPIC_API_KEY");
  const timed = config.timed?.rebuild === true && timedAuto;
  const reports = config.reports ?? null;
  return [
    { name: "Form messages", connected: forms, line: forms ? "Messages from your contact form reach you." : "Not set up yet. Huston Logic connects it." },
    ...reportsConnections({ ga4PropertyId: reports?.ga4PropertyId ?? null, searchConsoleSite: reports?.searchConsoleSite ?? null }, present),
    { name: "Payments", connected: payments, line: payments ? "Your site can take payments." : config.payments === null ? "Not turned on for this site." : NOT_SET_UP },
    { name: "Booking", connected: booking, line: booking ? "Your calendar is connected for bookings." : config.booking === null ? "Not turned on for this site." : NOT_SET_UP },
    { name: "Ask box", connected: ask, line: ask ? "The ask box in Edit mode is on." : config.editor.ask.enabled ? NOT_SET_UP : "Not turned on for this site." },
    { name: "Comes down on its own", connected: timed, line: timed ? "Announcements, days off, different hours and events leave your site after their last day." : config.timed?.rebuild === true ? NOT_SET_UP : "Not turned on for this site." },
  ];
}
