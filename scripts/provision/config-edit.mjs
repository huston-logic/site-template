// Writes values into the text of site.config.ts, one exact property each (spec section 7). A target that does not match
// exactly once is an error, never a guess. Strings go through JSON.stringify; a trailing `as <type>` is kept.

/** Same length as `text`, with the inside of strings and comments (and their quotes) blanked, so a scan sees only code. */
function mask(text) {
  const out = text.split("");
  let i = 0;
  const blank = (from, to) => {
    for (let k = from; k < to; k++) if (out[k] !== "\n") out[k] = " ";
  };
  while (i < text.length) {
    const c = text[i];
    const n = text[i + 1];
    if (c === "/" && n === "/") {
      const end = text.indexOf("\n", i);
      const stop = end === -1 ? text.length : end;
      blank(i, stop);
      i = stop;
    } else if (c === "/" && n === "*") {
      const end = text.indexOf("*/", i + 2);
      const stop = end === -1 ? text.length : end + 2;
      blank(i, stop);
      i = stop;
    } else if (c === '"' || c === "'" || c === "`") {
      let k = i + 1;
      while (k < text.length && text[k] !== c) k += text[k] === "\\" ? 2 : 1;
      blank(i, Math.min(k + 1, text.length));
      i = k + 1;
    } else {
      i++;
    }
  }
  return out.join("");
}

const OPEN = "{[(";
const CLOSE = "}])";

/** Index of the bracket that closes the one at `open`. */
function matching(masked, open) {
  let depth = 0;
  for (let k = open; k < masked.length; k++) {
    if (OPEN.includes(masked[k])) depth++;
    else if (CLOSE.includes(masked[k])) {
      depth--;
      if (depth === 0) return k;
    }
  }
  return -1;
}

function notFound(path) {
  return new Error(`site.config.ts: ${path.join(".")} not found exactly once`);
}

function setPath(text, path, valueText) {
  const masked = mask(text);
  const root = /siteConfig\s*(?::[^=]*)?=\s*\{/.exec(masked);
  if (!root) throw notFound(path);
  let start = root.index + root[0].length;
  let end = matching(masked, root.index + root[0].length - 1);
  if (end === -1) throw notFound(path);
  for (let s = 0; s < path.length; s++) {
    let top = "";
    let depth = 0;
    for (let k = start; k < end; k++) {
      const ch = masked[k];
      if (CLOSE.includes(ch)) depth--;
      top += depth === 0 ? ch : " ";
      if (OPEN.includes(ch)) depth++;
    }
    const re = new RegExp(`(?<![\\w$])${path[s]}\\s*:`, "g");
    const hits = [...top.matchAll(re)];
    if (hits.length !== 1) throw notFound(path);
    let v = start + hits[0].index + hits[0][0].length;
    while (/\s/.test(text[v])) v++;
    if (s < path.length - 1) {
      if (masked[v] !== "{") throw notFound(path);
      start = v + 1;
      end = matching(masked, v);
      if (end === -1) throw notFound(path);
      continue;
    }
    let k = v;
    let d = 0;
    for (; k < end; k++) {
      const ch = masked[k];
      if (OPEN.includes(ch)) d++;
      else if (CLOSE.includes(ch)) d--;
      else if (ch === "," && d === 0) break;
    }
    const raw = masked.slice(v, k);
    const trimmedEnd = v + text.slice(v, k).trimEnd().length;
    const as = /\s+as\s/.exec(raw);
    const suffix = as ? ` ${text.slice(v + as.index + as[0].search(/as/), trimmedEnd)}` : "";
    return `${text.slice(0, v)}${valueText}${suffix}${text.slice(trimmedEnd)}`;
  }
  throw notFound(path);
}

function literal(value) {
  return value === null ? "null" : typeof value === "string" ? JSON.stringify(value) : Array.isArray(value) ? `[${value.map((v) => JSON.stringify(v)).join(", ")}]` : String(value);
}

const MAP = [
  ["businessName", ["business", "name"]],
  ["url", ["domain", "url"]],
  ["workerName", ["domain", "workerName"]],
  ["siteEmail", ["contact", "siteEmail"]],
  ["schedulerUrl", ["contact", "schedulerUrl"]],
  ["turnstileSiteKey", ["contact", "turnstileSiteKey"]],
  ["destination", ["contact", "destination"]],
  ["sheetWriter", ["contact", "sheetWriter"]],
  ["pipelineUrl", ["contact", "pipelineUrl"]],
  ["rateLimitIds.production", ["contact", "rateLimitIds", "production"]],
  ["rateLimitIds.preview", ["contact", "rateLimitIds", "preview"]],
  ["editor.enabled", ["editor", "enabled"]],
  ["editor.ownerEmails", ["editor", "ownerEmails"]],
  ["editor.teamDomain", ["editor", "access", "teamDomain"]],
  ["editor.aud", ["editor", "access", "aud"]],
  ["editor.github.owner", ["editor", "github", "owner"]],
  ["editor.github.repo", ["editor", "github", "repo"]],
  ["editor.github.appId", ["editor", "github", "appId"]],
  ["editor.github.installationId", ["editor", "github", "installationId"]],
  ["editor.github.botLogin", ["editor", "github", "botLogin"]],
  ["editor.workersSubdomain", ["editor", "workersSubdomain"]],
  ["editor.rateLimitId", ["editor", "rateLimitId"]],
  ["editor.signInLink", ["editor", "signInLink"]],
  ["editor.kv.oauth", ["editor", "kv", "oauth"]],
  ["editor.kv.editor", ["editor", "kv", "editor"]],
  ["editor.editModeEnabled", ["editor", "editMode", "enabled"]],
  ["editor.aiEnabled", ["editor", "editMode", "ai", "enabled"]],
  ["editor.uploads.enabled", ["editor", "uploads", "enabled"]],
  ["editor.uploads.bucket", ["editor", "uploads", "bucket"]],
];

function lookup(values, dotted) {
  let cur = values;
  for (const part of dotted.split(".")) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = cur[part];
  }
  return cur;
}

/** `values` keys are all optional; undefined means leave the line alone. */
export function setConfigValues(text, values) {
  let out = text;
  for (const [key, path] of MAP) {
    const value = lookup(values, key);
    if (value === undefined) continue;
    out = setPath(out, path, literal(value));
  }
  return out;
}
