// `npm run showcase:record`: films the try-it editor on a built site (out/) at 390 by 844 and writes a short showcase video, a
// poster, a still per step and the captions as data (docs/EDITING.md, "The showcase recorder"; design: build 9, S3).
// It uses @playwright/test's chromium (SHOWCASE_CHROME, default /usr/bin/google-chrome) and the system ffmpeg; nothing is installed.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { existsSync } from "node:fs";
import { isAbsolute, join, normalize, sep } from "node:path";
import { pathToFileURL } from "node:url";

export const SIZE = { width: 390, height: 844 };
export const MIN_SECONDS = 20;
export const MAX_SECONDS = 30;
export const BUDGET_BYTES = 2 * 1024 * 1024;
export const OUT_DIR = "out-showcase";
export const MEDIUM_ASK = "Make the whole page friendlier";

/** The four steps of the story: the words on screen are data in captions.json, never drawn into the video. */
export const STEPS = [
  "Tap the headline and type a new one.",
  "Ask for something bigger: “Make the whole page friendlier”. It says back what it will do; press Build.",
  "Try a new look: one tap changes the colors and fonts of the whole page.",
  "Press Undo. It names the step it takes back.",
];

/** The output folder must be a plain relative path that stays inside the project and never touches the built site (out/). */
export function checkOut(value) {
  if (isAbsolute(value) || /^[A-Za-z]:/.test(value)) throw new Error("--out must be a relative folder name, not an absolute path.");
  const parts = value.split(/[\\/]+/);
  if (parts.includes("..")) throw new Error("--out must stay inside the project: no \"..\" in it.");
  const clean = normalize(value).split(sep).filter((part) => part !== "." && part !== "");
  if (clean.length === 0) throw new Error("--out needs a folder name, not the project folder itself.");
  if (clean[0] === "out") throw new Error("--out cannot be out or inside out/: that is the built site, and it would be overwritten.");
  return value;
}

/** Parses argv (after the node and script names). Throws a plain Error for anything it does not know. */
export function parseArgs(argv) {
  const args = { live: false, url: null, out: OUT_DIR };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--live") args.live = true;
    else if (arg === "--url") {
      const value = argv[(i += 1)];
      if (!value || value.startsWith("--")) throw new Error("--url needs the address of the editor page, for example --url https://example.com/?try-it");
      args.url = value;
    } else if (arg === "--out") {
      const value = argv[(i += 1)];
      if (!value || value.startsWith("--")) throw new Error("--out needs a folder name");
      args.out = checkOut(value);
    } else throw new Error(`Unknown option ${arg}. The options are --live --url <address> and --out <folder>.`);
  }
  if (args.live && !args.url) throw new Error("--live needs --url <address of the editor page>: it types the ask for real, so it must know where.");
  if (args.url) {
    let parsed;
    try {
      parsed = new URL(args.url);
    } catch {
      throw new Error(`--url ${args.url} is not an address.`);
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("--url must start with http:// or https://");
  }
  return args;
}

/**
 * Captions from step marks (milliseconds from the start of the film). They run edge to edge: the first starts at 0, each ends
 * where the next starts, the last ends at the film's end. Times are seconds to one decimal.
 */
export function captionTimes(marks, totalMs, texts = STEPS) {
  const sec = (ms) => Math.round(Math.max(0, ms) / 100) / 10;
  return marks.map((mark, i) => ({
    step: i + 1,
    text: texts[i] ?? "",
    start: i === 0 ? 0 : sec(mark.startMs),
    end: i === marks.length - 1 ? sec(totalMs) : sec(marks[i + 1].startMs),
  }));
}

/** How long to hold the last frame so the film reaches the minimum; 0 when it is long enough. */
export function holdFor(elapsedMs, minMs = MIN_SECONDS * 1000) {
  return Math.max(0, minMs - elapsedMs);
}

/** Whether a film of this length is inside the 20 to 30 second window. */
export function lengthOk(ms) {
  return ms >= MIN_SECONDS * 1000 && ms <= MAX_SECONDS * 1000;
}

/** The size budget for the video files together (the mp4, the webm and the poster). */
export function budgetCheck(sizes, limit = BUDGET_BYTES) {
  const total = Object.values(sizes).reduce((sum, n) => sum + n, 0);
  return { ok: total <= limit, total, limit };
}

const MP4_CRF = [30, 34, 38, 42];
const WEBM_CRF = [36, 40, 44, 48];

function ffmpegPresent() {
  const run = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" });
  return run.status === 0;
}

function ffmpeg(args) {
  const run = spawnSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...args], { encoding: "utf8" });
  if (run.status !== 0) throw new Error(`ffmpeg failed: ${(run.stderr || "").trim().split("\n").slice(-2).join(" ")}`);
}

