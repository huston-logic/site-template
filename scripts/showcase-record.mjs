// `npm run showcase:record`: films the try-it editor on a built site (out/) twice, at 390 by 844 in a phone frame and at 1280 by 800 in a
// browser frame, and writes each film with a poster, a still per step and its captions (WebVTT and data) (docs/EDITING.md, "The showcase recorder"; design: build 9, S3).
// It uses @playwright/test's chromium (SHOWCASE_CHROME, default /usr/bin/google-chrome) and the system ffmpeg; nothing is installed.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { existsSync } from "node:fs";
import { isAbsolute, join, normalize, sep } from "node:path";
import { pathToFileURL } from "node:url";

export const SIZE = { width: 390, height: 844 };
export const COMPUTER_SIZE = { width: 1280, height: 800 };
export const MIN_SECONDS = 40;
// Grant: "longer is fine", so the ceiling is a warning only, set where a calm pace lands (about 65 seconds).
export const MAX_SECONDS = 75;
export const BUDGET_BYTES = 4 * 1024 * 1024;
export const OUT_DIR = "out-showcase";
export const MEDIUM_ASK = "Make the whole page friendlier";
export const EVENTS_ASK = "Make me an events page tied to my calendar";
export const NEW_HEADLINE = "Fresh bread, baked at dawn";

/** The pace: a hold with the outline on before every tap, a hold on every result, typing at about nine letters a second. */
export const HOLD_BEFORE_TAP_MS = 1500;
export const HOLD_AFTER_MS = 2000;
export const TYPE_DELAY_MS = 110;

/** The four chapters, in order. Each line is one caption: plain, present tense, one short sentence. */
export const CHAPTERS = [
  { title: "Change a headline by tapping", lines: ["Tap the headline.", "Pick Text.", "Type a new one.", "The page changes at once."] },
  { title: "Ask for something bigger", lines: ["Ask for something bigger.", "It says what it will do, and what it costs.", "Press Build.", "The whole page changes, and a note says what changed."] },
  { title: "Try a look and undo it", lines: ["Open Style.", "Try a look: the colors and fonts change together.", "Undo it, by its name."] },
  { title: "Ask for an events page", lines: ["Ask for an events page tied to a calendar.", "It says what it can build now, and what needs a setup.", "Press Build.", "A new page appears with sample events, and three choices."] },
];

/** Every caption, one per step; captions.vtt, captions.json and captions.txt are written from these. */
export const STEPS = CHAPTERS.flatMap((chapter) => chapter.lines);

/**
 * The two films. The frame is drawn by the recorder around the recording (a phone body, or a browser window), never by the
 * editor or the site: `at` is where the page sits inside the frame, `canvas` the size of the film.
 */
export const FILMS = {
  phone: { viewport: SIZE, touch: true, canvas: { width: 442, height: 896 }, at: { x: 26, y: 26 } },
  computer: { viewport: COMPUTER_SIZE, touch: false, canvas: { width: 1320, height: 884 }, at: { x: 20, y: 64 } },
};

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

