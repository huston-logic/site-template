// Emails a request to Huston Logic, and a short copy to the owner who sent it. Built where the env is known (factory.ts and
// index.ts), so no Edit mode route ever sees the Resend key: a route is handed this one function.
import { ownerRequestEmail, teamRequestEmail, type RequestEmailValues } from "../../src/content/request-emails.ts";
import type { WorkerConfig } from "../config.ts";
import { sendEmail } from "../email.ts";
import { log, type EditorEnv } from "../env.ts";

export type RequestEmail = Omit<RequestEmailValues, "siteName" | "siteUrl"> & {
  /** The issue's number: the emails' idempotency keys come from it. */
  request: number;
};

/** True when Huston Logic's email was accepted. */
export type RequestNotify = (request: RequestEmail) => Promise<boolean>;

/**
 * Production only. Huston Logic's goes to `editor.agencyEmail`, or else the site's own address, from the site's own sender, and a
 * reply to it reaches the owner. A failed email is logged by a fixed name and never fails the request: the issue is the record.
 */
export function requestNotifier(config: WorkerConfig, env: EditorEnv): RequestNotify {
  return async ({ request, ...values }) => {
    if (env.SITE_ENV !== "production") return false;
    const { siteEmail, fromName, workerName } = config;
    if (!siteEmail) {
      log("email_config_missing", { kind: "request" });
      return false;
    }
    const team = config.editor.agencyEmail || siteEmail;
    const from = `${fromName} <${siteEmail}>`;
    const full = { siteName: config.editor.siteName, siteUrl: config.editor.siteUrl, ...values };
    const key = `${workerName}-request-${request}`;
    const sent = await sendEmail(env.RESEND_API_KEY, { from, to: team, replyTo: values.ownerEmail, ...teamRequestEmail(full) }, `${key}-agency`, "request_agency");
    const copied = await sendEmail(env.RESEND_API_KEY, { from, to: values.ownerEmail, replyTo: team, ...ownerRequestEmail(full) }, `${key}-owner`, "request_owner");
    if (!sent || !copied) log("edit_request_email_failed", { request });
    return sent;
  };
}
