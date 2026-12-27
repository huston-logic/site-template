// The owner page and the sign-in consent page: pure functions, data in and an HTML string out. No inline scripts, no external
// resources, no style attributes. The home page carries one same-origin script tag (the upload form's progress). Every interpolated value goes through escapeHtml.

import type { QuickJob } from "../../src/edit-mode/capabilities.ts";
import { escapeHtml } from "../html.ts";
import type { ConnectionRow } from "./connections.ts";
import type { AskUsage } from "./edit-mode/ask/contract.ts";
import type { ChangeView, ProposalView, UploadView } from "./views.ts";
import { STOPPED_TOLD, STOPPED_UNTOLD, TAKEN_BACK, TAKEN_BACK_NEUTRAL } from "./words.ts";
import { NUDGE_SMALL, type Nudge } from "../../src/nudges/rules.ts";
import { AGENCY_NAME } from "./words.ts";

export type { ChangeView, ProposalView, UploadView };

export interface ThemeColors {
  white: string;
  ink: string;
  ink2: string;
  silver: string;
  silver2: string;
  green: string;
  greenDeep: string;
  rust: string;
  line: string;
  tint: string;
}

export interface PageBase {
  siteName: string;
  siteUrl: string;
  email: string;
  theme: ThemeColors;
}

/** One line of the result a plain (no JavaScript) upload post shows at the top of the uploads section. */
export interface UploadLine {
  name: string;
  ok: boolean;
  message: string;
}

export interface UploadsSection {
  /** Newest first; null when the list could not be read; absent when uploads are not set up. */
  items: UploadView[] | null;
  notSetUp?: boolean;
  limits: { photoBytes: number; pdfBytes: number; expireDays: number };
  /** The current time, ISO, for "Removed in N days". */
  now: string;
  results?: UploadLine[];
}

export interface HomeData extends PageBase {
  /** null when the list could not be read. */
  proposals: ProposalView[] | null;
  changes: ChangeView[] | null;
  /** The published change whose edits this owner still has in Edit mode, if any: only that one can be said to be in their changes. */
  held?: number | null;
  /** Omitted: the page has no uploads section. */
  uploads?: UploadsSection;
  /** True while Edit mode is on: the page offers the "Edit this site" link. */
  editMode?: boolean;
  /** The first of the Quick changes jobs, offered as links between "Edit this site" and the other tiles while Edit mode is on. */
  jobs?: QuickJob[];
  /** The ask box's month so far, only while the box is on: counts and an estimate, never words. */
  ask?: { usage: AskUsage; monthlyCredits: number };
  /** The site's questions (src/nudges/), at most two; with none the page has no card. */
  nudges?: Nudge[];
  /** An answer on this page has just made a draft (`/owner?saved=draft`): one line says it is not published. */
  saved?: boolean;
  /** What an answer that only records something did, in fixed words. */
  said?: string;
}

export interface ConnectionsData extends PageBase {
  rows: ConnectionRow[];
}

export interface RemoveData extends PageBase {
  upload: UploadView;
}

export interface ConfirmData extends PageBase {
  proposal: ProposalView;
}

export interface ConsentData extends PageBase {
  handle: string;
  clientName: string;
  clientDomain?: string;
  redirectHost: string;
  redirectIsLoopback: boolean;
}

export interface MessageData extends PageBase {
  title: string;
  body: string;
  /** A same-site link shown under the message as a button. */
  link?: { href: string; label: string };
}

const e = escapeHtml;

const HEX = /^#[0-9a-fA-F]{3,8}$/;
const safeColor = (value: string, fallback: string): string => (HEX.test(value) ? value : fallback);

