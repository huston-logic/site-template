import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

// The tap sheet's browser specs (tests/a11y/edit-mode-sheet.spec.ts and try-it-sheet.spec.ts) at 390 by 844 with touch, in Chromium and
// in WebKit (`npm run test:sheet`). WebKit is Safari's engine, the closest thing here to an iPhone; it is not iOS Safari (no on-screen
// keyboard, no bottom address bar), so docs/EDITING.md's hand checks on a real phone still stand. WebKit is not installed with the
// other browsers: run `npx playwright install webkit` once. The same two specs run in Chromium at 390 wide in CI's `a11y` job.
if (!existsSync("out/index.html")) {
  throw new Error("No build found. Run `npm run build` before `npm run test:sheet`.");
}

const baseURL = "http://localhost:4822";

export default defineConfig({
  testDir: "tests/a11y",
  testMatch: ["edit-mode-sheet.spec.ts", "try-it-sheet.spec.ts"],
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL,
    // Animations end in the static design under reduced motion, so scans never catch a half-faded colour.
    reducedMotion: "reduce",
  },
  projects: [
    { name: "chromium-390", use: { browserName: "chromium", viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: "webkit-390", use: { browserName: "webkit", viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
  webServer: {
    command: "npm run preview",
    url: baseURL,
    reuseExistingServer: true,
    timeout: 30_000,
    stderr: "pipe",
  },
});