/** A WebVTT time: hours:minutes:seconds.milliseconds. */
export function vttTime(seconds) {
  const ms = Math.round(Math.max(0, seconds) * 1000);
  const pad = (n, width = 2) => String(n).padStart(width, "0");
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}.${pad(ms % 1000, 3)}`;
}

/** captions.vtt: one cue per caption, timed to the film (a <track kind="captions"> reads it; so does the page's visible line). */
export function vttFromCaptions(captions) {
  const cues = captions.map((c) => `${c.step}\n${vttTime(c.start)} --> ${vttTime(c.end)}\n${c.text}\n`);
  return `WEBVTT\n\n${cues.join("\n")}`;
}

/** captions.txt: the text version for screen readers, one list per film. The lines are the same; the times are each film's own. */
export function captionsText(byFilm) {
  return Object.entries(byFilm)
    .map(([name, captions]) => `${name} film\n${captions.map((c) => `${c.step}. ${c.text}`).join("\n")}\n`)
    .join("\n");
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

/**
 * What the recorder adds to the page it films: a ring where the finger (or the click) lands, and an outline on the thing about to be
 * tapped. Both are drawn here, in the recording's own init script, as top-layer popovers that sit above the editor's sheet; the editor
 * and the site never contain them.
 */
const RECORDER_MARKS = `(() => {
  const live = new Set();
  const layer = (el) => {
    el.setAttribute("popover", "manual");
    document.documentElement.appendChild(el);
    try { el.showPopover(); } catch (e) {}
    live.add(el);
  };
  // The editor's sheet is a modal dialog in the top layer; keeping the marks showing last keeps them above it.
  setInterval(() => live.forEach((el) => { try { el.hidePopover(); el.showPopover(); } catch (e) {} }), 120);
  const base = "position:fixed;inset:auto;margin:0;padding:0;overflow:visible;pointer-events:none;background:transparent;box-sizing:border-box;";
  let outlined = null;
  window.__rec = {
    outline(target) {
      this.clear();
      const r = target.getBoundingClientRect();
      const el = document.createElement("div");
      el.style.cssText = base + "border:4px solid #ff4d2e;border-radius:10px;box-shadow:0 0 0 6px rgba(255,77,46,.28);left:" + (r.left - 6) + "px;top:" + (r.top - 6) + "px;width:" + (r.width + 12) + "px;height:" + (r.height + 12) + "px";
      layer(el);
      outlined = el;
    },
    clear() {
      if (outlined) { live.delete(outlined); outlined.remove(); outlined = null; }
    },
  };
  addEventListener("pointerdown", (e) => {
    const ring = document.createElement("div");
    ring.style.cssText = base + "width:64px;height:64px;border-radius:50%;border:5px solid #ff4d2e;background:rgba(255,77,46,.25);border-color:#ff4d2e;left:" + (e.clientX - 32) + "px;top:" + (e.clientY - 32) + "px";
    layer(ring);
    ring.animate([{ transform: "scale(.55)", opacity: 1 }, { transform: "scale(1.25)", opacity: 0.9, offset: 0.4 }, { transform: "scale(1.5)", opacity: 0 }], { duration: 800, fill: "forwards" });
    setTimeout(() => { live.delete(ring); ring.remove(); }, 850);
  }, true);
})();`;

const FRAME_HTML = {
  phone: ({ canvas, at, viewport }) => `<body style="margin:0;background:#eef0f3"><div style="position:absolute;left:0;top:0;width:${canvas.width}px;height:${canvas.height}px;box-sizing:border-box;background:#17181c;border-radius:58px"></div>
<div style="position:absolute;left:${(canvas.width - 70) / 2}px;top:9px;width:70px;height:7px;border-radius:4px;background:#34363d"></div>
<div style="position:absolute;left:${at.x}px;top:${at.y}px;width:${viewport.width}px;height:${viewport.height}px;background:#fff"></div></body>`,
  computer: ({ canvas, at, viewport }) => `<body style="margin:0;background:#e6e8ec;font:14px system-ui,sans-serif"><div style="position:absolute;left:${at.x}px;top:${at.y - 44}px;width:${viewport.width}px;height:${viewport.height + 44}px;background:#fff;border-radius:12px;box-shadow:0 8px 30px rgba(20,24,40,.25)"></div>