/** `2026-01-01 12:00 UTC`, the same everywhere. */
export function formatTime(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  return `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

const time = (iso: string): string => `<time datetime="${e(iso)}">${e(formatTime(iso))}</time>`;

function channel(hex: string): [number, number, number] | null {
  if (!HEX.test(hex)) return null;
  let h = hex.slice(1);
  if (h.length === 3 || h.length === 4) h = h.replace(/./g, "$&$&");
  if (h.length !== 6 && h.length !== 8) return null;
  const n = (i: number): number => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return [n(0), n(2), n(4)];
}

function luminance(hex: string): number | null {
  const rgb = channel(hex);
  return rgb ? 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] : null;
}

const ratio = (x: number, y: number): number => (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);

/** Text on the accent: white when the pair reaches 4.5 to 1, else whichever of white and ink reads better on it. */
function onAccent(background: string, white: string, ink: string): string {
  const a = luminance(background);
  const w = luminance(white);
  const k = luminance(ink);
  if (a === null || w === null || k === null) return white;
  const onWhite = ratio(a, w);
  return onWhite >= 4.5 || onWhite >= ratio(a, k) ? white : ink;
}

function styles(theme: ThemeColors): string {
  const c = (key: keyof ThemeColors, fallback: string): string => safeColor(theme[key], fallback);
  const ink = c("ink", "#1c1917");
  const line = c("line", "#d6d3d1");
  const ink2 = c("ink2", "#44403c");
  const white = c("white", "#ffffff");
  const silver = c("silver", "#f5f5f4");
  const silver2 = c("silver2", "#e7e5e4");
  const tint = c("tint", "#e8eefa");
  const green = c("green", "#1e4fa3");
  const greenDeep = c("greenDeep", "#173b7a");
  const rust = c("rust", "#9a3412");
  const onGreen = onAccent(green, white, ink);
  const onGreenDeep = onAccent(greenDeep, white, ink);
  return `
*,*::before,*::after{box-sizing:border-box}
body{margin:0;background:${silver};color:${ink};font:1.0625rem/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.wrap{max-width:40rem;margin:0 auto;padding:0 1rem}
.wrap.wide{max-width:68rem}
@media (min-width:40rem){.wrap{padding:0 1.5rem}}
header{background:${white};border-bottom:1px solid ${line};padding:1rem 0}
header p{margin:0}
header .wrap{display:flex;flex-direction:column;gap:.125rem}
@media (min-width:48rem){header .wrap{flex-direction:row;justify-content:space-between;align-items:baseline}}
.muted{color:${ink2}}
h1{font-size:2rem;line-height:1.2;font-weight:700;margin:2rem 0 1.25rem}
@media (min-width:64rem){h1{font-size:2.5rem;margin-top:2.5rem}}
h2{font-size:1.25rem;line-height:1.3;font-weight:700;margin:0 0 .75rem}
h4{font-size:.9375rem;line-height:1.3;margin:.75rem 0 0}
a{color:${ink};text-decoration:underline;text-underline-offset:.15em}
a:focus-visible,button:focus-visible,summary:focus-visible{outline:3px solid ${rust};outline-offset:2px}
.skip{position:absolute;left:-999px;top:0;background:${white};padding:.75rem 1rem;z-index:1}
.skip:focus{left:0}
main{padding-bottom:4rem}
ul,ol{padding:0;margin:0}
p{margin:0 0 .75rem}
.sheet{background:${white};border:1px solid ${line};border-radius:12px;padding:1rem;margin:2rem 0 0}
@media (min-width:40rem){.sheet{padding:1.5rem}}
.sheet h1{margin:0 0 1rem;font-size:1.75rem}
.sheet>:last-child{margin-bottom:0}
.sec{margin-top:2.5rem}
.sec>:last-child{margin-bottom:0}
@media (min-width:64rem){
.split{display:grid;grid-template-columns:minmax(0,1fr) 20rem;gap:0 3rem;align-items:start;margin-top:3rem}
.split>div>.sec:first-child{margin-top:0}
.sec{margin-top:3rem}
}
.card{background:${white};border:1px solid ${line};border-radius:12px;padding:1rem;margin:0;list-style:none}
@media (min-width:40rem){.card{padding:1.25rem}}
.card h3{font-size:1.0625rem;margin:0 0 .5rem}
.card p{margin:.25rem 0}
.list{display:grid;gap:.75rem;list-style:none}
.wait{border-left:4px solid ${green}}
.panel{background:${white};border:1px solid ${line};border-radius:12px;padding:0 1rem}
@media (min-width:40rem){.panel{padding:0 1.25rem}}
.panel .list{display:block}
.sheet .panel{border:0;border-top:1px solid ${line};border-radius:0;padding:0;margin:1rem 0}
.row{list-style:none;padding:1rem 0;border-top:1px solid ${line}}
.row:first-child{border-top:0}
.row h2,.row h3{font-size:1.0625rem;margin:0 0 .5rem}
.row p{margin:.25rem 0}
.row .actions{margin-top:.75rem}
@media (min-width:40rem){.row{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:1rem;align-items:start}.row>*{grid-column:1/-1}.row>h2,.row>h3{grid-column:1}.row>h2+p,.row>h3+p{grid-column:2;grid-row:1;margin:0}}
.row .tag::before{content:"";width:.5rem;height:.5rem;border-radius:50%;background:${ink2};flex:none}
.row[data-state=live] .tag::before,.row[data-state=connected] .tag::before{background:${green}}
.row[data-state=stuck] .tag::before{background:${rust}}
.quiet{color:${ink2}}
pre{white-space:pre-wrap;overflow-wrap:anywhere;background:${silver};border:1px solid ${line};border-radius:8px;padding:.75rem;margin:.75rem 0;font:.9375rem/1.45 ui-monospace,SFMono-Regular,Menlo,monospace}
code{overflow-wrap:anywhere;background:${tint};border:1px solid ${line};border-radius:4px;padding:.1rem .35rem;font-size:.9375rem}
.actions{display:flex;flex-wrap:wrap;gap:.75rem;margin:1rem 0 0}
.actions form{margin:0}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;padding:.75rem 1.25rem;border-radius:8px;font:inherit;font-weight:600;cursor:pointer;text-decoration:none;border:1px solid ${ink2};background:${white};color:${ink};transition:border-color .15s,background-color .15s}
.btn:hover{border-color:${ink}}
.nav-link{display:inline-flex;align-items:center;min-height:44px}
.tip{margin:.5rem 0 0}
.tip summary{display:inline-flex;align-items:center;gap:.5rem;min-height:44px;font-weight:600;cursor:pointer;list-style:none;text-decoration:underline;text-underline-offset:.2em;text-decoration-color:${line}}
.tip summary::-webkit-details-marker{display:none}
.tip summary::before{content:"";width:0;height:0;border-style:solid;border-width:.3rem 0 .3rem .45rem;border-color:transparent transparent transparent ${ink};transition:transform .15s}
.tip[open] summary::before{transform:rotate(90deg)}
.tip summary:hover{text-decoration-color:${ink}}
.tip p{margin:.25rem 0}
.tag{display:inline-flex;align-items:center;gap:.375rem;border:1px solid ${ink2};border-radius:999px;padding:.125rem .625rem;font-size:.875rem;font-weight:600;background:${white};color:${ink}}
.up .tag,.row[data-state=live] .tag,.row[data-state=connected] .tag{background:${tint}}
.btn.primary{background:${green};border-color:${green};color:${onGreen}}
.btn.primary:hover{background:${greenDeep};border-color:${greenDeep};color:${onGreenDeep}}
.host{font-size:1.25rem;font-weight:700;overflow-wrap:anywhere}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.plain{list-style:none}
.uploads{display:grid;grid-template-columns:repeat(auto-fill,minmax(10.5rem,1fr));gap:.75rem;margin:1.25rem 0 0;list-style:none}
.uploads[hidden]{display:none}
.up{margin:0;padding:.5rem;display:flex;flex-direction:column;gap:.25rem}
.up h3{font-size:.9375rem;margin:.25rem 0 0;overflow-wrap:anywhere}
.up .meta{font-size:.875rem}
.up-actions{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:auto;padding-top:.25rem}
.up-actions .btn{min-height:44px;padding:.5rem .75rem;font-size:.9375rem;flex:1 1 auto}
.up-actions details{flex:1 1 auto}
.up-actions details[open]{flex-basis:100%}
summary.btn{list-style:none;width:100%}
summary.btn::-webkit-details-marker{display:none}
.rename-form{display:flex;flex-direction:column;gap:.25rem;margin:.5rem 0 0}
.rename-form label{font-size:.875rem;font-weight:600}
.rename-form .btn{width:100%}
.btn[aria-disabled=true]{opacity:.6;cursor:default}
#upload-progress:focus{outline:none}
.results h3,#upload-progress h3{font-size:1rem;margin:0 0 .5rem}
.thumb{aspect-ratio:4/3;border-radius:6px;overflow:hidden;background:${silver2};border:1px solid ${line}}
.thumb img{display:block;width:100%;height:100%;object-fit:cover}
.doc{display:flex;align-items:center;justify-content:center;font-weight:700;color:${ink2}}
input[type=text],input[type=file]{font:inherit;color:${ink};min-height:44px;width:100%;padding:.5rem .625rem;border:1px solid ${ink2};border-radius:8px;background:${white}}
input:focus-visible{outline:3px solid ${rust};outline-offset:2px}
.upload-form{display:flex;flex-direction:column;gap:.5rem;margin:0 0 1rem;background:${white};border:1px solid ${line};border-radius:12px;padding:1rem}
@media (min-width:40rem){.upload-form{padding:1.25rem}}
.upload-form label{font-weight:600}
.upload-form p{margin:0}
progress{width:100%;height:.75rem;accent-color:${green}}
.progress-row{display:flex;flex-direction:column;gap:.25rem;margin:0 0 .75rem}
.progress-name{font-weight:600;overflow-wrap:anywhere}
.results{background:${tint};border:1px solid ${line};border-radius:12px;padding:.75rem 1rem;margin:0 0 1rem}
.results li{margin:.25rem 0;overflow-wrap:anywhere}
.files{display:flex;flex-wrap:wrap;gap:.75rem;list-style:none;margin:0 0 1rem}
.files li{width:9rem}
.files p{margin:.25rem 0 0;font-weight:600;font-size:.875rem;overflow-wrap:anywhere}
.quick-card{margin:.75rem 0}
.quick{display:grid;grid-template-columns:1fr;gap:.5rem;list-style:none}
@media (min-width:40rem){.quick{grid-template-columns:1fr 1fr}.quick-card{margin:1rem 0}}
.quick li{display:flex}
.quick .btn{width:100%;justify-content:flex-start;padding:.625rem .875rem}
.tiles{display:grid;grid-template-columns:1fr;gap:.75rem;margin:0}
@media (min-width:40rem){.tiles{grid-template-columns:1fr 1fr;gap:1rem}.tiles.lead{grid-template-columns:1fr}.tiles.rest{grid-template-columns:1fr 1fr 1fr}}
.tile{position:relative;display:flex;flex-direction:column;justify-content:center;min-height:5.5rem;transition:border-color .15s,background-color .15s}
.tile:hover{border-color:${ink}}
.tile:focus-within{outline:3px solid ${rust};outline-offset:2px}
.tile h2{font-size:1.1875rem;margin:0 0 .25rem}
.tile a{display:flex;align-items:center;min-height:44px;text-decoration:none}
.tile a:focus-visible{outline:none}
.tile a::after{content:"";position:absolute;inset:0}
.tile p{margin:0}
.tile[data-tone=lead]{background:${green};border-color:${green};color:${onGreen}}
.tile[data-tone=lead] a{color:${onGreen}}
.tile[data-tone=lead]:hover{background:${greenDeep};border-color:${greenDeep};color:${onGreenDeep}}
.tile[data-tone=lead]:hover a{color:${onGreenDeep}}
.tile[data-tone=quiet]{background:transparent;border-style:dashed;border-color:${ink2};color:${ink2}}
.tile[data-tone=quiet] a{color:${ink2}}
.warn{border:2px solid ${rust};border-radius:8px;padding:.75rem;margin:1rem 0}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important}}
`;
}

function layout({ title, siteName, email, theme, body, wide, css = "" }: { title: string; siteName: string; email?: string; theme: ThemeColors; body: string; wide?: boolean; css?: string }): string {
  const cls = wide ? "wrap wide" : "wrap";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${e(title)} | ${e(siteName)}</title>
<style>${styles(theme)}${css}</style>
</head>
<body>
<a class="skip" href="#main">Skip to main content</a>
<header>
<div class="${cls}">
<p><strong>${e(siteName)}</strong> <span class="muted">Owner page</span></p>
${email ? `<p class="muted">Signed in as ${e(email)}</p>` : ""}
</div>
</header>
<main id="main">
<div class="${cls}">
${wide ? body : `<div class="sheet">\n${body}\n</div>`}
</div>
</main>
</body>
</html>
`;
}

