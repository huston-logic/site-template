// Tests for scripts/check-search.mjs. A local node:http server on 127.0.0.1 plays the site; nothing touches the network.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { MAX_BODY_CHARS, canonicalLinks, checkSearch, jsonLdScripts, main, noindexReasons, normalizeUrl, parseRobots, parseSitemap, parseTarget } from "./check-search.mjs";

const org = (origin, extra = {}) => ({ "@context": "https://schema.org", "@type": "Organization", "@id": `${origin}/#organization`, name: "Acme Studio", url: origin, ...extra });
const html = ({ canonical, head = "", body = "", ld }) =>
  `<!DOCTYPE html><html><head><title>x</title>${canonical === undefined ? "" : canonical}${head}${ld === undefined ? "" : `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`}</head><body>${body}</body></html>`;

/** A passing site. `change(site, origin)` edits the routes before the server starts. */
async function withSite(change, run) {
  let origin = "";
  const site = {
    "/robots.txt": () => ({ body: "User-Agent: *\nAllow: /\n\nSitemap: ORIGIN/sitemap.xml\n" }),
    "/sitemap.xml": () => ({ body: `<?xml version="1.0"?><urlset><url><loc>${origin}/</loc></url><url><loc>${origin}/about</loc></url><url><loc>${origin}/contact</loc></url></urlset>` }),
    "/": () => ({ body: html({ canonical: `<link rel="canonical" href="${origin}/"/>`, ld: org(origin) }) }),
    "/about": () => ({ body: html({ canonical: `<link rel="canonical" href="${origin}/about"/>` }) }),
    "/contact": () => ({ body: html({ canonical: `<link href="${origin}/contact" rel="canonical"/>` }) }),
  };
  const seen = [];
  let active = 0;
  let peak = 0;
  const server = createServer((req, res) => {
    active += 1;
    peak = Math.max(peak, active);
    seen.push(req.url);
    // The address comes from the request, so the route is read from a Map of the site's own entries, not as a property
    // of `site`, and is called only if it is a function (CodeQL: unvalidated dynamic method call).
    const route = new Map(Object.entries(site)).get(req.url);
    setTimeout(() => {
      active -= 1;
      if (typeof route !== "function") return res.writeHead(404).end("not found");
      const { status = 200, headers = {}, body = "" } = route();
      res.writeHead(status, { "content-type": "text/html", ...headers }).end(body.replaceAll("ORIGIN", origin));
    }, 5);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${server.address().port}`;
  change?.(site, () => origin);
  try {
    return await run({ origin, seen, peak: () => peak });
  } finally {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
}

const expected = ["/", "/about", "/contact"];
const run = (change, options = {}) => withSite(change, ({ origin }) => checkSearch(origin, { expectedRoutes: expected, timeoutMs: 2000, ...options }));
const failing = (result, id) => result.lines.filter((l) => l.startsWith(`FAIL ${id} `));

test("a good site passes all four items", async () => {
  const result = await run();
  assert.deepEqual(result.lines.map((l) => l.slice(0, 7)), ["PASS D1", "PASS D2", "PASS D3", "PASS D4"]);
  assert.equal(result.passed, 4);
  assert.equal(result.failed, 0);
  assert.match(result.lines[1], /lists 3 pages, all on http:\/\/127\.0\.0\.1:\d+; matches the site's page list/);
});

test("D1: robots.txt missing, blocking everything, or without the sitemap line", async () => {
  const missing = await run((site) => delete site["/robots.txt"]);
  assert.match(failing(missing, "D1")[0], /\/robots\.txt answered 404, not 200/);
  const blocked = await run((site) => (site["/robots.txt"] = () => ({ body: "User-agent: Googlebot\nDisallow:\n\nuser-agent: *\ndisallow: /  # for now\nSitemap: ORIGIN/sitemap.xml" })));
  assert.match(failing(blocked, "D1")[0], /"Disallow: \/", which blocks the whole site/);
  const noMap = await run((site) => (site["/robots.txt"] = () => ({ body: "User-agent: *\nAllow: /\n" })));
  assert.match(failing(noMap, "D1")[0], /has no "Sitemap: http:\/\/127\.0\.0\.1:\d+\/sitemap\.xml" line/);
  const wrongMap = await run((site) => (site["/robots.txt"] = () => ({ body: "User-agent: *\nAllow: /\nSitemap: https://elsewhere.example/sitemap.xml" })));
  assert.equal(failing(wrongMap, "D1").length, 1);
  const closedFolder = await run((site) => (site["/robots.txt"] = () => ({ body: "User-agent: *\nDisallow: /private\nSitemap: ORIGIN/sitemap.xml" })));
  assert.equal(failing(closedFolder, "D1").length, 0);
});

test("D1: a noindex header or meta tag on the home page", async () => {
  const header = await run((site, origin) => (site["/"] = () => ({ headers: { "x-robots-tag": "noindex, nofollow" }, body: html({ canonical: `<link rel="canonical" href="${origin()}/"/>`, ld: org(origin()) }) })));
  assert.match(failing(header, "D1")[0], /X-Robots-Tag header says "noindex, nofollow"/);
  const meta = await run((site, origin) => (site["/"] = () => ({ body: html({ canonical: `<link rel="canonical" href="${origin()}/"/>`, head: '<meta content="NoIndex,follow" name="Robots">', ld: org(origin()) }) })));
  assert.match(failing(meta, "D1")[0], /robots meta tag says "NoIndex,follow"/);
  const fine = await run((site, origin) => (site["/"] = () => ({ body: html({ canonical: `<link rel="canonical" href="${origin()}/"/>`, head: '<meta name="robots" content="index, follow">', ld: org(origin()) }) })));
  assert.equal(failing(fine, "D1").length, 0);
});

test("D2: sitemap missing, empty, off the origin, or different from the page list", async () => {
  const missing = await run((site) => delete site["/sitemap.xml"]);
  assert.match(failing(missing, "D2")[0], /\/sitemap\.xml answered 404/);
  assert.match(failing(missing, "D3")[0], /no sitemap pages/);
  const empty = await run((site) => (site["/sitemap.xml"] = () => ({ body: "<urlset></urlset>" })));
  assert.match(failing(empty, "D2")[0], /lists no pages/);
  const off = await run((site, origin) => (site["/sitemap.xml"] = () => ({ body: `<urlset><url><loc>${origin()}/</loc></url><url><loc>https://other.example/about</loc></url></urlset>` })));
  assert.match(failing(off, "D2")[0], /1 listed address is not on http:\/\/127\.0\.0\.1:\d+: https:\/\/other\.example\/about/);
  const different = await run((site, origin) => (site["/sitemap.xml"] = () => ({ body: `<urlset><url><loc>${origin()}/</loc></url><url><loc>${origin()}/about</loc></url><url><loc>${origin()}/old</loc></url></urlset>` })));
  const message = failing(different, "D2")[0];
  assert.match(message, /the sitemap is missing \/contact/);
  assert.match(message, /lists \/old, which this site does not have/);
  const malformed = await run((site, origin) => (site["/sitemap.xml"] = () => ({ body: `<urlset><url><loc>${origin()}/</loc></url><url><loc>http://[broken</loc></url></urlset>` })));
  assert.match(failing(malformed, "D2")[0], /1 listed address is not on .*http:\/\/\[broken/);
});

test("D2: without a page list the sitemap is not compared, and a trailing slash does not matter", async () => {
  const result = await run((site, origin) => (site["/sitemap.xml"] = () => ({ body: `<urlset><url><loc>${origin()}</loc></url><url><loc>${origin()}/about/</loc></url><url><loc>${origin()}/contact</loc></url></urlset>` })), { expectedRoutes: null });
  assert.match(result.lines[1], /^PASS D2 .*not compared \(no src\/lib\/routes\.ts here\)/);
  const slashes = await run((site, origin) => (site["/sitemap.xml"] = () => ({ body: `<urlset><url><loc>${origin()}</loc></url><url><loc>${origin()}/about</loc></url><url><loc>${origin()}/contact</loc></url></urlset>` })));
  assert.match(slashes.lines[1], /^PASS D2/);
});

test("D3: a page that is not 200, has no canonical, two, or someone else's", async () => {
  const broken = await run((site) => (site["/about"] = () => ({ status: 500, body: "x" })));
  assert.match(failing(broken, "D3")[0], /\/about answered 500, not 200/);
  const redirect = await run((site) => (site["/about"] = () => ({ status: 301, headers: { location: "/about-us" } })));
  assert.match(failing(redirect, "D3")[0], /\/about answered 301 \(a redirect to \/about-us\), not 200/);
  const none = await run((site) => (site["/about"] = () => ({ body: html({}) })));
  assert.match(failing(none, "D3")[0], /\/about has 0 canonical tags/);
  const two = await run((site, origin) => (site["/about"] = () => ({ body: html({ canonical: `<link rel="canonical" href="${origin()}/about"><link rel="canonical" href="${origin()}/about">` }) })));
  assert.match(failing(two, "D3")[0], /\/about has 2 canonical tags/);
  const other = await run((site, origin) => (site["/about"] = () => ({ body: html({ canonical: `<link rel="canonical" href="${origin()}/">` }) })));
  assert.match(failing(other, "D3")[0], /\/about has the canonical address http:\/\/127\.0\.0\.1:\d+\/, not its own address/);
  const slash = await run((site, origin) => (site["/about"] = () => ({ body: html({ canonical: `<link rel="canonical" href="${origin()}/about/">` }) })));
  assert.equal(failing(slash, "D3").length, 0);
});

test("D3: at most four requests at a time", async () => {
  const many = Array.from({ length: 12 }, (_, i) => `/p${i}`);
  const peaks = await withSite(
    (site, origin) => {
      site["/sitemap.xml"] = () => ({ body: `<urlset>${["/", ...many].map((p) => `<url><loc>${origin()}${p}</loc></url>`).join("")}</urlset>` });
      for (const p of many) site[p] = () => ({ body: html({ canonical: `<link rel="canonical" href="${origin()}${p}"/>` }) });
    },
    async ({ origin, peak }) => {
      const result = await checkSearch(origin, { expectedRoutes: null, timeoutMs: 2000 });
      assert.equal(result.lines[2].slice(0, 7), "PASS D3");
      return peak();
    },
  );
  assert.ok(peaks >= 2 && peaks <= 4, `peak ${peaks}`);
});

test("D4: the home page needs exactly one valid Organization script for this site", async () => {
  const home = (origin, parts) => ({ body: html({ canonical: `<link rel="canonical" href="${origin}/"/>`, ...parts }) });
  const none = await run((site, origin) => (site["/"] = () => home(origin(), {})));
  assert.match(failing(none, "D4")[0], /the home page has 0 structured data scripts/);
  const two = await run((site, origin) => (site["/"] = () => home(origin(), { ld: org(origin()), body: `<script type="application/ld+json">${JSON.stringify(org(origin()))}</script>` })));
  assert.match(failing(two, "D4")[0], /has 2 structured data scripts/);
  const notJson = await run((site, origin) => (site["/"] = () => home(origin(), { head: '<script type="application/ld+json">{oops</script>' })));
  assert.match(failing(notJson, "D4")[0], /not valid JSON/);
  const wrongType = await run((site, origin) => (site["/"] = () => home(origin(), { ld: { ...org(origin()), "@type": "Person" } })));
  assert.match(failing(wrongType, "D4")[0], /not an "Organization" or "LocalBusiness"/);
  const noName = await run((site, origin) => (site["/"] = () => home(origin(), { ld: { ...org(origin()), name: "" } })));
  assert.match(failing(noName, "D4")[0], /has no name/);
  const wrongUrl = await run((site, origin) => (site["/"] = () => home(origin(), { ld: org("https://acme.example") })));
  assert.match(failing(wrongUrl, "D4")[0], /url is "https:\/\/acme\.example", not http:\/\/127/);
  const local = await run((site, origin) => (site["/"] = () => home(origin(), { ld: { ...org(origin()), "@type": "LocalBusiness", address: { "@type": "PostalAddress", streetAddress: "1 Main Street" } } })));
  assert.equal(failing(local, "D4").length, 0);
});

test("D4: another page may not repeat the Organization, and nothing may carry a rating or review", async () => {
  const repeated = await run((site, origin) => (site["/about"] = () => ({ body: html({ canonical: `<link rel="canonical" href="${origin()}/about"/>`, ld: org(origin()) }) })));
  assert.match(failing(repeated, "D4")[0], /\/about repeats the Organization data/);
  const graph = await run((site, origin) => (site["/about"] = () => ({ body: html({ canonical: `<link rel="canonical" href="${origin()}/about"/>`, ld: { "@context": "https://schema.org", "@graph": [{ "@type": "LocalBusiness", name: "x" }] } }) })));
  assert.match(failing(graph, "D4")[0], /\/about repeats the Organization data/);
  const article = await run((site, origin) => (site["/about"] = () => ({ body: html({ canonical: `<link rel="canonical" href="${origin()}/about"/>`, ld: { "@type": "BlogPosting", headline: "x" } }) })));
  assert.equal(failing(article, "D4").length, 0);
  const rating = await run((site, origin) => (site["/about"] = () => ({ body: html({ canonical: `<link rel="canonical" href="${origin()}/about"/>`, ld: { "@type": "Product", aggregateRating: { ratingValue: 5 } } }) })));
  assert.match(failing(rating, "D4")[0], /\/about has a rating or review/);
  const review = await run((site, origin) => (site["/"] = () => ({ body: html({ canonical: `<link rel="canonical" href="${origin()}/"/>`, ld: org(origin(), { review: [{ "@type": "Review" }] }) }) })));
  assert.match(failing(review, "D4")[0], /the home page's structured data has a rating or review/);
});

test("a site that does not answer fails with the reason, not a crash", async () => {
  const result = await checkSearch("http://127.0.0.1:1", { expectedRoutes: null, timeoutMs: 1000 });
  assert.equal(result.failed, 4);
  assert.match(result.lines[0], /^FAIL D1 .*could not be fetched/);
});

test("main: prints one line per item and a total, and returns the exit code", async () => {
  await withSite(undefined, async ({ origin }) => {
    const out = [];
    const code = await main([origin], { log: (t) => out.push(t), error: (t) => out.push(`ERR ${t}`), options: { expectedRoutes: expected }, root: "/nonexistent" });
    assert.equal(code, 0);
    assert.equal(out.length, 5);
    assert.equal(out[4], "4 passed, 0 failed");
  });
  await withSite((site) => delete site["/robots.txt"], async ({ origin }) => {
    const out = [];
    const code = await main([`${origin}/some/path`], { log: (t) => out.push(t), error: () => {}, options: { expectedRoutes: null }, root: "/nonexistent" });
    assert.equal(code, 1);
    assert.equal(out[out.length - 1], "3 passed, 1 failed");
  });
});

test("main: bad arguments return 2 and make no request", async () => {
  for (const argv of [[], ["a.example", "b.example"], ["ftp://a.example"], ["not a domain"], [""]]) {
    const errors = [];
    const code = await main(argv, { log: () => assert.fail("no output"), error: (t) => errors.push(t), options: { fetchImpl: () => assert.fail("no request") } });
    assert.equal(code, 2, JSON.stringify(argv));
    assert.match(errors[0], /Usage: npm run check:search/);
  }
});

test("main: without src/lib/routes.ts the sitemap is not compared", async () => {
  await withSite(undefined, async ({ origin }) => {
    const out = [];
    const code = await main([origin], { log: (t) => out.push(t), error: () => {}, root: "/nonexistent" });
    assert.equal(code, 0);
    assert.match(out[1], /not compared/);
  });
});

/** A throwaway repo with a site.config.ts for `siteUrl` and a src/lib/routes.ts holding `routesSource`. */
function fakeRepo(siteUrl, routesSource) {
  const root = mkdtempSync(join(tmpdir(), "check-search-"));
  mkdirSync(join(root, "src/lib"), { recursive: true });
  writeFileSync(join(root, "site.config.ts"), `export const siteConfig = { domain: { url: ${JSON.stringify(siteUrl)} } };\n`);
  writeFileSync(join(root, "src/lib/routes.ts"), routesSource);
  return root;
}

test("main: the sitemap is compared only with the page list of this domain's own repo", async () => {
  await withSite(undefined, async ({ origin }) => {
    const own = [];
    const ownRoot = fakeRepo("http://127.0.0.1", 'export const indexableRoutes = ["/", "/about", "/contact", "/new-page"];\n');
    assert.equal(await main([origin], { log: (t) => own.push(t), error: () => {}, root: ownRoot }), 1);
    assert.match(own[1], /^FAIL D2 the sitemap is missing \/new-page/);
    const other = [];
    const otherRoot = fakeRepo("https://another-client.example", 'throw new Error("must not be loaded");\n');
    assert.equal(await main([origin], { log: (t) => other.push(t), error: () => {}, root: otherRoot }), 0);
    assert.match(other[1], /^PASS D2 .*not compared \(this repo is the site for another-client\.example; run it in 127\.0\.0\.1's repo to compare\)/);
  });
});

test("main: www and the bare domain are the same site", async () => {
  const root = fakeRepo("https://www.example.com", "export const somethingElse = [];\n");
  const errors = [];
  assert.equal(await main(["example.com"], { log: () => assert.fail("no output"), error: (t) => errors.push(t), root, options: { fetchImpl: () => assert.fail("no request") } }), 1);
  assert.match(errors[0], /no indexableRoutes list/);
});

test("a response over the size cap is reported, not parsed", async () => {
  const result = await run((site) => (site["/sitemap.xml"] = () => ({ body: "x".repeat(MAX_BODY_CHARS + 1) })));
  assert.match(failing(result, "D2")[0], /\/sitemap\.xml could not be fetched \(the response is larger than 5 MB\)/);
});

test("main: a route list that cannot be read stops the check instead of skipping the comparison", async () => {
  const root = fakeRepo("https://example.com", "export const somethingElse = [];\n");
  const errors = [];
  const code = await main(["example.com"], { log: () => assert.fail("no output"), error: (t) => errors.push(t), root, options: { fetchImpl: () => assert.fail("no request") } });
  assert.equal(code, 1);
  assert.match(errors[0], /Cannot read this site's page list \(src\/lib\/routes\.ts\): .*no indexableRoutes list/);
});

test("parseTarget: a domain, an https or http origin; anything else is null", () => {
  assert.equal(parseTarget("example.com"), "https://example.com");
  assert.equal(parseTarget("  Example.com/about "), "https://example.com");
  assert.equal(parseTarget("https://example.com/"), "https://example.com");
  assert.equal(parseTarget("http://127.0.0.1:8080/x"), "http://127.0.0.1:8080");
  for (const bad of ["", "   ", "ftp://example.com", "a b.com", "https://user:pw@example.com", undefined]) assert.equal(parseTarget(bad), null, String(bad));
});

test("parsers: sitemap, robots, noindex, canonical and structured data scripts", () => {
  assert.deepEqual(parseSitemap("<urlset><url><loc> https://a.example/?a=1&amp;b=2 </loc></url><url><LOC>https://a.example/x</LOC></url><loc></loc></urlset>"), ["https://a.example/?a=1&b=2", "https://a.example/x"]);
  assert.deepEqual(parseRobots("# c\nUser-agent: a\nUser-agent: *\nDisallow: /\nSitemap: https://a.example/sitemap.xml"), { sitemaps: ["https://a.example/sitemap.xml"], disallowsAll: true });
  assert.equal(parseRobots("User-agent: *\nDisallow:\n").disallowsAll, false);
  assert.equal(parseRobots("User-agent: bot\nDisallow: /\n\nUser-agent: *\nAllow: /\n").disallowsAll, false);
  assert.deepEqual(noindexReasons(new Headers(), '<meta name="description" content="noindex is a word"><meta name="robots" content="index">'), []);
  assert.equal(noindexReasons(new Headers({ "x-robots-tag": "none, noindex" }), "").length, 1);
  assert.deepEqual(canonicalLinks('<link rel="stylesheet" href="/a.css"><link rel="canonical" href="https://a.example/x?a=1&amp;b=2"><link href="/y" rel="Canonical alternate">'), ["https://a.example/x?a=1&b=2", "/y"]);
  assert.deepEqual(jsonLdScripts('<script src="/a.js"></script><script type="application/ld+json">{"a":1}</script><script type="module">x</script>'), ['{"a":1}']);
  assert.deepEqual(jsonLdScripts('<SCRIPT TYPE="Application/LD+JSON">{"b":2}</SCRIPT ><scripts type="application/ld+json">no</scripts><script type="application/ld+json">{"c":3}'), ['{"b":2}', '{"c":3}']);
  assert.deepEqual(jsonLdScripts("<script"), []);
  assert.equal(normalizeUrl("/about/", "https://a.example"), "https://a.example/about");
  assert.equal(normalizeUrl("https://a.example", "https://a.example"), "https://a.example/");
});
