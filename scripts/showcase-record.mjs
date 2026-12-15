// `npm run showcase:record`: makes two short VIDEOS of the try-it editor from a built site (out/): a vertical one (9:16, a phone) and a wide one
// (16:9, a computer). Each is cut like something edited, not like a screen recording: big words on solid cards, an arrow on the thing about to be
// tapped, a punch-in on the part that matters and a hard cut between moments (waiting and settling are cut out).
// The words and the order of the beats are in the script file (src/content/showcase-script.json); the actions are a fixed list the recorder
// implements (docs/EDITING.md, "The showcase recorder"). Everything drawn over the page (cards, arrows, rings) is drawn here, in the recording's
// own init script or composited by ffmpeg; the editor and the site contain none of it.
// It uses @playwright/test's chromium (SHOWCASE_CHROME, default /usr/bin/google-chrome) and the system ffmpeg; nothing is installed.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, normalize, sep } from "node:path";
import { pathToFileURL } from "node:url";

export const SCRIPT_FILE = "src/content/showcase-script.json";
export const OUT_DIR = "out-showcase";
/** Seconds per video: about this long is the aim; only a video past the ceiling is mentioned, nothing fails on length. */
export const TARGET_SECONDS = 30;
export const WARN_SECONDS = 40;
/** Each video file (the mp4 and the webm, each on its own) stays under this. */
export const BUDGET_BYTES = 5 * 1024 * 1024;
export const FPS = 25;

/**
 * The two videos. `out` is the size of the video; the page fills it with no frame around it. `scale` is how sharp the recording is taken
 * (device pixels per CSS pixel), so a punch-in is still crisp; `zoom` is how far the punch-in goes.
 */
export const VIDEOS = {
  phone: { viewport: { width: 360, height: 640 }, scale: 3, touch: true, out: { width: 720, height: 1280 }, zoom: 1.5 },
  computer: { viewport: { width: 1280, height: 720 }, scale: 1.5, touch: false, out: { width: 1280, height: 720 }, zoom: 1.4 },
};

/** The pace of what the page does while it is recorded. */
export const TYPE_DELAY_MS = 70;
export const POINT_MS = 800;
export const TAP_AFTER_MS = 350;

// ---------------------------------------------------------------------------------------------------------------------------------
// The script file
// ---------------------------------------------------------------------------------------------------------------------------------

/**
 * The fixed list of actions. `cards` is how many card texts the beat needs (in the order they appear); `full` marks a beat that is a full-screen
 * card; `typed` says what the page types in the beat (words an owner can change too).
 */
export const ACTIONS = {
  title: { cards: 1, full: true, typed: false },
  headline: { cards: 2, full: false, typed: true },
  look: { cards: 2, full: false, typed: false },
  ask: { cards: 2, full: false, typed: true },
  plan: { cards: 1, full: false, typed: false },
  undo: { cards: 2, full: false, typed: false },
  send: { cards: 1, full: false, typed: false },
  end: { cards: 1, full: true, typed: false },
};
export const CARD_MAX_CHARS = 48;
export const TYPED_MAX_CHARS = 48;
const VIDEO_NAMES = Object.keys(VIDEOS);

function checkWords(value, where, max) {
  if (typeof value !== "string") throw new Error(`${where} must be words in quotes.`);
  const text = value.trim();
  if (text === "") throw new Error(`${where} is empty: every card needs words.`);
  if (/[\p{Cc}\u2028\u2029]/u.test(text)) throw new Error(`${where} has a line break, a tab or another control character: a card is one line of words.`);
  if ([...text].length > max) throw new Error(`${where} is ${text.length} characters; a card holds at most ${max} so it can be read on a phone at arm's length.`);
  return text;
}

function checkKeys(object, allowed, where) {
  for (const key of Object.keys(object)) if (!allowed.includes(key)) throw new Error(`${where} has "${key}", which the recorder does not know. It knows ${allowed.join(", ")}.`);
}

function checkPart(part, action, where, { required }) {
  const rule = ACTIONS[action];
  const out = {};
  if (part.cards === undefined) {
    if (required) throw new Error(`${where} needs "cards": the words shown in this beat.`);
  } else {
    if (!Array.isArray(part.cards)) throw new Error(`${where}: "cards" must be a list of words in quotes.`);
    if (part.cards.length !== rule.cards) throw new Error(`${where}: the "${action}" beat shows ${rule.cards} card${rule.cards === 1 ? "" : "s"}, but "cards" has ${part.cards.length}.`);
    out.cards = part.cards.map((text, i) => checkWords(text, `${where}, card ${i + 1}`, CARD_MAX_CHARS));
  }
  if (part.typed === undefined) {
    if (required && rule.typed) throw new Error(`${where} needs "typed": the words the page types in the "${action}" beat.`);
  } else {
    if (!rule.typed) throw new Error(`${where} has "typed", but the "${action}" beat types nothing.`);
    out.typed = checkWords(part.typed, `${where}, "typed"`, TYPED_MAX_CHARS);
  }
  return out;
}

/** Judges the script file's data strictly and returns it cleaned. Throws a plain Error naming the beat and what is wrong. */
export function validateScript(data) {
  if (data === null || typeof data !== "object" || Array.isArray(data)) throw new Error("The showcase script must be an object with a list called \"beats\".");
  checkKeys(data, ["beats"], "The showcase script");
  if (!Array.isArray(data.beats) || data.beats.length === 0) throw new Error("The showcase script needs \"beats\": an ordered list of beats.");
  const seen = new Set();
  const beats = data.beats.map((raw, i) => {
    const where = `Beat ${i + 1}`;
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) throw new Error(`${where} must be an object.`);
    checkKeys(raw, ["action", "cards", "typed", ...VIDEO_NAMES], where);
    if (typeof raw.action !== "string" || !Object.hasOwn(ACTIONS, raw.action)) throw new Error(`${where} has the action ${JSON.stringify(raw.action)}, which the recorder does not know. It knows ${Object.keys(ACTIONS).join(", ")}.`);
    const action = raw.action;
    if (seen.has(action)) throw new Error(`${where}: the action "${action}" is used twice; each action can be in the script once.`);
    seen.add(action);
    const beat = { action, ...checkPart(raw, action, where, { required: true }) };
    for (const name of VIDEO_NAMES) {
      if (raw[name] === undefined) continue;
      const over = raw[name];
      if (over === null || typeof over !== "object" || Array.isArray(over)) throw new Error(`${where}, "${name}" must be an object with "cards" or "typed".`);
      checkKeys(over, ["cards", "typed"], `${where}, "${name}"`);
      beat[name] = checkPart(over, action, `${where}, "${name}"`, { required: false });
    }
    return beat;
  });
  const at = (action) => beats.findIndex((b) => b.action === action);
  // A beat that acts on what an earlier beat made needs that beat first.
  if (at("plan") >= 0 && !(at("ask") >= 0 && at("ask") < at("plan"))) throw new Error("The \"plan\" beat needs the \"ask\" beat before it: it builds what the ask asked for.");
  if (at("undo") >= 0 && !((at("headline") >= 0 && at("headline") < at("undo")) || (at("plan") >= 0 && at("plan") < at("undo")))) throw new Error("The \"undo\" beat needs a \"headline\" or \"plan\" beat before it: there is nothing to undo yet.");
  if (beats[0].action !== "title") throw new Error("The first beat must be the \"title\" beat: it makes the poster.");
  if (beats[beats.length - 1].action !== "end") throw new Error("The last beat must be the \"end\" beat.");
  return { beats };
}

