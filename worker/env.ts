/** Bindings the contact Worker uses (wrangler.jsonc). Secrets are optional here so a missing one fails cleanly at runtime. */
export interface ContactEnv {
  SITE_ENV?: string;
  RESEND_API_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  /** Sheet writer "service-account" only. */
  GOOGLE_SERVICE_ACCOUNT_KEY?: string;
  GOOGLE_SHEET_ID?: string;
  /** Sheet writer "apps-script" only (the default): the web-app URL and the shared secret it checks. */
  SHEET_WEBHOOK_URL?: string;
  SHEET_WEBHOOK_SECRET?: string;
  /** Destination "pipeline" only: the shared secret the Pipeline app copy checks in the X-Intake-Secret header. */
  INTAKE_SECRET?: string;
  /** Payments only (`payments` in site.config.ts): a restricted Stripe key and the webhook's signing secret. */
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  /** Payments with PayPal only: the REST app's client id and secret (live in production, sandbox in previews). */
  PAYPAL_CLIENT_ID?: string;
  PAYPAL_CLIENT_SECRET?: string;
  CONTACT_RATE_LIMIT?: RateLimit;
  /** Present only with the editor on (wrangler.jsonc). The contact Worker adds one to a monthly count in it (worker/counts.ts) and nothing else. */
  EDITOR_KV?: KVNamespace;
  /** Optional, only with `timed.rebuild` on: the Workers Builds deploy hook the timer posts to when something has ended (worker/timed.ts). Never in `secrets.required`. */
  REBUILD_HOOK_URL?: string;
  /** The site's own static assets: the quote form reads `/catalog.json` (its price source) through it. */
  ASSETS?: Fetcher;
  /** Present while `booking` is set (wrangler.jsonc): the one-per-site lock that makes a time go to exactly one visitor (booking design R9). */
  BOOKING_LOCK?: DurableObjectNamespace;
  /** Only with the try-it demo ask box on (`editor.editMode.tryIt.ai.enabled`): its own AI key, so the demo has its own spend limit. Production only. */
  TRY_IT_ANTHROPIC_API_KEY?: string;
  /** Present only with the demo ask box on (wrangler.jsonc): the one-per-site meter that counts its asks (try-it design T10). */
  TRY_IT_METER?: DurableObjectNamespace;
  /** Present while payments or editor uploads are on (wrangler.jsonc): the gift card certificate turns the logo into a PNG with it. */
  IMAGES?: ImagesBinding;
}

/** Bindings the owner's chat tools add. All optional: they exist only when `editor.enabled` is true (wrangler.jsonc). */
export interface EditorEnv extends ContactEnv {
  OAUTH_KV?: KVNamespace;
  EDITOR_KV?: KVNamespace;
  EDITOR_RATE_LIMIT?: RateLimit;
  ASSETS?: Fetcher;
  GITHUB_APP_PRIVATE_KEY?: string;
  /** Only with the ask box on (`editor.editMode.ai.enabled`): the key for the AI the Worker calls. Production only. */
  ANTHROPIC_API_KEY?: string;
  /** Present only when `editor.uploads.enabled` is true: the private inbox bucket (the Images binding is in ContactEnv). */
  UPLOADS?: R2Bucket;
}

/** Whether the submission reached its destination. "skipped" means it was deliberately not sent (a preview never posts to the real app). */
export type SaveStatus = "saved" | "failed" | "skipped";

/**
 * - development: `wrangler dev` on localhost. No email, no Sheet: the Worker logs a summary instead.
 * - preview: branch previews. Mail goes only to the site's own address, rows go to the Preview tab.
 * - production: the live site.
 */
export type Mode = "development" | "preview" | "production";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Reads the mode from SITE_ENV, with two guards: development only counts on a local host (so a stray setting can never
 * turn the live form into one that sends nothing), and any workers.dev host other than the production one
 * (`<workerName>.<account>.workers.dev`) is treated as a preview. Returns null for anything unexpected.
 * `workerName` is `domain.workerName` and `previewHostSuffix` is `domain.previewHostSuffix` in site.config.ts. A
 * placeholder worker name matches no host, so every workers.dev host counts as a preview (fails safe).
 */
export function resolveMode(siteEnv: string | undefined, hostname: string, workerName: string, previewHostSuffix: string): Mode | null {
  if (siteEnv === "development") return LOCAL_HOSTS.has(hostname) ? "development" : null;
  if (siteEnv === "preview") return "preview";
  if (siteEnv === "production") {
    if (hostname.endsWith(previewHostSuffix) && !hostname.startsWith(`${workerName}.`)) return "preview";
    return "production";
  }
  return null;
}

/** One structured log line. Only fixed event names and numbers: never names, emails, messages, IPs or secrets. */
export function log(event: string, detail: Record<string, string | number | boolean> = {}): void {
  console.log(JSON.stringify({ event, ...detail }));
}

/** Network calls give up after this long, so a slow provider can't hold the visitor's request open. */
export const TIMEOUT_MS = 8000;

/** True for responses worth one retry: rate limits and server errors. */
export function retryable(status: number): boolean {
  return status === 429 || status >= 500;
}
