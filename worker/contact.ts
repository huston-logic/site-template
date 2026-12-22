import type { PaymentsConfig } from "../src/payments/config.ts";
import { GIFT_CERTIFICATE_PATH } from "../src/booking/api.ts";
import { QUOTE_FORM_ID } from "../src/catalog/schema.ts";
import bundledGiftCards from "../src/content/gift-cards.json" with { type: "json" };
import type { GiftCardSettings } from "../src/gift-cards/schema.ts";
import { honeypot } from "../src/content/contact-fields.ts";
import { CONTACT_BODY_BYTES } from "../src/forms/contact.ts";
import { contactKeys, validateContact, type ContactInput, type ContactSubmission } from "../src/lib/contact-validation.ts";
import { appendRowViaAppsScript } from "./apps-script.ts";
import { leadSource, readAttribution } from "./attribution.ts";
import { workerConfig, type WorkerConfig } from "./config.ts";
import { sendEmail } from "./email.ts";
import { makeTally, type CountKind } from "./counts.ts";
import { log, resolveMode, type ContactEnv, type Mode, type SaveStatus } from "./env.ts";
import { findForm, formFiles, formSpec, TOKEN_KEY, type Delivery, type FormSource, type LazySpec, type SubmissionSpec } from "./forms.ts";
import type { GiftCardDeps, MakeCertificate } from "./gift-cards/deps.ts";
import { buildBookingDeps, handleBookingEvent, handleBookingRoute, isBookingPath } from "./booking/routes.ts";
import { finishPayments } from "./payments/finish.ts";
import { cleanupHolds } from "./booking/cleanup.ts";
import type { BookingOptions } from "./booking/deps.ts";
import { handlePaymentsRoute, isPaymentsPath } from "./gift-cards/routes.ts";
import { DEFAULT_TRY_IT } from "./editor/edit-mode/try-it/contract.ts";
import { jsonResponse } from "./http.ts";
import { makeCertificate } from "./gift-cards/make-certificate.ts";
import { loadCatalogData, quoteLazySpec } from "./quote.ts";
import { autoReplyEmail, notificationEmail, pipelineMessage, sheetRow } from "./messages.ts";
import { sendToPipeline } from "./pipeline.ts";
import { handleTryItAsk, isTryItAskPath, type TryItAskOptions } from "./try-it/ask.ts";
import { readBody } from "./read-body.ts";
import { appendRow } from "./sheets.ts";
import { runTimed } from "./timed.ts";
import { verifyTurnstile } from "./turnstile.ts";
import { handleVisit } from "./visit.ts";

/**
 * The form Worker (docs/website-plan.md E6, and the forms design for the other forms). wrangler.jsonc runs it only for
 * /api/*; everything else is the static export in ./out. POST /api/contact (the contact form) and POST /api/forms/<id>
 * (every other form) run one handler with a per-form spec: same-origin JSON, body limit, rate limit, honeypot, the same
 * validation as the form, Turnstile, then the save (a Sheet row, or a lead in the client's Pipeline app copy:
 * `contact.destination`), the email to the site owner and, for the contact form, the automatic reply (for a download
 * form, the download email). It never reports success unless the note reached the owner (the Sheet, the app or the
 * email) and never sends HTML except the fixed automatic-reply template.
 * Every client-specific value (names, email, booking link, Worker name, Sheet tabs, Sheet writer) comes from
 * site.config.ts through worker/config.ts; `createWorker` takes that config so the tests can pass a fixture.
 */

const MAX_TOKEN_LENGTH = 2048;
const FORMS_PREFIX = "/api/forms/";
const CONTACT_KEYS = new Set<string>([...contactKeys, honeypot.name, TOKEN_KEY]);
const REPLY_HEADERS = { "Auto-Submitted": "auto-replied", "X-Auto-Response-Suppress": "All" };

/** What the form reads. `error` picks the message; `fields` lists the Rev 7.1 field errors. */
type ApiBody = { ok: true; autoReply?: boolean; delivered?: boolean } | { ok: false; error: "invalid" | "rejected" | "rate_limited" | "failed" | "changed" | "unavailable"; fields?: string[]; message?: string };

const CSP = { "content-security-policy": "default-src 'none'; frame-ancestors 'none'" };

function json(status: number, body: ApiBody | { error: string }, extra: Record<string, string> = {}): Response {
  return jsonResponse(status, body, { ...CSP, ...extra });
}

