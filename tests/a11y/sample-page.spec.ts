import { expect, test, type Locator, type Page } from "@playwright/test";
import { SAMPLE_PATH, sampleSite } from "../../src/content/sample-site";
import { assets, axeClean, blocksHydrated, changeWords, expectNoWrites, isTouch, openScreen, openSheet, OTHER_PAGE, ownerSession, pageFiles, press, sheet, watch, webkitHeaders, fromChanges, changeFooterPhone } from "./edit-sheet-support";

// The sample page (docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md, 4.1): a made-up small business the try-it demo
// edits in full. The page is clean for a visitor, the demo starts on it, each kind of thing on it can be changed, and its
// changes stay its own: the site's pages never show them, nor the other way round.
const demoBar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode demo" });
const details = (page: Page): Locator => page.locator('[data-block="business-details"]');
const phoneIn = (host: Locator): Locator => host.locator('[data-hl-f="/phone"]');
const FIXED = /can't be changed/;

async function startDemo(page: Page, path: string): Promise<void> {
  await page.goto(`${path}?try-it`);
  await expect(demoBar(page).getByText("No changes yet")).toBeVisible();
}

test.beforeEach(async ({ page, browserName }) => {
  await webkitHeaders(page, browserName);
});

test("a visitor sees the sample business everywhere, with no error and nothing to fix for accessibility", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(String(error)));
  await page.goto(SAMPLE_PATH, { waitUntil: "networkidle" });
  await expect(page.getByRole("region", { name: "Notice" })).toHaveText(sampleSite.notice.text);
  await expect(page.locator("footer")).toContainText(sampleSite.business.phone);
  await expect(page.locator("footer")).toContainText(sampleSite.business.name);
  await expect(details(page)).toContainText("Monday to Friday");
  await expect(page.locator('[data-block="event-list"] time')).toHaveCount(3);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator("header")).toHaveCount(1);
  await expect(page.locator("main")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveCount(1);
  await axeClean(page);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  expect(problems).toEqual([]);
});

test("on a phone, the open menu and an open answer have nothing to fix for accessibility", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The menu button only exists at phone width.");
  await page.goto(SAMPLE_PATH, { waitUntil: "networkidle" });
  const answer = page.locator('[data-block="faq"] details').first();
  await answer.locator("summary").tap();
  await expect(answer).toHaveAttribute("open", "");
  await axeClean(page);
  const menu = page.locator("header button[aria-expanded]");
  await menu.tap();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("navigation", { name: "Mobile" }).getByRole("link")).toHaveText([/^Home/]);
  await axeClean(page);
});

test("every word and link of the frame is the sample's, and no placeholder shows anywhere", async ({ page }) => {
  await page.goto(SAMPLE_PATH);
  // Every piece of text in the page, shown or not (a closed answer, the closed phone menu), but not the scripts' own data.
  const unfinished = await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const found: string[] = [];
    while (walker.nextNode()) if (!walker.currentNode.parentElement?.closest("script,style") && walker.currentNode.textContent?.includes("[[")) found.push(walker.currentNode.textContent);
    return found;
  });
  expect(unfinished).toEqual([]);
  await expect(page.locator("footer")).toContainText(sampleSite.frame.tagline);
  await expect(page.locator("footer")).toContainText(sampleSite.frame.brandLine);
  const links = await page.locator("header a, footer a").evaluateAll((all) => all.map((link) => link.getAttribute("href") ?? ""));
  const allowed = [SAMPLE_PATH, ...sampleSite.business.social.map((entry) => entry.url)];
  expect(links).toContain(SAMPLE_PATH);
  expect(links.filter((href) => !allowed.includes(href) && !/^(tel|mailto):/.test(href))).toEqual([]);
  await expect(page.locator('[data-block="latest-posts"] article')).toHaveCount(2);
});