const wrap = (base: PageBase, title: string, body: string, wide = false, css = ""): string => layout({ title, siteName: base.siteName, email: base.email, theme: base.theme, body, wide, css });

function postForm(action: string, fields: Record<string, string>, label: string, primary: boolean): string {
  const hidden = Object.entries(fields)
    .map(([name, value]) => `<input type="hidden" name="${e(name)}" value="${e(value)}">`)
    .join("");
  return `<form method="post" action="${e(action)}">${hidden}<button class="btn${primary ? " primary" : ""}" type="submit">${e(label)}</button></form>`;
}

const STATE_WORDS: Record<ChangeView["state"], string> = {
  checking: "Being checked, not live yet",
  stuck: STOPPED_UNTOLD,
  "going live": "Passed its checks, going live",
  live: "Live",
  stopped: "Stopped before it went live",
  unknown: "Status unavailable right now",
};

const STATE_TAGS: Record<ChangeView["state"], string> = {
  checking: "Checking",
  stuck: "Stuck",
  "going live": "Going live",
  live: "Live",
  stopped: "Stopped",
  unknown: "Status unavailable",
};

/** The button on a published change: a change still open is withdrawn, a merged one is undone, a stopped one has nothing to do. */
function changeAction(change: ChangeView): string {
  switch (change.state) {
    case "checking":
    case "stuck":
      return `Withdraw change ${change.change}`;
    case "going live":
    case "live":
      return `Undo change ${change.change}`;
    case "stopped":
    case "unknown":
      return "";
  }
}

