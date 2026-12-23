// `npm run handoff:guide`: builds the handoff guide as one portable file, out-handoff/guide.html (images inlined, no script), and
// out-handoff/guide.pdf (Letter, a page number and the business name in the footer), from this site's own files.
// `-- --shots` first photographs this site's try-it editor on the built site at 390 by 844 into out-handoff/shots/ (needs
// `npm run build`); `--keep-shots` also copies them to src/content/handoff-shots/, where the in-site guide picks them up.
// It uses @playwright/test's chromium (SHOWCASE_CHROME, default /usr/bin/google-chrome); nothing is installed.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, join, normalize, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { renderGuide, esc } from "../src/handoff/guide.ts";
import { gatherGuideData, loadSiteConfig, shotsIn, SHOT_NAMES } from "./handoff/guide-data.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
export const OUT_DIR = "out-handoff";
export const SHOTS_TARGET = "src/content/handoff-shots";
export const VIEWPORT = { width: 390, height: 844 };

/** The output folder must be a plain relative folder inside the project, never the built site or the committed pictures. */
export function checkOut(value) {
  if (isAbsolute(value) || /^[A-Za-z]:/.test(value)) throw new Error("--out must be a relative folder name, not an absolute path.");
  if (value.split(/[\\/]+/).includes("..")) throw new Error('--out must stay inside the project: no ".." in it.');
  const clean = normalize(value).split(sep).filter((part) => part !== "." && part !== "");
  if (clean.length === 0) throw new Error("--out needs a folder name, not the project folder itself.");
  if (!clean[0].startsWith("out-")) throw new Error("--out must be a folder whose name starts with out- (for example out-handoff), so nothing tracked is overwritten.");
  return value;
}

/** Parses argv (after the node and script names). Throws a plain Error for anything it does not know. */
export function parseArgs(argv) {
  const args = { shots: false, keepShots: false, out: OUT_DIR };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--shots") args.shots = true;
    else if (arg === "--keep-shots") {
      args.keepShots = true;
      args.shots = true;
    } else if (arg === "--out") {
      const value = argv[(i += 1)];
      if (!value || value.startsWith("--")) throw new Error("--out needs a folder name");
      args.out = checkOut(value);
    } else throw new Error(`Unknown option ${arg}. The options are --shots, --keep-shots and --out <folder>.`);
  }
  return args;
}

/** The portable guide: images as data addresses, no script and no print button. `shotsDir` holds the .jpg stills. */
export function portableGuide({ root, siteConfig, shotsDir }) {
  const names = shotsIn(shotsDir);
  const data = gatherGuideData({ root, siteConfig, shots: names, target: "portable" });
  const shots = Object.fromEntries(names.map((name) => [name, `data:image/jpeg;base64,${readFileSync(join(shotsDir, `${name}.jpg`)).toString("base64")}`]));
  return { html: renderGuide(data, { shots, printScript: false }), data, names };
}

/** The PDF's footer: the business name on the left, "Page N of M" on the right. The header is empty. */
export function footerTemplate(name) {
  return `<div style="font-size:9px;font-family:system-ui,sans-serif;color:#000;width:100%;padding:0 .75in;display:flex;justify-content:space-between"><span>${esc(name)}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`;
}

const chromePath = () => process.env.SHOWCASE_CHROME || "/usr/bin/google-chrome";

/**
 * Photographs the demo editor. Each screen is one step; a step the demo does not have on this site is skipped and reported,
 * never an error. Returns { taken, skipped: [[name, why]] }.
 */
