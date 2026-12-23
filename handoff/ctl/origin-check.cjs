// What Origin does a browser send on a plain same-origin form POST from a page served with Referrer-Policy: no-referrer?
const http = require("node:http");
const { chromium } = require("playwright");

(async () => {
  const seen = [];
  const server = http.createServer((req, res) => {
    if (req.method === "POST") {
      seen.push({ path: req.url, origin: req.headers.origin ?? "(none)", site: req.headers["sec-fetch-site"] ?? "(none)", mode: req.headers["sec-fetch-mode"] ?? "(none)" });
      res.writeHead(200, { "content-type": "text/html" });
      res.end("ok");
      return;
    }
    const policy = req.url.startsWith("/strict") ? "strict-origin-when-cross-origin" : "no-referrer";
    res.writeHead(200, { "content-type": "text/html", "referrer-policy": policy });
    res.end(`<form method="post" action="${req.url}-form"><button id="go">Go</button></form><script>window.send = () => fetch("${req.url}-fetch", { method: "POST", body: "x" });</script>`);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  for (const path of ["/noref", "/strict"]) {
    const page = await browser.newPage();
    await page.goto(base + path);
    await page.evaluate(() => window.send());
    await page.click("#go");
    await page.waitForLoadState();
    await page.close();
  }
  await browser.close();
  server.close();
  console.log(JSON.stringify(seen, null, 1));
})();