function previewLink(proposal: ProposalView): string {
  return proposal.previewLink
    ? `<a class="btn" href="${e(proposal.previewLink)}" target="_blank" rel="noopener noreferrer" aria-label="Open the preview (opens in a new tab): ${e(proposal.summary)}">Open the preview (opens in a new tab)</a>`
    : "";
}

function proposalCard(proposal: ProposalView): string {
  const links = [
    `<a class="btn primary" href="/owner/publish?proposal=${encodeURIComponent(proposal.id)}" aria-label="Review and publish: ${e(proposal.summary)}">Review and publish</a>`,
    previewLink(proposal),
  ].join("");
  return `<li class="card wait">
<h3>${e(proposal.summary)}</h3>
<p class="muted">Prepared ${time(proposal.createdAt)}</p>
<h4>Changes in this proposal</h4>
<pre>${e(proposal.changeList)}</pre>
<div class="actions">${links}</div>
</li>`;
}

function changeItem(change: ChangeView, held: number | null): string {
  const times =
    change.state === "live" && change.liveAt
      ? `Published ${time(change.publishedAt)}, live ${time(change.liveAt)}.`
      : `Published ${time(change.publishedAt)}.`;
  // A stopped change is Huston Logic's to sort out, so the owner reads what happened and nothing to do; the button stays.
  const words =
    change.state === "stuck" && change.told === true ? STOPPED_TOLD : change.state === "stopped" && change.closedByOther === true && change.told !== undefined ? (change.change === held ? TAKEN_BACK : TAKEN_BACK_NEUTRAL) : STATE_WORDS[change.state];
  const label = changeAction(change);
  const action = label ? postForm("/owner/undo", { change: String(change.change) }, label, false) : "";
  return `<li class="row" data-state="${e(change.state.replace(" ", "-"))}">
<h3>Change ${e(String(change.change))}: ${e(change.title)}</h3>
<p><span class="tag">${e(STATE_TAGS[change.state])}</span></p>
<p>${e(words)}</p>
<p class="muted">${times}</p>
${action ? `<div class="actions">${action}</div>` : ""}
</li>`;
}

