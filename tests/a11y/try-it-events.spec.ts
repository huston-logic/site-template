import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, expectNoWrites, expectShortened, headline, HEADLINE, HEADLINE_RAW, sheet, watch, webkitHeaders, openAsk } from "./edit-sheet-support";

// Try-it mode, build 10 (V2, A1) at 390 wide, no sign-in, with the demo AI off: the fourth sample ask builds a new Events page with three
// sample events in the tab, then offers three choices; every sample's first change is scrolled to and outlined before it changes, and a
// note steps through the changes. Nothing is sent, nothing is saved.
const EVENTS = "Make me an events page tied to my calendar";

test.describe("the demo's events sample and show what changed, at 390 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });

  const note = (page: Page): Locator => page.getByRole("region", { name: "What changed" });

  const touchOf = (testInfo: { project: { name: string } }): boolean => testInfo.project.name !== "desktop";

  test("the fourth sample is in the sample group, said back in two parts, and Build lands a new Events page with three sample events as one Undo step", async ({ page }, testInfo) => {
    const touch = touchOf(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openAsk(page, headline(page), touch);
    const sample = ask.getByRole("button", { name: new RegExp("^" + EVENTS + " ?Sample$") });
    await expect(sample).toBeVisible();
    expect((await sample.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await activate(page, sample, touch);
    const say = sheet(page, "Sample answer");
    await expect(say.getByText("Here is what I think you want:")).toBeVisible();
    await expect(say.getByText("I can build the events page now.")).toBeVisible();
    await expect(say.getByText("Connecting your calendar needs a one-time setup with Huston Logic.")).toBeVisible();
    await expect(say.getByText("The page uses 5 of your asks. Build it?")).toBeVisible();
    await axeClean(page);
    await activate(page, say.getByRole("button", { name: "Build", exact: true }), touch);

    // The page is drawn in this tab with its events list, three sample events, the note and the three choices.
    const changed = note(page);
    await expect(changed).toBeVisible();
    // Real words, as the editor itself gives an ask's section, never the design's example words.
    await expect(page.getByRole("heading", { name: "What is coming up" })).toBeVisible();
    await expect(page.getByText("Open evenings and workshops at the shop.")).toBeVisible();
    await expect(page.getByText(/A short heading that introduces|A sentence about what is coming up/)).toHaveCount(0);
    for (const name of ["Open evening", "Saturday workshop", "Spring showcase"]) await expect(page.getByRole("heading", { name })).toBeVisible();
    for (const name of ["Add my events myself", "Send to a person", "Drop it", "Undo", "Done"]) {
      await expect(changed.getByRole("button", { name, exact: true })).toBeVisible();
      expect((await changed.getByRole("button", { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(bar.getByText(/\d+ changes?/)).toBeVisible();
    await expect(bar.getByRole("button", { name: /^Undo: \d+ changes you asked for$/ })).toBeVisible();
    await axeClean(page);

    // Send to a person says nothing is sent.
    await activate(page, changed.getByRole("button", { name: "Send to a person", exact: true }), touch);
    const person = sheet(page, "Send to a person");
    await activate(page, person.getByRole("button", { name: "Send to a person", exact: true }), touch);
    await expect(person.getByRole("status")).toHaveText("Nothing was sent, because this is a demo. On your own site, this sends your request to Huston Logic.");
    await activate(page, person.getByRole("button", { name: "Close", exact: true }), touch);

    // Add my events myself opens New on the events list.
    const before = await bar.getByRole("button", { name: /^\d+ changes?$/ }).innerText();
    await activate(page, changed.getByRole("button", { name: "Add my events myself", exact: true }), touch);
    const news = sheet(page, "New");
    await expect(news).toBeVisible();
    await activate(page, news.getByRole("button", { name: "Add an event", exact: true }), touch);
    const form = sheet(page, "Add an event");
    await expect(form.getByLabel("Name")).toBeFocused();
    await form.getByLabel("Name").fill("Pottery night");
    await form.getByLabel("Day", { exact: true }).fill("2099-06-05");
    await form.getByLabel("Starts (optional)", { exact: true }).fill("19:00");
    await form.getByLabel("Description (optional)", { exact: true }).fill("Bring a friend and make a bowl.");
    await activate(page, form.getByRole("button", { name: "Save", exact: true }), touch);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await bar.getByRole("button", { name: /^\d+ changes?$/ }).innerText()).not.toBe(before);

    // Drop it is one Undo step for the build (the added event goes first, then the build).
    await activate(page, changed.getByRole("button", { name: "Drop it", exact: true }), touch);
    expectNoWrites(seen);
  });

  test("Drop it pressed in the very tick the note is drawn takes the build back", async ({ page }, testInfo) => {
    const touch = touchOf(testInfo);
    await page.addInitScript(() => {
      const base = Element.prototype.appendChild;
      Element.prototype.appendChild = function <T extends Node>(node: T): T {
        const added = base.call(this, node) as T;
        if (node instanceof HTMLButtonElement && node.textContent === "Drop it") queueMicrotask(() => node.click());
        return added;
      };
    });
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openAsk(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: new RegExp("^" + EVENTS) }), touch);
    const loaded = page.waitForEvent("load");
    await activate(page, sheet(page, "Sample answer").getByRole("button", { name: "Build", exact: true }), touch);
    await loaded;
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Open evening" })).toHaveCount(0);
  });

  test("Drop it takes the whole build back in one step", async ({ page }, testInfo) => {
    const touch = touchOf(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openAsk(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: new RegExp("^" + EVENTS) }), touch);
    await activate(page, sheet(page, "Sample answer").getByRole("button", { name: "Build", exact: true }), touch);
    await expect(note(page)).toBeVisible();
    // The new page goes, so the demo loads the page it came from again: wait for that load, which a busy computer can make slow.
    const loaded = page.waitForEvent("load");
    await activate(page, note(page).getByRole("button", { name: "Drop it", exact: true }), touch);
    await loaded;
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Open evening" })).toHaveCount(0);
  });

  test("Drop it is not lost when a closed sheet's step back in the browser's history lands while the page loads again", async ({ page }, testInfo) => {
    const touch = touchOf(testInfo);
    // The step back is held until Drop it is pressed, just before the page loads again, and that load is slow: a busy computer does the same.
    await page.addInitScript(() => {
      const back = History.prototype.back;
      let held: (() => void) | null = null;
      History.prototype.back = function () { held = () => back.call(this); };
      document.addEventListener("click", (event) => {
        const pressed = event.composedPath()[0];
        if (held && pressed instanceof HTMLElement && pressed.textContent === "Drop it") window.setTimeout(held, 0);
      }, true);
    });
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openAsk(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: new RegExp("^" + EVENTS) }), touch);
    await activate(page, sheet(page, "Sample answer").getByRole("button", { name: "Build", exact: true }), touch);
    await expect(note(page)).toBeVisible();
    await page.route((url) => url.pathname === "/", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      // A load that was put an end to has nobody left to answer.
      await route.fallback().catch(() => undefined);
    });
    const loaded = page.waitForEvent("load");
    await activate(page, note(page).getByRole("button", { name: "Drop it", exact: true }), touch);
    await loaded;
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Open evening" })).toHaveCount(0);
  });

  test("the medium sample outlines and scrolls to its first change before it changes, then the note steps through each and Undo takes it back", async ({ page }, testInfo) => {
    const touch = touchOf(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const original = await headline(page).innerText();
    const ask = await openAsk(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: /^Make the whole page friendlier/ }), touch);
    // The page is scrolled away from the changes when Build is pressed; the page records what happens to the headline.
    await page.evaluate((headlineSelector) => {
      window.scrollTo(0, document.body.scrollHeight);
      const node = document.querySelector(headlineSelector) as HTMLElement;
      const seen: string[] = ((window as unknown as { __order: string[] }).__order = []);
      new MutationObserver(() => {
        if (node.hasAttribute("data-hl-found") && !seen.includes("outlined")) seen.push("outlined");
        if (node.textContent === "Welcome. Glad you're here." && !seen.includes("changed")) seen.push("changed");
      }).observe(node, { attributes: true, childList: true, characterData: true, subtree: true });
    }, HEADLINE.selector);
    await activate(page, sheet(page, "Sample answer").getByRole("button", { name: "Build", exact: true }), touch);
    await expect(headline(page)).toHaveText("Welcome. Glad you're here.");
    expect(await page.evaluate(() => (window as unknown as { __order: string[] }).__order.slice(0, 2))).toEqual(["outlined", "changed"]);
    await expect(headline(page)).toBeInViewport();
    const changed = note(page);
    await expect(changed.getByText(/^Changed: .* \(1 of \d\)$/)).toBeVisible();
    const next = changed.getByRole("button", { name: /^Next change \(2 of \d\)$/ });
    await expect(next).toBeVisible();
    await axeClean(page);
    await activate(page, next, touch);
    await expect(changed.getByText(/^Changed: .* \(2 of \d\)$/)).toBeVisible();
    // The keyboard stays on the note after the pressed button is replaced.
    await expect(changed.locator(":focus")).toHaveCount(1);
    const found = page.locator("[data-hl-found]");
    await expect(found).toHaveCount(1);
    await expect(found).toBeInViewport();
    await activate(page, changed.getByRole("button", { name: "Undo", exact: true }), touch);
    await expect(headline(page)).toHaveText(original);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await expect(note(page)).toHaveCount(0);
  });

  test("with reduced motion nothing fades, and the scroll, outline and note stay", async ({ page }, testInfo) => {
    const touch = touchOf(testInfo);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?try-it");
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
    await page.evaluate((headlineSelector) => {
      const node = document.querySelector(headlineSelector) as HTMLElement;
      const seen: string[] = ((window as unknown as { __fades: string[] }).__fades = []);
      new MutationObserver(() => seen.push(node.style.opacity)).observe(node, { attributes: true, attributeFilter: ["style"] });
    }, HEADLINE.selector);
    const ask = await openAsk(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: /^Make this headline shorter/ }), touch);
    await expectShortened(headline(page), HEADLINE_RAW);
    await expect(note(page).getByText(/^Changed: /)).toBeVisible();
    await expect(headline(page)).toHaveAttribute("data-hl-found", "");
    expect(await page.evaluate(() => (window as unknown as { __fades: string[] }).__fades)).toEqual([]);
  });

  test("with motion allowed the old words fade to the new", async ({ page }, testInfo) => {
    const touch = touchOf(testInfo);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/?try-it");
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
    await page.evaluate((headlineSelector) => {
      const node = document.querySelector(headlineSelector) as HTMLElement;
      const seen: string[] = ((window as unknown as { __fades: string[] }).__fades = []);
      new MutationObserver(() => seen.push(node.style.opacity)).observe(node, { attributes: true, attributeFilter: ["style"] });
    }, HEADLINE.selector);
    const ask = await openAsk(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: /^Make this headline shorter/ }), touch);
    await expectShortened(headline(page), HEADLINE_RAW);
    await expect(note(page).getByText(/^Changed: /)).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __fades: string[] }).__fades)).toContain("0");
  });
});