/** Reads and judges a script file. */
export function readScript(path = SCRIPT_FILE) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new Error(`The showcase script ${path} could not be read.`);
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new Error(`The showcase script ${path} is not valid JSON (${error instanceof Error ? error.message : String(error)}).`);
  }
  return validateScript(data);
}

/** The beats of one video: the shared words, with that video's own words laid over them. */
export function beatsFor(script, video) {
  return script.beats.map((beat) => {
    const over = beat[video] ?? {};
    return { action: beat.action, cards: over.cards ?? beat.cards, ...(over.typed ?? beat.typed ? { typed: over.typed ?? beat.typed } : {}) };
  });
}

/** The script as plain text for screen readers: one numbered line per beat, the words in order; a beat that differs per video says so. */
export function scriptText(script) {
  const names = VIDEO_NAMES;
  const lines = [];
  const per = names.map((name) => beatsFor(script, name));
  script.beats.forEach((beat, i) => {
    const words = per.map((beats) => {
      const b = beats[i];
      return b.cards.join(" ") + (b.typed ? ` (types: ${b.typed})` : "");
    });
    lines.push(words.every((w) => w === words[0]) ? `${i + 1}. ${words[0]}` : `${i + 1}. ${names.map((name, k) => `${name[0].toUpperCase()}${name.slice(1)} video: ${words[k]}`).join(" ")}`);
  });
  return lines.join("\n") + "\n";
}

