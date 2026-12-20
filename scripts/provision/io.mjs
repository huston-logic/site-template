// The one file of `npm run provision` that touches the outside world (docs/superpowers/specs/2026-12-20-provision-design.md, section 7).
// Everything else takes an `io` object, so tests pass a fake. A secret value never goes in an argv: bodies and secret values travel on
// a child's stdin only. The two sign-in tokens are kept apart (`childEnv`): npm, npx and node children get neither
// CLOUDFLARE_API_TOKEN nor GH_TOKEN/GITHUB_TOKEN; `gh` and `git` get no CLOUDFLARE_API_TOKEN (they keep GH_TOKEN, and `git push` uses
// gh's credential helper); Wrangler gets no GH_TOKEN/GITHUB_TOKEN. Reading a site's site.config.ts runs in a child with only PATH and HOME.
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";

const CF_BASE = "https://api.cloudflare.com/client/v4";
const CF_TIMEOUT_MS = 20000;

const CF_TOKEN = ["CLOUDFLARE_API_TOKEN"];
const GH_TOKENS = ["GH_TOKEN", "GITHUB_TOKEN"];

/** The environment one kind of child gets: "node" (npm, npx, node), "gh" (gh and git) or "wrangler". Pure. */
export function childEnv(kind, env) {
  const drop = kind === "gh" ? CF_TOKEN : kind === "wrangler" ? GH_TOKENS : [...CF_TOKEN, ...GH_TOKENS];
  return Object.fromEntries(Object.entries(env).filter(([name]) => !drop.includes(name)));
}

function exec(command, args, { cwd, stdin, env } = {}) {
  return new Promise((resolve) => {
    const child = execFile(command, args, { cwd, env, encoding: "utf8", maxBuffer: 200 * 1024 * 1024 }, (error, stdout, stderr) => {
      const code = error ? (typeof error.code === "number" ? error.code : 1) : 0;
      resolve({ code, stdout: String(stdout ?? ""), stderr: String(stderr ?? "") });
    });
    if (stdin !== undefined) child.stdin?.end(stdin);
    else child.stdin?.end();
  });
}

const CONFIG_READER = 'const { pathToFileURL } = await import("node:url"); const m = await import(pathToFileURL(process.argv[1]).href); console.log(JSON.stringify(m.siteConfig));';

/** Reads a site's `siteConfig` in a child `node` that sees only PATH and HOME, so a checked-out folder's code never runs here. */
export function loadSiteConfig(siteDir) {
  return new Promise((resolve, reject) => {
    const env = { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "" };
    const args = ["--disable-warning=ExperimentalWarning", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "--input-type=module", "-e", CONFIG_READER, join(siteDir, "site.config.ts")];
    execFile(process.execPath, args, { cwd: siteDir, env, encoding: "utf8", timeout: 30000, maxBuffer: 50 * 1024 * 1024 }, (error, stdout) => {
      if (error) return reject(new Error("site.config.ts could not be loaded"));
      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(new Error("site.config.ts did not give a readable config"));
      }
    });
  });
}

/** Reads one answer without echo. Ctrl-C puts the terminal back and exits 130. `input`, `output` and `exit` are injectable for tests. */
export function hiddenPrompt(question, { input = process.stdin, output = process.stdout, exit = (code) => process.exit(code) } = {}) {
  return new Promise((resolve) => {
    output.write(`${question} (hidden; Enter to skip) `);
    const wasRaw = input.isRaw === true;
    if (typeof input.setRawMode === "function") input.setRawMode(true);
    input.resume();
    input.setEncoding?.("utf8");
    let value = "";
    let esc = 0; // 0 none, 1 after ESC, 2 inside a CSI sequence (ESC [ ... final byte), 3 after ESC O
    const restore = () => {
      input.removeListener("data", onData);
      input.removeListener("end", onEnd);
      input.removeListener("close", onEnd);
      if (typeof input.setRawMode === "function") input.setRawMode(wasRaw);
      input.pause?.();
    };
    const onEnd = () => {
      restore();
      output.write("\n");
      resolve("");
    };
    const onData = (chunk) => {
      for (const ch of String(chunk)) {
        if (esc === 1) {
          esc = ch === "[" ? 2 : ch === "O" ? 3 : 0;
          continue;
        }
        if (esc === 2) {
          if (ch >= "@" && ch <= "~") esc = 0;
          continue;
        }
        if (esc === 3) {
          esc = 0;
          continue;
        }
        if (ch === "\u001b") {
          esc = 1;
          continue;
        }
        if (ch === "\u0003") {
          restore();
          output.write("\n");
          exit(130);
          return;
        }
        if (ch === "\r" || ch === "\n" || ch === "\u0004") {
          restore();
          output.write("\n");
          resolve(value);
          return;
        }
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
        else value += ch;
      }
    };
    input.on("data", onData);
    input.on("end", onEnd);
    input.on("close", onEnd);
  });
}