export async function captureShots({ outDir, browser, baseUrl }) {
  mkdirSync(outDir, { recursive: true });
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const taken = [];
  const skipped = [];
  const hero = page.locator('[data-block="hero"] [data-hl-f="/title"]').first();
  const dialog = () => page.getByRole("dialog");
  const bar = page.getByRole("region", { name: /^Edit mode/ });
  const open = async () => {
    await page.goto(`${baseUrl}/?try-it`);
    await bar.getByText(/No (unpublished )?changes( yet)?/).waitFor({ timeout: 30_000 });
  };
  const tapOn = async (target) => {
    await target.scrollIntoViewIfNeeded();
    await target.tap();
    await dialog().waitFor({ timeout: 8000 });
    await page.waitForTimeout(500);
  };
  const tile = (name) => dialog().getByRole("button", { name, exact: true });
  const snap = async (name) => {
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(outDir, `${name}.jpg`), type: "jpeg", quality: 80 });
    taken.push(name);
  };
  const step = async (name, fn) => {
    try {
      await open();
      await fn();
      await snap(name);
    } catch (error) {
      rmSync(join(outDir, `${name}.jpg`), { force: true });
      skipped.push([name, error instanceof Error ? error.message.split("\n")[0] : String(error)]);
    }
  };
  /** The quiet More button: under the words being typed, or on the thing's own screen. */
  const more = async () => {
    await page.locator('[data-act="more"]').filter({ visible: true }).last().tap({ timeout: 6000 });
    await dialog().waitFor({ timeout: 6000 });
  };
  const onHeadlineTile = (label) => async () => {
    await tapOn(hero);
    await more();
    await tile(label).tap({ timeout: 6000 });
    await page.waitForTimeout(500);
  };

  try {
    await step("text", async () => {
      await tapOn(hero);
    });
    await step("photo", async () => {
      await tapOn(page.locator("main [data-hl-photo]").first());
    });
    await step("button", async () => {
      await tapOn(page.locator("main [data-hl-f$=\"/action/label\"]").first());
      await more();
    });
    await step("section", async () => {
      await page.locator("main [data-hl-b]").nth(1).tap({ position: { x: 4, y: 4 }, timeout: 6000 });
      await dialog().waitFor({ timeout: 6000 });
    });
    await step("switch-page", onHeadlineTile("Switch page"));
    await step("style", onHeadlineTile("Style"));
    await step("business", onHeadlineTile("Business"));
    await step("files", onHeadlineTile("Files"));
    await step("undo", async () => {
      await tapOn(hero);
      const box = page.locator("[contenteditable]").first();
      await box.waitFor({ timeout: 6000 });
      await page.keyboard.press("Control+A");
      await page.keyboard.type("A new headline");
      await page.keyboard.press("Enter");
      await page.locator("dialog.sheet").waitFor({ state: "hidden", timeout: 6000 }).catch(() => {});
      await page.waitForTimeout(500);
      const count = bar.getByRole("button", { name: /^1 change/ });
      await count.tap({ timeout: 6000 });
      await dialog().waitFor({ timeout: 6000 });
    });
    await step("publish", async () => {
      // The demo publishes nothing, but its check and its review are the owner's.
      const review = page.getByRole("region", { name: "Edit mode", exact: true }).getByRole("button", { name: "Publish" });
      if (!(await review.isVisible().catch(() => false))) throw new Error("the demo has no review step");
      await review.tap();
      await page.getByRole("dialog", { name: /^(Before you publish|Ready to publish)$/ }).waitFor({ timeout: 15_000 });
    });
  } finally {
    await context.close();
  }
  return { taken, skipped };
}

export async function main(argv) {
  const args = parseArgs(argv);
  const siteConfig = await loadSiteConfig(ROOT);
  const out = join(ROOT, args.out);
  const shotsDir = join(out, "shots");
  mkdirSync(out, { recursive: true });
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch({ executablePath: chromePath() });
  try {
    if (args.shots) {
      if (!existsSync(join(ROOT, "out", "index.html"))) throw new Error("Run npm run build first: --shots photographs the built site.");
      const { startPreviewServer } = await import("./preview.mjs");
      const server = await startPreviewServer({ port: 0, host: "127.0.0.1" });
      try {
        const { taken, skipped } = await captureShots({ outDir: shotsDir, browser, baseUrl: `http://127.0.0.1:${server.port}` });
        console.log(`Screenshots taken: ${taken.join(", ") || "none"}.`);
        for (const [name, why] of skipped) console.log(`Skipped ${name}: ${why}.`);
        if (args.keepShots) {
          const target = join(ROOT, SHOTS_TARGET);
          mkdirSync(target, { recursive: true });
          for (const name of taken) copyFileSync(join(shotsDir, `${name}.jpg`), join(target, `${name}.jpg`));
          console.log(`Copied ${taken.length} to ${SHOTS_TARGET}/.`);
        }
      } finally {
        await server.close();
      }
    }
    const useDir = existsSync(shotsDir) && args.shots ? shotsDir : join(ROOT, SHOTS_TARGET);
    const { html, data, names } = portableGuide({ root: ROOT, siteConfig, shotsDir: useDir });
    writeFileSync(join(out, "guide.html"), html);
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    await page.emulateMedia({ media: "print" });
    await page.pdf({
      path: join(out, "guide.pdf"),
      format: "Letter",
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate: footerTemplate(data.name || "Your site"),
    });
    await page.close();
    console.log(`Wrote ${args.out}/guide.html and ${args.out}/guide.pdf with ${names.length} screenshot${names.length === 1 ? "" : "s"}.`);
    if (data.missing.length > 0) console.log(`DRAFT: ${data.missing.length} thing${data.missing.length === 1 ? "" : "s"} missing before handoff: ${data.missing.join("; ")}.`);
  } finally {
    await browser.close();
  }
}

export { SHOT_NAMES };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