const sizeLabel = (bytes: number): string =>
  bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${Math.round((bytes / 1_000_000) * 10) / 10} MB`;
const megabytes = (bytes: number): string => String(Math.round((bytes / 1_000_000) * 10) / 10);
const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`;

function thumbnail(upload: { id: string; name: string; kind: "photo" | "pdf" }): string {
  return upload.kind === "photo"
    ? `<div class="thumb"><img src="/owner/uploads/${e(upload.id)}/preview" alt="" width="480" height="360" loading="lazy"></div>`
    : `<div class="thumb doc"><span>PDF</span></div>`;
}

function uploadCard(upload: UploadView, nowMs: number): string {
  const facts = [upload.kind === "photo" ? "Photo" : "PDF", sizeLabel(upload.bytes)];
  if (upload.kind === "pdf" && upload.pages) facts.push(plural(upload.pages, "page"));
  const days = Math.max(1, Math.ceil((Date.parse(upload.expiresAt) - nowMs) / 86_400_000));
  facts.push(`Removed in ${plural(days, "day")}`);
  return `<li class="card up">
${thumbnail(upload)}
<h3>${e(upload.name)}</h3>
<p class="muted meta">${e(facts.join(" \u00B7 "))}</p>
${upload.onSite ? `<p><span class="tag">On your site</span></p>` : ""}
<div class="up-actions">
<details class="rename">
<summary class="btn">Rename<span class="sr"> ${e(upload.name)}</span></summary>
<form class="rename-form" method="post" action="/owner/uploads/rename">
<input type="hidden" name="id" value="${e(upload.id)}">
<label for="rename-${e(upload.id)}">Name<span class="sr"> of ${e(upload.name)}</span></label>
<input type="text" id="rename-${e(upload.id)}" name="name" value="${e(upload.name)}" maxlength="80" autocomplete="off">
<button class="btn" type="submit" aria-label="Save name for ${e(upload.name)}">Save</button>
</form>
</details>
<a class="btn" href="/owner/uploads/remove?upload=${encodeURIComponent(upload.id)}" aria-label="Remove: ${e(upload.name)}">Remove</a>
</div>
</li>`;
}

