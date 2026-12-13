import { expect, test as base, type TestInfo } from "@playwright/test";
import { darkFixtureVariables } from "../../src/brand/dark-fixture";

/**
 * The `test` the state specs (booking, gift card, catalog, forms) use. In the projects named `*-dark` it first sets the dark
 * fixture palette (src/brand/dark-fixture.ts) on the page's root, so the same flows and axe scans run on a dark brand: a block
 * that takes a color outside the checked contrast pairs fails here before a client site with a dark brand finds it.
 */
const dark = darkFixtureVariables();
const css = `:root{${Object.entries(dark)
  .map(([name, value]) => `${name}:${value} !important`)
  .join(";")}}`;

export const test = base.extend<{ palette: void }>({
  palette: [
    async ({ context }, use, testInfo) => {
      if (isDark(testInfo)) {
        await context.addInitScript((text) => {
          document.addEventListener("DOMContentLoaded", () => {
            const style = document.createElement("style");
            style.dataset.darkFixture = "";
            style.textContent = text;
            document.head.append(style);
          });
        }, css);
      }
      await use();
    },
    { auto: true },
  ],
});

export { expect };

export const isDark = (testInfo: TestInfo): boolean => testInfo.project.name.endsWith("-dark");
/** The layout a project tests: "desktop" or "mobile", whatever its palette. */
export const layoutOf = (testInfo: TestInfo): "desktop" | "mobile" => (testInfo.project.name.startsWith("mobile") ? "mobile" : "desktop");
