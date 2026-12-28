// Sends a big build's emails. Built where the env is known (factory.ts), so the runner never sees the Resend key: it is handed this one
// function. Production only. The idempotency key starts with the Worker's name, and names the build and the moment, so one moment is one
// email however often the runner is asked.
import { acceptedForTeam, failedForTeam, heldForTeam, readyForOwner, readyForTeam, type BigBuildEmail, type BigBuildEmailValues } from "../../src/content/big-build-emails.ts";
import type { WorkerConfig } from "../config.ts";
import { sendEmail } from "../email.ts";
import { log, type EditorEnv } from "../env.ts";
import { ownerKey } from "./owner-id.ts";

export const BIG_MAILS = ["ready", "ready-owner", "failed", "accepted", "held"] as const;
export type BigMail = (typeof BIG_MAILS)[number];

export interface BigMailValues extends Omit<BigBuildEmailValues, "siteName" | "siteUrl"> {
  /** The issue's number. */
  build: string;
  /** The owner who asked, by key: their address is looked up in the config and never stored with the build. */
  owner: string;
  reasons: string[];
  counted: boolean;
  next: "review" | "merged" | "waiting";
}

/** Sends one email; true when there is nothing left to send for it. */
export type BigNotify = (kind: BigMail, values: BigMailValues) => Promise<boolean>;

export function bigNotifier(config: WorkerConfig, env: EditorEnv): BigNotify {
  return async (kind, { build, owner, reasons, counted, next, ...given }) => {
    if (env.SITE_ENV !== "production") return true;
    const { siteEmail, fromName, workerName } = config;
    if (!siteEmail) {
      log("email_config_missing", { kind: "big_build" });
      return true;
    }
    const values = { siteName: config.editor.siteName, siteUrl: config.editor.siteUrl, ...given };
    const team = config.editor.agencyEmail || siteEmail;
    let to = team;
    let replyTo = siteEmail;
    let email: BigBuildEmail;
    if (kind === "ready-owner") {
      const keys = await Promise.all(config.editor.ownerEmails.map(ownerKey));
      const address = config.editor.ownerEmails[keys.indexOf(owner)];
      // Someone taken off the owners' list is not written to.
      if (address === undefined) return true;
      to = address;
      replyTo = team;
      email = readyForOwner(values);
    } else if (kind === "ready") email = readyForTeam(values);
    else if (kind === "failed") email = failedForTeam({ ...values, reasons, counted });
    else if (kind === "held") email = heldForTeam({ ...values, reasons });
    else email = acceptedForTeam({ ...values, next });
    return sendEmail(env.RESEND_API_KEY, { from: `${fromName} <${siteEmail}>`, to, replyTo, ...email }, `${workerName}-build-${build}-${kind}`, `big_build_${kind.replace("-", "_")}`);
  };
}