function uploadsSection(section: UploadsSection): string {
  if (section.notSetUp) return `<div class="sec">\n<h2>Your uploads</h2>\n<p>Uploads aren't set up on this site yet.</p>\n</div>`;
  const { limits } = section;
  const nowMs = Date.parse(section.now);
  const results = section.results && section.results.length > 0
    ? `<div class="results" id="upload-results" tabindex="-1" role="${section.results.some((line) => !line.ok) ? "alert" : "status"}" aria-labelledby="upload-results-title"><h3 id="upload-results-title">Upload results</h3><ul class="plain" role="list">${section.results
        .map((line) => `<li>${line.ok ? e(line.message ? line.message.replace(/^Added /, "Uploaded ") : `Uploaded \u201C${line.name}\u201D.`) : `\u201C${e(line.name)}\u201D was not uploaded. ${e(line.message)}`}</li>`)
        .join("")}</ul></div>`
    : "";
  const items = section.items;
  const empty = items === null || items.length === 0;
  const list = items === null ? `<p>The uploads could not be loaded right now. Try again in a minute.</p>` : empty ? `<p id="upload-empty">Nothing uploaded yet.</p>` : "";
  return `<div class="sec">
<h2>Your uploads</h2>
${results}<form class="upload-form" id="upload-form" method="post" enctype="multipart/form-data" action="/owner/uploads">
<label for="upload-files">Choose photos or PDFs</label>
<input type="file" id="upload-files" name="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,application/pdf" aria-describedby="upload-limits">
<p class="muted" id="upload-limits">Photos up to ${e(megabytes(limits.photoBytes))} MB and PDFs up to ${e(megabytes(limits.pdfBytes))} MB. Unused uploads are removed after ${e(String(limits.expireDays))} days. A PDF keeps its document properties, such as the author's name.</p>
<div><button class="btn primary" type="submit">Upload</button></div>
</form>
<div id="upload-progress" tabindex="-1"></div>
<p class="muted" id="upload-status" aria-live="polite"></p>
${list}
<ul class="uploads" id="upload-grid" role="list"${empty ? " hidden" : ""}>${items ? items.map((u) => uploadCard(u, nowMs)).join("\n") : ""}</ul>
</div>`;
}

/** Dollars to two decimals; a cost above zero but under a cent reads "under $0.01". */
function dollars(micros: number): string {
  if (micros > 0 && micros < 10_000) return "under $0.01";
  return "$" + (micros / 1_000_000).toFixed(2);
}

function askSection({ usage, monthlyCredits }: NonNullable<HomeData["ask"]>): string {
  const n = (value: number): string => value.toLocaleString("en-US");
  return `<div class="sec">
<h2>Ask box this month</h2>
<p>${e(`${n(usage.asks)} of ${n(monthlyCredits)} asks used.`)}</p>
<p>${e(`Asks this month: ${n(usage.ended.done)} done, ${n(usage.ended.question)} needed a question, ${n(usage.ended.partial)} could not do part, ${n(usage.ended.sent)} sent to Huston Logic.`)}</p>
<p>${e(`Words read by the AI: ${n(usage.tokensIn)} tokens in, ${n(usage.tokensOut)} tokens out. Estimated cost: ${dollars(usage.costMicros)}.`)}</p>
</div>
`;
}

/** A short tip, closed until asked for: the owner page is the one address worth keeping one tap away on a phone. */
const HOME_SCREEN_TIP = `<details class="tip">
<summary>Add this to your home screen</summary>
<p>iPhone: tap Share, then Add to Home Screen.</p>
<p>Android: open the browser menu, then Add to Home screen or Install.</p>
</details>
`;

/** The four tiles. With a card (the site's questions, Quick changes), "Edit this site" comes first and full width, then the cards, then the other three. */
function homeTiles(editMode: boolean, cards: string): string {
  const tile = (href: string, name: string, line: string, tone?: string): string => `<li class="card tile"${tone ? ` data-tone="${tone}"` : ""}><h2><a href="${e(href)}">${e(name)}</a></h2><p>${e(line)}</p></li>`;
  const list = (kind: string, items: string): string => `<ul class="tiles ${kind}plain" role="list">
${items}
</ul>`;
  const first = editMode ? tile("/owner/edit", "Edit this site", "Change words and photos right on your pages, then publish with one button.", "lead") : tile("#waiting", "Edit this site", "Edit mode isn't on for this site yet.", "quiet");
  const rest = `${tile("/owner/guide", "Your guide", "How your site works and how to change it.")}
${tile("/owner/notes", "Your notes", "A short note on your site each month.")}
${tile("/owner/connections", "Connections", "What is connected to your site.")}`;
  if (cards === "") return list("", `${first}\n${rest}`);
  return `${list("lead ", first)}
${cards}${list("rest ", rest)}`;
}

