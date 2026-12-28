// `npm run sim:owner`: the first-time-owner rig (design build 12, sections 4.3 and 10), run by hand, never in CI. It holds one
// phone-sized browser session per simulated owner on the built site's demo and takes plain commands over HTTP on 127.0.0.1;
// every answer is JSON with the path of a new screenshot, so whoever drives it works from the picture alone.
//
//   POST /start  { name, page? }          a new session (page defaults to the sample business page in the demo)
//   POST /tap    { id, x, y }             tap at a point of the 390 by 844 screen
//   POST /type   { id, text, replace? }   type where the cursor is
//   POST /scroll { id, dy, x?, y? }       a finger's swipe there: what it is on scrolls (default: the open sheet's list, else the page)
//   POST /back   { id }                   the phone's Back
//   GET  /shot?id=                        a fresh screenshot, without doing anything
//   POST /end    { id, outcome: "done" | "gave-up", note }
//
// Each answer is { id, shot, n } (and `picked` when a tap opened the photo chooser, which gets a sample photo, as a camera
// roll would). <out>/<name>/ holds the screenshots, log.jsonl (one line an action), and at the end draft.json and
// summary.json. Needs `npm run build`; PW_CHROME (or SHOWCASE_CHROME) names the Chrome, default /usr/bin/google-chrome.
import { appendFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { swipe, swipesFor } from "./finger.mjs";
import { checkOut } from "./handoff-guide.mjs";
import { readCount, readHit, readScroll, readSurface, readTyping } from "./tap-surface.mjs";

const VIEWPORT = { width: 390, height: 844 };
const DEFAULT_PAGE = "/blocks/sample?try-it";
const PHOTOS = "public/images/examples";
const SETTLE_MS = 700;
const MAX_BODY = 64 * 1024;

export function parseArgs(argv) {
  const args = { port: 4830, out: "out-sim" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--port") {
      args.port = Number(argv[(i += 1)]);
      if (!Number.isInteger(args.port) || args.port < 0 || args.port > 65535) throw new Error("--port needs a port number.");
    } else if (arg === "--out") args.out = checkOut(argv[(i += 1)] ?? "");
    else throw new Error(`Unknown option ${arg}. The options are --port <number> and --out <folder>.`);
  }
  return args;
}

export function parseBody(text) {
  if (text.trim() === "") return {};
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    // Said below.
  }
  if (body === null || typeof body !== "object" || Array.isArray(body)) throw new Error("The body must be a JSON object.");
  return body;
}

/** What was typed at a date or a time box, as the box takes it ("2026-12-25", "16:00"); "" empties it, null is no date or time. */
export function pickedValue(type, text, year = new Date().getFullYear()) {
  const said = text.trim().toLowerCase();
  if (said === "") return "";
  const two = (n) => String(n).padStart(2, "0");
  if (type === "date") {
    const found = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(said) ?? null;
    const us = /^(\d{1,2})[/ -](\d{1,2})(?:[/ -](\d{4}))?$/.exec(said) ?? /^(\d{2})(\d{2})(\d{4})?$/.exec(said);
    const [y, m, d] = found ? found.slice(1) : us ? [us[3] ?? year, us[1], us[2]] : [];
    if (y === undefined) return null;
    const value = `${y}-${two(m)}-${two(d)}`;
    const real = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(real.getTime()) && real.toISOString().slice(0, 10) === value ? value : null;
  }
  const found = /^(\d{1,2})(?::?(\d{2}))? ?([ap])?\.?m?\.?$/.exec(said);
  if (!found) return null;
  const hour = found[3] ? (Number(found[1]) % 12) + (found[3] === "p" ? 12 : 0) : Number(found[1]);
  const minute = Number(found[2] ?? 0);
  return hour > 23 || minute > 59 ? null : `${two(hour)}:${two(minute)}`;
}

/** Runs in the page. The kind of the date or time box with the cursor, or null when it is another box; a value sets the whole box, as the wheels of a phone do. */
export function setPicker(value) {
  let box = document.activeElement;
  while (box?.shadowRoot?.activeElement) box = box.shadowRoot.activeElement;
  if (box?.tagName !== "INPUT" || (box.type !== "date" && box.type !== "time")) return null;
  if (value !== null) {
    box.value = value;
    for (const type of ["input", "change"]) box.dispatchEvent(new Event(type, { bubbles: true, composed: true }));
  }
  return box.type;
}