/** The Sheet writer is chosen here (`contact.sheetWriter` in site.config.ts). Both return true only when the row was saved. */
function saveRow(config: WorkerConfig, env: ContactEnv, tab: string, row: string[], uniqueCell?: number): Promise<boolean> {
  // The Apps Script skips a gift card row whose code is already in its tab (docs/apps-script/contact-sheet.gs), so `uniqueCell` is for the service account only.
  return config.sheetWriter === "apps-script"
    ? appendRowViaAppsScript(env.SHEET_WEBHOOK_URL, env.SHEET_WEBHOOK_SECRET, tab, row)
    : appendRow(env.GOOGLE_SERVICE_ACCOUNT_KEY, env.GOOGLE_SHEET_ID, tab, row, uniqueCell);
}

/**
 * THE one place a submission is saved, chosen by `contact.destination` in site.config.ts. Every form builds its own
 * `Delivery` (Sheet tabs and row, Pipeline lead); this function only decides where it goes. Returns "saved" only when
 * the contact is really in the destination; "skipped" when it was deliberately not sent (a preview never posts to the
 * client's real app). The notification email follows this result and always goes out (see handleSubmission).
 *
 * THIRD DESTINATION GOES HERE. "Another tool the client names" is not built (docs/PROCESS.md rule 15). To add one:
 * add its name to `Destination` in worker/config.ts and to `DESTINATIONS` and `secretsFor` in scripts/config-rules.mjs,
 * add its label to `saveLine` in worker/messages.ts, write its sender next to worker/pipeline.ts (true only when saved,
 * fixed log names), add a branch below, and add tests beside "the Pipeline app destination" in worker/contact.test.ts.
 */
async function saveSubmission(config: WorkerConfig, env: ContactEnv, mode: Mode, delivery: Delivery): Promise<SaveStatus> {
  if (config.destination === "pipeline") {
    if (mode !== "production") return "skipped";
    return (await sendToPipeline(config.pipelineUrl, env.INTAKE_SECRET, delivery.lead)) ? "saved" : "failed";
  }
  const tab = mode === "preview" ? delivery.tabs.preview : delivery.tabs.production;
  return (await saveRow(config, env, tab, delivery.row, delivery.uniqueCell)) ? "saved" : "failed";
}

/** The contact form's spec: its flat body, 16 KB limit, rate key, Turnstile action, Sheet row, Pipeline message, notification and B7b reply. */
function contactSpec(config: WorkerConfig): SubmissionSpec<ContactSubmission> {
  return {
    maxBytes: CONTACT_BODY_BYTES,
    keys: CONTACT_KEYS,
    action: "contact",
    needsBooking: true,
    rateKey: (ip) => ip,
    validate: (fields) => validateContact(fields as ContactInput),
    dryRun(value) {
      log("dry_run", { messageLength: value.message.length, partner: value.topic === "partner" });
      return { ok: true, autoReply: true };
    },
    delivery: (value, mode, receivedAt, attribution) => ({
      tabs: { production: config.sheetTabs.production, preview: config.sheetTabs.preview },
      row: sheetRow(value, mode, receivedAt, attribution),
      lead: { name: value.name, email: value.email, message: pipelineMessage(config, value), business: value.business, ...leadSource(attribution, receivedAt) },
    }),
    notification: (value, mode, receivedAt, status, attribution) => ({ ...notificationEmail(config, value, mode, receivedAt, status, attribution), replyTo: value.email }),
    async finish({ env, siteEmail, bookingUrl }, value, mode, id) {
      const reply = autoReplyEmail(config, value, mode, bookingUrl ?? "");
      const recipient = mode === "production" ? value.email : siteEmail;
      const replyFrom = `${config.replyFromName} <${siteEmail}>`;
      const autoReplied = await sendEmail(env.RESEND_API_KEY, { from: replyFrom, to: recipient, replyTo: siteEmail, headers: REPLY_HEADERS, ...reply }, `${id}-reply`, "auto_reply");
      if (!autoReplied) log("auto_reply_failed");
      return { ok: true, autoReply: autoReplied };
    },
  };
}

