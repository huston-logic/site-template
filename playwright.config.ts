import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

// The accessibility check scans the exported site in ./out, served by scripts/preview.mjs
// (clean URLs, 404.html and the site-wide headers from public/_headers, including the CSP).
if (!existsSync("out/index.html")) {
  throw new Error("No build found. Run `npm run build` before `npm run test:a11y`.");
}

const baseURL = "http://localhost:4822";

/** The specs that scan a block in its states; each runs again under the dark fixture palette (the `*-dark` projects below). */
const DARK_SPECS = ["booking", "catalog", "gift-card", "contact-form", "form-block"].map((name) => new RegExp(`${name}\\.spec\\.ts$`));

export default defineConfig({
  testDir: "tests/a11y",
  forbidOnly: !!process.env.CI,
  retries: 0,
  // Two workers on CI (Grant, 2026-12-13, Needs Grant 51): on one worker 381 tests outgrew the 10 minute cap below. Each
  // test opens its own page and owner rig, so files run side by side safely.
  workers: process.env.CI ? 2 : undefined,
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
    // The state specs again under the dark fixture palette (tests/a11y/palette-test.ts): the same flows, so every state a
    // block can be in is scanned on a dark brand too. Only these specs run in them.
    { name: "desktop-dark", testMatch: DARK_SPECS, use: { browserName: "chromium", viewport: { width: 1280, height: 720 } } },
    { name: "mobile-dark", testMatch: DARK_SPECS, use: { browserName: "chromium", viewport: { width: 375, height: 812 }, hasTouch: true } },
  ],
  webServer: {
    command: "npm run preview",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
    stderr: "pipe",
  },
});