/** A small dot where a finger lands, so the video shows what was tapped. Only the recording page gets it. */
const TAP_DOT = `(() => {
  addEventListener("pointerdown", (e) => {
    const dot = document.createElement("div");
    dot.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;background:rgba(255,255,255,.55);border:2px solid rgba(0,0,0,.45);left:" + e.clientX + "px;top:" + e.clientY + "px";
    document.documentElement.appendChild(dot);
    setTimeout(() => dot.remove(), 420);
  }, true);
})();`;

async function film({ args, baseUrl, tmp }) {
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch({ executablePath: process.env.SHOWCASE_CHROME || "/usr/bin/google-chrome" });
  const context = await browser.newContext({
    viewport: SIZE,
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
    reducedMotion: "no-preference",
  });
  try {
    const page = await context.newPage();
    await page.addInitScript(TAP_DOT);
    // Frames come from Chrome's own screencast and go to the system ffmpeg: Playwright's recorder needs a browser download of its own.
    const frames = [];
    let firstAt = null;
    const cdp = await context.newCDPSession(page);
    cdp.on("Page.screencastFrame", (frame) => {
      const file = join(tmp, "frames", `f${String(frames.length).padStart(5, "0")}.jpg`);
      writeFileSync(file, Buffer.from(frame.data, "base64"));
      if (firstAt === null) firstAt = Date.now() - t0;
      frames.push({ file, t: frame.metadata.timestamp });
      cdp.send("Page.screencastFrameAck", { sessionId: frame.sessionId }).catch(() => {});
    });
    mkdirSync(join(tmp, "frames"), { recursive: true });
    const t0 = Date.now();
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 85, maxWidth: SIZE.width, maxHeight: SIZE.height, everyNthFrame: 1 });
    const at = () => Date.now() - t0;
    const outDir = args.out;
    const shot = (name) => page.screenshot({ path: join(outDir, name) });
    const pause = (ms) => page.waitForTimeout(ms);
    const sheet = (name) => page.getByRole("dialog", name ? { name } : undefined);
    const bar = () => page.getByRole("region", { name: /^Edit mode/ });

    await page.goto(args.url ?? `${baseUrl}/?try-it`);
    await bar().getByText(/No (unpublished )?changes( yet)?/).waitFor({ timeout: 30_000 });
    const lead = Math.max(0, at() - 300);
    await shot("initial.png");
    const marks = [];
    const headline = page.locator('[data-block="hero"] [data-hl-f="/title"]').first();

    // 1. Tap the headline, change the words (a touch screen types in the card at the top).
    marks.push({ startMs: at() - lead });
    await headline.scrollIntoViewIfNeeded();
    await headline.tap();
    await sheet().getByRole("button", { name: /^(Text|Button)$/ }).tap();
    await pause(500);
    const change = sheet().getByRole("button", { name: "Change the words", exact: true });
    if (await change.isVisible()) await change.tap();
    const box = page.getByRole("dialog").filter({ has: page.locator("textarea") }).getByRole("textbox");
    await box.waitFor();
    await pause(500);
    await box.fill("Fresh bread, baked at dawn");
    await pause(700);
    await box.press("Enter");
    await page.getByRole("dialog").first().waitFor({ state: "hidden" }).catch(() => {});
    await pause(1300);
    await shot("step-1.png");

    // 2. The medium ask: the sample in the demo, typed for real with --live.
    marks.push({ startMs: at() - lead });
    await headline.tap();
    await sheet().getByRole("button", { name: /^(Text|Button)$/ }).tap();
    await sheet().getByRole("button", { name: "Rewrite it for me", exact: true }).tap();
    await pause(600);
    if (args.live) {
      const ask = sheet().getByRole("textbox");
      await ask.fill(MEDIUM_ASK);
      await pause(600);
      await sheet().getByRole("button", { name: "Send", exact: true }).tap();
    } else {
      await sheet().getByRole("button", { name: new RegExp("^" + MEDIUM_ASK) }).tap();
    }
    const say = page.getByRole("dialog").getByRole("button", { name: "Build", exact: true });
    await say.waitFor({ timeout: args.live ? 120_000 : 15_000 });
    await pause(2200);
    await say.tap();
    await page.locator("dialog.sheet").waitFor({ state: "hidden", timeout: args.live ? 120_000 : 15_000 });
    await pause(1500);
    await shot("step-2.png");

    // 3. A look: the colors and fonts of the whole page change.
    marks.push({ startMs: at() - lead });
    await headline.scrollIntoViewIfNeeded();
    await headline.tap();
    await sheet().getByRole("button", { name: "Style", exact: true }).tap();
    const looks = sheet("Style").getByRole("group", { name: "Looks" });
    await looks.waitFor();
    await pause(900);
    await looks.getByRole("button", { name: /^Try the look / }).first().tap();
    await pause(600);
    await page.keyboard.press("Escape");
    await page.evaluate(() => window.scrollTo(0, 0));
    await pause(1800);
    await shot("step-3.png");

    // 4. Undo, by its label.
    marks.push({ startMs: at() - lead });
    const undo = bar().getByRole("button", { name: /^Undo/ });
    await undo.waitFor();
    await pause(900);
    await undo.tap();
    await pause(1800);
    await shot("step-4.png");

    const hold = holdFor(at() - lead);
    if (hold > 0) await pause(hold);
    const totalMs = at() - lead;
    await cdp.send("Page.stopScreencast");
    await context.close();
    return { marks, totalMs, lead, frames, firstAt: firstAt ?? 0 };
  } finally {
    await browser.close();
  }
}