/** "What do you want to do?": the most common jobs as plain links into Edit mode, then the whole list. Nothing when there is no job to offer. */
function quickCard(jobs: QuickJob[]): string {
  if (jobs.length === 0) return "";
  const link = (href: string, words: string): string => `<li><a class="btn" href="${e(href)}">${e(words)}</a></li>`;
  const jobHref = (job: QuickJob): string => {
    // A job whose thing is on another page starts Edit mode there.
    const to = job.where && job.where.page !== "/" ? `to=${encodeURIComponent(job.where.page)}&` : "";
    return `/owner/edit?${to}job=${encodeURIComponent(job.id)}`;
  };
  return `<section class="card quick-card" aria-labelledby="quick-title">
<h2 id="quick-title">What do you want to do?</h2>
<ul class="quick" role="list">
${jobs.map((job) => link(jobHref(job), job.words)).join("\n")}
${link("/owner/edit?job=list", "More things you can do")}
</ul>
</section>
`;
}

/** Sent only with the card, so a home with no question is the same page as before. */
const NUDGE_CSS = ".ask-head{margin-top:1.5rem}\n.questions{margin:0 0 1.5rem}\n.questions h3{font-size:1.1875rem}\n.questions summary{min-height:44px;padding:.6rem 0;font-weight:600;cursor:pointer}\n";

/** Said once: uploads.js takes the flag out of the address, so a reload does not repeat it. */
const savedNote = (text: string): string => `<p class="results" id="saved-note" role="status">${e(text)}</p>\n`;
const SAVED_NOTE = savedNote("Saved, not published. Choose Edit this site to publish it.");

/** "A quick question": each answer is its own small form, so it works with no script. The first answer is the likely one. */
function nudgeCard(nudges: readonly Nudge[]): string {
  if (nudges.length === 0) return "";
  const item = (nudge: Nudge): string => {
    const { id, question, data } = nudge;
    const answers = nudge.onHome ?? nudge.answers;
    const lines = data?.hours === undefined ? "" : `\n<p class="muted">${data.hours.split("\n").map(e).join("<br>")}</p>`;
    const forms = answers
      .map(
        (answer, at) =>
          `<form method="post" action="/owner/nudge"><input type="hidden" name="nudge" value="${e(id)}"><input type="hidden" name="answer" value="${e(answer.id)}"><button class="btn${at === 0 ? " primary" : ""}" type="submit" aria-label="${e(`${answer.label}: ${question}`)}">${e(answer.label)}</button></form>`,
      )
      .join("");
    return `<div class="card wait">
<h3>${e(question)}</h3>${lines}
<p class="muted">${e(NUDGE_SMALL)}</p>
<div class="actions">${forms}</div>
</div>`;
  };
  return `<h2 class="ask-head">A quick question</h2>
<div class="questions">
${item(nudges[0])}
${nudges.slice(1).map((nudge) => `<details>\n<summary>One more question</summary>\n${item(nudge)}\n</details>\n`).join("")}</div>
`;
}

export function renderOwnerHome(data: HomeData): string {
  const waiting =
    data.proposals === null
      ? `<p class="quiet">The waiting list could not be loaded right now. Try again in a minute.</p>`
      : data.proposals.length === 0
        ? `<p class="quiet">Nothing is waiting.</p>`
        : `<ul class="list" role="list">${data.proposals.map(proposalCard).join("\n")}</ul>`;
  const recent =
    data.changes === null
      ? `<p class="quiet">The list of changes could not be loaded right now. Try again in a minute.</p>`
      : data.changes.length === 0
        ? `<p class="quiet">No changes yet.</p>`
        : `<div class="panel"><ol class="list" role="list">${data.changes.map((change) => changeItem(change, data.held ?? null)).join("\n")}</ol></div>`;
  const tiles = homeTiles(data.editMode === true, `${nudgeCard(data.nudges ?? [])}${data.editMode === true ? quickCard(data.jobs ?? []) : ""}`);
  const ask = data.ask ? askSection(data.ask) : "";
  const body = `<h1>Your site</h1>
${data.saved ? SAVED_NOTE : data.said ? savedNote(data.said) : ""}${tiles}
${HOME_SCREEN_TIP}<div class="split">
<div>
<div class="sec">
<h2 id="waiting">Waiting for your yes</h2>
${waiting}
</div>
${data.uploads ? uploadsSection(data.uploads) : ""}
<div class="sec">
<h2>Recent changes</h2>
${recent}
</div>
</div>
<div>
${ask}<div class="sec">
<h2>Connect your AI app</h2>
<p>The connector address is <code>${e(data.siteUrl)}/mcp</code></p>
<p>For Claude: Settings, Connectors, Add custom connector, paste the address, Connect, sign in with the code sent to your email, then Allow.</p>
<p>Other AI apps that support connectors with sign-in work the same way.</p>
</div>
<div class="sec">
<h2>What you can change</h2>
<p>Ask your AI app: \u201CWhat can I change on my site?\u201D It will tell you what you can change by chatting, and what needs ${e(AGENCY_NAME)}.</p>
</div>
</div>
</div>`;
  const script = data.saved || data.said || (data.uploads && !data.uploads.notSetUp) ? `\n<script src="/owner/uploads.js" defer></script>` : "";
  return wrap(data, "Owner page", body + script, true, data.nudges && data.nudges.length > 0 ? NUDGE_CSS : "");
}

