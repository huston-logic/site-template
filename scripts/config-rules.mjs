// Rules for site.config.ts that `npm run check:config` (scripts/sync-config.mjs) enforces, and the Worker secret names
// each form destination needs. Pure functions over a config object, so they have tests (config-rules.test.mjs).
// Names only, never values (docs/SECRETS.md).
import { isHttpsOrigin } from "../worker/pipeline-url.ts"; // the same rule the Worker applies before it sends the secret
import { RESERVED_PATHS } from "../src/blocks/schema.ts";
import { fontsModule } from "../src/brand/fonts.ts";
import { FONTS_PATH, PALETTE_PATH } from "../src/brand/generated.ts";
import { PALETTE_VARIABLES, paletteCss } from "../src/brand/palette.ts";
import { HOLIDAYS } from "../src/nudges/holidays.ts";
import { PAYMENT_CURRENCIES, PAYMENT_PROVIDERS } from "../src/payments/config.ts";
import { motionProblems } from "../src/motion/config.ts";
import { trackingProblems } from "../src/tracking/config.ts";

const DESTINATIONS = ["sheet", "pipeline"];
const WRITERS = ["apps-script", "service-account"];

// The template's own rate-limit ids (docs/HOSTING.md). A site made from the template must pick its own pair.
const TEMPLATE_IDS = ["1001", "1002"];

const PLACEHOLDER = /\[\[[^\]]*\]\]/;

/**
 * Secret names for `secrets.required` in wrangler.jsonc. Always RESEND_API_KEY and TURNSTILE_SECRET_KEY; then
 * INTAKE_SECRET for the "pipeline" destination, or the Sheet writer's pair for "sheet" (a missing destination is "sheet").
 * A set `payments` (site.config.ts) appends its provider's two secrets. A set `booking` appends the Google service-account key
 * (the calendar is read and written with it), once, even when the Sheet writer already needs it.
 */
export function secretsFor(contact, payments = null, booking = null) {
  const contactSecrets = contactSecretsFor(contact);
  const paymentSecrets = payments?.provider === "paypal" ? ["PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET"] : ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"];
  const names = payments ? [...contactSecrets, ...paymentSecrets] : contactSecrets;
  return booking && !names.includes("GOOGLE_SERVICE_ACCOUNT_KEY") ? [...names, "GOOGLE_SERVICE_ACCOUNT_KEY"] : names;
}

function contactSecretsFor(contact) {
  const destination = contact.destination ?? "sheet";
  if (!DESTINATIONS.includes(destination)) {
    throw new Error(`site.config.ts contact.destination must be "sheet" or "pipeline", not ${JSON.stringify(destination)}`);
  }
  const always = ["RESEND_API_KEY", "TURNSTILE_SECRET_KEY"];
  if (destination === "pipeline") return [...always, "INTAKE_SECRET"];
  if (contact.sheetWriter === "apps-script") return [...always, "SHEET_WEBHOOK_URL", "SHEET_WEBHOOK_SECRET"];
  if (contact.sheetWriter === "service-account") return [...always, "GOOGLE_SERVICE_ACCOUNT_KEY", "GOOGLE_SHEET_ID"];
  throw new Error(`site.config.ts contact.sheetWriter must be "apps-script" or "service-account", not ${JSON.stringify(contact.sheetWriter)}`);
}

// The template's own editor rate-limit id (docs/HOSTING.md).
const TEMPLATE_EDITOR_ID = "1003";

/** The paths the owner's editor adds to run_worker_first, only when editor.enabled is true. */
export const EDITOR_PATHS = [
  "/mcp",
  "/owner",
  "/owner/*",
  "/oauth/*",
  "/_sections/*",
  "/_owner/*",
  "/.well-known/oauth-authorization-server",
  "/.well-known/oauth-protected-resource",
  "/.well-known/oauth-protected-resource/*",
];

const blank = (value) => typeof value !== "string" || value.trim() === "" || PLACEHOLDER.test(value);

/** Problems with the `editor` block. Nothing is checked while it is missing or disabled. */
function editorProblems(c) {
  const e = c.editor;
  if (!e || e.enabled !== true) return [];
  const problems = [];
  const need = (path, message) => problems.push(`site.config.ts  editor.${path} ${message}`);

  const emails = Array.isArray(e.ownerEmails) ? e.ownerEmails : [];
  if (emails.length === 0) need("ownerEmails", "needs at least one owner email");
  for (const email of emails) {
    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      need("ownerEmails", `has a value that is not an email address: ${JSON.stringify(email)}`);
    }
  }

  const team = e.access?.teamDomain;
  if (typeof team !== "string" || !/^[a-z0-9-]+$/.test(team)) {
    need("access.teamDomain", `must be the Cloudflare Access team name only (lowercase letters, digits and dashes), not ${JSON.stringify(team)}`);
  }
  if (blank(e.access?.aud)) need("access.aud", "must be set to the Access application's AUD tag");

  for (const key of ["owner", "repo", "botLogin"]) {
    if (blank(e.github?.[key])) need(`github.${key}`, "must be set");
  }
  for (const key of ["appId", "installationId"]) {
    const value = e.github?.[key];
    if (typeof value !== "string" || !/^[0-9]+$/.test(value)) {
      need(`github.${key}`, `must be a whole number written as a string, not ${JSON.stringify(value)}`);
    }
  }
  if (blank(e.workersSubdomain)) need("workersSubdomain", "must be set to the account's workers.dev subdomain");

  for (const key of ["oauth", "editor"]) {
    const id = e.kv?.[key];
    if (typeof id !== "string" || !/^[0-9a-f]{32}$/.test(id)) {
      need(`kv.${key}`, `must be a KV namespace id (32 lowercase hex characters), not ${JSON.stringify(id)}`);
    }
  }
  if (!Number.isInteger(e.dailyChangeLimit) || e.dailyChangeLimit < 1) {
    need("dailyChangeLimit", `must be a whole number of at least 1, not ${JSON.stringify(e.dailyChangeLimit)}`);
  }

  const id = e.rateLimitId;
  if (typeof id !== "string" || !/^[0-9]+$/.test(id)) {
    need("rateLimitId", `must be a whole number written as a string, like "2003", not ${JSON.stringify(id)}`);
  } else {
    const contactIds = [c.contact?.rateLimitIds?.production, c.contact?.rateLimitIds?.preview];
    if (contactIds.includes(id)) {
      need("rateLimitId", `is ${id}, the same as a contact form id. Bindings with the same id share counters, so pick another`);
    }
    const configured = typeof c.domain?.workerName === "string" && !PLACEHOLDER.test(c.domain.workerName);
    if (configured && id === TEMPLATE_EDITOR_ID) {
      need("rateLimitId", `is ${id}, the template's own id. Take a free number from docs/HOSTING.md and add the row there`);
    }
  }
  return problems;
}