async function handleSubmission<T>(config: WorkerConfig, given: SubmissionSpec<T> | LazySpec<T>, request: Request, env: ContactEnv, url: URL, tally?: (kind: CountKind, mode: Mode) => void, kind: CountKind = "contact"): Promise<Response> {
  const head = "head" in given ? given.head : given;
  const mode = resolveMode(env.SITE_ENV, url.hostname, config.workerName, config.previewHostSuffix);
  if (!mode) {
    log("config_invalid_mode");
    return json(500, { ok: false, error: "failed" });
  }

  // Only the site's own pages may post here. A JSON content type also forces a CORS preflight from anywhere else,
  // and the Worker never answers one.
  const fetchSite = request.headers.get("sec-fetch-site");
  if (request.headers.get("origin") !== url.origin || (fetchSite !== null && fetchSite !== "same-origin")) {
    log("rejected_origin");
    return json(403, { ok: false, error: "rejected" });
  }
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return json(415, { ok: false, error: "rejected" });
  }
  if (Number(request.headers.get("content-length") ?? "0") > head.maxBytes) return json(413, { ok: false, error: "rejected" });
  const text = await readBody(request, head.maxBytes);
  if (text === null) return json(413, { ok: false, error: "rejected" });

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return json(400, { ok: false, error: "rejected" });
  }
  if (typeof data !== "object" || data === null || Array.isArray(data) || Object.keys(data).some((key) => !head.keys.has(key))) {
    return json(400, { ok: false, error: "rejected" });
  }
  const fields = data as Record<string, unknown>;

  const ip = request.headers.get("cf-connecting-ip");
  if (env.CONTACT_RATE_LIMIT) {
    const { success } = await env.CONTACT_RATE_LIMIT.limit({ key: head.rateKey(ip ?? "unknown") });
    if (!success) {
      log("rate_limited");
      return json(429, { ok: false, error: "rate_limited" });
    }
  } else {
    log("rate_limit_binding_missing");
  }

  // The spam trap gets an honest error, never a pretend success.
  const trap = fields[honeypot.name];
  if (trap !== undefined && trap !== "") {
    log("honeypot_filled");
    return json(400, { ok: false, error: "rejected" });
  }

  // The price source is read only now, after the cheap checks above, so a cross-origin or rate-limited post never costs a read.
  let spec: SubmissionSpec<T>;
  if ("head" in given) {
    const full = await given.resolve();
    if (!full) {
      log(given.unavailableEvent);
      return json(502, { ok: false, error: "failed" });
    }
    spec = full;
  } else {
    spec = given;
  }

  const result = spec.validate(fields);
  if (!result.ok) {
    if (result.changed) return json(409, { ok: false, error: "changed" });
    if (result.unavailable !== undefined) return json(409, { ok: false, error: "unavailable", message: result.unavailable });
    if (result.malformed || result.fields.length === 0) return json(400, { ok: false, error: "rejected" });
    return json(400, { ok: false, error: "invalid", fields: result.fields });
  }
  const submission = result.value;

  // A missing or refused secret is our fault, not the visitor's: answer "failed" (502), never "couldn't verify".
  if (!env.TURNSTILE_SECRET_KEY) {
    log("turnstile_config_missing");
    return json(502, { ok: false, error: "failed" });
  }
  const token = fields[TOKEN_KEY];
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    log("turnstile_token_missing");
    return json(403, { ok: false, error: "rejected" });
  }
  const check = await verifyTurnstile(env.TURNSTILE_SECRET_KEY, token, ip);
  if (check.unavailable) {
    log("turnstile_unavailable", { codes: check.errorCodes.join(",") });
    return json(502, { ok: false, error: "failed" });
  }
  // Cloudflare's test keys (local development only) return no action and hostname "example.com".
  const strict = mode !== "development";
  const reason = !check.success
    ? "not_success"
    : strict && check.hostname !== url.hostname
      ? "hostname_mismatch"
      : strict && check.action !== spec.action
        ? "action_mismatch"
        : null;
  if (reason) {
    log("turnstile_failed", { reason, codes: check.errorCodes.join(",") });
    return json(403, { ok: false, error: "rejected" });
  }

  const received = new Date(Date.now());
  const receivedAt = received.toISOString();
  // The lead source is outside text from the visitor's cookie: cleaned field by field, never able to fail a submission.
  const attribution = readAttribution(request.headers.get("cookie"), Math.floor(received.getTime() / 1000));
  if (mode === "development") return json(200, spec.dryRun(submission));

  // Fail closed while the site email (or, for the contact form, the booking link) is still unset (the starter template): no Sheet row, no mail.
  const { siteEmail, bookingUrl } = config;
  if (!siteEmail || (spec.needsBooking && !bookingUrl)) {
    log("config_incomplete");
    return json(502, { ok: false, error: "failed" });
  }
  const from = `${config.fromName} <${siteEmail}>`;

  // The destination goes first so the email to the owner can say whether the contact was saved. The email always sends.
  // The visitor sees success only if the contact reached the client somewhere: the destination or the email.
  const id = crypto.randomUUID();
  const status = await saveSubmission(config, env, mode, spec.delivery(submission, mode, receivedAt, attribution));
  const notification = spec.notification(submission, mode, receivedAt, status, attribution);
  const notified = await sendEmail(env.RESEND_API_KEY, { from, to: siteEmail, ...notification }, `${id}-notify`, "notify");

  if (status !== "saved" && !notified) {
    log("capture_failed");
    return json(502, { ok: false, error: "failed" });
  }
  if (!notified) log(config.destination === "pipeline" ? "notify_failed_pipeline_saved" : "notify_failed_sheet_saved");

  // The monthly count (worker/counts.ts) is scheduled, never awaited, and never changes the answer below.
  tally?.(kind, mode);
  return json(200, await spec.finish({ config, env, siteEmail, bookingUrl }, submission, mode, id));
}