/** script.json: the same words as data, per video. */
export function scriptData(script) {
  return Object.fromEntries(VIDEO_NAMES.map((name) => [name, beatsFor(script, name).map((b, i) => ({ beat: i + 1, action: b.action, words: b.cards, ...(b.typed ? { typed: b.typed } : {}) }))]));
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The look of the cards
// ---------------------------------------------------------------------------------------------------------------------------------

/** Card text is at least this fraction of the video's short side in height (a banner), or more (a full card). */
export const BANNER_TEXT_FRACTION = 0.075;
export const FULL_TEXT_FRACTION = 0.1;
export const MIN_TEXT_FRACTION = 0.07;
export const MIN_CONTRAST = 7;

/** Solid, loud colors; each text and background pair is at least 7:1. */
export const CARD_STYLES = {
  title: { bg: "#0b3d2e", text: "#ffffff", accent: "#ffd60a" },
  banner: { bg: "#ffd60a", text: "#111111", accent: "#111111", edge: "#111111" },
  end: { bg: "#ffd60a", text: "#111111", accent: "#111111" },
};

function luminance(hex) {
  const channel = (i) => {
    const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

/** WCAG contrast ratio of two #rrggbb colors. */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The text size in pixels on a video: a fraction of its short side. */
export function textPx(out, full) {
  return Math.round(Math.min(out.width, out.height) * (full ? FULL_TEXT_FRACTION : BANNER_TEXT_FRACTION));
}

/** How long a card is held: about a third of a second a word plus a second, at least 1.6 seconds, so it can be read twice. */
export function holdMs(text) {
  const words = String(text).trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1600, Math.round((0.35 * words + 1) * 1000));
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Arguments
// ---------------------------------------------------------------------------------------------------------------------------------

/** The output folder must be a plain relative path that stays inside the project and never touches the built site (out/). */
export function checkOut(value) {
  if (isAbsolute(value) || /^[A-Za-z]:/.test(value)) throw new Error("--out must be a relative folder name, not an absolute path.");
  const parts = value.split(/[\\/]+/);
  if (parts.includes("..")) throw new Error("--out must stay inside the project: no \"..\" in it.");
  const clean = normalize(value).split(sep).filter((part) => part !== "." && part !== "");
  if (clean.length === 0) throw new Error("--out needs a folder name, not the project folder itself.");
  const top = clean[0].toLowerCase();
  if (["public", "src", "worker", "scripts", "tests", "docs", ".git", "node_modules"].includes(top)) throw new Error(`--out cannot be inside ${clean[0]}/: the videos would land in the site's own files. Use a folder like out-showcase.`);
  if (top === "out") throw new Error("--out cannot be out or inside out/: that is the built site, and it would be overwritten.");
  return value;
}

/** Parses argv (after the node and script names). Throws a plain Error for anything it does not know. */
export function parseArgs(argv) {
  const args = { live: false, url: null, out: OUT_DIR, script: SCRIPT_FILE, only: null };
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
    } else if (arg === "--script") {
      const value = argv[(i += 1)];
      if (!value || value.startsWith("--")) throw new Error("--script needs the path of a script file");
      args.script = value;
    } else if (arg === "--only") {
      const value = argv[(i += 1)];
      if (!VIDEO_NAMES.includes(value)) throw new Error(`--only needs one of ${VIDEO_NAMES.join(" or ")}`);
      args.only = value;
    } else throw new Error(`Unknown option ${arg}. The options are --live --url <address>, --out <folder>, --script <file> and --only <${VIDEO_NAMES.join("|")}>.`);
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

// ---------------------------------------------------------------------------------------------------------------------------------
// The edit: shots, their schedule, their cuts
// ---------------------------------------------------------------------------------------------------------------------------------

/** A duration rounded up to a whole number of frames, in seconds. */
export function frameAlign(seconds) {
  return Math.ceil(seconds * FPS - 1e-6) / FPS;
}

/**
 * What a shot lasts: the footage kept (the cut), or the banner's reading time if that is longer (the last frame is held). A full card lasts its hold.
 * `shot.rawMs` is the footage length, `shot.holdMs` the longest card shown over it.
 */
export function shotSeconds(shot) {
  return frameAlign(Math.max(shot.rawMs ?? 0, shot.holdMs ?? 0) / 1000);
}

/** Lays shots end to end: each gets its start and end second; `total` is the video's length. The beats get their first shot's start. */
export function schedule(shots) {
  let at = 0;
  const placed = shots.map((shot) => {
    const seconds = shotSeconds(shot);
    const out = { ...shot, start: at, seconds, end: at + seconds };
    at += seconds;
    return out;
  });
  const beatStarts = {};
  placed.forEach((shot) => {
    if (!(shot.beat in beatStarts)) beatStarts[shot.beat] = shot.start;
  });
  return { shots: placed, total: at, beatStarts };
}

/** The second at which a beat's still is taken: where the recorder marked it (the arrow is on), else just before the end of the shot (the card is fully up). */
export function stillSecond(shot) {
  if (typeof shot.markAt === "number") return Math.min(shot.end - 0.04, shot.start + Math.max(shot.markAt, 0.3));
  return Math.max(shot.start, shot.end - Math.min(0.2, shot.seconds / 2));
}

/**
 * The cut list: the footage to keep, given the moments the recorder marked. Ranges that overlap or touch are joined and a range under
 * `minMs` is dropped, so nothing flashes by; everything else (waiting for a load, a sheet settling) is cut out.
 */
export function cutList(ranges, minMs = 120) {
  const sorted = ranges.filter((r) => r.to - r.from > 0).map((r) => ({ ...r })).sort((a, b) => a.from - b.from);
  const joined = [];
  for (const range of sorted) {
    const last = joined[joined.length - 1];
    if (last && range.from <= last.to) last.to = Math.max(last.to, range.to);
    else joined.push(range);
  }
  return joined.filter((r) => r.to - r.from >= minMs);
}

/** The frames of the recording that fall in [from, to] seconds (the one in effect at `from` first, cut to start there), as the concat list wants. */
export function sliceFrames(frames, from, to) {
  if (frames.length === 0 || to <= from) return [];
  let startIndex = 0;
  for (let i = 0; i < frames.length; i += 1) if (frames[i].t <= from) startIndex = i;
  const kept = [];
  for (let i = startIndex; i < frames.length; i += 1) {
    if (frames[i].t >= to) break;
    kept.push({ ...frames[i], t: Math.max(frames[i].t, from) });
  }
  return kept;
}

/** A path inside single quotes in an ffmpeg concat list: a quote becomes '\\'' . */
export function quote(path) {
  return path.replace(/'/g, "'\\''");
}

/** The ffmpeg concat list: each frame is shown until the next one arrives; the last one until `endSeconds` after the first. */
export function concatList(frames, endSeconds) {
  if (frames.length === 0) return "";
  const first = frames[0].t;
  const lines = frames.map((frame, i) => {
    const next = i + 1 < frames.length ? frames[i + 1].t - first : Math.max(endSeconds, frame.t - first + 0.04);
    return `file '${quote(frame.file)}'\nduration ${Math.max(0.01, next - (frame.t - first)).toFixed(3)}`;
  });
  return lines.join("\n") + `\nfile '${quote(frames[frames.length - 1].file)}'\n`;
}

/** The size check: the mp4 and the webm must each be under the limit. */
export function budgetCheck(sizes, limit = BUDGET_BYTES) {
  const over = ["mp4", "webm"].filter((name) => (sizes[name] ?? 0) >= limit);
  return { ok: over.length === 0, over, limit };
}

/** Whether a video is longer than the length that is worth a note. */
export function lengthWarning(seconds) {
  return seconds > WARN_SECONDS;
}

/**
 * The ffmpeg picture filter for one shot of footage: the recording scaled to the video, with a punch-in on a point (given as fractions of the
 * page, 0 to 1) that eases in over a quarter of a second, then the card laid over it, sliding in. Returned as one string; pure, so it is tested.
 */
export function shotFilter({ out, zoom, banner, padSeconds }) {
  const W = out.width;
  const H = out.height;
  const pad = `tpad=stop_mode=clone:stop_duration=${Math.max(0, padSeconds).toFixed(3)}`;
  let picture;
  if (zoom) {
    const z = `(1+${(zoom.scale - 1).toFixed(3)}*(1-pow(1-min(t/0.25,1),2)))`;
    picture = `fps=${FPS},${pad},scale=w='${W}*${z}':h='${H}*${z}':eval=frame:flags=bicubic,crop=w=${W}:h=${H}:x='min(max(${zoom.x.toFixed(4)}*${W}*${z}-${W / 2},0),${W}*${z}-${W})':y='min(max(${zoom.y.toFixed(4)}*${H}*${z}-${H / 2},0),${H}*${z}-${H})'`;
  } else picture = `fps=${FPS},${pad},scale=${W}:${H}:flags=bicubic`;
  let graph = `[0:v]${picture},format=yuv420p[v]`;
  if (banner) graph += `;[v][1:v]${cardOverlay(banner, out)}[o]`;
  return { graph, last: banner ? "[o]" : "[v]" };
}

/** The overlay that lays a card PNG on the picture: at the top or bottom edge, sliding in over a fifth of a second. */
export function cardOverlay(banner, out) {
  const margin = Math.round(out.height * 0.035);
  const base = banner.pos === "top" ? margin : out.height - banner.height - margin;
  const dir = banner.pos === "top" ? -1 : 1;
  const x = Math.round((out.width * (banner.area ?? 1) - banner.width) / 2);
  return `overlay=x=${x}:y='${base}+${dir}*pow(1-min(t/0.2,1),2)*${banner.height + margin}':shortest=1:format=auto`;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// ffmpeg
// ---------------------------------------------------------------------------------------------------------------------------------

function ffmpegPresent() {
  return spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;
}

function ffmpeg(args) {
  const run = spawnSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...args], { encoding: "utf8" });
  if (run.status !== 0) throw new Error(`ffmpeg failed: ${(run.stderr || "").trim().split("\n").slice(-2).join(" ")}`);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// What the recorder adds to the page it records
// ---------------------------------------------------------------------------------------------------------------------------------

/**
 * An arrow and an outline on the thing about to be tapped, and a ring where the finger (or the click) lands. They are drawn here, in the
 * recording's own init script, as top-layer popovers that sit above the editor's sheet (a modal dialog in the top layer); the editor and the site
 * never contain them.
 */
const RECORDER_MARKS = `(() => {
  const live = new Set();
  const layer = (el) => {
    el.setAttribute("popover", "manual");
    document.documentElement.appendChild(el);
    try { el.showPopover(); } catch (e) {}
    live.add(el);
  };
  setInterval(() => live.forEach((el) => { try { el.hidePopover(); el.showPopover(); } catch (e) {} }), 120);
  const base = "position:fixed;inset:auto;margin:0;padding:0;overflow:visible;pointer-events:none;background:transparent;box-sizing:border-box;border:0;";
  const ORANGE = "#ff4d2e";
  // Text on the top-most layer (an open sheet, else the page and the editor's own roots), outside the target: where an arrow would cover words.
  const textRects = (target) => {
    const out = [];
    const walk = (root) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.nodeValue.trim() || (n.parentElement && n.parentElement.closest("[popover]"))) continue;
        if (target.contains(n)) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const q of range.getClientRects()) if (q.width > 1 && q.height > 1) out.push(q);
      }
      root.querySelectorAll("*").forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); });
    };
    const find = (root) => {
      const d = root.querySelector && root.querySelector("dialog[open]");
      if (d) return d;
      for (const e of root.querySelectorAll ? root.querySelectorAll("*") : []) if (e.shadowRoot) { const f = find(e.shadowRoot); if (f) return f; }
      return null;
    };
    const dialog = find(document);
    if (dialog) { const walker0 = [dialog]; walker0.forEach((root) => { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { if (!n.nodeValue.trim() || target.contains(n)) continue; const range = document.createRange(); range.selectNodeContents(n); for (const q of range.getClientRects()) if (q.width > 1 && q.height > 1) out.push(q); } }); }
    else walk(document.body);
    return out;
  };
  let shown = [];
  window.__rec = {
    // The arrow goes on the side of the target that covers the fewest words (below, above, to the right, to the left) and bobs toward it.
    log: [],
    point(target, opts) {
      this.clear();
      const o = opts || {};
      const r = target.getBoundingClientRect();
      const vw = innerWidth, vh = innerHeight;
      const ring = document.createElement("div");
      ring.style.cssText = base + "border:5px solid " + ORANGE + ";border-radius:14px;box-shadow:0 0 0 4px #fff;left:" + (r.left - 7) + "px;top:" + (r.top - 7) + "px;width:" + (r.width + 14) + "px;height:" + (r.height + 14) + "px";
      layer(ring);
      shown.push(ring);
      this.log.push({ x: r.left, y: r.top, w: r.width, h: r.height });
      if (o.arrow === false) return;
      const size = Math.round(Math.min(vw, vh) * (vw > vh ? 0.14 : 0.24));
      const words = textRects(target);
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const all = [
        { side: "below", rot: 0, x: cx - size / 2, y: r.bottom - 5 },
        { side: "above", rot: 180, x: cx - size / 2, y: r.top - size + 5 },
        { side: "right", rot: 270, x: r.right - 5, y: cy - size / 2 },
        { side: "left", rot: 90, x: r.left - size + 5, y: cy - size / 2 },
      ];
      const cands = o.from ? all.filter((c) => c.side === o.from) : all;
      const score = (c) => {
        const x = Math.min(Math.max(c.x, 4), vw - size - 4), y = c.y;
        let outside = Math.max(0, -y) + Math.max(0, y + size - vh);
        let hit = 0;
        words.forEach((t) => {
          const w = Math.min(x + size, t.right) - Math.max(x, t.left), h = Math.min(y + size, t.bottom) - Math.max(y, t.top);
          if (w > 0 && h > 0) hit += w * h;
        });
        return outside * 100000 + hit;
      };
      let best = cands[0], bestScore = Infinity;
      cands.forEach((c) => { const sc = score(c); if (sc < bestScore) { best = c; bestScore = sc; } });
      const x = Math.min(Math.max(best.x, 4), vw - size - 4);
      const arrow = document.createElement("div");
      arrow.style.cssText = base + "width:" + size + "px;height:" + size + "px;left:" + x + "px;top:" + best.y + "px;rotate:" + best.rot + "deg;";
      arrow.innerHTML = '<svg viewBox="0 0 100 100" width="' + size + '" height="' + size + '" style="display:block;overflow:visible"><path d="M50 4 L94 54 H67 V96 H33 V54 H6 Z" fill="' + ORANGE + '" stroke="#fff" stroke-width="7" stroke-linejoin="round" paint-order="stroke"/></svg>';
      layer(arrow);
      shown.push(arrow);
      this.log.push({ x, y: best.y, w: size, h: size });
      arrow.animate([{ transform: "translateY(0)" }, { transform: "translateY(14px)" }], { duration: 420, direction: "alternate", iterations: Infinity, easing: "ease-in-out" });
    },
    clear() {
      shown.forEach((el) => { live.delete(el); el.remove(); });
      shown = [];
    },
  };
  addEventListener("pointerdown", (e) => {
    const ring = document.createElement("div");
    ring.style.cssText = base + "width:72px;height:72px;border-radius:50%;border:6px solid " + ORANGE + ";background:rgba(255,77,46,.3);left:" + (e.clientX - 36) + "px;top:" + (e.clientY - 36) + "px";
    layer(ring);
    ring.animate([{ transform: "scale(.5)", opacity: 1 }, { transform: "scale(1.2)", opacity: 0.9, offset: 0.4 }, { transform: "scale(1.5)", opacity: 0 }], { duration: 650, fill: "forwards" });
    setTimeout(() => { live.delete(ring); ring.remove(); }, 700);
  }, true);
})();`;

const FONT = `'Outfit','Inter','Helvetica Neue',Arial,sans-serif`;

function escapeHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** A card's text in sentences, one to a line; the last one takes the accent color on a full card. */
export function sentences(text) {
  const parts = text.match(/[^.!?]+[.!?]*(?:\s|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
  return parts.length > 0 ? parts : [text];
}

function fullCardHtml({ text, out, style }) {
  const px = textPx(out, true);
  const lines = sentences(text);
  const rows = lines.map((line, i) => `<div style="color:${i === lines.length - 1 && lines.length > 1 ? style.accent : style.text}">${escapeHtml(line)}</div>`).join("");
  return `<body style="margin:0;width:${out.width}px;height:${out.height}px;background:transparent;display:flex;align-items:center;justify-content:center;text-align:center;font:800 ${px}px/1.12 ${FONT};letter-spacing:-0.02em"><div style="padding:0 7%;text-wrap:balance">${rows}</div></body>`;
}

function bannerHtml({ text, out, area = 1 }) {
  const px = textPx(out, false);
  const s = CARD_STYLES.banner;
  const width = Math.round(out.width * area - out.width * 0.08 * (area < 1 ? 0.5 : 1) - (area < 1 ? 0 : 0));
  return `<body style="margin:0;background:transparent"><div id="bar" style="width:${width}px;box-sizing:border-box;padding:${Math.round(px * 0.5)}px ${Math.round(px * 0.6)}px;background:${s.bg};color:${s.text};border:${Math.max(4, Math.round(px * 0.12))}px solid ${s.edge};border-radius:${Math.round(px * 0.6)}px;font:800 ${px}px/1.12 ${FONT};letter-spacing:-0.01em;text-align:center;text-wrap:balance;box-shadow:${Math.round(px * 0.18)}px ${Math.round(px * 0.18)}px 0 ${s.edge}">${escapeHtml(text)}</div></body>`;
}

/** Draws every card the video needs, once, as a transparent PNG in Chrome; the picture's text is never in the page that is recorded. */
async function renderCards({ browser, cards, out, dir }) {
  const page = await browser.newPage({ viewport: { width: out.width, height: out.height } });
  const made = new Map();
  try {
    let n = 0;
    for (const card of cards) {
      const key = `${card.kind}:${card.text}:${card.area ?? 1}`;
      if (made.has(key)) continue;
      const file = join(dir, `card-${n++}.png`);
      if (card.kind === "banner") {
        await page.setContent(bannerHtml({ text: card.text, out, area: card.area ?? 1 }));
        const bar = page.locator("#bar");
        const box = await bar.boundingBox();
        await bar.screenshot({ path: file, omitBackground: true });
        made.set(key, { file, width: Math.round(box.width), height: Math.round(box.height) });
      } else {
        await page.setContent(fullCardHtml({ text: card.text, out, style: CARD_STYLES[card.kind] }));
        await page.screenshot({ path: file, omitBackground: true });
        made.set(key, { file, width: out.width, height: out.height });
      }
    }
  } finally {
    await page.close();
  }
  return made;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Recording
// ---------------------------------------------------------------------------------------------------------------------------------

/** Writes `text` into a box (also a disabled one) one letter at a time, as the page's own input events would see typing. */
async function typeInto(locator, text, delay, onHalf) {
  // In the recorder's own page only: a real site's line is enabled, so the demo's greyed box is switched on here to read like typing.
  await locator.evaluate((el) => { el.removeAttribute("disabled"); el.disabled = false; el.value = ""; });
  for (let i = 1; i <= text.length; i += 1) {
    await locator.evaluate((el, value) => { el.value = value; el.dispatchEvent(new Event("input", { bubbles: true })); const d = el.closest("dialog"); if (d) [d, ...d.querySelectorAll("*")].forEach((e) => { if (e.scrollTop > 0) e.scrollTop = 0; }); }, text.slice(0, i));
    if (onHalf && i === Math.ceil(text.length * 0.6)) onHalf();
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

async function record({ name, spec, beats, args, baseUrl, tmp, browser }) {
  const context = await browser.newContext({
    viewport: spec.viewport,
    deviceScaleFactor: spec.scale,
    hasTouch: spec.touch,
    isMobile: spec.touch,
    reducedMotion: "no-preference",
  });
  try {
    const page = await context.newPage();
    await page.addInitScript(RECORDER_MARKS);
    // Frames come from Chrome's own screencast and go to the system ffmpeg: Playwright's recorder needs a browser download of its own.
    // A frame's timestamp is the clock's own, so the cut list is written in the same clock (Date.now()).
    const frames = [];
    const cdp = await context.newCDPSession(page);
    const dir = join(tmp, name, "frames");
    mkdirSync(dir, { recursive: true });
    cdp.on("Page.screencastFrame", (frame) => {
      const file = join(dir, `f${String(frames.length).padStart(6, "0")}.jpg`);
      writeFileSync(file, Buffer.from(frame.data, "base64"));
      frames.push({ file, t: frame.metadata.timestamp });
      cdp.send("Page.screencastFrameAck", { sessionId: frame.sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: Math.round(spec.viewport.width * spec.scale), maxHeight: Math.round(spec.viewport.height * spec.scale), everyNthFrame: 1 });

    const now = () => Date.now() / 1000;
    const pause = (ms) => page.waitForTimeout(ms);
    const sheet = (title) => page.getByRole("dialog", title ? { name: title } : undefined);
    const bar = () => page.getByRole("region", { name: /^Edit mode/ });
    const note = page.getByRole("region", { name: "What changed" });
    const tile = (dialog, text) => dialog.getByRole("button", { name: text, exact: true });
    const headline = page.locator('[data-block="hero"] [data-hl-f="/title"]').first();

    await page.goto(args.url ?? `${baseUrl}/?try-it`);
    await bar().getByText(/No (unpublished )?changes( yet)?/).waitFor({ timeout: 30_000 });

    // ---- the cut: a shot is footage from a start to an end, with an optional punch-in and card over it ----
    const shots = [];
    let beatIndex = 0;
    const view = spec.viewport;
    const center = async (locator) => {
      const box = await locator.boundingBox();
      if (!box) return null;
      return { x: (box.x + box.width / 2) / view.width, y: (box.y + box.height / 2) / view.height };
    };
    /** The band (top or bottom) with the least on it: the arrow and what it points at, the sheet's header, the demo bar. */
    const chooseBand = async (avoid) => {
      const rects = await page.evaluate(() => window.__rec.log.map((r) => ({ ...r, weight: 3 })));
      const add = async (locator, weight, only) => {
        const box = await locator.boundingBox().catch(() => null);
        if (box) rects.push({ x: box.x, y: box.y, w: box.width, h: only ? Math.min(box.height, only) : box.height, weight });
      };
      if (avoid) await add(avoid, 3);
      if (await page.locator("dialog.sheet[open]").count()) await add(sheet(), 3, 80);
      await add(bar(), 1);
      const band = 0.21 * view.height;
      const bands = { top: [0, band], bottom: [view.height - band, view.height] };
      const cost = (name) => rects.reduce((sum, r) => sum + r.weight * Math.max(0, Math.min(bands[name][1], r.y + r.h) - Math.max(bands[name][0], r.y)) * Math.max(0, Math.min(r.w, view.width)), 0);
      return cost("top") <= cost("bottom") ? "top" : "bottom";
    };
    /** Records `fn`; `zoomOn` is a locator to punch in on (never on a sheet, a wide thing or so far that the target is cut at the sides); `card` is the words over it. `fn` gets a `mark()` that says where the beat's still is taken. */
    const shoot = async ({ zoomOn, card, still = false, bannerAt, avoid, scale = spec.zoom }, fn) => {
      let point = null;
      let wide = false;
      if (zoomOn) {
        await zoomOn.evaluate((el) => (el.closest("dialog") && (el.getBoundingClientRect().height > 150 || el.getBoundingClientRect().bottom > innerHeight - 70) ? el.scrollIntoView({ block: "center", inline: "nearest" }) : el.scrollIntoView({ block: "nearest", inline: "nearest" }))).catch(() => {});
        await pause(250);
        const box = await zoomOn.boundingBox();
        if (box) {
          wide = box.width > 0.55 * view.width || (await zoomOn.evaluate((el) => !!el.closest("dialog")));
          point = { x: (box.x + box.width / 2) / view.width, y: (box.y + box.height / 2) / view.height };
          scale = Math.max(1, Math.min(scale, (0.94 * view.width) / box.width, (0.8 * view.height) / box.height));
        }
      }
      await page.evaluate(() => { window.__rec.log = []; });
      const panel = async () => {
        if (!(await page.locator("dialog.sheet[open]").count())) return 1;
        const box = await sheet().boundingBox().catch(() => null);
        return box && box.x > 0.4 * view.width ? box.x / view.width : 1;
      };
      const areaAtStart = card ? await panel() : 1;
      const from = now();
      let markAt = null;
      await fn(() => { markAt = now() - from; });
      const to = now();
      const pos = bannerAt ?? (card ? await chooseBand(avoid ?? zoomOn) : "top");
      // A sheet that is a side panel (a computer) is never covered: the card takes the page's side of the picture.
      const area = card ? Math.min(areaAtStart, await panel()) : 1;
      shots.push({ beat: beatIndex, kind: "footage", from, to, rawMs: (to - from) * 1000, zoom: point && scale > 1.02 && !wide ? { ...point, scale } : null, card: card ?? null, area, pos, holdMs: card ? holdMs(card) : 0, still, markAt });
    };
    /** A result: the page as it is, held for the card's reading time in real time, the still taken once the card is up. */
    const showResult = (opts) => shoot({ ...opts, still: true }, async (mark) => {
      await pause(700);
      mark();
      await pause(Math.max(300, holdMs(opts.card) - 700));
    });
    const fullShot = (kind, text) => {
      shots.push({ beat: beatIndex, kind, text, rawMs: 0, holdMs: holdMs(text), still: true });
    };
    /** The arrow and outline on `target`, held `ms`, then the tap (a click on a computer) with its ring. */
    const tapOn = async (target, { ms = POINT_MS, arrow = true } = {}) => {
      await target.scrollIntoViewIfNeeded();
      await target.evaluate((el, opts) => window.__rec.point(el, opts), { arrow });
      await pause(ms);
      await target.evaluate(() => window.__rec.clear());
      if (spec.touch) await target.tap();
      else await target.click();
      await pause(TAP_AFTER_MS);
    };
    /** The same tap, off camera: the page moves on and the cut hides it. */
    const tapQuiet = async (target) => {
      await target.scrollIntoViewIfNeeded();
      if (spec.touch) await target.tap();
      else await target.click();
    };
    /** The arrow and outline held for `ms` (the beat's still is marked part way in), then cleared. */
    const holdPoint = async (target, ms, mark, from) => {
      await target.evaluate((el, opts) => window.__rec.point(el, opts), { from });
      await pause(Math.min(600, ms));
      mark();
      await pause(Math.max(0, ms - 600));
      await target.evaluate(() => window.__rec.clear());
    };
    const tapNow = async (target) => {
      if (spec.touch) await target.tap();
      else await target.click();
      await pause(TAP_AFTER_MS);
    };
    const settle = (ms = 700) => pause(ms);
    const sheetToTop = () => sheet().evaluate((d) => [d, ...d.querySelectorAll("*")].forEach((e) => { if (e.scrollTop > 0) e.scrollTop = 0; })).catch(() => {});
    const toTop = async () => {
      await page.evaluate(() => window.scrollTo(0, 0));
      await pause(250);
    };
    const closeSheet = async () => {
      if (await page.locator("dialog.sheet[open]").count()) await page.keyboard.press("Escape");
      await page.locator("dialog.sheet").waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});
      await pause(300);
    };
    const openSheet = async () => {
      await toTop();
      await tapQuiet(headline);
      await sheet().waitFor({ timeout: 8000 });
      await settle(800);
    };
    const askLine = page.getByLabel("Ask for a change", { exact: false });
    const hasAskLine = async () => (await askLine.count()) > 0;

    for (let i = 0; i < beats.length; i += 1) {
      beatIndex = i;
      const beat = beats[i];
      const [first, second] = beat.cards;
      if (beat.action === "title") fullShot("title", first);
      else if (beat.action === "end") fullShot("end", first);
      else if (beat.action === "headline") {
        await toTop();
        await shoot({ zoomOn: headline, card: first }, async (mark) => {
          await holdPoint(headline, Math.max(holdMs(first) - 450 - TAP_AFTER_MS, POINT_MS), mark);
          await tapNow(headline);
        });
        await sheet().waitFor({ timeout: 8000 });
        await settle(800);
        const text = tile(sheet(), /^(Text|Button)$/);
        await shoot({ zoomOn: text }, () => tapOn(text, { ms: 600, arrow: false }));
        await settle(800);
        const change = sheet().getByRole("button", { name: "Change the words", exact: true });
        if (await change.isVisible()) await shoot({ zoomOn: change }, () => tapOn(change, { ms: 600, arrow: false }));
        const box = page.locator("[contenteditable]").first();
        await box.waitFor();
        await settle(700);
        await shoot({ zoomOn: box }, async () => {
          await page.keyboard.press("Control+A");
          await page.keyboard.type(beat.typed, { delay: TYPE_DELAY_MS });
          await pause(700);
        });
        await page.keyboard.press("Enter");
        await page.locator("dialog.sheet").waitFor({ state: "hidden" }).catch(() => {});
        await settle(900);
        await toTop();
        await showResult({ avoid: headline, card: second });
      } else if (beat.action === "look") {
        await openSheet();
        await tapQuiet(tile(sheet(), "Style"));
        const looks = sheet("Style").getByRole("group", { name: "Looks" });
        await looks.waitFor();
        await settle(900);
        const tries = looks.getByRole("button", { name: /^Try the look / });
        const look = tries.nth(Math.min(2, (await tries.count()) - 1));
        await shoot({ zoomOn: look, card: first }, async (mark) => {
          await holdPoint(look, Math.max(holdMs(first) - 450 - TAP_AFTER_MS, POINT_MS), mark);
          await tapNow(look);
        });
        await settle(500);
        await closeSheet();
        await toTop();
        await settle(500);
        await showResult({ avoid: headline, card: second });
      } else if (beat.action === "ask") {
        await closeSheet();
        await openSheet();
        if (args.live) {
          const line = askLine.first();
          await shoot({ zoomOn: line, card: first }, async () => {
            await line.evaluate((el) => window.__rec.point(el));
            await pause(POINT_MS);
            await line.evaluate(() => window.__rec.clear());
            await line.click();
            await line.pressSequentially(beat.typed, { delay: TYPE_DELAY_MS });
            await pause(300);
          });
        } else if (await hasAskLine()) {
          const line = askLine.first();
          await shoot({ zoomOn: line, card: first, still: true }, async (mark) => {
            await holdPoint(line, POINT_MS, () => {});
            await typeInto(line, beat.typed, TYPE_DELAY_MS, mark);
            await sheetToTop();
            await pause(300);
          });
        } else {
          // Before the ask line: Text, Rewrite it for me, then the greyed box.
          await tapQuiet(tile(sheet(), /^(Text|Button)$/));
          await settle(600);
          await tapQuiet(tile(sheet(), "Rewrite it for me"));
          await settle(900);
          const box = sheet().locator("textarea").first();
          await shoot({ zoomOn: box, card: first }, async () => {
            await box.evaluate((el) => window.__rec.point(el));
            await pause(POINT_MS);
            await box.evaluate(() => window.__rec.clear());
            await typeInto(box, beat.typed, TYPE_DELAY_MS);
            await pause(300);
          });
        }
        await shoot({ zoomOn: (await hasAskLine()) ? askLine.first() : sheet().locator("textarea").first(), card: second }, async () => {
          await sheetToTop();
          await pause(250);
          await sheetToTop();
          await pause(Math.max(0, holdMs(second) - 500));
        });
      } else if (beat.action === "plan") {
        const events = args.live ? sheet().getByRole("button", { name: /^(Send|Ask)/ }).first() : sheet().locator('[data-act="sample-events"]');
        await shoot({ zoomOn: events }, () => tapOn(events, { ms: POINT_MS }));
        const build = page.getByRole("dialog").getByRole("button", { name: "Build", exact: true });
        await build.waitFor({ timeout: args.live ? 120_000 : 15_000 });
        await settle(900);
        await shoot({ zoomOn: build, card: first, still: true }, async (mark) => {
          await sheetToTop();
          await pause(Math.max(holdMs(first) - 1300 - TAP_AFTER_MS, 1500));
          mark();
          await build.evaluate((el) => el.scrollIntoView({ block: "nearest" }));
          await pause(300);
          await holdPoint(build, 1000, () => {});
          await tapNow(build);
        });
        await page.locator("dialog.sheet").waitFor({ state: "hidden", timeout: args.live ? 120_000 : 15_000 });
        await note.waitFor({ timeout: 8000 }).catch(() => {});
        await settle(800);
        // The new page, scrolled to the sample events themselves (not the section's intro words).
        await page.evaluate(() => {
          const h = [...document.querySelectorAll("h1,h2,h3,h4,p,span,div")].find((e) => e.children.length === 0 && /^Open evening$/.test(e.textContent.trim()));
          if (h) window.scrollTo(0, Math.max(0, h.getBoundingClientRect().top + scrollY - innerHeight * 0.14));
        });
        await settle(700);
        await shoot({}, () => pause(1300));
      } else if (beat.action === "undo") {
        const undo = note.getByRole("button", { name: "Undo", exact: true });
        await undo.waitFor({ timeout: 8000 });
        await shoot({ card: first, avoid: undo }, async (mark) => {
          await holdPoint(undo, Math.max(holdMs(first) - TAP_AFTER_MS, POINT_MS), mark);
          await tapNow(undo);
        });
        await settle(1100);
        await toTop();
        await showResult({ card: second, avoid: headline });
      } else if (beat.action === "send") {
        await closeSheet();
        await openSheet();
        let send = sheet().getByRole("button", { name: "Send this to Huston Logic", exact: true }).first();
        if (!(await send.count())) {
          // The headline can change, so its sheet has no Send; something the editor cannot change does.
          await closeSheet();
          const fixed = page.locator("footer").first();
          await tapQuiet(fixed);
          await sheet().waitFor({ timeout: 8000 }).catch(() => {});
          await settle(800);
          send = sheet().getByRole("button", { name: "Send this to Huston Logic", exact: true }).first();
        }
        if (await send.count()) {
          await shoot({ zoomOn: send, card: first, still: true }, async (mark) => {
            await holdPoint(send, holdMs(first), mark);
          });
        } else {
          console.log(`${name}: the Send this to Huston Logic button was not found, so the send beat shows its card over the sheet.`);
          await shoot({ card: first, still: true }, () => pause(holdMs(first)));
        }
        await page.evaluate(() => window.__rec.clear());
      }
    }
    await cdp.send("Page.stopScreencast");
    await context.close();
    return { shots, frames };
  } catch (error) {
    await context.close().catch(() => {});
    throw error;
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Composing
// ---------------------------------------------------------------------------------------------------------------------------------

function renderShots({ name, spec, plan, frames, cards, tmp }) {
  const dir = join(tmp, name, "shots");
  mkdirSync(dir, { recursive: true });
  const parts = [];
  const out = spec.out;
  plan.shots.forEach((shot, i) => {
    const file = join(dir, `s${String(i).padStart(3, "0")}.mkv`);
    const encode = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "12", "-pix_fmt", "yuv420p", "-r", String(FPS), "-an", "-frames:v", String(Math.round(shot.seconds * FPS)), file];
    if (shot.kind === "footage") {
      const slice = sliceFrames(frames, shot.from, shot.to);
      if (slice.length === 0) throw new Error(`The ${name} video has no picture for shot ${i + 1}.`);
      const list = join(dir, `s${String(i).padStart(3, "0")}.txt`);
      writeFileSync(list, concatList(slice, shot.to - slice[0].t));
      const inputs = ["-f", "concat", "-safe", "0", "-i", list];
      const card = shot.card ? cards.get(`banner:${shot.card}:${shot.area ?? 1}`) : null;
      const banner = card ? { ...card, pos: shot.pos, area: shot.area ?? 1 } : null;
      if (card) inputs.push("-loop", "1", "-framerate", String(FPS), "-i", card.file);
      const { graph, last } = shotFilter({ out, zoom: shot.zoom, banner, padSeconds: shot.seconds - (shot.to - slice[0].t) + 1 });
      ffmpeg([...inputs, "-filter_complex", graph, "-map", last, ...encode]);
    } else {
      const style = CARD_STYLES[shot.kind];
      const card = cards.get(`${shot.kind}:${shot.text}:1`);
      const pop = `overlay=x=0:y='${Math.round(out.height * 0.05)}*pow(1-min(t/0.25,1),2)':shortest=1:format=auto`;
      ffmpeg(["-f", "lavfi", "-i", `color=c=${style.bg}:s=${out.width}x${out.height}:r=${FPS}`, "-loop", "1", "-framerate", String(FPS), "-i", card.file, "-filter_complex", `[0:v][1:v]${pop},format=yuv420p[o]`, "-map", "[o]", ...encode]);
    }
    parts.push(file);
  });
  const list = join(dir, "all.txt");
  writeFileSync(list, parts.map((p) => `file '${quote(p)}'`).join("\n") + "\n");
  const joined = join(dir, "joined.mkv");
  ffmpeg(["-f", "concat", "-safe", "0", "-i", list, "-c", "copy", joined]);
  return joined;
}

const MP4_CRF = [24, 28, 32, 36, 40];
const WEBM_CRF = [32, 36, 40, 44, 48];

function encodeFinal({ joined, outDir }) {
  const sizes = {};
  for (let i = 0; i < MP4_CRF.length; i += 1) {
    ffmpeg(["-i", joined, "-c:v", "libx264", "-preset", "slower", "-crf", String(MP4_CRF[i]), "-pix_fmt", "yuv420p", "-profile:v", "main", "-movflags", "+faststart", "-an", join(outDir, "video.mp4")]);
    sizes.mp4 = statSync(join(outDir, "video.mp4")).size;
    if (sizes.mp4 < BUDGET_BYTES) break;
  }
  for (let i = 0; i < WEBM_CRF.length; i += 1) {
    ffmpeg(["-i", joined, "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", String(WEBM_CRF[i]), "-row-mt", "1", "-an", join(outDir, "video.webm")]);
    sizes.webm = statSync(join(outDir, "video.webm")).size;
    if (sizes.webm < BUDGET_BYTES) break;
  }
  return sizes;
}

function writeStills({ plan, outDir, video }) {
  const stills = {};
  for (const shot of plan.shots) {
    if (!shot.still || stills[shot.beat] !== undefined) continue;
    stills[shot.beat] = stillSecond(shot);
  }
  const names = [];
  Object.keys(plan.beatStarts).forEach((beat) => {
    const at = stills[beat] ?? plan.beatStarts[beat];
    const file = join(outDir, `beat-${Number(beat) + 1}.png`);
    ffmpeg(["-ss", at.toFixed(3), "-i", video, "-frames:v", "1", file]);
    names.push(file);
  });
  ffmpeg(["-i", join(outDir, "beat-1.png"), "-q:v", "3", join(outDir, "poster.jpg")]);
  return names;
}

export async function main(argv) {
  const args = parseArgs(argv);
  const script = readScript(args.script);
  if (!args.url && !existsSync(join("out", "index.html"))) throw new Error("Run npm run build first.");
  if (!ffmpegPresent()) throw new Error("ffmpeg is not installed here, and the videos are made with it.");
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
    for (const [name, spec] of Object.entries(VIDEOS)) {
      if (args.only && args.only !== name) continue;
      const outDir = join(args.out, name);
      mkdirSync(outDir, { recursive: true });
      // Only the files this recorder writes are replaced; anything else in the folder is left alone.
      for (const file of readdirSync(outDir)) if (/^(video\.(mp4|webm)|poster\.jpg|beat-\d+\.png)$/.test(file)) rmSync(join(outDir, file), { force: true });
      const beats = beatsFor(script, name);
      const { shots, frames } = await record({ name, spec, beats, args, baseUrl, tmp, browser });
      if (frames.length === 0) throw new Error(`The ${name} recording has no frames.`);
      const first = frames[0].t;
      const wanted = shots.flatMap((shot) => (shot.kind === "footage" ? [{ from: shot.from, to: shot.to }] : []));
      if (wanted.length && Math.abs(first * 1000 - Date.now()) > 3_600_000) throw new Error("The screencast clock is not the system clock; the cuts cannot be placed.");
      const plan = schedule(shots);
      const cardList = shots.flatMap((shot) => (shot.kind === "footage" ? (shot.card ? [{ kind: "banner", text: shot.card, area: shot.area }] : []) : [{ kind: shot.kind, text: shot.text }]));
      const cards = await renderCards({ browser, cards: cardList, out: spec.out, dir: join(tmp, name) });
      const joined = renderShots({ name, spec, plan, frames, cards, tmp });
      const sizes = encodeFinal({ joined, outDir });
      writeStills({ plan, outDir, video: join(outDir, "video.mp4") });
      const check = budgetCheck(sizes);
      console.log(`${name}: ${plan.total.toFixed(1)} seconds, ${beats.length} beats.`);
      if (lengthWarning(plan.total)) console.log(`The ${name} video is longer than ${WARN_SECONDS} seconds.`);
      for (const [file, bytes] of Object.entries(sizes)) console.log(`  ${file}: ${(bytes / 1024).toFixed(0)} KB`);
      if (!check.ok) {
        console.log(`  OVER the ${(check.limit / 1024 / 1024).toFixed(0)} MB limit: ${check.over.join(", ")}.`);
        process.exitCode = 1;
      }
    }
    writeFileSync(join(args.out, "script.txt"), scriptText(script));
    writeFileSync(join(args.out, "script.json"), JSON.stringify(scriptData(script), null, 2) + "\n");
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