const UPLOAD_TYPES = ["jpeg", "png", "webp", "heic", "pdf"];
const MAX_PHOTO_BYTES = 20_000_000; // the Images binding's input limit
const MAX_PDF_BYTES = 10_000_000; // the scope check's PDF cap (scripts/change-scope-rules.mjs)
const BUCKET_NAME = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;

const ASK_MODELS = ["claude-haiku-5-5", "claude-sonnet-5-5"];
const ASK_KEYS = ["enabled", "model", "planModel", "monthlyCredits", "dailyCredits", "bigAsks"];
const BIG_KEYS = ["perMonth", "selfServe"];

/** Whole numbers of asks from 1 to 1,000. */
const askCredits = (value) => Number.isInteger(value) && value >= 1 && value <= 1000;

/** The ask box (`editor.editMode.ai`): the AI that turns the owner's words into edits. Nothing is checked while it is missing. */
function askProblems(c, mode) {
  const ai = mode.ai;
  if (ai === undefined) return [];
  const where = "site.config.ts  editor.editMode.ai";
  if (typeof ai !== "object" || ai === null || Array.isArray(ai)) return [`${where} must be { enabled, model, planModel, monthlyCredits, dailyCredits }`];
  const problems = [];
  for (const key of Object.keys(ai)) {
    if (!ASK_KEYS.includes(key)) problems.push(`${where}.${key} is not an ask box setting. The settings are: ${ASK_KEYS.join(", ")}`);
  }
  if (typeof ai.enabled !== "boolean") problems.push(`${where}.enabled must be true or false`);
  else if (ai.enabled && c.editor?.enabled !== true) problems.push(`${where}.enabled is true, but editor.enabled is not. The ask box is part of the owner's editor, so turn the editor on first`);
  else if (ai.enabled && mode.enabled !== true) problems.push(`${where}.enabled is true, but editor.editMode.enabled is not. The ask box lives in Edit mode, so turn Edit mode on first`);
  if (!ASK_MODELS.includes(ai.model)) problems.push(`${where}.model must be one of ${ASK_MODELS.map((m) => `"${m}"`).join(", ")}, not ${JSON.stringify(ai.model)}`);
  if (ai.planModel !== undefined && !ASK_MODELS.includes(ai.planModel)) problems.push(`${where}.planModel must be one of ${ASK_MODELS.map((m) => `"${m}"`).join(", ")}, not ${JSON.stringify(ai.planModel)}`);
  for (const key of ["monthlyCredits", "dailyCredits"]) {
    if (!askCredits(ai[key])) problems.push(`${where}.${key} must be a whole number from 1 to 1000, not ${JSON.stringify(ai[key])}`);
  }
  if (askCredits(ai.monthlyCredits) && askCredits(ai.dailyCredits) && ai.dailyCredits > ai.monthlyCredits) {
    problems.push(`${where}.dailyCredits (${ai.dailyCredits}) is more than monthlyCredits (${ai.monthlyCredits}), so the daily cap could never be reached`);
  }
  problems.push(...bigAsksProblems(ai, where));
  return problems;
}

/** `editor.editMode.ai.bigAsks`: { perMonth: 0 to 10, selfServe }. Above 0 is never a problem by itself: what it needs may come later. */
function bigAsksProblems(ai, ask) {
  const big = ai.bigAsks;
  if (big === undefined) return [];
  const where = `${ask}.bigAsks`;
  if (typeof big !== "object" || big === null || Array.isArray(big)) return [`${where} must be { perMonth, selfServe }`];
  const problems = [];
  for (const key of Object.keys(big)) {
    if (!BIG_KEYS.includes(key)) problems.push(`${where}.${key} is not a big builds setting. The settings are: ${BIG_KEYS.join(", ")}`);
  }
  if (!Number.isInteger(big.perMonth) || big.perMonth < 0 || big.perMonth > 10) problems.push(`${where}.perMonth must be a whole number from 0 to 10, not ${JSON.stringify(big.perMonth)}`);
  if (typeof big.selfServe !== "boolean") problems.push(`${where}.selfServe must be true or false`);
  return problems;
}

const TRY_IT_KEYS = ["enabled", "previews", "ai"];
const TRY_IT_AI_KEYS = ["enabled", "model", "dailyAsks", "visitorAsks"];
const TRY_IT_MAX_VISITOR_ASKS = 20; // TRY_IT_LIMITS.maxVisitorAsks in worker/editor/edit-mode/try-it/contract.ts

/**
 * Try-it mode (`editor.editMode.tryIt`): a visitor tries the editor with nothing saved. It needs neither the editor nor Edit
 * mode, so it is checked whether or not they are on. The demo ask box (`ai`) runs on the live site only, so it needs `enabled`.
 */
