import { registry } from "../../src/blocks/definitions.ts";
import type { AnyBlockDefinition } from "../../src/blocks/schema.ts";
import { thanks } from "../../src/content/contact.ts";
import { thanksPageLinks } from "../../src/lib/thanks-links.ts";
import type { WorkerConfig } from "../config.ts";
import type { EditorEnv } from "../env.ts";
import { log } from "../env.ts";
import { copyCertificateUse } from "../gift-cards/sheet-copy.ts";
import { paymentProvider } from "../payments/provider.ts";
import { sessionState } from "../payments/session-state.ts";
import { comesDownOnItsOwn } from "../timed.ts";
import { createUploadStore } from "../uploads/store.ts";
import { createCertificateDesk, type CertificateDesk } from "./certificates.ts";
import { bigNotifier } from "./big-email.ts";
import { createBigDesk, type BigBuildRunner, type BigDesk } from "./edit-mode/ask/big-build.ts";
import { createBigRunner } from "./edit-mode/ask/big-runner.ts";
import { createAsk, type AskService } from "./edit-mode/ask/service.ts";
import { requestNotifier } from "./request-email.ts";
import { createGitHub, type GitHub } from "./github.ts";
import { createEditor } from "./service.ts";
import { stoppedNotifier } from "./stopped-email.ts";
import type { Editor } from "./types.ts";

/**
 * The certificate desk (docs/superpowers/specs/2026-11-30-gift-certificate-redemption-design.md, G14), or undefined. The editor runs only
 * in production, so the key must be a live one (`paymentProvider` checks its mode). Without the setting, payments or a key there is no desk,
 * and the tools answer in a plain sentence without calling Stripe.
 */
function certificateDesk(config: WorkerConfig, env: EditorEnv): CertificateDesk | undefined {
  if (!config.giftCardRedemption || !config.payments || (config.payments.provider === "stripe" && !env.STRIPE_SECRET_KEY)) return undefined;
  const found = paymentProvider(config.payments, env, "production", config);
  if (!found.ok) return undefined;
  const { provider } = found;
  const { currency, provider: payments } = config.payments;
  return createCertificateDesk({
    ledger: provider.ledger,
    site: config.workerName,
    mode: "production",
    currency,
    timeZone: config.timeZone,
    now: Date.now,
    ...(payments === "paypal" ? { keeper: "The Google Sheet", seller: "PayPal" } : {}),
    settleSession: sessionState(provider),
    copy: (use) => copyCertificateUse(config, env, "production", { ...use, currency }),
  });
}

type Deps = { fetch?: typeof fetch; now?: () => Date };

/** The editor's GitHub client, or null while a setting or the key is missing. */
function githubOf(config: WorkerConfig, env: EditorEnv, deps: Deps): GitHub | null {
  const { github, productionBranch } = config.editor;
  if (!env.GITHUB_APP_PRIVATE_KEY || github.owner === null || github.repo === null || github.appId === null || github.installationId === null) return null;
  const now = deps.now ?? (() => new Date());
  return createGitHub({
    appId: github.appId,
    installationId: github.installationId,
    owner: github.owner,
    repo: github.repo,
    branch: productionBranch,
    privateKeyPem: env.GITHUB_APP_PRIVATE_KEY,
    userAgent: `${config.workerName}-editor`,
    ...(deps.fetch ? { fetch: deps.fetch } : {}),
    now: () => now().getTime(),
  });
}

/**
 * The runner behind Build it for me, or undefined: it needs `bigAsks.perMonth` above 0, the ask box, the editor's GitHub settings (its
 * own login too, or a build could not be told from another's) and `workersSubdomain`, for the preview's address.
 */
