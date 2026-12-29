// Running this repo's own commands inside a copy of the site, and saying what broke in words a person can act on.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { posix } from "node:path";
import { cleanEnv } from "../site-copy.mjs";

/** Where each system keeps an installed Google Chrome (or, on Linux, Chromium), the first found wins. GitHub's image and a cloud session have the first Linux one. */
const MAC_CHROME = "Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const installedChromes = (platform, home) =>
  ({
    darwin: [`/${MAC_CHROME}`, posix.join(home, MAC_CHROME)],
    linux: ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"],
  })[platform] ?? [];
const SHOWN_LINES = 80;

/** Whether a stage runs after a job's own work: on GitHub, and never on an owner's own publish, which must not get slower. */
export const onGitHubForCode = (env = process.env) => env.GITHUB_ACTIONS === "true" && !(env.GITHUB_HEAD_REF ?? "").startsWith("change/") && env.BUSY_OWNER_COPY !== "1";

/**
 * Whether the page scans of the two copies run in the `check` job, after its checks, and not after the first two shards of the browser
 * suite. With three shards or fewer their own tests fill the job (15 minutes; on a slow machine two of three ran out, pull request 167),
 * and `check` has the time; with more, the shards do. The workflow says how many there are (`shard: [1, 2, 3]`), so both jobs ask here.
 */
export function scansInCheck(workflow = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8")) {
  const shards = /^\s*shard: \[([\d, ]+)\]/m.exec(workflow)?.[1].split(",").length ?? 1;
  return shards <= 3;
}

/** The environment inside a copy: marked, so nothing in it makes copies of its own, and without the test runner's and git's variables. */
export function copyEnv(extra = {}) {
  const env = cleanEnv({ BUSY_OWNER_COPY: "1", ...extra });
  delete env.NODE_TEST_CONTEXT;
  return env;
}

/** Which browser the page scans use: the one asked for (PW_CHROME), Playwright's own, or the machine's installed Chrome. With none it throws: scans that cannot run have not passed. */
export async function browserEnv(env = process.env, has = existsSync, platform = process.platform, home = homedir()) {
  if (env.PW_CHROME) return { PW_CHROME: env.PW_CHROME };
  const { chromium } = await import("@playwright/test");
  if (has(chromium.executablePath())) return {};
  const chrome = installedChromes(platform, home).find((path) => has(path));
  if (chrome !== undefined) return { PW_CHROME: chrome };
  throw new Error("There is no browser to scan the pages with. Install Google Chrome (on a Mac, in Applications; on Linux, the google-chrome or chromium package), or set PW_CHROME to a Chrome or Chromium program.");
}

/** Two or more ports nothing listens on, all different: each is held open until the last is found. */
export async function freePorts(count) {
  const servers = await Promise.all(Array.from({ length: count }, () => new Promise((done, fail) => {
    const server = createServer().on("error", fail);
    server.listen(0, () => done(server));
  })));
  const ports = servers.map((server) => server.address().port);
  await Promise.all(servers.map((server) => new Promise((done) => server.close(done))));
  return ports;
}

/** The commands running now, each the head of its own process group, so a stop takes everything it started with it. */
const running = new Set();
const kill = (child, signal) => {
  try {
    process.kill(-child.pid, signal);
  } catch {
    // It has already ended.
  }
};
export const stopAll = () => running.forEach((child) => kill(child, "SIGKILL"));

/** Runs one command in `cwd` without a shell, for at most `limit` seconds. Resolves to its exit code (never 0 when it was stopped), everything it printed, its seconds and `late` when the limit ended it; never rejects. */
export function runIn(cwd, [command, ...args], env, { limit = Infinity } = {}) {
  const started = Date.now();
  return new Promise((done) => {
    const child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"], detached: true });
    running.add(child);
    let output = "";
    let late = false;
    const take = (chunk) => {
      output += chunk;
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    const stop = () => {
      late = true;
      kill(child, "SIGKILL");
    };
    // A timer takes at most about 24 days.
    const timer = Number.isFinite(limit) ? setTimeout(stop, Math.max(0, limit) * 1000) : undefined;
    const end = (code) => {
      clearTimeout(timer);
      running.delete(child);
      done({ code: late && code === 0 ? 1 : code, output, late, seconds: Math.round((Date.now() - started) / 1000) });
    };
    child.on("error", (error) => {
      output += error.message;
      end(1);
    });
    child.on("close", (code) => end(code ?? 1));
  });
}

/** What of a long output is worth reading: for a test run the failures and what they say, for anything else its end. */
export function essence(output) {
  // Without the colors a command writes when it thinks it has a terminal.
  const lines = output.replace(/\u001b\[[0-9;]*m/g, "").split("\n").filter((line) => !/^\{"event":/.test(line));
  const result = /^\s*(?:not )?ok \d|^\s*# Subtest/;
  const failures = lines.flatMap((line, at) => {
    if (!/^\s*not ok \d/.test(line) || /# (?:SKIP|TODO)/.test(line)) return [];
    const said = lines.slice(at + 1, at + 16);
    const next = said.findIndex((after) => result.test(after));
    return [line, ...(next === -1 ? said : said.slice(0, next)), "  ..."];
  });
  return (failures.length > 0 ? failures.slice(0, SHOWN_LINES) : lines.slice(-SHOWN_LINES)).join("\n").trim();
}

/** The taps of a session that touched something the output names: a page's file or address, an item's file or a settings file. The last ones first. */
export function tapsNamed(output, publishes) {
  const named = (what) => {
    const [target] = what.split(" ");
    const page = target?.startsWith("/") ? target : /\bon (\/\S*)$/.exec(what)?.[1];
    if (page !== undefined) {
      const file = page === "/" ? "home" : page.slice(1).replace("/", "--");
      return output.includes(`pages/${file}.json`) || output.includes(`${file}.json,`) || (page !== "/" && new RegExp(`(?:^|[\\s"'(])${page.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w/-])`, "m").test(output));
    }
    const item = /^(?:item:)?([a-z]+\/[a-z0-9-]+)$/.exec(target ?? "")?.[1];
    if (item !== undefined) return output.includes(`collections/${item}`) || output.includes(`/${item.split("/")[1]}`);
    const settings = /^settings:([a-z]+)$/.exec(target ?? "")?.[1];
    return settings !== undefined && output.includes(`${settings}.json`);
  };
  return publishes.flatMap(({ change, taps }) => taps.filter((tap) => named(tap.what)).map((tap) => `change ${change}: ${tap.key} (${tap.what})`)).reverse();
}

/** The report of one failed step, for the log. */
export function failureText({ copy, step, output, publishes, kept }) {
  const named = tapsNamed(output, publishes);
  const last = publishes.at(-1)?.taps.at(-1);
  return [
    `THE BUSY OWNER BROKE A CHECK. Copy: ${copy}. Check: ${step}.`,
    "An owner can make every one of these changes today, so the fault is in the code, not in the words. Fix the cause; never the check.",
    "",
    essence(output),
    "",
    named.length > 0 ? `Changes to what it names, the last first:\n${named.slice(0, 12).map((line) => `  ${line}`).join("\n")}` : `The last change of the session: ${last ? `${last.key} (${last.what})` : "none"}.`,
    kept === undefined ? `To keep the copy for a look: npm run check:busy -- --copy ${copy} --keep` : `The copy is kept: ${kept}`,
    ...(step.startsWith("Lighthouse") ? [] : [`To find the publish that broke it: npm run check:busy -- --copy ${copy} --find "${step}"`]),
  ].join("\n");
}