/** What a test (or the integration) can replace in the payments routes. The production defaults are below. */
export interface WorkerOptions extends BookingOptions {
  /** The gift card settings. Default: the bundled `src/content/gift-cards.json`, like the form files. */
  giftCards?: GiftCardSettings;
  /** Makes the certificate PDF. Default: throws until the real maker is wired in at integration. */
  makeCertificate?: MakeCertificate;
  /** Milliseconds, like `Date.now`. Default: `Date.now`. */
  now?: () => number;
  /** Posts to the deploy hook (worker/timed.ts). Default: the global `fetch`. */
  timedFetch?: typeof fetch;
  /** The try-it demo ask route's AI `fetch`, Turnstile check and meter. Defaults: the global `fetch`, the real check and the `TRY_IT_METER` Durable Object. */
  tryIt?: TryItAskOptions;
}

/** On a PayPal site the visitor's own request takes the money and delivers, so it runs to its end even if they close the tab. */
function runsOn(payments: PaymentsConfig | null, ctx: ExecutionContext | undefined, work: Promise<Response>): Promise<Response> {
  if (payments?.provider === "paypal") ctx?.waitUntil(work.catch(() => undefined));
  return work;
}

const bundledSettings: GiftCardSettings = bundledGiftCards;

/**
 * Builds the Worker from a config. The default export below uses the real site.config.ts and the generated form
 * registry; the tests pass a fixture config and, for the forms, their own definitions. The form with id `quote` gets the
 * catalog extras (worker/quote.ts) when `quoteExtras` is true, which is the default for the real registry only: a test
 * that uses its own "quote" fixture opts in with a third argument.
 */