function roleOf({ tag, type }) {
  if (tag === "a") return "link";
  if (tag === "button" || tag === "summary") return "button";
  if (tag === "textarea") return "textbox";
  if (tag === "select") return "combobox";
  if (tag === "img") return "img";
  if (tag === "input") return /^(checkbox|radio)$/.test(type) ? type : /^(button|submit|reset|file)$/.test(type) ? "button" : "textbox";
  return /^h[1-6]$/.test(tag) ? "heading" : "";
}

/** What was under a tap, as the log keeps it. `info` is readHit's answer (scripts/tap-surface.mjs). */
export function describeHit(info) {
  if (!info) return { tag: null, role: null, text: "", inEditor: false };
  const words = [info.label, info.text, info.alt].map((value) => (value ?? "").replace(/\s+/g, " ").trim()).find((value) => value !== "") ?? "";
  return { tag: info.tag, role: info.role || roleOf(info), text: words.slice(0, 60), inEditor: info.inEditor };
}

class Refused extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const number = (value, name) => {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Refused(400, `${name} must be a number.`);
  return value;
};

const MANY_PHOTOS = 4;
/** What a camera roll hands over: several different photos where the chooser takes many, else one, the next after the `given` handed over before. */
export const photosFor = (many, photos, given = 0) => (many ? photos.slice(0, MANY_PHOTOS) : [photos[given % photos.length]]);
/** One session's roll: each chooser for one photo gets the next, so a "before" and an "after" differ. */
export function cameraRoll(photos) {
  let given = 0;
  return (many) => photosFor(many, photos, many ? 0 : given++);
}