function tryItProblems(c) {
  const t = c.editor?.editMode?.tryIt;
  if (t === undefined) return [];
  const where = "site.config.ts  editor.editMode.tryIt";
  if (typeof t !== "object" || t === null || Array.isArray(t)) return [`${where} must be { enabled, previews, ai }`];
  const problems = [];
  for (const key of Object.keys(t)) {
    if (!TRY_IT_KEYS.includes(key)) problems.push(`${where}.${key} is not a try-it setting. The settings are: ${TRY_IT_KEYS.join(", ")}`);
  }
  for (const key of ["enabled", "previews"]) {
    if (typeof t[key] !== "boolean") problems.push(`${where}.${key} must be true or false`);
  }
  const ai = t.ai;
  if (ai === undefined) return problems;
  if (typeof ai !== "object" || ai === null || Array.isArray(ai)) return [...problems, `${where}.ai must be { enabled, model, dailyAsks, visitorAsks }`];
  for (const key of Object.keys(ai)) {
    if (!TRY_IT_AI_KEYS.includes(key)) problems.push(`${where}.ai.${key} is not a demo ask box setting. The settings are: ${TRY_IT_AI_KEYS.join(", ")}`);
  }
  if (typeof ai.enabled !== "boolean") problems.push(`${where}.ai.enabled must be true or false`);
  else if (ai.enabled && t.enabled === false) problems.push(`${where}.ai.enabled is true, but tryIt.enabled is not. The demo ask box runs on the live site only, so turn tryIt.enabled on first`);
  if (!ASK_MODELS.includes(ai.model)) problems.push(`${where}.ai.model must be one of ${ASK_MODELS.map((m) => `"${m}"`).join(", ")}, not ${JSON.stringify(ai.model)}`);
  if (!askCredits(ai.dailyAsks)) problems.push(`${where}.ai.dailyAsks must be a whole number from 1 to 1000, not ${JSON.stringify(ai.dailyAsks)}`);
  const visitorOk = Number.isInteger(ai.visitorAsks) && ai.visitorAsks >= 1 && ai.visitorAsks <= TRY_IT_MAX_VISITOR_ASKS;
  if (!visitorOk) problems.push(`${where}.ai.visitorAsks must be a whole number from 1 to ${TRY_IT_MAX_VISITOR_ASKS}, not ${JSON.stringify(ai.visitorAsks)}`);
  else if (askCredits(ai.dailyAsks) && ai.visitorAsks > ai.dailyAsks) {
    problems.push(`${where}.ai.visitorAsks (${ai.visitorAsks}) is more than dailyAsks (${ai.dailyAsks}), so one visitor could use the whole day`);
  }
  return problems;
}

/** The footer's sign-in link (`editor.signInLink`) needs the editor on, or it would lead to a page that does not exist. */
function signInLinkProblems(c) {
  const link = c.editor?.signInLink;
  if (link === undefined) return [];
  if (typeof link !== "boolean") return ["site.config.ts  editor.signInLink must be true or false"];
  if (link && c.editor?.enabled !== true) return ["site.config.ts  editor.signInLink is true, but editor.enabled is not. The link would lead to a page that does not exist, so turn the editor on first"];
  return [];
}

/** Edit mode (`editor.editMode`) is a front door on the owner's editor: on by default, it does nothing while the editor is off, but its ask box and catalog editing may not be turned on there. */
function editModeProblems(c) {
  const mode = c.editor?.editMode;
  if (mode === undefined) return [];
  if (typeof mode !== "object" || mode === null || typeof mode.enabled !== "boolean") {
    return ["site.config.ts  editor.editMode must be { enabled: true } or { enabled: false }"];
  }
  // Edit mode on is the template default: with the editor off it simply does nothing. What must not be silent is a sub-feature
  // (catalog editing, reviews, the ask box) turned on where it could never run.
  return [...catalogEditingProblems(c, mode), ...reviewsProblems(c, mode), ...nudgesProblems(mode), ...askProblems(c, mode)];
}

/** `editor.editMode.catalog`: { enabled }, which needs Edit mode on. Nothing is checked while it is missing. */
function catalogEditingProblems(c, mode) {
  const catalog = mode.catalog;
  if (catalog === undefined) return [];
  const where = "site.config.ts  editor.editMode.catalog";
  if (typeof catalog !== "object" || catalog === null || Array.isArray(catalog) || typeof catalog.enabled !== "boolean") return [`${where} must be { enabled: true } or { enabled: false }`];
  const extra = Object.keys(catalog).filter((key) => key !== "enabled");
  if (extra.length > 0) return [`${where}.${extra[0]} is not a catalog editing setting`];
  if (catalog.enabled && c.editor?.enabled !== true) return [`${where}.enabled is true, but editor.enabled is not. Catalog editing is part of the owner's editor, so turn the editor on first`];
  if (catalog.enabled && mode.enabled !== true) return [`${where}.enabled is true, but editor.editMode.enabled is not. Catalog editing lives in Edit mode, so turn Edit mode on first`];
  return [];
}

/** `editor.editMode.reviews`: true or false, and true needs Edit mode on. Nothing is checked while it is missing. */
function reviewsProblems(c, mode) {
  const where = "site.config.ts  editor.editMode.reviews";
  if (mode.reviews === undefined) return [];
  if (typeof mode.reviews !== "boolean") return [`${where} must be true or false`];
  if (mode.reviews && c.editor?.enabled !== true) return [`${where} is true, but editor.enabled is not. Adding a review is part of the owner's editor, so turn the editor on first`];
  if (mode.reviews && mode.enabled !== true) return [`${where} is true, but editor.editMode.enabled is not. A review is added in Edit mode, so turn Edit mode on first`];
  return [];
}

/**
 * `editor.editMode.nudges`: { enabled, country }. Nothing is checked while it is missing (it is then on, for the US). Like Edit mode, and
 * unlike catalog editing, it is on by default and does nothing where it cannot run, so it is no problem while the editor is off.
 */
function nudgesProblems(mode) {
  const nudges = mode.nudges;
  if (nudges === undefined) return [];
  const where = "site.config.ts  editor.editMode.nudges";
  if (typeof nudges !== "object" || nudges === null || Array.isArray(nudges) || typeof nudges.enabled !== "boolean" || typeof nudges.country !== "string") return [`${where} must be { enabled: true or false, country: "US" }`];
  const extra = Object.keys(nudges).filter((key) => key !== "enabled" && key !== "country");
  if (extra.length > 0) return [`${where}.${extra[0]} is not one of its settings (enabled, country)`];
  if (!Object.hasOwn(HOLIDAYS, nudges.country)) return [`${where}.country is ${JSON.stringify(nudges.country)}, which has no list of holidays. Use one of ${Object.keys(HOLIDAYS).map((code) => `"${code}"`).join(", ")}, or add the country's days to src/nudges/holidays.ts`];
  return [];
}

/**
 * Problems with `editor.uploads` (the owner's photo and PDF inbox). Nothing is checked while the block is missing. The
 * numbers are checked whether or not uploads are on; the bucket and the editor only matter once they are.
 */
