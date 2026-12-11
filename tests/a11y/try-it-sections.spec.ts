import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Request } from "@playwright/test";

// Sections in try-it mode (docs/superpowers/specs/2026-12-10-edit-mode-build-4-design.md, S11), at phone width: add a section from
// the picker, move it, remove one and take it back, make a new page and go back, and Reset puts the page back. Nothing here is
// signed in, and the only requests besides the site's own are GETs of static files under /_try-it/.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

async function axeClean(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

function watch(page: Page): Request[] {
  const seen: Request[] = [];
  page.on("request", (request) => seen.push(request));
  return seen;
}

/** The order of the page's sections, by their block type. */
const order = (page: Page): Promise<string[]> => page.locator("[data-hl-page] > [data-hl-b]").evaluateAll((nodes) => nodes.filter((n) => getComputedStyle(n).display !== "none").map((n) => n.getAttribute("data-block") ?? ""));

test.describe("sections in try-it mode, at 390 wide", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test("add a section from the picker, move it, remove one and take it back, then Reset", async ({ page }) => {
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const before = await order(page);
    expect(before[0]).toBe("hero");
    expect(before[before.length - 1]).toBe("closing-cta");

    // Every section has a bar; the top one cannot move or go, and says why.
    const top = page.getByRole("group", { name: /^Section 1 of \d+: Hero$/ });
    await expect(top).toBeVisible();
    await expect(top.getByRole("button", { name: "Remove: Hero" })).toHaveAttribute("aria-disabled", "true");
    await expect(top.getByText("This is the top of the page.", { exact: false }).first()).toBeVisible();
    await axeClean(page);

    // Add a section after the second one.
    const second = page.getByRole("group", { name: /^Section 2 of \d+: / });
    const secondName = ((await second.getAttribute("aria-label")) ?? "").replace(/^Section 2 of \d+: /, "");
    const add = page.getByRole("button", { name: `Add a section after ${secondName}` });
    await add.click();
    const picker = page.getByRole("dialog", { name: "Add a section" });
    await expect(picker).toBeVisible();
    await expect(picker.getByRole("button", { name: /^Questions and answers/ })).toBeVisible();
    await axeClean(page);
    await picker.getByRole("button", { name: /^Questions and answers/ }).click();
    await expect(picker).toHaveCount(0);

    const faqBar = page.getByRole("group", { name: /^Section 3 of \d+: Questions and answers$/ });
    await expect(faqBar).toBeVisible();
    await expect(faqBar.getByText("New section, not published")).toBeVisible();
    await expect(faqBar.locator(".lab")).toBeFocused();
    await expect(bar.getByText("Added Questions and answers, not published")).toBeAttached();
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    expect(await order(page)).toEqual([...before.slice(0, 2), "faq", ...before.slice(2)]);
    await expect(page.locator('[data-hl-sect="new"]')).toHaveCount(1);
    await axeClean(page);

    // Move it up: focus stays on its Move up control, and the move is announced.
    const up = faqBar.getByRole("button", { name: "Move up: Questions and answers" });
    await up.click();
    await expect(bar.getByText(/^Moved Questions and answers up, now section 2 of \d+$/)).toBeAttached();
    await expect(page.getByRole("group", { name: /^Section 2 of \d+: Questions and answers$/ }).getByRole("button", { name: "Move up: Questions and answers" })).toBeFocused();
    expect(await order(page)).toEqual([before[0], "faq", ...before.slice(1)]);
    // A section added in this draft and then moved is still one change.
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await axeClean(page);

    // The section under the top one cannot go higher, and says why instead of doing nothing.
    const faqUp = page.getByRole("button", { name: "Move up: Questions and answers" });
    await expect(faqUp).toHaveAttribute("aria-disabled", "true");
    await faqUp.click({ force: true });
    await expect(bar.getByText("Nothing can go above the top section.")).toBeAttached();

    // Remove one, then take it back.
    const lastBefore = page.getByRole("group", { name: new RegExp(`^Section \\d+ of \\d+: ${secondName}$`) });
    await lastBefore.getByRole("button", { name: `Remove: ${secondName}` }).click();
    const gone = page.getByRole("group", { name: `Section removed, not published: ${secondName}` });
    await expect(gone).toBeVisible();
    await expect(gone.getByRole("button", { name: `Take back: ${secondName}` })).toBeFocused();
    await expect(page.locator('[data-hl-sect="removed"]')).toHaveCount(1);
    await expect(bar.getByText("2 changes, only in this tab")).toBeVisible();
    expect(await order(page)).not.toContain(before[1]);
    await axeClean(page);
    await gone.getByRole("button", { name: `Take back: ${secondName}` }).click();
    await expect(page.locator('[data-hl-sect="removed"]')).toHaveCount(0);
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    expect(await order(page)).toContain(before[1]);

    // Reset reloads the page as it was.
    await Promise.all([page.waitForEvent("load"), bar.getByRole("button", { name: "Reset" }).click()]);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    expect(await order(page)).toEqual(before);
    await expect(page.locator("[data-hl-sect]")).toHaveCount(0);

    const outside = seen.filter((r) => {
      const url = new URL(r.url());
      return url.origin !== new URL(page.url()).origin || url.pathname.startsWith("/owner/") || url.pathname.startsWith("/api/");
    });
    expect(outside.map((r) => r.url())).toEqual([]);
    expect(seen.filter((r) => r.method() !== "GET" && r.method() !== "HEAD").map((r) => `${r.method()} ${r.url()}`)).toEqual([]);
    expect(seen.some((r) => new URL(r.url()).pathname === "/_try-it/sections.json")).toBe(true);
  });

  test("a new page is drawn in place with a Back button, and takes a section", async ({ page }) => {
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await bar.getByRole("button", { name: "New page" }).click();
    const dialog = page.getByRole("dialog", { name: "New page" });
    await expect(dialog).toBeVisible();
    await axeClean(page);

    // A name that is the site's own address, and a bad description, are refused in words.
    await dialog.getByLabel("Page name").fill("Owner");
    await dialog.getByLabel("Title for search (max 60)").fill("Owner page");
    await dialog.getByLabel("Description for search (50 to 160)").fill("Too short");
    await dialog.getByRole("button", { name: "Make the page" }).click();
    await expect(dialog.getByRole("alert")).toContainText("50 to 160");
    await dialog.getByLabel("Description for search (50 to 160)").fill("A page about the way we work together, with the steps from the first call to the finished job.");
    await dialog.getByRole("button", { name: "Make the page" }).click();
    await expect(dialog.getByRole("alert")).toContainText("used by the site already");

    // An address that is already a page is refused too.
    await dialog.getByLabel("Page name").fill("About");
    await dialog.getByRole("button", { name: "Make the page" }).click();
    await expect(dialog.getByRole("alert")).toContainText("already have a page with that address");

    await dialog.getByLabel("Page name").fill("Our process");
    await dialog.getByLabel("Show it in the menu").check();
    await dialog.getByRole("button", { name: "Make the page" }).click();
    await expect(dialog).toHaveCount(0);

    const note = page.getByRole("group", { name: "New page, not published" });
    await expect(note).toBeVisible();
    await expect(note.getByRole("button", { name: "Back" })).toBeVisible();
    await expect(page.locator('[data-hl-page="/our-process"] [data-block="hero"]')).toBeVisible();
    await expect(page.locator('[data-hl-page="/our-process"] [data-block="hero"] [data-hl-f="/title"]')).toHaveText("Our process");
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await expect(bar.getByRole("button", { name: "Open new page: Our process" })).toBeVisible();

    await page.getByRole("button", { name: "Add a section after Hero" }).click();
    const picker = page.getByRole("dialog", { name: "Add a section" });
    await picker.getByRole("button", { name: /^Questions and answers/ }).click();
    await expect(page.getByRole("group", { name: /^Section 2 of 2: Questions and answers$/ })).toBeVisible();
    await expect(page.locator('[data-hl-page="/our-process"] [data-block="faq"]')).toBeVisible();
    await axeClean(page);

    await note.getByRole("button", { name: "Back" }).click();
    await expect(page.locator('[data-hl-page="/our-process"]')).toHaveCount(0);
    await expect(page.locator('[data-hl-page="/"] [data-block="hero"]')).toBeVisible();
    // A new page counts as one change, with its sections, as the Worker counts it (spec S7).
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
  });
});