/** The sessions of one run: one browser, one context each. Actions on one session run one after another. */
function makeSessions({ browser, origin, outRoot, photos }) {
  const sessions = new Map();
  const opening = new Set();
  let ids = 0;

  const surfaceOf = (page) => page.evaluate(readSurface).catch(() => null);
  const countOf = (page) => page.evaluate(readCount).catch(() => null);

  async function shoot(session) {
    session.n += 1;
    const shot = join(session.dir, `shot-${session.n}.png`);
    await session.page.screenshot({ path: shot });
    return { id: session.id, shot, n: session.n };
  }

  /** Writes the log line for an action, takes the screenshot and answers. */
  async function answer(session, action, extra = {}) {
    await session.page.waitForTimeout(SETTLE_MS);
    await session.page.waitForLoadState("load").catch(() => {});
    const events = session.events.splice(0);
    const surface = await surfaceOf(session.page);
    if (surface && surface.title !== session.screens.at(-1)) session.screens.push(surface.title);
    const result = await shoot(session);
    const line = { time: new Date().toISOString(), action, ...extra, surface, changes: await countOf(session.page), url: session.page.url().slice(origin.length), events, shot: result.n };
    appendFileSync(join(session.dir, "log.jsonl"), `${JSON.stringify(line)}\n`);
    if (events.includes("photo chooser for several")) return { ...result, picked: `${Math.min(photos.length, MANY_PHOTOS)} different photos from the camera roll` };
    return events.includes("photo chooser") ? { ...result, picked: "a photo from the camera roll" } : result;
  }

  async function start({ name, page: path = DEFAULT_PAGE }) {
    if (typeof name !== "string" || !/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(name)) throw new Refused(400, "name must be letters, digits, - or _.");
    if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) throw new Refused(400, "page must be a path on this site, such as /?try-it.");
    if (opening.has(name) || [...sessions.values()].some((s) => s.name === name)) throw new Refused(409, `A session named ${name} is already open.`);
    opening.add(name);
    let context = null;
    try {
      const dir = join(outRoot, name);
      mkdirSync(dir, { recursive: true });
      for (const file of readdirSync(dir)) if (/^(shot-\d+\.png|log\.jsonl|draft\.json|summary\.json)$/.test(file)) rmSync(join(dir, file));
      context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
      context.setDefaultTimeout(15_000);
      // Only this site: a tap on an outside link goes nowhere.
      await context.route((url) => url.protocol.startsWith("http") && url.origin !== origin, (route) => route.abort());
      const page = await context.newPage();
      const session = { id: `${name}-${(ids += 1)}`, name, dir, context, page, n: 0, events: [], screens: [], taps: 0, backs: 0, typed: 0, queue: Promise.resolve() };
      const pick = cameraRoll(photos);
      page.on("filechooser", (chooser) => {
        session.events.push(chooser.isMultiple() ? "photo chooser for several" : "photo chooser");
        chooser.setFiles(pick(chooser.isMultiple())).catch(() => session.events.push("the photo could not be given"));
      });
      page.on("dialog", (dialog) => {
        session.events.push(`browser dialog: ${dialog.message().slice(0, 120)}`);
        dialog.dismiss().catch(() => {});
      });
      context.on("page", (other) => {
        if (other === page) return;
        session.events.push("opened a new tab");
        other.close().catch(() => {});
      });
      const response = await page.goto(origin + path, { waitUntil: "load" });
      if (!response?.ok()) throw new Refused(404, `There is no page at ${path} in this build.`);
      // The demo is ready once its bar has a count.
      // Asked again and again from here: the page's CSP forbids waitForFunction with a string, and a count of 0 reads as false.
      if (new URL(page.url()).searchParams.has("try-it")) {
        for (let i = 0; i < 150 && (await countOf(page)) === null; i += 1) await page.waitForTimeout(100);
        if ((await countOf(page)) === null) session.events.push("the editor did not start");
      }
      const result = await answer(session, "start", { page: path });
      sessions.set(session.id, session);
      return result;
    } catch (error) {
      await context?.close();
      throw error;
    } finally {
      opening.delete(name);
    }
  }

  const actions = {
    async tap(session, { x, y }) {
      const at = { x: number(x, "x"), y: number(y, "y") };
      if (at.x < 0 || at.y < 0 || at.x >= VIEWPORT.width || at.y >= VIEWPORT.height) throw new Refused(400, "That point is off the screen (390 by 844).");
      const hit = describeHit(await session.page.evaluate(readHit, at));
      await session.page.touchscreen.tap(at.x, at.y);
      session.taps += 1;
      return answer(session, "tap", { ...at, hit });
    },
    async type(session, { text, replace = false }) {
      if (typeof text !== "string" || text.length > 5000) throw new Refused(400, "text must be words, at most 5000 characters.");
      const hadBox = await session.page.evaluate(readTyping);
      // A phone shows wheels for a date or a time: where in the box the tap landed never matters.
      const picker = hadBox ? await session.page.evaluate(setPicker, null) : null;
      const picked = picker === null ? null : pickedValue(picker, text);
      if (picker !== null) {
        if (picked !== null) {
          await session.page.evaluate(setPicker, picked);
          session.typed += 1;
        }
      } else if (hadBox) {
        if (replace) {
          await session.page.keyboard.press("ControlOrMeta+a");
          if (text === "") await session.page.keyboard.press("Delete");
        }
        await session.page.keyboard.type(text);
        session.typed += 1;
      }
      // With no cursor anywhere a phone shows no keyboard: nothing is typed, and the log says so.
      return answer(session, "type", { text, replace: !!replace, ...(hadBox ? {} : { nothingToTypeInto: true }), ...(picker === null ? {} : picked === null ? { notA: picker } : { picked }) });
    },
    async scroll(session, { dy, x, y }) {
      const list = (await session.page.evaluate(readScroll)).list;
      const at = { x: number(x ?? list?.x ?? VIEWPORT.width / 2, "x"), y: number(y ?? list?.y ?? VIEWPORT.height / 2, "y") };
      if (at.x < 0 || at.y < 0 || at.x >= VIEWPORT.width || at.y >= VIEWPORT.height) throw new Refused(400, "That point is off the screen (390 by 844).");
      if (swipesFor(at.y, number(dy, "dy"), VIEWPORT.height) === null) throw new Refused(400, "There is no room to swipe from there: start further from the edge of the screen.");
      const before = await session.page.evaluate(readScroll);
      await swipe(session.page, at.x, at.y, dy);
      const after = await session.page.evaluate(readScroll);
      // What moved, so a list that did not is seen in the log.
      return answer(session, "scroll", { ...at, dy, moved: { page: after.page - before.page, list: (after.list?.top ?? 0) - (before.list?.top ?? 0) } });
    },
    async back(session) {
      // Not page.goBack: the editor closes its sheet on a same-page history step, and there may be nowhere to go.
      await session.page.evaluate(() => history.back());
      await session.page.waitForTimeout(SETTLE_MS);
      if (session.page.url() === "about:blank") await session.page.goForward();
      session.backs += 1;
      return answer(session, "back");
    },
    async end(session, { outcome, note = "" }) {
      if (outcome !== "done" && outcome !== "gave-up") throw new Refused(400, 'outcome must be "done" or "gave-up".');
      const result = await answer(session, "end", { outcome, note: String(note) });
      const draft = await session.page.evaluate(() => Object.fromEntries(Object.keys(sessionStorage).filter((key) => key.startsWith("hl-try")).map((key) => [key, sessionStorage.getItem(key)])));
      writeFileSync(join(session.dir, "draft.json"), `${JSON.stringify(draft, null, 2)}\n`);
      const summary = { name: session.name, outcome, note: String(note), taps: session.taps, backs: session.backs, typed: session.typed, changes: await countOf(session.page), screens: session.screens };
      writeFileSync(join(session.dir, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
      sessions.delete(session.id);
      await session.context.close();
      return result;
    },
    shot: (session) => shoot(session),
  };

  return {
    start,
    act(verb, body) {
      const session = sessions.get(body.id);
      if (!session) throw new Refused(404, `There is no open session ${body.id}.`);
      const run = session.queue.then(() => {
        if (!sessions.has(session.id)) throw new Refused(404, `Session ${session.id} has ended.`);
        return actions[verb](session, body);
      });
      session.queue = run.catch(() => {});
      return run;
    },
    verbs: Object.keys(actions).filter((verb) => verb !== "shot"),
  };
}

function readBody(req) {
  return new Promise((done, failed) => {
    const parts = [];
    let size = 0;
    req.on("data", (part) => {
      size += part.length;
      if (size > MAX_BODY) failed(new Refused(413, "That body is too big."));
      else parts.push(part);
    });
    req.on("end", () => done(Buffer.concat(parts).toString("utf8")));
    req.on("error", failed);
  });
}

/**
 * Only the person at this machine drives the sessions: a web page's request carries an Origin, and a name pointed at
 * 127.0.0.1 carries its own Host. Returns why a request is refused, or null.
 */
function foreign(headers, port) {
  if (headers.origin !== undefined) return "Requests from a web page are refused.";
  return headers.host === `127.0.0.1:${port}` || headers.host === `localhost:${port}` ? null : "That Host is refused.";
}

export function commandServer(sessions) {
  return createServer(async (req, res) => {
    const send = (status, body) => res.writeHead(status, { "content-type": "application/json; charset=utf-8" }).end(`${JSON.stringify(body)}\n`);
    try {
      const refused = foreign(req.headers, req.socket.localPort);
      if (refused) throw new Refused(403, refused);
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const verb = url.pathname.slice(1);
      if (req.method === "GET" && verb === "shot") return send(200, await sessions.act("shot", { id: url.searchParams.get("id") }));
      if (req.method !== "POST" || (verb !== "start" && !sessions.verbs.includes(verb))) throw new Refused(404, "Commands: POST /start, /tap, /type, /scroll, /back, /end and GET /shot?id=.");
      let body;
      try {
        body = parseBody(await readBody(req));
      } catch (error) {
        throw error instanceof Refused ? error : new Refused(400, error.message);
      }
      send(200, await (verb === "start" ? sessions.start(body) : sessions.act(verb, body)));
    } catch (error) {
      send(error instanceof Refused ? error.status : 500, { error: error instanceof Error ? error.message.split("\n")[0] : String(error) });
    }
  });
}

export async function main(argv) {
  const args = parseArgs(argv);
  const outDir = join(process.cwd(), "out");
  if (!existsSync(join(outDir, "index.html"))) {
    console.error("Run npm run build first.");
    return 1;
  }
  const photoNames = readdirSync(PHOTOS).filter((name) => /\.jpe?g$/.test(name)).sort();
  if (photoNames.length === 0) throw new Error(`There is no .jpg photo in ${PHOTOS}.`);
  const { chromium } = await import("@playwright/test");
  const { startPreviewServer } = await import("./preview.mjs");
  const preview = await startPreviewServer({ outDir, port: 0, host: "127.0.0.1" });
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROME || process.env.SHOWCASE_CHROME || "/usr/bin/google-chrome" });
  const sessions = makeSessions({ browser, origin: `http://127.0.0.1:${preview.port}`, outRoot: resolve(args.out), photos: photoNames.map((name) => join(PHOTOS, name)) });
  const server = commandServer(sessions);
  await new Promise((done, failed) => {
    server.once("error", failed);
    server.listen(args.port, "127.0.0.1", done);
  });
  console.log(`Owner sessions at http://127.0.0.1:${server.address().port}, saved under ${args.out}/. Stop with Ctrl+C.`);
  await new Promise((done) => {
    process.once("SIGINT", done);
    process.once("SIGTERM", done);
  });
  server.close();
  await browser.close();
  await preview.close();
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    },
  );
}