<div style="position:absolute;left:${at.x}px;top:${at.y - 44}px;width:${viewport.width}px;height:44px;background:#d9dce2;border-radius:12px 12px 0 0">
<span style="position:absolute;left:18px;top:15px;width:14px;height:14px;border-radius:50%;background:#ff5f57"></span><span style="position:absolute;left:42px;top:15px;width:14px;height:14px;border-radius:50%;background:#febc2e"></span><span style="position:absolute;left:66px;top:15px;width:14px;height:14px;border-radius:50%;background:#28c840"></span>
<span style="position:absolute;left:${(viewport.width - 460) / 2}px;top:8px;width:460px;height:28px;border-radius:14px;background:#f3f4f6;color:#555;line-height:28px;text-align:center">yoursite.example</span></div></body>`,
};

async function film({ name, spec, args, baseUrl, tmp, browser }) {
  const outDir = join(args.out, name);
  mkdirSync(outDir, { recursive: true });
  mkdirSync(join(tmp, name, "frames"), { recursive: true });
  const context = await browser.newContext({
    viewport: spec.viewport,
    deviceScaleFactor: 1,
    hasTouch: spec.touch,
    isMobile: spec.touch,
    reducedMotion: "no-preference",
  });
  try {
    const page = await context.newPage();
    await page.addInitScript(RECORDER_MARKS);
    // Frames come from Chrome's own screencast and go to the system ffmpeg: Playwright's recorder needs a browser download of its own.
    const frames = [];
    let firstAt = null;
    const cdp = await context.newCDPSession(page);
    cdp.on("Page.screencastFrame", (frame) => {
      const file = join(tmp, name, "frames", `f${String(frames.length).padStart(5, "0")}.jpg`);
      writeFileSync(file, Buffer.from(frame.data, "base64"));
      if (firstAt === null) firstAt = Date.now() - t0;
      frames.push({ file, t: frame.metadata.timestamp });
      cdp.send("Page.screencastFrameAck", { sessionId: frame.sessionId }).catch(() => {});
    });
    const t0 = Date.now();
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 85, maxWidth: spec.viewport.width, maxHeight: spec.viewport.height, everyNthFrame: 1 });
    const at = () => Date.now() - t0;
    const pause = (ms) => page.waitForTimeout(ms);
    const sheet = (title) => page.getByRole("dialog", title ? { name: title } : undefined);
    const bar = () => page.getByRole("region", { name: /^Edit mode/ });

    await page.goto(args.url ?? `${baseUrl}/?try-it`);
    await bar().getByText(/No (unpublished )?changes( yet)?/).waitFor({ timeout: 30_000 });
    const lead = Math.max(0, at() - 300);
    await page.screenshot({ path: join(outDir, "initial.png") });

    // Captions are marked as the story reaches them; a step's still is taken just before the next one starts.
    const marks = [];
    let line = 0;
    const cue = async () => {
      if (marks.length > 0) await page.screenshot({ path: join(outDir, `step-${marks.length}.png`) });
      if (line >= STEPS.length) throw new Error("The film has more steps than captions.");
      marks.push({ startMs: at() - lead });
      line += 1;
    };
    // The outline shows on the thing for 1.5 seconds, then the tap (a click on a computer) lands with its ring.
    const touch = async (target) => {
      await target.scrollIntoViewIfNeeded();
      await target.evaluate((el) => window.__rec.outline(el));
      await pause(HOLD_BEFORE_TAP_MS);
      await target.evaluate(() => window.__rec.clear());
      if (spec.touch) await target.tap();
      else await target.click();
    };
    const result = (ms = HOLD_AFTER_MS) => pause(ms);
    const headline = page.locator('[data-block="hero"] [data-hl-f="/title"]').first();
    const openHeadline = async () => {
      await page.evaluate(() => window.scrollTo(0, 0));
      await touch(headline);
    };
    const tile = (dialog, text) => dialog.getByRole("button", { name: text, exact: true });

    // Chapter 1: change the headline by tapping.
    await cue();
    await openHeadline();
    await result(700);
    await cue();
    await touch(tile(sheet(), /^(Text|Button)$/));
    await pause(500);
    const change = sheet().getByRole("button", { name: "Change the words", exact: true });
    if (await change.isVisible()) await touch(change);
    await cue();
    const box = page.locator("[contenteditable]").first();
    await box.waitFor();
    await pause(700);
    await page.keyboard.press("Control+A");
    await page.keyboard.type(NEW_HEADLINE, { delay: TYPE_DELAY_MS });
    await pause(500);
    await page.keyboard.press("Enter");
    await page.locator("dialog.sheet").waitFor({ state: "hidden" }).catch(() => {});
    await cue();
    await result(HOLD_AFTER_MS + 500);

    // A sample ask: the headline, Text, Rewrite it for me, then the sample (or, with --live, the typed ask).
    const ask = async (sample, typed) => {
      await cue();
      await openHeadline();
      await result(500);
      await touch(tile(sheet(), /^(Text|Button)$/));
      await touch(tile(sheet(), "Rewrite it for me"));
      await pause(600);
      if (args.live) {
        const field = sheet().getByRole("textbox");
        await field.click();
        await field.pressSequentially(typed, { delay: TYPE_DELAY_MS });
        await pause(600);
        await touch(tile(sheet(), "Send"));
      } else {
        await touch(sheet().getByRole("button", { name: new RegExp("^" + sample) }));
      }
      await cue();
      const build = page.getByRole("dialog").getByRole("button", { name: "Build", exact: true });
      await build.waitFor({ timeout: args.live ? 120_000 : 15_000 });
      await result(3500);
      await cue();
      await touch(build);
      await page.locator("dialog.sheet").waitFor({ state: "hidden", timeout: args.live ? 120_000 : 15_000 });
      await cue();
    };
    const note = page.getByRole("region", { name: "What changed" });
    const finishNote = async () => {
      await note.waitFor({ timeout: 4000 }).catch(() => {});
      await result(HOLD_AFTER_MS + 1000);
    };

    // Chapter 2: the medium sample ask.
    await ask(MEDIUM_ASK, MEDIUM_ASK);
    await finishNote();
    if (await note.isVisible()) await touch(note.getByRole("button", { name: "Done", exact: true }));

    // Chapter 3: a look, then Undo by its name.
    await cue();
    await openHeadline();
    await touch(tile(sheet(), "Style"));
    const looks = sheet("Style").getByRole("group", { name: "Looks" });
    await looks.waitFor();
    await pause(700);
    await cue();
    await touch(looks.getByRole("button", { name: /^Try the look / }).first());
    await pause(500);
    await page.keyboard.press("Escape");
    await result();
    await cue();
    await touch(bar().getByRole("button", { name: /^Undo/ }));
    await result(HOLD_AFTER_MS + 500);

    // Chapter 4: the events ask, to its three choices.
    await ask(EVENTS_ASK, EVENTS_ASK);
    await note.waitFor({ timeout: 6000 }).catch(() => {});
    await page.getByRole("heading", { name: "Open evening" }).first().scrollIntoViewIfNeeded().catch(() => {});
    await result(HOLD_AFTER_MS + 1500);
    if (await note.isVisible()) await note.scrollIntoViewIfNeeded().catch(() => {});
    await result(HOLD_AFTER_MS + 1000);

    if (line !== STEPS.length) throw new Error(`The film has ${line} steps but there are ${STEPS.length} captions.`);
    await page.screenshot({ path: join(outDir, `step-${marks.length}.png`) });
    const hold = holdFor(at() - lead);
    if (hold > 0) await pause(hold);
    const totalMs = at() - lead;
    await cdp.send("Page.stopScreencast");

    // The frame: a phone body or a browser window, drawn once in Chrome and laid under every frame of the film.
    const framePage = await browser.newPage({ viewport: spec.canvas });
    await framePage.setContent(FRAME_HTML[name]({ ...spec, canvas: spec.canvas }));
    await framePage.screenshot({ path: join(tmp, name, "frame.png") });
    await framePage.close();
    await context.close();
    return { marks, totalMs, lead, frames, firstAt: firstAt ?? 0 };
  } catch (error) {
    await context.close().catch(() => {});
    throw error;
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

/** Lays a picture of the page (a screenshot) into the frame; a still with its frame. */
function frameStill({ frame, spec, file }) {
  const tmpFile = `${file}.framed.png`;
  ffmpeg(["-i", frame, "-i", file, "-filter_complex", `[0:v][1:v]overlay=${spec.at.x}:${spec.at.y}`, "-frames:v", "1", tmpFile]);
  renameSync(tmpFile, file);
}

function encode({ name, spec, frames, tmp, lead, totalMs, out }) {
  const list = join(tmp, name, "frames.txt");
  const frame = join(tmp, name, "frame.png");
  writeFileSync(list, concatList(frames, (lead + totalMs) / 1000));
  const inputs = ["-f", "concat", "-safe", "0", "-i", list, "-loop", "1", "-i", frame];
  const seconds = String(totalMs / 1000);
  const place = (extra) => [
    "-filter_complex",
    `[0:v]fps=25,tpad=stop_mode=clone:stop_duration=30,scale=${spec.viewport.width}:${spec.viewport.height}[v];[1:v][v]overlay=${spec.at.x}:${spec.at.y}:shortest=1${extra}`,
  ];
  const cut = ["-ss", String(lead / 1000), "-t", seconds, "-an"];
  const poster = join(out, "poster.jpg");
  frameStill({ frame, spec, file: join(out, "initial.png") });
  ffmpeg(["-i", join(out, "initial.png"), "-q:v", "4", poster]);
  const sizes = {};
  let chosen = null;
  for (let i = 0; i < MP4_CRF.length; i += 1) {
    ffmpeg([...inputs, ...place(",format=yuv420p"), ...cut, "-c:v", "libx264", "-preset", "slower", "-crf", String(MP4_CRF[i]), "-pix_fmt", "yuv420p", "-profile:v", "main", "-movflags", "+faststart", join(out, "film.mp4")]);
    ffmpeg([...inputs, ...place(""), ...cut, "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", String(WEBM_CRF[i]), "-row-mt", "1", join(out, "film.webm")]);
    sizes.mp4 = statSync(join(out, "film.mp4")).size;
    sizes.webm = statSync(join(out, "film.webm")).size;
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
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch({ executablePath: process.env.SHOWCASE_CHROME || "/usr/bin/google-chrome" });
  try {
    const byFilm = {};
    for (const [name, spec] of Object.entries(FILMS)) {
      const out = join(args.out, name);
      const { marks, totalMs, lead, frames, firstAt } = await film({ name, spec, args, baseUrl, tmp, browser });
      const captions = captionTimes(marks, totalMs);
      byFilm[name] = captions;
      writeFileSync(join(out, "captions.json"), JSON.stringify(captions, null, 2) + "\n");
      writeFileSync(join(out, "captions.vtt"), vttFromCaptions(captions));
      console.log(`${name}: ${(totalMs / 1000).toFixed(1)} seconds, ${captions.length} captions.`);
      if (!lengthOk(totalMs)) console.log(`The ${name} film is outside ${MIN_SECONDS} to ${MAX_SECONDS} seconds.`);
      if (!ffmpegPresent() || frames.length === 0) {
        console.log(`ffmpeg is not installed here, so only the ${name} step stills and captions were written (no mp4, webm or poster).`);
        continue;
      }
      let sizes;
      try {
        ({ sizes } = encode({ name, spec, frames, tmp, lead: lead - firstAt, totalMs, out }));
      } catch (error) {
        console.log(`The ${name} film could not be encoded (${error instanceof Error ? error.message : String(error)}); the stills and captions are written.`);
        continue;
      }
      const check = budgetCheck(sizes);
      for (const [file, bytes] of Object.entries(sizes)) console.log(`  ${file}: ${(bytes / 1024).toFixed(0)} KB`);
      console.log(`  ${check.ok ? "Within" : "OVER"} the ${(check.limit / 1024 / 1024).toFixed(0)} MB budget: ${(check.total / 1024).toFixed(0)} KB together.`);
      if (!check.ok) process.exitCode = 1;
      for (let i = 1; i <= marks.length; i += 1) frameStill({ frame: join(tmp, name, "frame.png"), spec, file: join(out, `step-${i}.png`) });
      rmSync(join(out, "initial.png"), { force: true });
    }
    writeFileSync(join(args.out, "captions.txt"), captionsText(byFilm));
  } finally {
    await browser.close();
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
