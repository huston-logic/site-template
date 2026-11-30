import { registry } from "../../src/blocks/definitions.ts";
import { thanks } from "../../src/content/contact.ts";
import { thanksPageLinks } from "../../src/lib/thanks-links.ts";
import type { WorkerConfig } from "../config.ts";
import type { EditorEnv } from "../env.ts";
import { log } from "../env.ts";
import { copyCertificateUse } from "../gift-cards/sheet-copy.ts";
import { paymentProvider } from "../payments/provider.ts";
import type { PaymentProvider } from "../payments/types.ts";
import { createUploadStore } from "../uploads/store.ts";
import { createCertificateDesk, type CertificateDesk } from "./certificates.ts";
import { createGitHub } from "./github.ts";
import { createEditor } from "./service.ts";
import type { Editor } from "./types.ts";

/** What Stripe says of a payment page, in the four words the ledger's settling uses. A page it cannot read, or that finished unpaid, is left alone. */
export function sessionState(provider: PaymentProvider): (id: string) => Promise<"open" | "complete" | "expired" | "unknown"> {
  return async (id) => {
    const read = await provider.readSession(id);
    if (!read.ok || read.value === null) return "unknown";
    if (read.value.status === "expired") return "expired";
    if (read.value.status === "complete") return read.value.paymentStatus === "paid" ? "complete" : "open";
    return read.value.status === "open" ? "open" : "unknown";
  };
}

/**
 * The certificate desk (docs/superpowers/specs/2026-11-30-gift-certificate-redemption-design.md, G14), or undefined. The editor runs only
 * in production, so the key must be a live one (`paymentProvider` checks its mode). Without the setting, payments or a key there is no desk,
 * and the tools answer in a plain sentence without calling Stripe.
 */
function certificateDesk(config: WorkerConfig, env: EditorEnv): CertificateDesk | undefined {
  if (!config.giftCardRedemption || !config.payments || !env.STRIPE_SECRET_KEY) return undefined;
  const found = paymentProvider(config.payments, env, "production");
  if (!found.ok) return undefined;
  const { provider } = found;
  const { currency } = config.payments;
  return createCertificateDesk({
    ledger: provider.ledger,
    site: config.workerName,
    mode: "production",
    currency,
    timeZone: config.timeZone,
    now: Date.now,
    settleSession: sessionState(provider),
    copy: (use) => copyCertificateUse(config, env, "production", { ...use, currency }),
  });
}

/** Wires the editor from the config and the bindings. The caller has already checked `missingBindings`; a gap throws. */
export function buildEditor(config: WorkerConfig, env: EditorEnv, deps: { fetch?: typeof fetch; now?: () => Date } = {}): Editor {
  const { editor } = config;
  const { github } = editor;
  if (!env.EDITOR_KV || !env.ASSETS || !env.GITHUB_APP_PRIVATE_KEY) throw new Error("The editor's bindings are missing.");
  if (github.owner === null || github.repo === null || github.appId === null || github.installationId === null) {
    throw new Error("The editor's GitHub settings are missing.");
  }
  const now = deps.now ?? (() => new Date());
  const githubClient = createGitHub({
    appId: github.appId,
    installationId: github.installationId,
    owner: github.owner,
    repo: github.repo,
    branch: editor.productionBranch,
    privateKeyPem: env.GITHUB_APP_PRIVATE_KEY,
    userAgent: `${config.workerName}-editor`,
    ...(deps.fetch ? { fetch: deps.fetch } : {}),
    now: () => now().getTime(),
  });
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
    registry,
    thanksLinks: thanksPageLinks(thanks),
    formSettings: config.forms,
    ...(certificates ? { certificates } : {}),
    now,
    ...(store && env.UPLOADS ? { uploads: store, cardReader: (id: string) => store.card(id) } : {}),
    ...(deps.fetch ? { fetch: deps.fetch } : {}),
  });
}
