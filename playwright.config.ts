import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { defineConfig } from "@playwright/test";
import { SITE_SPEC_RE } from "./tests/a11y/groups";

// The accessibility check scans the exported site in ./out, served by scripts/preview.mjs
// (clean URLs, 404.html and the site-wide headers from public/_headers, including the CSP).
if (!existsSync("out/index.html")) {
  throw new Error("No build found. Run `npm run build` before `npm run test:a11y`.");
}

// PW_PORT moves the preview server (two checkouts can then run the suite side by side); PW_CHROME names an installed Chrome
// to use in place of Playwright's own browser (a cloud session has no matching one: docs/CLOUD-RUNS.md). CI sets neither.
const port = Number(process.env.PW_PORT ?? 4822);
const baseURL = `http://localhost:${port}`;

// The editor is set in `system-ui`, which is whatever font the machine has: DejaVu Sans, a wide one, on CI's runners. On Linux the
// browser is told to use it everywhere, so a layout that fits here fits there (docs/CLOUD-RUNS.md).
const ciFonts = resolve("tests/a11y/ci-fonts.conf");
const launchOptions = {
  ...(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}),
  ...(process.platform === "linux" && existsSync(ciFonts) ? { env: { ...process.env, FONTCONFIG_FILE: ciFonts } } : {}),
};

// Set by scripts/test-a11y.mjs and scripts/busy-owner.mjs, never by hand: which specs to run ("site" or "editor", tests/a11y/groups.ts;
// unset, all of them), and the folder the run's report and traces go in when it is one of several (unset, Playwright's own two).
const group = process.env.A11Y_GROUP;
const reports = process.env.A11Y_REPORTS;

/** The specs that scan a block in its states; each runs again under the dark fixture palette (the `desktop-dark` project below). */
const DARK_SPECS = ["booking", "catalog", "gift-card"].map((name) => new RegExp(`(^|[\\\\/])${name}\\.spec\\.ts$`));

export default defineConfig({
  testDir: "tests/a11y",
  ...(group === "site" ? { testMatch: SITE_SPEC_RE } : {}),
  ...(group === "editor" ? { testIgnore: SITE_SPEC_RE } : {}),
  ...(reports ? { outputDir: join(reports, "test-results") } : {}),
  forbidOnly: !!process.env.CI,
  retries: 0,
  // Two workers on CI (Grant, 2026-12-13, Needs Grant 51): on one worker 381 tests outgrew the 10 minute cap below. Each
  // test opens its own page and owner rig, so files run side by side safely.
  // Build 10 (judgment call, Needs Grant): the suite outgrew 10 minutes on two workers, so CI runs three (the public runner
  // has 4 cores); the cap and the job limit stay. One line to change back.
  workers: process.env.CI ? 3 : undefined,
  // A cap for a run that hangs, not a speed target: each test still has its own 30 second limit. With build 10 the suite
  // (673 tests) took 9.6 of 10 minutes on three workers, and the runner is CPU-bound, so more workers barely help. Grant
  // (2026-12-13): fix it. The cap is 13 minutes: install, build and Chromium take about one minute, so the a11y job's 15
  // minute limit in ci.yml still stops a hang. The lasting fix is three shards (a proposed ci.yml; docs/STATUS.md).
  // PW_NO_CAP=1 lifts it for a run on a slow or shared machine (a cloud session with several builders); CI never sets it.
  globalTimeout: process.env.PW_NO_CAP === "1" ? 0 : 13 * 60 * 1000,
  reporter: process.env.CI ? [["list"], ["html", { open: "never", ...(reports ? { outputFolder: join(reports, "report") } : {}) }]] : [["list"]],
  use: {
    baseURL,
    // Animations end in the static design under reduced motion, so scans never catch a half-faded colour.
    reducedMotion: "reduce",
    // A failing test keeps its trace (every step, with page snapshots) in the HTML report, which the a11y job uploads only when
    // a shard fails (Grant, 2026-12-20: to find why tests fail at random on CI and never locally). On CI only, or locally with
    // PW_TRACE=1; off otherwise, so a normal local run records nothing.
    // The steps and the page snapshots are kept; the film strip is not (`screenshots: false`): on a site with big pages it alone made
    // every test about a third slower, and the suite then ran past its cap (hustonlogic.com, 2026-12-24).
    trace: process.env.CI || process.env.PW_TRACE === "1" ? { mode: "retain-on-failure", screenshots: false, snapshots: true, sources: true } : "off",
    launchOptions,
  },
  projects: [
    { name: "desktop", use: { browserName: "chromium", viewport: { width: 1280, height: 720 } } },
    { name: "mobile", use: { browserName: "chromium", viewport: { width: 375, height: 812 }, hasTouch: true } },
    // The state specs again under the dark fixture palette (tests/a11y/palette-test.ts): the same flows, so every state a
    // block can be in is scanned on a dark brand too. Only these specs run in it, at desktop width (a second project at phone width would cost the CI run more than its 10 minute cap leaves).
    // A project's own testMatch wins over the one above, so a run of the site specs leaves it out.
    ...(group === "site" ? [] : [{ name: "desktop-dark", testMatch: DARK_SPECS, use: { browserName: "chromium" as const, viewport: { width: 1280, height: 720 } } }]),
  ],
  webServer: {
    command: "npm run preview",
    env: { PORT: String(port) },
    url: baseURL,
    // A run inside a copy of the site must never meet the server of another build.
    reuseExistingServer: !process.env.CI && !reports,
    timeout: 30_000,
    stderr: "pipe",
  },
});
