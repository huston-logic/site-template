import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { siteConfig } from "../../site.config";
import { renderOwnerHome, type PageBase } from "../../worker/editor/owner-page";
import { assets, axeClean, changeWords, headline, isTouch, ownerSession, TAGS } from "./edit-sheet-support";

// Build 9, S2: the owner page at 390 wide (the Edit this site button, then the home screen tip), and the editor's plain words when the
// sign-in has run out (Access answers a page instead of JSON), with a link that signs in again and comes back to the same page.
const base: PageBase = { siteName: "Example Co", siteUrl: "https://example.test", email: "owner@example.test", theme: siteConfig.editor.pageColors };

test.describe("the owner page, at 390 wide", () => {
  test("Edit this site comes first, the home screen tip opens, and axe is clean", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.setContent(renderOwnerHome({ ...base, proposals: [], changes: [], editMode: true }));
    const edit = page.getByRole("link", { name: "Edit this site" });
    const tip = page.getByText("Add this to your home screen", { exact: true });
    const heading = page.getByRole("heading", { name: "Waiting for your yes" });
    const [e, t, h] = await Promise.all([edit.boundingBox(), tip.boundingBox(), heading.boundingBox()]);
    expect(e!.y).toBeLessThan(t!.y);
    expect(t!.y).toBeLessThan(h!.y);
    expect(e!.height).toBeGreaterThanOrEqual(44);
    expect(t!.height).toBeGreaterThanOrEqual(44);
    await expect(page.getByText("iPhone: tap Share, then Add to Home Screen.")).toBeHidden();
    for (const state of ["closed", "open"]) {
      if (state === "open") await tip.click();
      const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    }
    await expect(page.getByText("iPhone: tap Share, then Add to Home Screen.")).toBeVisible();
    await expect(page.getByText("Android: open the browser menu, then Add to Home screen or Install.")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test.describe("when the sign-in has run out, in the editor", () => {
  test("it says so plainly and offers Sign in again", async ({ page, context, browserName }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ownerSession(page, context, browserName, undefined, { assets });
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    // Access answers its own page, not JSON, once the sign-in is over.
    await page.route("**/owner/edit/draft", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<html>Sign in</html>" }));
    await changeWords(page, headline(page), isTouch(testInfo), "Words after the sign-in ended");
    const alert = bar.getByRole("alert");
    await expect(alert).toContainText("Your sign-in has run out. Changes you saved before this are kept.");
    const link = alert.getByRole("link", { name: "Sign in again" });
    await expect(link).toHaveAttribute("href", "/owner/edit?to=%2F");
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await axeClean(page);
  });
});
