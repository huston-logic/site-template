import type { EditorConfig } from "../config.ts";
import type { AnyBlockDefinition } from "../../src/blocks/schema.ts";
import type { FormSettings } from "../../src/forms/schema.ts";
import type { PaymentCurrency } from "../../src/payments/config.ts";
import type { UploadStore } from "../uploads/store.ts";
import type { CertificateDesk } from "./certificates.ts";
import type { DraftMethods } from "./edit-mode/drafts.ts";
import type { GitHub } from "./github.ts";
import type { Notify } from "./stopped-watch.ts";
import type { ChangeView, ProposalView, UploadView } from "./views.ts";

export type { ChangeView, ProposalView, UploadView };

/** A small picture the AI app can look at (an MCP `image` content item). */
export type ToolImage = { data: string; mimeType: "image/jpeg" };
export type ToolResult<T = unknown> = { text: string; data: T; isError?: boolean; images?: ToolImage[] };
export type Owner = { email: string };
export type AssetsLike = { fetch(request: Request): Promise<Response> };

export interface EditorDeps {
  /** Things with a last day come off the site on their own (`timed.rebuild` and the deploy hook, worker/timed.ts). Missing means no. */
  timedAuto?: boolean;
  config: EditorConfig;
  github: GitHub;
  kv: KVNamespace;
  assets: AssetsLike;
  registry: readonly AnyBlockDefinition[];
  thanksLinks: readonly { where: string; href: string }[];
  now: () => Date;
  fetch?: typeof fetch;
  randomId?: () => string;
  /** The owner's upload inbox; absent when uploads are not set up on this site. */
  uploads?: UploadStore;
  /** Reads an upload's catalog card (R2 `inbox/<id>/card`); absent when uploads are not set up. A missing card is null. */
  cardReader?: (id: string) => Promise<Uint8Array | null>;
  /** The site's form caps (`forms` in site.config.ts); missing means the defaults. */
  formSettings?: FormSettings;
  /** Whether the site takes payments (`payments` in site.config.ts); missing means it follows site.config.ts. Gift card sales can be turned on only while it is true. */
  paymentsOn?: boolean;
  /** The site's payments currency, for amounts in the change list; missing means it follows site.config.ts, null reads as "$". */
  paymentsCurrency?: PaymentCurrency | null;
  /** Whether the calendar is connected (`booking` in site.config.ts); missing means it follows site.config.ts. Booking can be turned on only while it is true. */
  calendarOn?: boolean;
  /** Emails Huston Logic that a change was stopped (stopped-email.ts); absent where no email is ever sent. */
  notify?: Notify;
  /** Reads and uses gift certificates; absent when the site does not accept certificates at booking (or has no Stripe key). */
  certificates?: CertificateDesk;
}

export interface Editor extends DraftMethods {
  overview(): Promise<ToolResult>;
  page(path: string): Promise<ToolResult>;
  catalog(): Promise<ToolResult>;
  guide(): Promise<ToolResult>;
  /** Each kind of item with its counts, and the three settings files' short state. */
  collections(): Promise<ToolResult>;
  collection(kind: string): Promise<ToolResult>;
  item(kind: string, slug: string): Promise<ToolResult>;
  /** Each form with its status, fields and the pages that show it. */
  forms(): Promise<ToolResult>;
  form(id: string): Promise<ToolResult>;
  /** One settings file: "business", "brand" or "notice". */
  settings(name: string): Promise<ToolResult>;
  propose(input: { summary: string; operations: unknown }, owner: Owner): Promise<ToolResult>;
  preview(proposalId: string): Promise<ToolResult>;
  publish(proposalId: string, confirmation: string, owner: Owner): Promise<ToolResult>;
  status(change: number): Promise<ToolResult>;
  /** The 5-minute timer's look at the change in flight (watch.ts): GitHub is asked only while there is one. */
  watchChange(): Promise<void>;
  recent(): Promise<ToolResult<ChangeView[]>>;
  /** `rows` adds `changes` to the data: what the undo does, one row per thing in the owner's words (Edit mode's review). The chat never asks for it. */
  undo(change: number, owner: Owner, options?: { rows?: boolean }): Promise<ToolResult>;
  discard(proposalId: string): Promise<ToolResult>;
  requestFeature(input: { request: string; laneReason: string; fromSheet?: boolean; /** What marks this request in its issue, so `requestOpened` can find it. */ mark?: string }, owner: Owner): Promise<ToolResult>;
  /** The issue a request with this mark opened since then, or null: a send that was stopped before its answer was kept. GitHub out of reach is null too. */
  requestOpened(mark: string, since: Date): Promise<{ request: number; url: string } | null>;
  waiting(): Promise<ToolResult<ProposalView[]>>;
  /** The owner's uploads, newest first (data: UploadView[]). */
  uploads(): Promise<ToolResult<UploadView[]>>;
  /** An upload's photo downsized for the AI plan (WebP, at most `side` pixels on the long side); null when there is no such photo or uploads are off. */
  planPhoto(id: string, side: number): Promise<Uint8Array | null>;
  /** One upload: a preview picture for a photo, and the facts. */
  viewUpload(id: string): Promise<ToolResult>;
  /** Removes an upload; refused while a waiting proposal uses it. */
  removeUpload(id: string): Promise<ToolResult>;
  /** What is on a gift certificate: sold for, left, held, used, last day. A plain sentence when certificates are not accepted at booking. */
  certificate(code: string): Promise<ToolResult>;
  /** Uses some of a gift certificate by hand (the owner's yes is `confirmation`). Never called without the owner's words. */
  useCertificate(input: { code: string; amount: string; balanceSeen: string; note: string; confirmation: string }, owner: Owner): Promise<ToolResult>;
  /** Adds an upload for the owner page; a refusal is plain text with isError (data null). `key` names the request it came with, so one sent again is the same upload. */
  addUpload(bytes: Uint8Array, fileName: string, key?: string): Promise<ToolResult<UploadView | null>>;
  /** Renames an upload for the owner page. */
  renameUpload(id: string, name: string): Promise<ToolResult<UploadView | null>>;
  /** The preview JPEG bytes of a photo upload for the owner page, or null. */
  uploadPreview(id: string): Promise<Uint8Array | null>;
}

export const EXPIRED = "That proposal has expired or does not exist. Propose it again.";
export const GITHUB_DOWN = "GitHub could not be reached right now, so nothing was changed. Try again in a minute.";
