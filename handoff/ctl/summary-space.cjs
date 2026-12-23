// Does a Space typed in a contenteditable span inside <summary> make the browser click the summary?
const { chromium } = require(process.argv[2] + "/node_modules/@playwright/test");
(async () => {
  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><details><summary><span id="q" tabindex="0">Question</span></summary><p>Answer</p></details>
<script>
  window.log = [];
  for (const t of ["click", "keydown", "keyup", "toggle"]) window.addEventListener(t, (e) => log.push(t + (e.key ? " '" + e.key + "'" : "") + " target=" + e.target.tagName + " detail=" + e.detail + " trusted=" + e.isTrusted), true);
  document.querySelector("details").addEventListener("toggle", () => log.push("TOGGLE open=" + document.querySelector("details").open));
</script>`);
  const version = browser.version();
  for (const slow of [0, 30, 120]) {
    await page.evaluate(() => { const q = document.getElementById("q"); q.setAttribute("contenteditable", "true"); q.textContent = "Question"; q.focus(); window.log.length = 0; });
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Do you deliver?", { delay: slow });
    await page.waitForTimeout(300);
    const out = await page.evaluate(() => ({ text: document.getElementById("q").textContent, open: document.querySelector("details").open, clicks: window.log.filter((l) => l.startsWith("click") || l.startsWith("TOGGLE")) }));
    console.log(JSON.stringify({ version, delay: slow, ...out }));
  }
  await browser.close();
})();