function parseHttp(raw) {
  // `gh api -i`: "HTTP/2.0 404 Not Found", header lines, a blank line, the body.
  const split = raw.search(/\r?\n\r?\n/);
  const head = split === -1 ? raw : raw.slice(0, split);
  const body = split === -1 ? "" : raw.slice(split).trim();
  const status = Number(/^HTTP\/[\d.]+ (\d{3})/.exec(head)?.[1] ?? 0);
  let json = null;
  try {
    json = body ? JSON.parse(body) : null;
  } catch {
    json = null;
  }
  return { status, json };
}

export function realIo({ env = process.env, cwd = process.cwd() } = {}) {
  return {
    env,
    async gh(method, path, body) {
      const args = ["api", "-i", "-X", method, path];
      if (body !== undefined && body !== null) args.push("--input", "-");
      const r = await exec("gh", args, { cwd, env: childEnv("gh", env), stdin: body !== undefined && body !== null ? JSON.stringify(body) : undefined });
      const parsed = parseHttp(r.stdout);
      if (parsed.status === 0) return { status: 0, json: null };
      return parsed;
    },
    async cf(method, path, body) {
      try {
        const res = await fetch(`${CF_BASE}${path}`, {
          method,
          headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN ?? ""}`, "Content-Type": "application/json" },
          body: body === undefined || body === null ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(CF_TIMEOUT_MS),
        });
        let json = null;
        try {
          json = await res.json();
        } catch {
          json = null;
        }
        return { status: res.status, json };
      } catch {
        return { status: 0, json: null };
      }
    },
    wrangler(args, { cwd: wcwd = cwd, stdin } = {}) {
      // The site's own pinned Wrangler, never `npx` (which could fetch whatever is newest). Missing: the caller stops with the fix.
      const bin = join(wcwd, "node_modules", ".bin", "wrangler");
      if (!existsSync(bin)) return Promise.resolve({ code: 1, missing: true });
      return new Promise((resolve) => {
        const child = spawn(bin, args, { cwd: wcwd, env: childEnv("wrangler", env), stdio: ["pipe", "ignore", "ignore"] });
        child.on("error", () => resolve({ code: 1 }));
        child.on("close", (code) => resolve({ code: code ?? 1 }));
        child.stdin.on("error", () => {});
        child.stdin.end(stdin === undefined ? "" : stdin);
      });
    },
    async git(args, { cwd: gcwd = cwd } = {}) {
      const r = await exec("git", args, { cwd: gcwd, env: childEnv("gh", env) });
      return { code: r.code, stdout: r.stdout };
    },
    run(cmd, args, { cwd: rcwd = cwd } = {}) {
      return exec(cmd, args, { cwd: rcwd, env: childEnv(cmd === "gh" || cmd === "git" ? "gh" : "node", env) });
    },
    loadConfig: (dir) => loadSiteConfig(dir),
    readFile(path) {
      return existsSync(path) ? readFileSync(path, "utf8") : null;
    },
    writeFile(path, text) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
    },
    exists: (path) => existsSync(path),
    ask(question, fallback = "") {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      return new Promise((resolve) => {
        rl.question(fallback ? `${question} [${fallback}] ` : `${question} `, (answer) => {
          rl.close();
          resolve(answer.trim() || fallback);
        });
      });
    },
    askSecret: (question) => hiddenPrompt(question),
    readSecretFile(path) {
      return existsSync(path) ? readFileSync(path, "utf8") : null;
    },
    log: (line) => console.log(line),
  };
}

const isGitRead = (args) => (args[0] === "remote" && args[1] === "get-url") || args[0] === "rev-parse" || args[0] === "ls-remote";

/** For the dry run and `--check`: GET calls only. Anything that could change something throws. */
export function readOnly(io) {
  const refuse = (what) => {
    throw new Error(`read-only: ${what}`);
  };
  return {
    ...io,
    gh: async (method, path, body) => (method.toUpperCase() === "GET" ? io.gh(method, path, body) : refuse(`${method} ${path}`)),
    cf: async (method, path, body) => (method.toUpperCase() === "GET" ? io.cf(method, path, body) : refuse(`${method} ${path}`)),
    wrangler: async () => refuse("wrangler"),
    git: async (args, opts) => (isGitRead(args) ? io.git(args, opts) : refuse(`git ${args[0]}`)),
    run: async (cmd, args, opts) => (Array.isArray(args) && args.length === 1 && args[0] === "--version" ? io.run(cmd, args, opts) : refuse(`run ${cmd}`)),
    writeFile: (path) => refuse(`write ${path}`),
    askSecret: async () => refuse("askSecret"),
  };
}

/** Wrangler never edits wrangler.jsonc here (sync:config writes the bindings): hash it around each call, put it back and stop if it changed. */
export function guardWrangler(io, wranglerPath) {
  const hash = (text) => createHash("sha256").update(text ?? "").digest("hex");
  return {
    ...io,
    async wrangler(args, opts) {
      const before = io.readFile(wranglerPath);
      const result = await io.wrangler(args, opts);
      const after = io.readFile(wranglerPath);
      if (hash(before) !== hash(after)) {
        if (before !== null) io.writeFile(wranglerPath, before);
        throw new Error("Wrangler changed wrangler.jsonc; it was put back. Stopping.");
      }
      return result;
    },
  };
}
