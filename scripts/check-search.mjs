// Checks a live site's search basics (launch checklist D1 to D4): robots.txt, the sitemap, the canonical tags and the structured data.
// Usage: node scripts/check-search.mjs <domain or origin>
//   example.com or https://example.com (http:// is allowed, for a local test server). Any path is ignored.
// Prints one PASS or FAIL line per item with the reason, then "N passed, M failed".
// Exit code: 0 all passed, 1 a check failed, 2 bad arguments.
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const TIMEOUT_MS = 15_000;
export const CONCURRENCY = 4;
export const USAGE = "Usage: npm run check:search -- <domain>   (for example: npm run check:search -- example.com)";
const MAX_NAMED = 8;
/** A page or sitemap bigger than this is reported, not parsed. */
export const MAX_BODY_CHARS = 5_000_000;

/** The origin to test for "example.com" or an http(s) address, or null. Any path on the address is ignored. */
export function parseTarget(input) {
  if (typeof input !== "string" || input.trim() === "" || /\s/.test(input.trim())) return null;
  const text = input.trim();
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.hostname === "" || url.username !== "" || url.password !== "") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** The text without the slashes it ends with (a loop, not a regex, so a long run of slashes costs linear time). */
function trimEndSlashes(text) {
  let end = text.length;
  while (end > 0 && text[end - 1] === "/") end -= 1;
  return text.slice(0, end);
}

/** A path without its trailing slash, except "/" itself. */
export const normalizePath = (path) => (path.length > 1 ? trimEndSlashes(path) || "/" : path);

/** The address with the trailing slash ignored (except on the home page), or null when it is not an address. */
export function normalizeUrl(href, base) {
  try {
    const url = new URL(href, base);
    return `${url.origin}${normalizePath(url.pathname)}${url.search}`;
  } catch {
    return null;
  }
}

const decode = (text) => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** Every <loc> address in a sitemap. */
export function parseSitemap(xml) {
  return [...xml.matchAll(/<loc>([^<]*)<\/loc>/gi)].map((match) => decode(match[1].trim())).filter((loc) => loc !== "");
}

/** What robots.txt says: the sitemap lines, and whether the `User-agent: *` group disallows the whole site. */
export function parseRobots(text) {
  const sitemaps = [];
  const groups = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const colon = line.indexOf(":");
    if (line === "" || colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (!lastWasAgent) {
        current = { agents: [], disallow: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (key === "sitemap") sitemaps.push(value);
    else if (key === "disallow" && current) current.disallow.push(value);
  }
  return { sitemaps, disallowsAll: groups.some((group) => group.agents.includes("*") && group.disallow.includes("/")) };
}

function attributes(tag) {
  const out = {};
  for (const match of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    out[match[1].toLowerCase()] = decode(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return out;
}

/** Whether a page tells search engines to stay away: an X-Robots-Tag header or a robots meta tag that says noindex. */
export function noindexReasons(headers, html) {
  const reasons = [];
  const header = headers.get("x-robots-tag");
  if (header !== null && /noindex/i.test(header)) reasons.push(`the X-Robots-Tag header says "${header}"`);
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attrs = attributes(tag);
    if ((attrs.name ?? "").toLowerCase() === "robots" && /noindex/i.test(attrs.content ?? "")) reasons.push(`a robots meta tag says "${attrs.content}"`);
  }
  return reasons;
}

/** The href of every <link rel="canonical"> on a page. */
export function canonicalLinks(html) {
  return (html.match(/<link\b[^>]*>/gi) ?? []).flatMap((tag) => {
    const attrs = attributes(tag);
    return (attrs.rel ?? "").toLowerCase().split(/\s+/).includes("canonical") ? [attrs.href ?? ""] : [];
  });
}

/**
 * The text of every application/ld+json script on a page. A plain string scan, not a regex: this reads data the site
 * serves, it never filters HTML, and a scan stays linear on any input.
 */
export function jsonLdScripts(html) {
  const lower = html.toLowerCase();
  const out = [];
  let at = 0;
  for (;;) {
    const open = lower.indexOf("<script", at);
    if (open < 0) break;
    const tagEnd = lower.indexOf(">", open);
    if (tagEnd < 0) break;
    const close = lower.indexOf("</script", tagEnd);
    const bodyEnd = close < 0 ? html.length : close;
    const after = lower[open + "<script".length];
    if (after === undefined || /[\s>/]/.test(after)) {
      if ((attributes(html.slice(open, tagEnd + 1)).type ?? "").toLowerCase() === "application/ld+json") out.push(html.slice(tagEnd + 1, bodyEnd));
    }
    if (close < 0) break;
    at = close + "</script".length;
  }
  return out;
}

const typesOf = (node) => (Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]]);
const isBusiness = (node) => typesOf(node).some((type) => type === "Organization" || type === "LocalBusiness");

/** The objects a script describes: itself, plus its @graph entries. */
function nodesOf(data) {
  const list = Array.isArray(data) ? data : [data];
  return list.flatMap((node) => (node !== null && typeof node === "object" ? [node, ...(Array.isArray(node["@graph"]) ? node["@graph"].filter((n) => n !== null && typeof n === "object") : [])] : []));
}

function hasRatingOrReview(value) {
  if (Array.isArray(value)) return value.some(hasRatingOrReview);
  if (value === null || typeof value !== "object") return false;
  return Object.entries(value).some(([key, inner]) => key === "aggregateRating" || key === "review" || hasRatingOrReview(inner));
}

const named = (items) => (items.length > MAX_NAMED ? `${items.slice(0, MAX_NAMED).join(", ")} and ${items.length - MAX_NAMED} more` : items.join(", "));
const line = (ok, id, text) => ({ ok, text: `${ok ? "PASS" : "FAIL"} ${id} ${text}` });

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const at = next++;
      results[at] = await fn(items[at]);
    }
  });
  await Promise.all(workers);
  return results;
}

