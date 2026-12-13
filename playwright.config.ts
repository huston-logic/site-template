import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

// The accessibility check scans the exported site in ./out, served by scripts/preview.mjs
// (clean URLs, 404.html and the site-wide headers from public/_headers, including the CSP).
if (!existsSync("out/index.html")) {
  throw new Error("No build found. Run `npm run build` before `npm run test:a11y`.");
}

const baseURL = "http://localhost:4822";

export default defineConfig({
  testDir: "tests/a11y",
  forbidOnly: !!process.env.CI,
  retries: 0,
  // Two workers on CI (Grant, 2026-12-13, Needs Grant 51): on one worker 381 tests outgrew the 10 minute cap below. Each
  // test opens its own page and owner rig, so files run side by side safely.
  // Build 10 (judgment call, Needs Grant): the suite outgrew 10 minutes on two workers, so CI runs three (the public runner
  // has 4 cores); the cap and the job limit stay. One line to change back.
  workers: process.env.CI ? 3 : undefined,
  // A cap for a run that hangs, not a speed target: each test still has its own 30 second limit. On one worker 354 tests
  // took 9.2 minutes on the runner (December 2026); two workers keep the suite well inside 10 minutes, which leaves room
  // inside the a11y job's 15 minute limit in ci.yml.
  globalTimeout: 10 * 60 * 1000,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL,
    // Animations end in the static design under reduced motion, so scans never catch a half-faded colour.
    reducedMotion: "reduce",
  },
  projects: [
    { name: "desktop", use: { browserName: "chromium", viewport: { width: 1280, height: 720 } } },
    { name: "mobile", use: { browserName: "chromium", viewport: { width: 375, height: 812 }, hasTouch: true } },
  ],
  webServer: {
    command: "npm run preview",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
    stderr: "pipe",
  },
});