test("the demo starts, and each kind of thing opens what can change it", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await startDemo(page, SAMPLE_PATH);
  const things: [string, Locator][] = [
    ["headline", page.locator('[data-block="hero"] [data-hl-f="/title"]')],
    ["photo", page.locator('[data-block="photo-text"] [data-hl-f="/image"]')],
    ["gallery photo", page.locator('[data-block="gallery"] [data-hl-f="/photos/1/image"]')],
    ["question", page.locator('[data-block="faq"] [data-hl-f="/items/0/question"]')],
    ["review", page.locator('[data-block="testimonials"] [data-hl-f="/quote"]').first()],
    ["team member", page.locator('[data-block="team"] [data-hl-f="/name"]').first()],
    ["event", page.locator('[data-block="event-list"] [data-hl-f="/name"]').first()],
    ["video", page.locator('[data-block="video-list"] [data-hl-f="/title"]').first()],
    ["phone number", phoneIn(details(page))],
    ["address", details(page).locator('[data-hl-f="/address/0"]')],
  ];
  for (const [name, thing] of things) {
    await test.step(name, async () => {
      const dlg = await openSheet(page, thing, touch, name === "phone number" ? "Phone number" : undefined);
      await expect(dlg.getByText(FIXED), name).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog.sheet")).toBeHidden();
    });
  }
  expectNoWrites(seen);
});

test("the hours come from the sample business, and a change to them shows on the page", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await startDemo(page, SAMPLE_PATH);
  const hours = details(page).locator('[data-hl-f="/hours"]');
  // A tap on the hours opens the Hours screen.
  await press(hours.locator("dd").first(), touch);
  const view = sheet(page, "Hours");
  await expect(view).toBeVisible();
  await expect(view.getByLabel("Monday opens", { exact: true })).toHaveValue("08:00");
  await expect(view.getByLabel("Saturday closes", { exact: true })).toHaveValue("13:00");
  await view.getByLabel("Saturday closes", { exact: true }).fill("15:00");
  await press(view.getByRole("button", { name: "Save", exact: true }), touch);
  await expect(demoBar(page).getByText("1 change", { exact: true })).toBeVisible();
  await expect(hours.getByText("9 am to 3 pm")).toBeVisible();
});

test("the sample keeps its changes to itself: the site's pages never show them, and the site's never show there", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await startDemo(page, "/");
  const sitePhone = phoneIn(page.locator("footer"));
  const before = await sitePhone.innerText();
  await changeFooterPhone(page, sitePhone, touch, "(555) 010-0111");
  await expect(demoBar(page).getByText("1 change", { exact: true })).toBeVisible();

  await startDemo(page, SAMPLE_PATH);
  await expect(phoneIn(details(page))).toHaveText(sampleSite.business.phone);
  await changeWords(page, phoneIn(details(page)), touch, "(555) 010-0122");
  await expect(demoBar(page).getByText("1 change", { exact: true })).toBeVisible();
  await expect(phoneIn(page.locator("footer"))).toContainText("(555) 010-0122");

  await page.goto("/?try-it");
  await expect(demoBar(page).getByText("1 change", { exact: true })).toBeVisible();
  await expect(sitePhone).toContainText("(555) 010-0111");

  // The sample's own change is still there after the move, and Reset there leaves the site's change alone.
  await page.goto(`${SAMPLE_PATH}?try-it`);
  await expect(phoneIn(details(page))).toHaveText("(555) 010-0122");
  await fromChanges(page, "Reset", touch);
  await expect(demoBar(page).getByText("No changes yet")).toBeVisible();
  await expect(phoneIn(details(page))).toHaveText(sampleSite.business.phone);
  await page.goto("/?try-it");
  await expect(demoBar(page).getByText("1 change", { exact: true })).toBeVisible();

  // Leaving the demo clears both. (startDemo waits for the editor: a key pressed before it has started is lost.)
  await startDemo(page, SAMPLE_PATH);
  await changeWords(page, phoneIn(details(page)), touch, "(555) 010-0133");
  await expect(demoBar(page).getByText("1 change", { exact: true })).toBeVisible();
  await fromChanges(page, "Exit", touch);
  await expect(demoBar(page)).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith("hl-try")))).toEqual([]);
  await startDemo(page, "/");
  await expect(sitePhone).toHaveText(before);
});

