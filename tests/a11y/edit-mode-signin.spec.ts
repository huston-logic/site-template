import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { siteConfig } from "../../site.config";
import { renderOwnerHome, type PageBase } from "../../worker/editor/owner-page";
import { assets, axeClean, changeWords, startWords, headline, isTouch, ownerSession, TAGS } from "./edit-sheet-support";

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
    await expect(bar.getByText("No changes yet")).toBeVisible();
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

  test("a save the server cut off is not a sign-in that ran out: the words stay, and it can be tried again", async ({ page, context, browserName }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ownerSession(page, context, browserName, undefined, { assets });
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    // Cloudflare answers its own page when a request is stopped (error 1102, a 503), seen on a live site on 2026-12-29.
    const sent: (string | null)[] = [];
    const cut = (times: number, answer: { status: number; body: string } | null) =>
      page.route("**/owner/edit/draft", async (route) => {
        sent.push(await route.request().headerValue("x-hl-request"));
        await (answer === null ? route.abort("connectionreset") : route.fulfill({ status: answer.status, contentType: "text/html", body: answer.body }));
      }, { times });
    await cut(2, { status: 503, body: "<html>Error 1102</html>" });
    const touch = isTouch(testInfo);
    const box = await startWords(page, headline(page), touch);
    if (touch) await box.fill("Words the server cut off");
    else { await page.keyboard.press("Control+A"); await page.keyboard.type("Words the server cut off"); }
    await page.keyboard.press("Enter");
    const says = (text: string) => expect(page.getByText(text).filter({ visible: true }).first()).toBeVisible();
    await says("That took too long to save. Try again.");
    // It was sent once more by itself, as the same request.
    expect(sent).toHaveLength(2);
    expect(sent[0]).toMatch(/^[\w-]{12,}$/);
    expect(sent[1]).toBe(sent[0]);
    await expect(page.getByText("Your sign-in has run out.")).toHaveCount(0);
    await axeClean(page);
    // Another fault of the server's, and no connection at all, each say what they are; and it is still the same request.
    await cut(2, { status: 500, body: "<html>Internal error</html>" });
    await box.press("Enter");
    await says("Something went wrong on our side. Try again.");
    await cut(2, null);
    await box.press("Enter");
    await says("Couldn't reach the site. Check your connection and try again.");
    expect(new Set(sent).size).toBe(1);
    // Nothing typed was lost: the same words are saved by pressing Enter again.
    const saved = page.waitForRequest((request) => request.url().endsWith("/owner/edit/draft"));
    await box.press("Enter");
    expect((await saved).postDataJSON().value).toBe("Words the server cut off");
    await expect(bar.getByText("No changes yet")).toHaveCount(0);
  });

  test("a save that is stopped once is saved by itself, and the owner sees only that it was saved", async ({ page, context, browserName }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ownerSession(page, context, browserName, undefined, { assets });
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await page.route("**/owner/edit/draft", (route) => route.fulfill({ status: 503, contentType: "text/html", body: "<html>Error 1102</html>" }), { times: 1 });
    await changeWords(page, headline(page), isTouch(testInfo), "Words saved the second time");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(page.getByText(/Try again/).filter({ visible: true })).toHaveCount(0);
  });
});
