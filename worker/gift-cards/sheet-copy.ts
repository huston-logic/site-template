import type { PaymentCurrency } from "../../src/payments/config.ts";
import { updateUseViaAppsScript } from "../apps-script.ts";
import type { WorkerConfig } from "../config.ts";
import { log, type ContactEnv, type Mode } from "../env.ts";
import { formatMoney } from "../payments/money.ts";
import { updateUseRow } from "../sheets.ts";

/**
 * The owner's Gift cards tab keeps a copy of what each certificate has used and has left (columns N and O). Stripe is the ledger
 * and the Sheet only the copy (design G12), so this is best effort: it never throws, it does nothing for a site that saves to the
 * Pipeline app, and the one thing it logs is a fixed name, never a code, a tab or an amount. An older Apps Script that does not know
 * the message answers "not ok", which ends up here as the same fixed line.
 */
export async function copyCertificateUse(config: WorkerConfig, env: ContactEnv, mode: Mode, use: { code: string; usedMinor: number; balanceMinor: number; currency: PaymentCurrency }): Promise<void> {
  if (config.destination !== "sheet") return;
  try {
    const tab = mode === "preview" ? config.sheetTabs.giftCardsPreview : config.sheetTabs.giftCards;
    const texts = { code: use.code, used: formatMoney(use.usedMinor, use.currency), balance: formatMoney(use.balanceMinor, use.currency) };
    const copied = config.sheetWriter === "apps-script" ? await updateUseViaAppsScript(env.SHEET_WEBHOOK_URL, env.SHEET_WEBHOOK_SECRET, tab, texts) : await updateUseRow(env.GOOGLE_SERVICE_ACCOUNT_KEY, env.GOOGLE_SHEET_ID, tab, texts);
    if (!copied) log("certificate_copy_failed");
  } catch {
    log("certificate_copy_failed");
  }
}
