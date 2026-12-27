// Running this repo's own commands inside a copy of the site, and saying what broke in words a person can act on.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { cleanEnv } from "../site-copy.mjs";

/** The runner's Google Chrome, there on GitHub's check and lighthouse jobs, which have no Playwright browser. */
const CHROME = "/usr/bin/google-chrome";
const SHOWN_LINES = 80;

/** The environment inside a copy: marked, so nothing in it makes copies of its own, and without the test runner's and git's variables. */
export function copyEnv(extra = {}) {
  const env = cleanEnv({ BUSY_OWNER_COPY: "1", ...extra });
  delete env.NODE_TEST_CONTEXT;
  if (env.PW_CHROME === undefined && existsSync(CHROME)) env.PW_CHROME = CHROME;
  return env;
}

/** Runs one command in `cwd` without a shell. Resolves to its exit code, everything it printed and its seconds; never rejects. */
export function runIn(cwd, [command, ...args], env, echo = false) {
  const started = Date.now();
  return new Promise((done) => {
    const child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    const take = (chunk) => {
      output += chunk;
      if (echo) process.stdout.write(chunk);
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    const end = (code) => done({ code, output, seconds: Math.round((Date.now() - started) / 1000) });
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
export function failureText({ copy, step, output, publishes, folder }) {
  const named = tapsNamed(output, publishes);
  const last = publishes.at(-1)?.taps.at(-1);
  return [
    `THE BUSY OWNER BROKE A CHECK. Copy: ${copy}. Check: ${step}.`,
    "An owner can make every one of these changes today, so the fault is in the code, not in the words. Fix the cause; never the check.",
    "",
    essence(output),
    "",
    named.length > 0 ? `Changes to what it names, the last first:\n${named.slice(0, 12).map((line) => `  ${line}`).join("\n")}` : `The last change of the session: ${last ? `${last.key} (${last.what})` : "none"}.`,
    `The copy is kept for a look: ${folder}`,
    ...(step.startsWith("Lighthouse") ? [] : [`To find the publish that broke it: npm run check:busy -- --copy ${copy} --find "${step}"`]),
  ].join("\n");
}