function uploadsProblems(c) {
  const u = c.editor?.uploads;
  if (u === undefined || u === null) return [];
  const problems = [];
  const need = (path, message) => problems.push(`site.config.ts  editor.uploads.${path} ${message}`);
  const whole = (value) => Number.isInteger(value) && value >= 1;
  const names = UPLOAD_TYPES.map((t) => `"${t}"`).join(", ");

  for (const [key, cap] of [["maxPhotoBytes", MAX_PHOTO_BYTES], ["maxPdfBytes", MAX_PDF_BYTES], ["maxTotalBytes", null], ["maxPerDay", null]]) {
    if (!whole(u[key])) need(key, `must be a whole number of at least 1, not ${JSON.stringify(u[key])}`);
    else if (cap !== null && u[key] > cap) need(key, `is over the ${cap}-byte limit (${JSON.stringify(u[key])})`);
  }
  if (!whole(u.expireDays) || u.expireDays > 90) need("expireDays", `must be a whole number from 1 to 90, not ${JSON.stringify(u.expireDays)}`);

  if (!Array.isArray(u.types) || u.types.length === 0) {
    need("types", `needs at least one of ${names}`);
  } else {
    const seen = new Set();
    for (const type of u.types) {
      if (!UPLOAD_TYPES.includes(type)) need("types", `has ${JSON.stringify(type)}, which is not one of ${names}`);
      else if (seen.has(type)) need("types", `lists ${JSON.stringify(type)} more than once`);
      seen.add(type);
    }
  }

  if (u.enabled === true) {
    if (c.editor?.enabled !== true) need("enabled", "is true, but editor.enabled is not. Uploads exist only for the owner's editor, so turn the editor on first");
    if (typeof u.bucket !== "string" || !BUCKET_NAME.test(u.bucket)) {
      need("bucket", `must be an R2 bucket name (3 to 63 lowercase letters, digits and dashes, starting and ending with a letter or digit), not ${JSON.stringify(u.bucket)}`);
    }
  }
  return problems;
}

const FORM_SETTING_KEYS = ["maxForms", "maxFields", "maxAnswerChars", "maxBodyBytes"];

/** Problems with the `forms` block (the caps on forms owners add). Nothing is checked while it is missing. */
function formsProblems(c) {
  const f = c.forms;
  if (f === undefined || f === null) return [];
  const problems = [];
  for (const key of FORM_SETTING_KEYS) {
    if (!Number.isInteger(f[key]) || f[key] < 1) problems.push(`site.config.ts  forms.${key} must be a whole number of at least 1, not ${JSON.stringify(f[key])}`);
  }
  for (const key of Object.keys(f)) {
    if (!FORM_SETTING_KEYS.includes(key)) problems.push(`site.config.ts  forms.${key} is not a form setting. The settings are: ${FORM_SETTING_KEYS.join(", ")}`);
  }
  return problems;
}