test("the sample is a site of one page: it lists itself alone, its search text can change, and it does not own the template's addresses", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const title = page.locator('[data-block="hero"] [data-hl-f="/title"]');
  await startDemo(page, SAMPLE_PATH);
  const pages = await openScreen(page, await openSheet(page, title, touch), "Switch page", touch);
  await expect(pages.getByRole("group", { name: "Your pages" }).getByRole("button")).toHaveText([/^Home/]);
  await press(pages.getByRole("button", { name: /^The line under the title:/ }), touch);
  const form = sheet(page, "This page");
  await expect(form.getByLabel("The line under the title")).toHaveValue(sampleSite.description);
  await form.getByLabel("The line under the title").fill("A description for search that is long enough to be kept, written on the sample.");
  await press(form.getByRole("button", { name: "Save" }), touch);
  await expect(demoBar(page).getByText("1 change", { exact: true })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  const fresh = await openScreen(page, await openSheet(page, title, touch), "New", touch);
  await press(fresh.getByRole("button", { name: "Page", exact: true }), touch);
  const dialog = sheet(page, "New page");
  await dialog.getByLabel("What is the page about?").fill(OTHER_PAGE.path.slice(1));
  await dialog.getByLabel("Title on Google").fill("A page on the sample site");
  await dialog.getByLabel("The line under the title").fill("A page with an address the template has already, but the sample site has not.");
  await press(dialog.getByRole("button", { name: "Make the page" }), touch);
  await expect(page.getByRole("group", { name: "New page, not published" })).toBeVisible();

  // A change on that new page is listed, but never as a link: its address is a real page of the template. It is a button that outlines the words here. The sample's own row says that no page shows it.
  await changeWords(page, page.locator(`[data-hl-page="${OTHER_PAGE.path}"] h1 [data-hl-f], [data-hl-page="${OTHER_PAGE.path}"] h1[data-hl-f]`).first(), touch, "Words on the new page");
  await press(demoBar(page).getByRole("button", { name: /^\d+ changes?$/ }), touch);
  const list = sheet(page, "Your changes");
  await expect(list.getByRole("listitem").filter({ hasText: "Words on the new page" })).toHaveCount(1);
  await expect(list.getByRole("link")).toHaveCount(0);
  await expect(list.getByRole("listitem").filter({ hasText: "Shown on no page. The AI and Google read it." })).toHaveCount(1);
  await press(list.getByRole("listitem").filter({ hasText: "Words on the new page" }).getByRole("button").first(), touch);
  await expect(list).toBeHidden();
  await expect(page.locator("[data-hl-found]")).toHaveText("Words on the new page");
  await expect(page).toHaveURL(new RegExp(`${SAMPLE_PATH}`));
});

test("a signed-in owner's editor leaves the made-up business alone: nothing there can change the site's own details", async ({ page, context, browserName }) => {
  await ownerSession(page, context, browserName, pageFiles(), { assets });
  // The mark a made-up site's page carries on a live site (pageMark's `own`); the sample page itself never ships.
  await page.route(`**${SAMPLE_PATH}`, async (route) => {
    if (!route.request().isNavigationRequest()) return route.fallback();
    const response = await route.fetch();
    const mark = `data-hl-page="${SAMPLE_PATH}"`;
    const html = await response.text();
    expect(html).toContain(mark);
    await route.fulfill({ response, body: html.replace(mark, `${mark} data-hl-own=""`) });
  });
  await page.goto(SAMPLE_PATH);
  await expect(page.getByRole("region", { name: "Edit mode" })).toBeVisible();
  await expect(page.locator("footer")).toContainText(sampleSite.business.phone);
  await expect(page.locator("[data-hl-doc], [data-hl-logo]")).toHaveCount(0);
  await expect(details(page).locator("dl")).toBeVisible();
  await expect(details(page).locator("dl[data-hl-f]")).toHaveCount(0);
});