/** A path inside single quotes in an ffmpeg concat list: a quote becomes '\\'' . */
export function quote(path) {
  return path.replace(/'/g, "'\\''");
}

/** The ffmpeg concat list: each frame is shown until the next one arrives; the last one until `endSeconds`. */
export function concatList(frames, endSeconds) {
  if (frames.length === 0) return "";
  const first = frames[0].t;
  const lines = frames.map((frame, i) => {
    const next = i + 1 < frames.length ? frames[i + 1].t - first : Math.max(endSeconds, frame.t - first + 0.04);
    return `file '${quote(frame.file)}'\nduration ${Math.max(0.01, next - (frame.t - first)).toFixed(3)}`;
  });
  return lines.join("\n") + `\nfile '${quote(frames[frames.length - 1].file)}'\n`;
}

function encode({ frames, tmp, lead, totalMs, out }) {
  const list = join(tmp, "frames.txt");
  writeFileSync(list, concatList(frames, (lead + totalMs) / 1000));
  const trim = ["-f", "concat", "-safe", "0", "-i", list, "-ss", String(lead / 1000), "-t", String(totalMs / 1000), "-an"];
  const scale = ["-vf", "fps=25,tpad=stop_mode=clone:stop_duration=30,scale=trunc(iw/2)*2:trunc(ih/2)*2"];
  const poster = join(out, "poster.jpg");
  ffmpeg(["-i", join(out, "initial.png"), "-q:v", "4", poster]);
  const sizes = {};
  let chosen = null;
  for (let i = 0; i < MP4_CRF.length; i += 1) {
    ffmpeg([...trim, "-c:v", "libx264", "-preset", "slower", "-crf", String(MP4_CRF[i]), "-pix_fmt", "yuv420p", "-profile:v", "main", "-movflags", "+faststart", ...scale, join(out, "showcase.mp4")]);
    ffmpeg([...trim, "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", String(WEBM_CRF[i]), "-row-mt", "1", ...scale, join(out, "showcase.webm")]);
    sizes.mp4 = statSync(join(out, "showcase.mp4")).size;
    sizes.webm = statSync(join(out, "showcase.webm")).size;
    sizes.poster = statSync(poster).size;
    chosen = { mp4Crf: MP4_CRF[i], webmCrf: WEBM_CRF[i] };
    if (budgetCheck(sizes).ok) break;
  }
  return { sizes, chosen };
}

export async function main(argv) {
  const args = parseArgs(argv);
  if (!args.url && !existsSync(join("out", "index.html"))) throw new Error("Run npm run build first.");
  mkdirSync(args.out, { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), "showcase-"));
  let server = null;
  let baseUrl = null;
  if (!args.url) {
    const { startPreviewServer } = await import("./preview.mjs");
    server = await startPreviewServer({ port: 0, host: "127.0.0.1" });
    baseUrl = `http://127.0.0.1:${server.port}`;
  }
  try {
    const { marks, totalMs, lead, frames, firstAt } = await film({ args, baseUrl, tmp });
    writeFileSync(join(args.out, "captions.json"), JSON.stringify(captionTimes(marks, totalMs), null, 2) + "\n");
    if (!lengthOk(totalMs)) console.log(`The film is ${(totalMs / 1000).toFixed(1)} seconds, outside ${MIN_SECONDS} to ${MAX_SECONDS}.`);
    if (!ffmpegPresent() || frames.length === 0) {
      console.log("ffmpeg is not installed here, so only the step stills and captions.json were written (no mp4, webm or poster).");
      return;
    }
    const { sizes, chosen } = encode({ frames, tmp, lead: lead - firstAt, totalMs, out: args.out });
    const check = budgetCheck(sizes);
    for (const [name, bytes] of Object.entries(sizes)) console.log(`${name}: ${(bytes / 1024).toFixed(0)} KB`);
    console.log(`${check.ok ? "Within" : "OVER"} the ${(check.limit / 1024 / 1024).toFixed(0)} MB budget: ${(check.total / 1024).toFixed(0)} KB together (crf ${chosen.mp4Crf} and ${chosen.webmCrf}).`);
    if (!check.ok) process.exitCode = 1;
    rmSync(join(args.out, "initial.png"), { force: true });
  } finally {
    if (server) await server.close();
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