/** The text of wrangler.jsonc, generated from site.config.ts. Editor bindings appear only when editor.enabled is true. */
export function wranglerText(c) {
  const { limit, periodSeconds } = c.contact.rateLimit;
  const ids = c.contact.rateLimitIds;
  const editor = c.editor?.enabled === true ? c.editor : null;
  const uploads = editor && editor.uploads?.enabled === true ? editor.uploads : null;
  const payments = c.payments ? c.payments : null;
  const booking = c.booking ? c.booking : null;
  const askOn = editor !== null && editor.editMode?.enabled === true && editor.editMode.ai?.enabled === true;
  // The demo ask box (try-it mode) needs neither the editor nor Edit mode, and runs on the live site only.
  const tryIt = c.editor?.editMode?.tryIt;
  const tryItAskOn = tryIt?.enabled === true && tryIt.ai?.enabled === true;
  const secrets = [
    ...secretsFor(c.contact, payments, booking),
    ...(editor ? ["GITHUB_APP_PRIVATE_KEY"] : []),
    ...(askOn ? ["ANTHROPIC_API_KEY"] : []),
    ...(tryItAskOn ? ["TRY_IT_ANTHROPIC_API_KEY"] : []),
  ];
  // The footer's sign-in link leads to /owner, which the editor answers on the site's own domain only (worker/index.ts): turn the
  // workers.dev address off so the link cannot be reached where /owner is a 404. Branch previews keep their own addresses.
  const signInLink = editor && c.editor.signInLink === true
    ? `  // editor.signInLink is on: no workers.dev address, where /owner would be a 404 (docs/EDITING.md, "The sign-in link").
  "workers_dev": false,
  "preview_urls": true,
`
    : "";
  const rate = (name, id, lim, period) => `{ "name": "${name}", "namespace_id": "${id}", "simple": { "limit": ${lim}, "period": ${period} } }`;
  const contactRate = (id) => rate("CONTACT_RATE_LIMIT", id, limit, periodSeconds);
  const paths = ["/api/*", ...(editor ? EDITOR_PATHS : [])].map((p) => `"${p}"`).join(", ");
  const kv = editor
    ? `  // The owner's chat tools: OAuth tokens, and drafts with change times (docs/SECRETS.md).
  "kv_namespaces": [
    { "binding": "OAUTH_KV", "id": "${editor.kv.oauth}" },
    { "binding": "EDITOR_KV", "id": "${editor.kv.editor}" }
  ],
`
    : "";
  const uploadBindings = uploads
    ? `  // The owner's photo and PDF inbox: a private R2 bucket (docs/EDITING.md).
  "r2_buckets": [{ "binding": "UPLOADS", "bucket_name": "${uploads.bucket}" }],
  // Resizes and converts uploaded photos to WebP.
  "images": { "binding": "IMAGES" },
`
    : "";
  // Uploads already add the Images binding; payments need it only to turn the logo into a PNG for the certificate.
  const paymentsImages =
    payments && !uploads
      ? `  // Turns the uploaded logo into a PNG for the gift card certificate (docs/PAYMENTS.md).
  "images": { "binding": "IMAGES" },
`
      : "";
  // Durable Objects: the booking lock and the demo ask box's meter. A class that has shipped cannot be dropped without a
  // "deleted_classes" migration (which erases its data), so each migration is kept even if its feature is later turned off.
  // The list only ever grows at the end, booking's first, so a site that adds the other feature keeps the same list (try-it design T10).
  const durableBindings = [
    ...(booking ? ['{ "name": "BOOKING_LOCK", "class_name": "BookingLock" }'] : []),
    ...(tryItAskOn ? ['{ "name": "TRY_IT_METER", "class_name": "TryItMeter" }'] : []),
  ];
  const durableMigrations = [
    ...(booking ? ['{ "tag": "booking-lock-v1", "new_sqlite_classes": ["BookingLock"] }'] : []),
    ...(tryItAskOn ? ['{ "tag": "try-it-meter-v1", "new_sqlite_classes": ["TryItMeter"] }'] : []),
  ];
  const durableObjects =
    durableBindings.length === 0
      ? ""
      : `${booking ? "  // Serialises booking checkouts per calendar so two visitors cannot take one time (docs/BOOKING.md).\n" : ""}${tryItAskOn ? "  // Counts the try-it demo ask box's asks per visitor and per day, atomically (docs/EDITING.md, \"Try-it mode\").\n" : ""}  "durable_objects": { "bindings": [${durableBindings.join(", ")}] },
  // Once deployed, ${durableBindings.length > 1 ? "a class" : "this class"} cannot be removed without a delete migration, which erases its data.
  "migrations": [${durableMigrations.join(", ")}],
`;
  const bookingBindings = booking
    ? `${durableObjects}  // Every 15 minutes: releases the holds of checkouts that were never paid and finishes bookings whose webhook was missed.
  "triggers": { "crons": ["*/15 * * * *"] },
`
    : durableObjects;
  // A PayPal site uses no webhook, so without booking's timer it needs its own (docs/PAYMENTS.md, "PayPal").
  const paypalTimer =
    payments?.provider === "paypal" && !booking
      ? `  // Every 15 minutes: finishes a paid sale whose steps stopped halfway.
  "triggers": { "crons": ["*/15 * * * *"] },
`
      : "";
  // The same timer for things that end on a date; booking's or PayPal's already runs it when either is on.
  const timedTimer =
    c.timed?.rebuild === true && bookingBindings === durableObjects && paypalTimer === ""
      ? `  // Every 15 minutes: asks for a new build when something with a last day has ended (worker/timed.ts, docs/SECRETS.md).
  "triggers": { "crons": ["*/15 * * * *"] },
`
      : "";
  // The editor's own 5-minute timer joins the 15-minute one's `triggers` key where there is one: the file takes each key once.
  const fifteen = Boolean(booking) || paypalTimer !== "" || timedTimer !== "";
  const watchNote = `  // Every 5 minutes: tells Huston Logic when a published change is stopped (worker/editor/watch.ts).
`;
  const watched = (block) => (editor ? block.replace('  "triggers": { "crons": ["*/15 * * * *"] },', `${watchNote}  "triggers": { "crons": ["*/15 * * * *", "*/5 * * * *"] },`) : block);
  const watchTimer = editor && !fifteen ? `${watchNote}  "triggers": { "crons": ["*/5 * * * *"] },
` : "";
  const previewBooking = booking ? `,\n    "durable_objects": { "bindings": [{ "name": "BOOKING_LOCK", "class_name": "BookingLock" }] }` : "";
  const ratelimits = editor
    ? `[
    ${contactRate(ids.production)},
    ${rate("EDITOR_RATE_LIMIT", editor.rateLimitId, 30, 60)}
  ]`
    : `[${contactRate(ids.production)}]`;
  return `{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "${c.domain.workerName}",
${signInLink}  // The Worker entry: the contact form on /api/*${editor ? " and the owner's chat tools" : ""}. Every page and file is served from ./out.
  "main": "./worker/index.ts",
  "compatibility_date": "2026-11-11",
  "assets": {
    "directory": "./out",
    "binding": "ASSETS",
    "not_found_handling": "404-page",
    "run_worker_first": [${paths}]
  },
  "vars": { "SITE_ENV": "production" },
  // Names only. Values are set with \`wrangler secret put\` (README, "Contact form").
  "secrets": {
    "required": [${secrets.map((name) => `"${name}"`).join(", ")}]
  },
${kv}${uploadBindings}${paymentsImages}${watched(bookingBindings)}${watched(paypalTimer)}${watched(timedTimer)}${watchTimer}  "ratelimits": ${ratelimits},
  // Invocation logs would store request metadata; the Worker's own log lines hold no personal data.
  "observability": { "enabled": true, "logs": { "invocation_logs": false } },
  // Worker Previews (branch previews) do not inherit the settings above, so they are repeated here.
  // Preview secrets are separate: \`wrangler preview base-config secret put\`. The editor never runs on a preview.
  "previews": {
    "vars": { "SITE_ENV": "preview" },
    "ratelimits": [${contactRate(ids.preview)}]${previewBooking}
  }
}
`;
}

/** Problems with the `payments` setting. null or missing means payments are off. */
function paymentsProblems(c) {
  const p = c.payments;
  if (p === undefined || p === null) return [];
  const need = (path, message) => `site.config.ts  payments${path} ${message}`;
  if (typeof p !== "object" || Array.isArray(p)) return [need("", `must be null or { provider: "stripe" or "paypal", currency }, not ${JSON.stringify(p)}`)];
  const problems = [];
  if (!PAYMENT_PROVIDERS.includes(p.provider)) problems.push(need(".provider", `must be ${PAYMENT_PROVIDERS.map((name) => `"${name}"`).join(" or ")}, not ${JSON.stringify(p.provider)}`));
  if (p.provider === "paypal") {
    // PayPal keeps no record of a sale's details, so the client's Sheet is its database, through the Apps Script (PayPal design P1, P2).
    if ((c.contact?.destination ?? "sheet") !== "sheet" || c.contact?.sheetWriter !== "apps-script") {
      problems.push(need(".provider", 'is "paypal", which needs contact.destination "sheet" and contact.sheetWriter "apps-script": the Google Sheet is its database'));
    }
    const tabs = Object.values(c.contact?.paypalTabs ?? {});
    const every = [...tabs, ...Object.values(c.contact?.sheetTabs ?? {})];
    if (tabs.some((tab) => typeof tab !== "string" || tab === "" || every.filter((other) => other === tab).length > 1)) problems.push("site.config.ts  contact.paypalTabs must be four tab names, each different from every other tab");
  }
  if (!PAYMENT_CURRENCIES.includes(p.currency)) {
    problems.push(need(".currency", `must be one of ${PAYMENT_CURRENCIES.join(", ")} (lowercase, two-decimal currencies only), not ${JSON.stringify(p.currency)}`));
  }
  for (const key of Object.keys(p)) if (key !== "provider" && key !== "currency") problems.push(need(`.${key}`, "is not a payments setting. The settings are: provider, currency"));
  return problems;
}