test("on a made-up business's page a signed-in owner is not offered the screens that change the whole site", async ({ page, context, browserName }) => {
  const touch = isTouch(test.info());
  await ownerSession(page, context, browserName, pageFiles(), { assets });
  // Home, marked as a page of its own as a live site's sample page is: it has a page file, so its words can be changed.
  await page.route("**/*", async (route) => {
    if (!route.request().isNavigationRequest()) return route.fallback();
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('data-hl-page="/"', 'data-hl-page="/" data-hl-own=""') });
  });
  const sent: string[] = [];
  page.on("request", (request) => void (/\/owner\/edit\/(closure|nudges)/.test(request.url()) && sent.push(request.url())));
  await page.goto("/");
  await press(page.getByRole("region", { name: "Edit mode" }).getByRole("button", { name: "Quick changes" }), touch);
  const quick = sheet(page, "What do you want to do?");
  await expect(quick.getByRole("button", { name: "Fix or change some words" })).toBeVisible();
  const more = quick.getByRole("button", { name: "More things you can do" });
  if ((await more.count()) > 0) await press(more, touch);
  await expect(quick.getByRole("button", { name: "Switch page" })).toBeVisible();
  for (const name of [/closed or have different hours/, /regular hours/, /announcement/, /phone, email or address/, /social media/, /towns or areas/, /logo, colors/, /^Business/, /^Style/]) {
    await expect(quick.getByRole("button", { name })).toHaveCount(0);
  }
  // A sentence about a day off is not read as this site's own closure.
  const box = quick.getByRole("textbox").first();
  await box.fill("We are closed next Friday");
  await box.press("Enter");
  await expect(quick.getByText(/^Done: /)).toHaveCount(0);
  expect(sent).toEqual([]);
});

test("Tap to change finds room on the next headline when the first has none", async ({ page, context, browserName }) => {
  await ownerSession(page, context, browserName, pageFiles(), { assets });
  // On a phone's width, where the words leave the least room.
  await page.setViewportSize({ width: 390, height: 844 });
  // A headline on two lines, as a site's own hero may have it: words close above the first line, and the second line close below it.
  await page.route("**/owner/edit/editor.js", async (route) => {
    await page.waitForFunction(blocksHydrated);
    await page.evaluate(() => {
      const first = document.querySelector<HTMLElement>("main h1[data-hl-f]");
      if (!first) return;
      const FULL = "margin:0;max-width:none;white-space:nowrap;overflow:hidden;line-height:0.8";
      const line = (pointer: string, text: string, id: string): HTMLElement => {
        const node = document.createElement("p");
        node.setAttribute("data-hl-f", pointer);
        node.className = first.className;
        node.style.cssText = FULL;
        node.id = id;
        node.textContent = text;
        return node;
      };
      const long = "Close words that fill the whole of the line, from its one side to its other side, and then once more, however wide the window is";
      first.style.cssText = FULL;
      first.textContent = long;
      first.before(line("/intro", long, "above"));
      const below = line(first.getAttribute("data-hl-f") ?? "", "The second line", "second-line");
      below.style.marginBottom = "80px";
      first.after(below);
    });
    await route.fallback();
  });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Edit mode" }).getByRole("button", { name: "Quick changes" })).toBeVisible({ timeout: 15_000 });
  const ring = page.locator(".hintring");
  await expect(ring).toBeVisible();
  test.skip((await page.locator("#second-line").count()) === 0, "This site's own headline is not one h1; its first visit is held by edit-mode-sheet.spec.ts.");
  const label = ring.getByText("Tap to change");
  await expect(label).toBeVisible();
  const second = (await page.locator("#second-line").boundingBox())!;
  expect(Math.abs((await ring.boundingBox())!.y + 8 - second.y)).toBeLessThanOrEqual(2);
  expect((await label.boundingBox())!.y).toBeGreaterThan(second.y - 20);
});