function confirmFiles(proposal: ProposalView): string {
  if (proposal.uploads.length === 0) return "";
  const tiles = proposal.uploads
    .map((u) => `<li>${thumbnail(u)}<p>${e(u.name)}</p></li>`)
    .join("");
  return `<h2>Photos and files in this change</h2>\n<ul class="files" role="list">${tiles}</ul>\n`;
}

export function renderRemoveConfirm(data: RemoveData): string {
  const u = data.upload;
  const body = `<h1>Remove \u201C${e(u.name)}\u201D?</h1>
<p>This can't be undone. Pages that already show it keep it.</p>
<ul class="files" role="list"><li>${thumbnail(u)}<p>${e(u.name)}</p></li></ul>
<div class="actions">
${postForm("/owner/uploads/remove", { upload: u.id }, "Remove", true)}
<a class="btn" href="/owner">Keep it</a>
</div>`;
  return wrap(data, "Remove this upload?", body);
}

export function renderConfirm(data: ConfirmData): string {
  const p = data.proposal;
  const body = `<h1>Publish this change?</h1>
<p>${e(p.summary)}</p>
${confirmFiles(p)}<h2>Changes in this proposal</h2>
<pre>${e(p.changeList)}</pre>
<div class="actions">
${postForm("/owner/publish", { proposal: p.id }, "Publish", true)}
${postForm("/owner/discard", { proposal: p.id }, "Discard", false)}
${previewLink(p)}
</div>
<p><a class="nav-link" href="/owner">Back to the owner page</a></p>`;
  return wrap(data, "Publish this change?", body);
}

export function renderConsent(data: ConsentData): string {
  const title = `Allow ${data.clientName} to edit ${data.siteName}?`;
  const domain = data.clientDomain ? `<p>Its verified domain is <strong>${e(data.clientDomain)}</strong>.</p>` : "";
  const warn = data.redirectIsLoopback
    ? `<p class="warn"><strong>Warning:</strong> this sends your sign-in to an app running on this computer. Only continue if you started it yourself.</p>`
    : "";
  const body = `<h1>${e(title)}</h1>
<p class="host">It will send its sign-in to ${e(data.redirectHost)}.</p>
${domain}
${warn}
<p>It can read your pages and propose changes. Nothing goes live until you say yes in the chat.</p>
<form method="post" action="/owner/connect">
<input type="hidden" name="handle" value="${e(data.handle)}">
<div class="actions">
<button class="btn primary" type="submit" name="decision" value="allow">Allow</button>
<button class="btn" type="submit" name="decision" value="deny">Don't allow</button>
</div>
</form>`;
  return wrap(data, title, body);
}

export function renderMessage(data: MessageData): string {
  const body = `<h1>${e(data.title)}</h1>
<p>${e(data.body).replace(/\n/g, "<br>")}</p>
${data.link ? `<p><a class="btn primary" href="${e(data.link.href)}">${e(data.link.label)}</a></p>\n` : ""}<p><a class="nav-link" href="/owner">Back to the owner page</a></p>`;
  return wrap(data, data.title, body);
}

export function renderConnections(data: ConnectionsData): string {
  const rows = data.rows
    .map((row) => `<li class="row" data-state="${row.connected ? "connected" : "not-connected"}"><h2>${e(row.name)}</h2><p><span class="tag">${row.connected ? "Connected" : "Not connected"}</span></p><p>${e(row.line)}</p></li>`)
    .join("\n");
  const body = `<h1>Connections</h1>
<p>This page only shows what is connected. To connect something, use Send this to ${e(AGENCY_NAME)} or write to ${e(AGENCY_NAME)}.</p>
<div class="panel">
<ul class="plain" role="list">
${rows}
</ul>
</div>
<p><a class="nav-link" href="/owner">Back to the owner page</a></p>`;
  return wrap(data, "Connections", body);
}