export function createWorker(config: WorkerConfig, forms: FormSource = formFiles, quoteExtras: boolean = forms === formFiles, options: WorkerOptions = {}) {
  /** What the payments routes and a PayPal site's timer need, built once per request or run. */
  const giftCardDeps = (payments: PaymentsConfig, env: ContactEnv, mode: Mode, url: URL, ctx?: ExecutionContext): GiftCardDeps => {
    const tally = makeTally(env.EDITOR_KV, ctx, mode === "production", options.now);
    const save = (saveMode: Mode, delivery: Delivery) => saveSubmission(config, env, saveMode, delivery);
    // Booking's share of the webhook exists only while `booking` is on (booking design R1).
    const bookingDeps = buildBookingDeps({ config, env, mode, url, options, save, tally });
    return {
      config,
      payments,
      env,
      mode,
      url,
      settings: options.giftCards ?? bundledSettings,
      makeCertificate: options.makeCertificate ?? makeCertificate,
      now: options.now ?? Date.now,
      save,
      tally,
      ...(bookingDeps ? { booking: (type, session, provider) => handleBookingEvent(bookingDeps, type, session, provider) } : {}),
    };
  };
  /**
   * The payments and booking part of the cron (while `booking` and `payments` are on, or on a PayPal site): removes the holds of closed
   * checkouts and finishes a paid booking whose webhook never came; on a PayPal site it also finishes any sale whose steps stopped halfway.
   * A cron has no host, so the mode comes from the site's own address.
   */
  async function finishSales(env: ContactEnv): Promise<void> {
    if (!config.payments || (!config.booking && config.payments.provider !== "paypal")) return;
    const url = new URL(config.editor.siteUrl);
    const mode = resolveMode(env.SITE_ENV, url.hostname, config.workerName, config.previewHostSuffix);
    if (mode !== "production") return;
    if (config.payments.provider === "paypal") {
      try {
        await finishPayments(giftCardDeps(config.payments, env, mode, url));
      } catch {
        log("finish_payments_failed");
      }
    }
    if (!config.booking) return;
    const deps = buildBookingDeps({ config, env, mode, url, options, save: (saveMode, delivery) => saveSubmission(config, env, saveMode, delivery) });
    if (!deps) return;
    try {
      await cleanupHolds(deps);
    } catch {
      log("cleanup_failed");
    }
  }
  return {
    async fetch(request: Request, env: ContactEnv, ctx?: ExecutionContext): Promise<Response> {
      const url = new URL(request.url);
      if (url.pathname === "/api/visit") return handleVisit(request, url);
      if (isTryItAskPath(url.pathname)) {
        // Off, or not the live site, or without its key or meter: the route does not exist (try-it design T9).
        return handleTryItAsk(request, env, { tryIt: config.tryIt ?? { production: false, previews: false, ai: { ...DEFAULT_TRY_IT.ai } }, editor: config.editor, workerName: config.workerName, previewHostSuffix: config.previewHostSuffix }, options.tryIt);
      }
      if (isPaymentsPath(url.pathname)) {
        // Off means nothing ships: a site without `payments` answers 404 on every payments route (design R1).
        const { payments } = config;
        if (!payments) return json(404, { error: "not_found" });
        const mode = resolveMode(env.SITE_ENV, url.hostname, config.workerName, config.previewHostSuffix);
        if (!mode) {
          log("config_invalid_mode");
          return json(500, { ok: false, error: "failed" });
        }
        return runsOn(payments, ctx, handlePaymentsRoute(url.pathname, request, giftCardDeps(payments, env, mode, url, ctx)));
      }
      if (isBookingPath(url.pathname)) {
        // Off means nothing ships: a site without `booking` answers 404 on every booking route (booking design R1).
        if (!config.booking) return json(404, { error: "not_found" });
        // The certificate lookup exists only while `giftCardRedemption` is on (redemption design G1): the same 404 as an off route.
        if (url.pathname === GIFT_CERTIFICATE_PATH && !config.giftCardRedemption) return json(404, { error: "not_found" });
        const mode = resolveMode(env.SITE_ENV, url.hostname, config.workerName, config.previewHostSuffix);
        if (!mode) {
          log("config_invalid_mode");
          return json(500, { ok: false, error: "failed" });
        }
        const deps = buildBookingDeps({ config, env, mode, url, options, save: (saveMode, delivery) => saveSubmission(config, env, saveMode, delivery), tally: makeTally(env.EDITOR_KV, ctx, mode === "production", options.now) });
        if (!deps) return json(500, { ok: false, error: "failed" });
        return runsOn(config.payments, ctx, handleBookingRoute(url.pathname, request, deps));
      }
      const tallyFor = (kind: CountKind, mode: Mode): void => makeTally(env.EDITOR_KV, ctx, mode === "production", options.now)(kind);
      const isContact = url.pathname === "/api/contact";
      const formId = url.pathname.startsWith(FORMS_PREFIX) ? url.pathname.slice(FORMS_PREFIX.length) : null;
      if (!isContact && formId === null) return json(404, { error: "not_found" });

      // An unknown or archived form is a 404 before anything is read, limited or sent.
      let formResponse: ((request: Request) => Promise<Response>) | null = null;
      if (formId !== null) {
        const found = findForm(config, forms, formId);
        if (found.kind === "missing") return json(404, { error: "not_found" });
        if (found.kind === "invalid") {
          log("form_definition_invalid");
          return json(500, { ok: false, error: "failed" });
        }
        const { def } = found;
        if (quoteExtras && formId === QUOTE_FORM_ID) {
          // Fail closed: without the site's catalog data the Worker has no prices to compute from. It is read after the cheap checks.
          const lazy = quoteLazySpec(config, def, () => loadCatalogData(env, url.href));
          formResponse = (req) => handleSubmission(config, lazy, req, env, url, tallyFor, "form");
        } else {
          const spec = formSpec(config, def, formId);
          formResponse = (req) => handleSubmission(config, spec, req, env, url, tallyFor, "form");
        }
      }
      if (request.method !== "POST") return json(405, { error: "method_not_allowed" }, { allow: "POST" });
      return formResponse ? formResponse(request) : handleSubmission(config, contactSpec(config), request, env, url, tallyFor, "contact");
    },
    /** The cron (every 15 minutes, only while a feature below needs it). Each job runs on its own: one that does not apply, or fails, never stops the other. */
    async scheduled(controller: ScheduledController, env: ContactEnv): Promise<void> {
      try {
        await finishSales(env);
      } finally {
        await runTimed({ config, env, assets: env.ASSETS, fetch: options.timedFetch ?? fetch, log, scheduledTime: controller.scheduledTime });
      }
    },
  } satisfies ExportedHandler<ContactEnv>;
}

export default createWorker(workerConfig);