const BOOKING_KEYS = ["calendarId", "busyCalendarIds", "previewCalendarId"];
const MAX_BUSY_CALENDARS = 10;
const CALENDAR_ID_MAX = 254;

/** A Google Calendar id: text, no spaces, at most 254 characters. Returns the reason it is not one, or null. */
function calendarIdProblem(value) {
  if (typeof value !== "string" || value === "") return "must be a calendar id (text)";
  if (/\s/.test(value)) return "must not contain spaces";
  if (value.length > CALENDAR_ID_MAX) return `must be at most ${CALENDAR_ID_MAX} characters`;
  return null;
}

/** A real zone name the runtime knows, and not "UTC" (a default nobody chose). */
function zoneIsUsable(zone) {
  if (typeof zone !== "string" || zone === "" || zone.toUpperCase() === "UTC") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Problems with the `booking` setting (the calendar). null or missing means booking is off. */
function bookingProblems(c) {
  const b = c.booking;
  if (b === undefined || b === null) return [];
  const need = (path, message) => `site.config.ts  booking${path} ${message}`;
  if (typeof b !== "object" || Array.isArray(b)) return [need("", `must be null or { calendarId, busyCalendarIds, previewCalendarId }, not ${JSON.stringify(b)}`)];
  const problems = [];
  const idProblem = calendarIdProblem(b.calendarId);
  if (idProblem) problems.push(need(".calendarId", `${idProblem}, not ${JSON.stringify(b.calendarId)}`));
  if (!Array.isArray(b.busyCalendarIds)) problems.push(need(".busyCalendarIds", `must be a list of calendar ids (it can be empty), not ${JSON.stringify(b.busyCalendarIds)}`));
  else {
    if (b.busyCalendarIds.length > MAX_BUSY_CALENDARS) problems.push(need(".busyCalendarIds", `lists ${b.busyCalendarIds.length} calendars; at most ${MAX_BUSY_CALENDARS}`));
    b.busyCalendarIds.forEach((id, index) => {
      const bad = calendarIdProblem(id);
      if (bad) problems.push(need(`.busyCalendarIds[${index}]`, `${bad}, not ${JSON.stringify(id)}`));
      else if (id === b.calendarId) problems.push(need(`.busyCalendarIds[${index}]`, "is the booking calendar itself; list only other calendars to read busy time from"));
    });
  }
  const preview = b.previewCalendarId;
  if (preview === undefined) problems.push(need(".previewCalendarId", "is missing; set a test calendar's id, or null so a preview shows times but refuses to book"));
  else if (preview !== null) {
    const bad = calendarIdProblem(preview);
    if (bad) problems.push(need(".previewCalendarId", `${bad} (or null), not ${JSON.stringify(preview)}`));
    else if (preview === b.calendarId) problems.push(need(".previewCalendarId", "is the same as calendarId. A preview must write to a test calendar, never the real one"));
  }
  for (const key of Object.keys(b)) if (!BOOKING_KEYS.includes(key)) problems.push(need(`.${key}`, `is not a booking setting. The settings are: ${BOOKING_KEYS.join(", ")}`));
  if (!zoneIsUsable(c.business?.timeZone)) problems.push(`site.config.ts  business.timeZone is ${JSON.stringify(c.business?.timeZone)}. Booking needs the business's own time zone, like "America/Chicago": every opening time, booking and email uses it.`);
  return problems;
}

/** Problems with the `giftCardRedemption` setting. Missing or false is off; true needs payments (the certificates) and booking (where they are spent). */
function redemptionProblems(c) {
  const r = c.giftCardRedemption;
  if (r === undefined || r === false) return [];
  if (r !== true) return [`site.config.ts  giftCardRedemption must be true or false, not ${JSON.stringify(r)}`];
  const problems = [];
  if (!c.payments) problems.push("site.config.ts  giftCardRedemption is true, but payments is not set. Gift certificates are sold through payments, so turn payments on first (docs/PAYMENTS.md)");
  if (!c.booking) problems.push("site.config.ts  giftCardRedemption is true, but booking is not set. A certificate is spent on a booking, so turn booking on first (docs/BOOKING.md)");
  return problems;
}

/** Problems with the `timed` setting (things with a last day come down on their own). Missing or `{ rebuild: false }` is off; on, a last day must end at the business's own midnight. */
function timedProblems(c) {
  const t = c.timed;
  if (t === undefined) return [];
  if (typeof t !== "object" || t === null || Array.isArray(t) || typeof t.rebuild !== "boolean") return ["site.config.ts  timed must be { rebuild: true } or { rebuild: false }"];
  const extra = Object.keys(t).filter((key) => key !== "rebuild");
  if (extra.length > 0) return [`site.config.ts  timed.${extra[0]} is not a setting. The one setting is timed.rebuild`];
  if (t.rebuild && !zoneIsUsable(c.business?.timeZone)) return [`site.config.ts  timed.rebuild is true, but business.timeZone is ${JSON.stringify(c.business?.timeZone)}. Set the business's own time zone first, like "America/Chicago": a last day ends at its midnight`];
  return [];
}

/** Problems with the `reports` group (the monthly note's Google readers). Missing, or both null, is off. */
export function reportsProblems(r) {
  if (r === undefined || r === null) return [];
  const problems = [];
  const { ga4PropertyId, searchConsoleSite } = r;
  if (ga4PropertyId !== null && ga4PropertyId !== undefined && !(typeof ga4PropertyId === "string" && /^\d{5,15}$/.test(ga4PropertyId))) {
    problems.push(`site.config.ts  reports.ga4PropertyId must be null or the GA4 property number (digits only, as a string), not ${JSON.stringify(ga4PropertyId)}`);
  }
  if (searchConsoleSite !== null && searchConsoleSite !== undefined) {
    const ok = typeof searchConsoleSite === "string" && (/^sc-domain:[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(searchConsoleSite) || /^https:\/\/[^\s/]+\/(?:[^\s]*\/)?$/.test(searchConsoleSite));
    if (!ok) problems.push(`site.config.ts  reports.searchConsoleSite must be null, "sc-domain:example.com" or an https address ending in "/", not ${JSON.stringify(searchConsoleSite)}`);
  }
  return problems;
}

/** Problems with the `fixedMenu` setting. Missing or false is off (each page file's `menu` entry is the menu). */
function fixedMenuProblems(c) {
  const f = c.fixedMenu;
  if (f === undefined || f === true || f === false) return [];
  return [`site.config.ts  fixedMenu must be true or false, not ${JSON.stringify(f)}`];
}

/** Problems with the `fixedBrand` setting. Missing or false is off (the palette and fonts come from brand.json). */
function fixedBrandProblems(c) {
  const f = c.fixedBrand;
  if (f === undefined || f === true || f === false) return [];
  return [`site.config.ts  fixedBrand must be true or false, not ${JSON.stringify(f)}`];
}

/**
 * Problems with the contact page's address (`contact.pagePath`, default "/contact") and the booking fallback that points at
 * it. One segment: lowercase words joined by single hyphens; never "/" or an address the site already owns (the same list
 * the content check uses, `RESERVED_PATHS`).
 */
/** Routes that own every address under them (the blog, and the booking and gift card thank-you pages), so `<pagePath>/thanks` could not be built there. */
const FOLDER_OWNED_PATHS = ["/blog", "/booking", "/gift-cards"];

function contactPathProblems(c) {
  const contact = c.contact ?? {};
  const pagePath = contact.pagePath ?? "/contact";
  const problems = [];
  const bad = (why) => problems.push(`site.config.ts  contact.pagePath must be one address like "/contact" or "/contact-us" (lowercase words joined by hyphens), ${why}, not ${JSON.stringify(pagePath)}`);
  if (typeof pagePath !== "string" || !/^\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pagePath)) bad("with one segment and no trailing slash");
  else if (RESERVED_PATHS.includes(pagePath)) bad("and not an address the site already uses");
  else if (FOLDER_OWNED_PATHS.includes(pagePath) || EDITOR_PATHS.some((p) => p.split("/")[1] === pagePath.slice(1))) bad("and not an address another part of the site owns");
  else {
    const fallback = contact.bookingFallbackPath;
    if (fallback !== undefined && (typeof fallback !== "string" || !fallback.startsWith(`${pagePath}#`))) {
      problems.push(`site.config.ts  contact.bookingFallbackPath must start with "${pagePath}#" (the contact page's section), not ${JSON.stringify(fallback)}`);
    }
  }
  return problems;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** `editor.agencyEmail`: null, or where Huston Logic is emailed about a stopped change or a request (worker/editor/stopped-email.ts, request-email.ts). */
function agencyEmailProblems(c) {
  const email = c.editor?.agencyEmail;
  if (email === undefined || email === null || (typeof email === "string" && EMAIL_RE.test(email.trim()))) return [];
  return [`site.config.ts  editor.agencyEmail must be null or an email address, not ${JSON.stringify(email)}`];
}

/** `editor.requiredChecks` (optional): the checks a build needs green before it is ready (worker/editor/edit-mode/ask/big-runner.ts). */
function requiredChecksProblems(c) {
  const checks = c.editor?.requiredChecks;
  if (checks === undefined || (Array.isArray(checks) && checks.length > 0 && checks.every((name) => typeof name === "string" && name.trim() !== "" && name === name.trim()))) return [];
  return ["site.config.ts  editor.requiredChecks must be a list of check names, such as [\"check\", \"a11y\"], or left out for the usual ones"];
}

/**
 * Build it for me does not show, or could not finish, though the ask box is on: it is turned off here (a site made before it was on by default
 * keeps its 0), a setting is missing, or `selfServe` waits for a job ci.yml does not have. One line. `ciWorkflow` is the text of
 * .github/workflows/ci.yml, null when there is none; left out, that part is not judged.
 */
function bigBuildWarnings(c, { ciWorkflow } = {}) {
  const { editor } = c;
  const ai = editor?.editMode?.ai;
  if (editor?.enabled !== true || ai?.enabled !== true) return [];
  // Left out, the Worker's own default is on.
  if ((ai.bigAsks?.perMonth ?? 2) === 0) return ["site.config.ts  Build it for me is off: editor.editMode.ai.bigAsks.perMonth is 0. The usual is 2 (docs/proposals/big-ask-files/README.md, step 0). Leave it at 0 only if this site should not have it"];
  const missing = [...(editor.workersSubdomain ? [] : ["editor.workersSubdomain"]), ...(editor.github?.botLogin ? [] : ["editor.github.botLogin"])];
  if (missing.length > 0) return [`site.config.ts  Build it for me stays hidden until ${missing.join(" and ")} ${missing.length === 1 ? "is" : "are"} set`];
  if (ai.bigAsks?.selfServe === true && ciWorkflow !== undefined && !/^ {2}big-ask-scope:[ \t]*(?:#.*)?\r?$/m.test(ciWorkflow ?? "")) {
    return ["site.config.ts  Build it for me stays hidden: editor.editMode.ai.bigAsks.selfServe is true, and .github/workflows/ci.yml has no job big-ask-scope (docs/proposals/big-ask-files/README.md, step 7)"];
  }
  return [];
}

/** Worth saying, and no failure. */
export function configWarnings(c, repo) {
  return [...agencyEmailWarnings(c), ...bigBuildWarnings(c, repo)];
}

function agencyEmailWarnings(c) {
  if (c.editor?.enabled !== true || c.editor.agencyEmail) return [];
  return ["site.config.ts  editor.agencyEmail is null, so the emails about a stopped change and about a request go to the site's own address (contact.siteEmail). Set it to Huston Logic's address"];
}

/** One plain line per problem; an empty array means the config passes. */
export function configProblems(c) {
  return [...siteProblems(c), ...contactPathProblems(c), ...paymentsProblems(c), ...bookingProblems(c), ...redemptionProblems(c), ...timedProblems(c), ...agencyEmailProblems(c), ...requiredChecksProblems(c), ...fixedBrandProblems(c), ...fixedMenuProblems(c), ...motionProblems(c.motion), ...tryItProblems(c), ...trackingProblems(c.tracking), ...reportsProblems(c.reports)];
}

function siteProblems(c) {
  const problems = [];
  const { contact, domain } = c;

  const destination = contact.destination ?? "sheet";
  if (!DESTINATIONS.includes(destination)) {
    problems.push(`site.config.ts  contact.destination must be "sheet" or "pipeline", not ${JSON.stringify(contact.destination)}`);
  }
  if (!WRITERS.includes(contact.sheetWriter)) {
    problems.push(`site.config.ts  contact.sheetWriter must be "apps-script" or "service-account", not ${JSON.stringify(contact.sheetWriter)}`);
  }
  if (destination === "pipeline" && !isHttpsOrigin(contact.pipelineUrl)) {
    problems.push(
      `site.config.ts  contact.pipelineUrl must be the Pipeline app copy's https origin, like "https://pipeline.example.com" (lowercase, no path, no trailing slash, no ":443"), not ${JSON.stringify(contact.pipelineUrl)}`,
    );
  }

  // A preview must never write into the production tab: each production tab and its preview tab need different names.
  const tabs = contact.sheetTabs;
  if (tabs && typeof tabs === "object") {
    for (const [live, preview] of [["production", "preview"], ["forms", "formsPreview"], ["giftCards", "giftCardsPreview"], ["bookings", "bookingsPreview"]]) {
      if (typeof tabs[live] === "string" && tabs[live] !== "" && tabs[live] === tabs[preview]) {
        problems.push(`site.config.ts  contact.sheetTabs.${live} and .${preview} are both ${JSON.stringify(tabs[live])}. Give them different names, or a preview would write into the production tab`);
      }
    }
  }

  const ids = contact.rateLimitIds;
  if (!ids || typeof ids !== "object") {
    problems.push("site.config.ts  contact.rateLimitIds is missing. Set { production, preview } to two whole numbers from docs/HOSTING.md");
    return [...problems, ...formsProblems(c), ...editorProblems(c), ...uploadsProblems(c), ...editModeProblems(c), ...signInLinkProblems(c)];
  }
  let numeric = true;
  for (const key of ["production", "preview"]) {
    if (typeof ids[key] !== "string" || !/^[0-9]+$/.test(ids[key])) {
      numeric = false;
      problems.push(`site.config.ts  contact.rateLimitIds.${key} must be a whole number written as a string, like "2001", not ${JSON.stringify(ids[key])}`);
    }
  }
  if (numeric) {
    if (ids.production === ids.preview) {
      problems.push("site.config.ts  contact.rateLimitIds.production and .preview must be different numbers");
    }
    // The template keeps 1001 and 1002; a site is "configured" once its Worker name is no longer a placeholder.
    const configured = typeof domain?.workerName === "string" && !PLACEHOLDER.test(domain.workerName);
    if (configured) {
      for (const key of ["production", "preview"]) {
        if (TEMPLATE_IDS.includes(ids[key])) {
          problems.push(
            `site.config.ts  contact.rateLimitIds.${key} is ${ids[key]}, the template's own id. Take a free pair from docs/HOSTING.md (new sites start at 2001) and add the row there`,
          );
        }
      }
    }
  }
  return [...problems, ...formsProblems(c), ...editorProblems(c), ...uploadsProblems(c), ...editModeProblems(c), ...signInLinkProblems(c)];
}

/**
 * The two files generated from src/content/brand.json: the palette and the fonts module. A brand that does not pass the
 * generators (a color that is not #rrggbb, a font that is not curated) throws a plain error; the full judgement of
 * brand.json (contrast, logo) is `npm run check:content`.
 */
export function brandFiles(brand) {
  return { [PALETTE_PATH]: paletteCss(brand.colors), [FONTS_PATH]: fontsModule(brand.fonts) };
}

/**
 * The generated brand files for a site: the two from brand.json, or none when `fixedBrand` is true (the site's own code
 * then holds the palette and the fonts, and brand.json generates nothing).
 */
export function brandGenerated(c, brand) {
  return c.fixedBrand === true ? {} : brandFiles(brand);
}

/**
 * The `--hl-*` colors a hand-written palette (fixedBrand) leaves out, as variable names. A name counts only when it is
 * declared (`--hl-rust:`) outside a comment, so every library block keeps its colors.
 */
export function paletteProblems(cssText) {
  const code = cssText.replace(/\/\*[\s\S]*?\*\//g, "");
  return PALETTE_VARIABLES.filter((name) => !new RegExp(`(^|[\\s;{])${name}\\s*:`).test(code));
}

/**
 * What `check:config` says about a fixed brand's two hand-written files: each must exist, and the palette must define every
 * `--hl-*` color. `read(path)` returns the text, or null when the file is missing.
 */
export function fixedBrandFileProblems(read) {
  const problems = [];
  const palette = read(PALETTE_PATH);
  if (palette === null) problems.push(`  - ${PALETTE_PATH} is missing. With fixedBrand true the site's own code holds it (docs/TEMPLATE.md, "A fixed brand")`);
  else {
    const missing = paletteProblems(palette);
    if (missing.length > 0) problems.push(`  - ${PALETTE_PATH} leaves out ${missing.join(", ")}. Every library block uses these colors, so define each one (you may add your own)`);
  }
  if (read(FONTS_PATH) === null) problems.push(`  - ${FONTS_PATH} is missing. With fixedBrand true the site's own code holds it and it must export fontVariables`);
  return problems;
}

/** The generated module that holds the contact page's address, so client code never imports the whole site.config.ts. */
export const CONTACT_PATH_FILE = "src/blocks/contact-path.generated.ts";

/** Its text for a site.config.ts `contact.pagePath` (missing means "/contact"). */
export function contactPathSource(pagePath = "/contact") {
  return `// Generated from site.config.ts contact.pagePath by npm run sync:config; do not edit.
export const CONTACT_PATH: string = ${JSON.stringify(pagePath)};
export const THANKS_PATH: string = \`\${CONTACT_PATH}/thanks\`;
`;
}

/** First differing lines of two texts, for a drift report. */
export function diffLines(expected, actual) {
  const a = actual.split("\n");
  const e = expected.split("\n");
  const out = [];
  for (let i = 0; i < Math.max(a.length, e.length) && out.length < 12; i++) {
    if (a[i] !== e[i]) {
      out.push(`    line ${i + 1}`, `      committed: ${a[i] ?? "(missing)"}`, `      generated: ${e[i] ?? "(missing)"}`);
    }
  }
  return out.join("\n");
}

/** One entry per generated file whose committed text (`read(path)`, or null when missing) differs from what is generated. */
export function driftedFiles(generated, read) {
  const drifted = [];
  for (const [path, expected] of Object.entries(generated)) {
    const actual = read(path) ?? "";
    if (actual !== expected) drifted.push(`  - ${path}\n${diffLines(expected, actual)}`);
  }
  return drifted;
}