export function buildBigRunner(config: WorkerConfig, env: EditorEnv, deps: Deps = {}): BigBuildRunner | undefined {
  const { editor } = config;
  if (editor.ask.bigAsks.perMonth < 1 || !editor.editMode || !editor.ask.enabled || !env.EDITOR_KV || editor.workersSubdomain === null || editor.github.botLogin === null) return undefined;
  const github = githubOf(config, env, deps);
  if (github === null) return undefined;
  return createBigRunner({
    github,
    config: editor,
    kv: env.EDITOR_KV,
    now: deps.now ?? (() => new Date()),
    selfServe: editor.ask.bigAsks.selfServe,
    notify: bigNotifier(config, env),
    ...(deps.fetch ? { fetch: deps.fetch } : {}),
  });
}

/** The desk for the 5-minute timer (watch.ts): the same one the ask box's routes use. */
export function buildBigDesk(config: WorkerConfig, env: EditorEnv, deps: Deps = {}): BigDesk | undefined {
  if (!env.EDITOR_KV) return undefined;
  return createBigDesk({ kv: env.EDITOR_KV, runner: buildBigRunner(config, env, deps), settings: config.editor.ask.bigAsks, timeZone: config.timeZone, now: deps.now ?? (() => new Date()) });
}

/** The ask box, or undefined: it needs Edit mode, `editor.editMode.ai.enabled` and the ANTHROPIC_API_KEY secret, else every ask route is a 404. */
export function buildAsk(config: WorkerConfig, env: EditorEnv, editor: Editor, deps: { fetch?: typeof fetch; now?: () => Date; bigRunner?: BigBuildRunner; waitUntil?: (work: Promise<unknown>) => void } = {}): AskService | undefined {
  if (!config.editor.editMode || !config.editor.ask.enabled || !env.ANTHROPIC_API_KEY || !env.EDITOR_KV) return undefined;
  const bigRunner = deps.bigRunner ?? buildBigRunner(config, env, deps);
  return createAsk({
    editor,
    kv: env.EDITOR_KV,
    settings: config.editor.ask,
    timeZone: config.timeZone,
    env,
    notify: requestNotifier(config, env),
    ...(deps.fetch ? { fetch: deps.fetch } : {}),
    ...(deps.now ? { now: deps.now } : {}),
    ...(deps.waitUntil ? { waitUntil: deps.waitUntil } : {}),
    ...(bigRunner ? { bigRunner } : {}),
  });
}

/** Wires the editor from the config and the bindings. The caller has already checked `missingBindings`; a gap throws. */
export function buildEditor(config: WorkerConfig, env: EditorEnv, deps: { fetch?: typeof fetch; now?: () => Date; registry?: readonly AnyBlockDefinition[] } = {}): Editor {
  const { editor } = config;
  if (!env.EDITOR_KV || !env.ASSETS || !env.GITHUB_APP_PRIVATE_KEY) throw new Error("The editor's bindings are missing.");
  const githubClient = githubOf(config, env, deps);
  if (githubClient === null) throw new Error("The editor's GitHub settings are missing.");
  const now = deps.now ?? (() => new Date());
  const { uploads } = editor;
  let store;
  if (uploads.enabled) {
    if (env.UPLOADS && env.IMAGES) store = createUploadStore({ bucket: env.UPLOADS, images: env.IMAGES, kv: env.EDITOR_KV, config: uploads, now });
    else log("uploads_not_configured");
  }
  const certificates = certificateDesk(config, env);
  return createEditor({
    config: editor,
    github: githubClient,
    kv: env.EDITOR_KV,
    assets: env.ASSETS,
    registry: deps.registry ?? registry,
    thanksLinks: thanksPageLinks(thanks),
    formSettings: config.forms,
    timedAuto: comesDownOnItsOwn(config, env),
    ...(certificates ? { certificates } : {}),
    notify: stoppedNotifier(config, env),
    now,
    ...(store && env.UPLOADS ? { uploads: store, cardReader: (id: string) => store.card(id) } : {}),
    ...(deps.fetch ? { fetch: deps.fetch } : {}),
  });
}
