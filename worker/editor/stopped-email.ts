// Tells Huston Logic by email that a change was stopped. Built where the env is known (factory.ts), so no Edit mode route ever
// sees the Resend key: the editor is handed this one function.
import { stoppedChangeEmail } from "../../src/content/stopped-change-email.ts";
import type { WorkerConfig } from "../config.ts";
import { sendEmail } from "../email.ts";
import { log, type EditorEnv } from "../env.ts";
import type { Notify } from "./stopped-watch.ts";

/**
 * Sends the one email, to `editor.agencyEmail` or else the site's own address, from the site's own sender. True when Resend
 * accepted it. The idempotency key makes a second send of the same change's email a no-op at Resend for a day; the Worker's name leads it,
 * so two sites on one Resend account with the same change number never meet.
 */
export function stoppedNotifier(config: WorkerConfig, env: EditorEnv): Notify {
  return async (stopped) => {
    const { siteEmail, fromName } = config;
    if (!siteEmail) {
      log("email_config_missing", { kind: "change_stopped" });
      return false;
    }
    const { subject, text } = stoppedChangeEmail({ siteName: config.editor.siteName, siteUrl: config.editor.siteUrl, ...stopped });
    return sendEmail(env.RESEND_API_KEY, { from: `${fromName} <${siteEmail}>`, to: config.editor.agencyEmail || siteEmail, replyTo: siteEmail, subject, text }, `${config.workerName}-change-${stopped.change}-stopped`, "change_stopped");
  };
}