/** Fetches a page once and remembers it: { url, status, headers, text } or { url, error }. Redirects are not followed. */
function pageFetcher({ fetchImpl = fetch, timeoutMs = TIMEOUT_MS } = {}) {
  const cache = new Map();
  return (url) => {
    if (!cache.has(url)) {
      cache.set(
        url,
        (async () => {
          try {
            const res = await fetchImpl(url, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
            const text = res.status >= 300 && res.status < 400 ? "" : await res.text();
            if (res.status >= 300 && res.status < 400) await res.body?.cancel();
            if (text.length > MAX_BODY_CHARS) return { url, error: `the response is larger than ${MAX_BODY_CHARS / 1_000_000} MB` };
            return { url, status: res.status, headers: res.headers, text };
          } catch (err) {
            const timedOut = err?.name === "TimeoutError" || err?.name === "AbortError";
            return { url, error: timedOut ? `timed out after ${timeoutMs / 1000} s` : (err?.cause?.code ?? err?.message ?? String(err)) };
          }
        })(),
      );
    }
    return cache.get(url);
  };
}

const whyNot200 = (page) => (page.error !== undefined ? `could not be fetched (${page.error})` : `answered ${page.status}${page.status >= 300 && page.status < 400 ? ` (a redirect to ${page.headers.get("location") ?? "somewhere"})` : ""}, not 200`);

async function checkRobots(origin, get) {
  const problems = [];
  const robots = await get(`${origin}/robots.txt`);
  if (robots.error !== undefined || robots.status !== 200) {
    problems.push(`/robots.txt ${whyNot200(robots)}`);
  } else {
    const parsed = parseRobots(robots.text);
    if (parsed.disallowsAll) problems.push('/robots.txt tells every crawler "Disallow: /", which blocks the whole site');
    if (!parsed.sitemaps.includes(`${origin}/sitemap.xml`)) problems.push(`/robots.txt has no "Sitemap: ${origin}/sitemap.xml" line`);
  }
  const home = await get(`${origin}/`);
  if (home.error !== undefined || home.status !== 200) problems.push(`the home page ${whyNot200(home)}`);
  else for (const reason of noindexReasons(home.headers, home.text)) problems.push(`the home page is set to noindex: ${reason}`);
  return problems.length === 0 ? line(true, "D1", "robots.txt is open to crawlers, names the sitemap, and the home page is not noindex") : line(false, "D1", problems.join("; "));
}

async function checkSitemap(origin, get, expectedRoutes, notCompared = "not compared (no src/lib/routes.ts here)") {
  const sitemap = await get(`${origin}/sitemap.xml`);
  if (sitemap.error !== undefined || sitemap.status !== 200) return { result: line(false, "D2", `/sitemap.xml ${whyNot200(sitemap)}`), urls: [] };
  const locs = parseSitemap(sitemap.text);
  if (locs.length === 0) return { result: line(false, "D2", "/sitemap.xml lists no pages (no <loc> entries)"), urls: [] };
  const problems = [];
  const offSite = locs.filter((loc) => {
    try {
      return new URL(loc, origin).origin !== origin;
    } catch {
      return true;
    }
  });
  if (offSite.length > 0) problems.push(`${offSite.length} listed ${offSite.length === 1 ? "address is" : "addresses are"} not on ${origin}: ${named(offSite)}`);
  const urls = [...new Set(locs.filter((loc) => !offSite.includes(loc)).map((loc) => normalizeUrl(loc, origin)).filter((url) => url !== null))];
  let compared = notCompared;
  if (Array.isArray(expectedRoutes)) {
    const listed = new Set(urls.map((url) => new URL(url).pathname));
    const expected = new Set(expectedRoutes.map(normalizePath));
    const missing = [...expected].filter((path) => !listed.has(path));
    const extra = [...listed].filter((path) => !expected.has(path));
    if (missing.length > 0) problems.push(`the sitemap is missing ${named(missing)}`);
    if (extra.length > 0) problems.push(`the sitemap lists ${named(extra)}, which this site does not have`);
    compared = "matches the site's page list";
  }
  const result = problems.length === 0 ? line(true, "D2", `/sitemap.xml lists ${locs.length} ${locs.length === 1 ? "page" : "pages"}, all on ${origin}; ${compared}`) : line(false, "D2", problems.join("; "));
  return { result, urls };
}

async function checkCanonicals(urls, get, concurrency) {
  if (urls.length === 0) return line(false, "D3", "there are no sitemap pages to check");
  const problems = [];
  await mapLimit(urls, concurrency, async (url) => {
    const page = await get(url);
    const path = new URL(url).pathname;
    if (page.error !== undefined || page.status !== 200) return problems.push(`${path} ${whyNot200(page)}`);
    const canonicals = canonicalLinks(page.text);
    if (canonicals.length !== 1) return problems.push(`${path} has ${canonicals.length} canonical tags; it needs exactly one`);
    if (normalizeUrl(canonicals[0], url) !== url) problems.push(`${path} has the canonical address ${canonicals[0] === "" ? "(empty)" : canonicals[0]}, not its own address`);
  });
  problems.sort();
  return problems.length === 0 ? line(true, "D3", `all ${urls.length} sitemap ${urls.length === 1 ? "page answers" : "pages answer"} 200 with one canonical tag pointing to itself`) : line(false, "D3", problems.join("; "));
}

async function checkStructuredData(origin, urls, get) {
  const problems = [];
  const home = await get(`${origin}/`);
  if (home.error !== undefined || home.status !== 200) return line(false, "D4", `the home page ${whyNot200(home)}`);
  const scripts = jsonLdScripts(home.text);
  if (scripts.length !== 1) problems.push(`the home page has ${scripts.length} structured data scripts; it needs exactly one`);
  else {
    let data;
    try {
      data = JSON.parse(scripts[0]);
    } catch {
      problems.push("the home page's structured data is not valid JSON");
    }
    if (data !== undefined) {
      const node = nodesOf(data).find(isBusiness);
      if (node === undefined) problems.push('the home page\'s structured data is not an "Organization" or "LocalBusiness"');
      else {
        if (typeof node.name !== "string" || node.name.trim() === "") problems.push("the home page's structured data has no name");
        if (typeof node.url !== "string" || trimEndSlashes(node.url) !== origin) problems.push(`the home page's structured data url is ${JSON.stringify(node.url ?? null)}, not ${origin}`);
      }
      if (hasRatingOrReview(data)) problems.push("the home page's structured data has a rating or review (aggregateRating or review)");
    }
  }
  const homeUrl = normalizeUrl("/", origin);
  for (const url of urls.filter((u) => u !== homeUrl)) {
    const page = await get(url);
    if (page.error !== undefined || page.status !== 200) continue;
    const path = new URL(url).pathname;
    for (const script of jsonLdScripts(page.text)) {
      let data;
      try {
        data = JSON.parse(script);
      } catch {
        problems.push(`${path} has structured data that is not valid JSON`);
        continue;
      }
      if (nodesOf(data).some(isBusiness)) problems.push(`${path} repeats the Organization data; it belongs on the home page only`);
      if (hasRatingOrReview(data)) problems.push(`${path} has a rating or review (aggregateRating or review)`);
    }
  }
  return problems.length === 0 ? line(true, "D4", `the home page has one Organization script for ${origin}; no other page repeats it and nothing has a rating or review`) : line(false, "D4", problems.join("; "));
}

/**
 * Runs D1 to D4 against an origin. Returns { lines, passed, failed }. options: fetchImpl, timeoutMs, concurrency,
 * expectedRoutes (an array, or null for "not compared") and notCompared (the reason shown when it is null).
 */
export async function checkSearch(origin, options = {}) {
  const get = pageFetcher(options);
  const d1 = await checkRobots(origin, get);
  const { result: d2, urls } = await checkSitemap(origin, get, options.expectedRoutes ?? null, options.notCompared);
  const d3 = await checkCanonicals(urls, get, options.concurrency ?? CONCURRENCY);
  const d4 = await checkStructuredData(origin, urls, get);
  const results = [d1, d2, d3, d4];
  const passed = results.filter((r) => r.ok).length;
  return { lines: results.map((r) => r.text), passed, failed: results.length - passed };
}

const bareHost = (host) => host.toLowerCase().replace(/^www\./, "");

/**
 * The page list to compare the sitemap with: `{ routes, notCompared }`. Only the repo in `root` that is this domain's
 * site (its `domain.url` in site.config.ts names the same host, with or without www) gives routes; any other repo, or
 * none, gives null and the reason. A route file that exists but cannot be read throws: a silent "not compared" would
 * pass D2 without checking it.
 */
export async function loadExpectedRoutes(root, origin) {
  const file = join(root, "src/lib/routes.ts");
  const config = join(root, "site.config.ts");
  if (!existsSync(file) || !existsSync(config)) return { routes: null, notCompared: "not compared (no src/lib/routes.ts here)" };
  const { siteConfig } = await import(pathToFileURL(config).href);
  const siteUrl = siteConfig?.domain?.url;
  let siteHost = null;
  try {
    siteHost = typeof siteUrl === "string" ? new URL(siteUrl).hostname : null;
  } catch {
    siteHost = null;
  }
  if (siteHost === null || bareHost(siteHost) !== bareHost(new URL(origin).hostname)) {
    return { routes: null, notCompared: `not compared (this repo is the site for ${siteHost ?? "no domain yet"}; run it in ${new URL(origin).hostname}'s repo to compare)` };
  }
  const { indexableRoutes } = await import(pathToFileURL(file).href);
  if (!Array.isArray(indexableRoutes)) throw new Error("src/lib/routes.ts has no indexableRoutes list");
  return { routes: indexableRoutes, notCompared: undefined };
}

/** The command-line part. Returns the exit code; io is injectable for tests. */
export async function main(argv, { log = console.log, error = console.error, options = {}, root = process.cwd() } = {}) {
  const [input, ...extra] = argv;
  const origin = input === undefined || extra.length > 0 ? null : parseTarget(input);
  if (origin === null) {
    error(input === undefined || extra.length > 0 ? USAGE : `"${input}" is not a domain or an address. ${USAGE}`);
    return 2;
  }
  let list;
  try {
    list = options.expectedRoutes !== undefined ? { routes: options.expectedRoutes, notCompared: options.notCompared } : await loadExpectedRoutes(root, origin);
  } catch (err) {
    error(`Cannot read this site's page list (src/lib/routes.ts): ${err?.message ?? err}`);
    return 1;
  }
  const { lines, passed, failed } = await checkSearch(origin, { ...options, expectedRoutes: list.routes, notCompared: list.notCompared });
  for (const text of lines) log(text);
  log(`${passed} passed, ${failed} failed`);
  return failed > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = await main(process.argv.slice(2));
}
