import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, fromChanges, isTouch, press, sheet, typingBox } from "./edit-sheet-support";

// The last round of Edit mode build 12: where focus goes, what covers it, and what Enter does. The same cases in the owner's editor
// (edit-mode-reach.spec.ts) and in the demo (try-it-reach.spec.ts), on a phone and at 1280 wide.
export const editBar = (page: Page): Locator => page.getByRole("region", { name: /^Edit mode/ });
export const TYPES = ["faq", "price-list", "closing-cta"] as const;
export const DROP = "Not saved yet. Fix this, or leave again to drop it.";

export interface Focused { name: string; tag: string; ring: boolean; covered: string }
/** What has the focus, through the editor's own roots: its words, whether a ring shows on it, and what of the editor's lies over it. */
export const focused = (page: Page): Promise<Focused> =>
  page.evaluate(() => {
    let at: Element | null = document.activeElement;
    while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
    if (!at || at === document.body || at === document.documentElement) return { name: "", tag: "BODY", ring: false, covered: "" };
    const style = getComputedStyle(at);
    const r = at.getBoundingClientRect();
    const root = document.getElementById("hl-edit-host")!.shadowRoot!;
    let covered = "";
    if (!root.contains(at)) {
      for (const over of root.querySelectorAll(".bar, .over > *, .nudge > *")) {
        const o = over.getBoundingClientRect();
        if (o.width > 2 && o.height > 2 && o.top < r.bottom - 1 && o.bottom > r.top + 1 && o.left < r.right - 1 && o.right > r.left + 1) covered = `${over.className}: ${over.textContent}`.slice(0, 80);
      }
    }
    return { name: (at.getAttribute("aria-label") ?? at.textContent ?? "").trim().slice(0, 80), tag: at.tagName, ring: r.width > 10 && r.height > 10 && ((style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2) || style.boxShadow !== "none"), covered };
  });
const closed = async (page: Page): Promise<void> => expect(page.locator("dialog[open]")).toHaveCount(0);
const field = (page: Page, block: string, pointer: string): Locator => page.locator(`[data-block="${block}"] [data-hl-f="${pointer}"]`).first();
const byKey = async (page: Page, target: Locator): Promise<void> => { await target.focus(); await page.keyboard.press("Enter"); };
async function announcementScreen(page: Page, touch: boolean): Promise<Locator> {
  await activate(page, editBar(page).getByRole("button", { name: "Quick changes", exact: true }), touch);
  await activate(page, sheet(page).locator('[data-act="job-announcement"]'), touch);
  await expect(sheet(page, "Announcement")).toBeVisible();
  return sheet(page, "Announcement");
}

export function reachCases(mode: { open: (page: Page, browserName: string) => Promise<void>; publish: (page: Page) => Promise<void>; lands: string; changed: RegExp }): void {
  test.beforeEach(async ({ page, browserName }, testInfo) => {
    await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    await mode.open(page, browserName);
    await expect(editBar(page)).toContainText("No changes yet");
  });

  test("by keyboard, focus is never lost: after publishing, after Undo and after a pointing job it is on a button with a ring", async ({ page }, testInfo) => {
    const heading = field(page, "faq", "/heading");
    await byKey(page, heading);
    await typingBox(page, isTouch(testInfo));
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("Good questions");
    await page.keyboard.press("Enter");
    await expect(editBar(page).getByRole("button", { name: "1 change", exact: true })).toBeVisible();
    await byKey(page, editBar(page).getByRole("button", { name: /^Undo/ }));
    await expect(editBar(page).getByRole("button", { name: /^Undo/ })).toBeHidden();
    await expect.poll(() => focused(page)).toMatchObject({ tag: "BUTTON", ring: true });
    await byKey(page, editBar(page).getByRole("button", { name: "Quick changes", exact: true }));
    const job = sheet(page).locator('[data-act="job-fix-words"]');
    await byKey(page, job);
    await closed(page);
    expect((await focused(page)).ring).toBe(true);
    await byKey(page, heading);
    await typingBox(page, isTouch(testInfo));
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("More good questions");
    await page.keyboard.press("Enter");
    await byKey(page, editBar(page).getByRole("button", { name: "Publish", exact: true }));
    await mode.publish(page);
    await closed(page);
    await expect.poll(() => focused(page)).toMatchObject({ name: mode.lands, ring: true });
  });

  test("a line above the bar has its own room: nothing Tab reaches is under it", async ({ page }, testInfo) => {
    test.slow();
    const touch = isTouch(testInfo);
    await byKey(page, field(page, "faq", "/heading"));
    await typingBox(page, touch);
    await page.keyboard.type(" and more");
    await page.keyboard.press("Enter");
    await fromChanges(page, "Show before", touch);
    await expect(page.getByText("Showing your site as it was.")).toBeVisible();
    const room = (): Promise<{ need: number; pad: number; body: number }> => page.evaluate(() => {
      const root = document.getElementById("hl-edit-host")!.shadowRoot!;
      const over = [...root.querySelectorAll(".over > *")].filter((n) => n.getBoundingClientRect().height > 2);
      const top = Math.min(root.querySelector(".bar")!.getBoundingClientRect().top, ...over.map((n) => n.getBoundingClientRect().top));
      return { need: Math.round(innerHeight - top), pad: parseFloat(document.documentElement.style.scrollPaddingBottom), body: parseFloat(document.body.style.paddingBottom) };
    });
    const withLine = await room();
    expect(withLine.pad).toBeGreaterThanOrEqual(withLine.need);
    expect(withLine.body).toBeGreaterThanOrEqual(withLine.need);
    await page.evaluate(() => { window.scrollTo(0, 0); (document.activeElement as HTMLElement | null)?.blur(); });
    await field(page, "hero", "/title").focus();
    for (let i = 0; i < 45; i += 1) {
      await page.keyboard.press("Tab");
      const at = await focused(page);
      expect(at.covered, `stop ${i + 1}, ${at.name}`).toBe("");
    }
    await activate(page, editBar(page).getByRole("button", { name: "Show my changes" }), touch);
    await expect.poll(async () => (await room()).pad).toBeLessThan(withLine.pad);
  });

  test("a value that cannot be saved is said once, and the second try leaves: the announcement, by every way out", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const outs: [string, () => Promise<void>][] = [
      ["Close", () => press(sheet(page).getByRole("button", { name: "Close", exact: true }), touch)],
      ["Escape", () => page.keyboard.press("Escape")],
      ["the browser's Back", () => page.evaluate(() => history.back())],
      ["a tap outside", () => (touch ? page.touchscreen.tap(195, 6) : page.mouse.click(300, 6))],
    ];
    // There must be words to clear: the rig's site has none until they are saved.
    const first = await announcementScreen(page, touch);
    const before = await first.getByLabel("Words").inputValue();
    if (before === "") {
      await first.getByLabel("Words").fill("Open late on Thursdays");
      await activate(page, first.getByRole("button", { name: "Save", exact: true }), touch);
      await expect(first.getByText("Saved, not published.", { exact: true })).toBeVisible();
    }
    await page.keyboard.press("Escape");
    await closed(page);
    const count = async (): Promise<string> => /No changes yet|\d+ changes?/.exec(await editBar(page).innerText())![0];
    const had = await count();
    for (const [name, leave] of outs) {
      const view = await announcementScreen(page, touch);
      const words = view.getByLabel("Words");
      const was = await words.inputValue();
      await words.fill("");
      await leave();
      await expect(view.getByRole("alert").filter({ hasText: DROP }), name).toBeVisible();
      await expect(words, name).toBeFocused();
      await expect(words).toHaveAttribute("aria-invalid", "true");
      if (name === "Close") await axeClean(page);
      // Changed again, it is a new first try.
      await words.fill("   ");
      await leave();
      await expect(view, name).toBeVisible();
      await leave();
      await expect(view, name).toBeHidden();
      // A tap outside goes on to what is under it.
      await page.keyboard.press("Escape");
      await closed(page);
      expect(await count(), name).toBe(had);
      const again = await announcementScreen(page, touch);
      await expect(again.getByLabel("Words"), name).toHaveValue(was);
      await page.keyboard.press("Escape");
      await closed(page);
    }
  });

  test("the first Tab stop is the way to the bar, seen only while it has the focus", async ({ page }) => {
    await page.evaluate(() => { window.scrollTo(0, 0); (document.activeElement as HTMLElement | null)?.blur(); });
    const skip = page.getByRole("button", { name: "Go to the editing bar", exact: true });
    expect((await skip.boundingBox())!.width).toBeLessThan(3);
    // From the very top of the page.
    await page.evaluate(() => { document.body.setAttribute("tabindex", "-1"); document.body.focus(); document.body.removeAttribute("tabindex"); });
    await page.keyboard.press("Tab");
    await expect(skip).toBeFocused();
    expect((await focused(page)).ring).toBe(true);
    expect((await skip.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await skip.evaluate((node) => (node.getRootNode() as ShadowRoot).host.hasAttribute("data-hl-strip"))).toBe(true);
    await axeClean(page);
    await page.keyboard.press("Enter");
    await expect(editBar(page).getByRole("button", { name: "Quick changes", exact: true })).toBeFocused();
    await expect(skip).not.toBeFocused();
  });

  test("the letters left are read with the words being typed in place, and a changed thing reads as the saved line does", async ({ page }, testInfo) => {
    const heading = field(page, "faq", "/heading");
    await byKey(page, heading);
    const box = await typingBox(page, isTouch(testInfo));
    await expect(box).toHaveAccessibleDescription(/\d+ letters left/);
    await page.keyboard.type(" and more");
    const left = Number(/(\d+) letters left/.exec((await page.getByText(/^\d+ letters left$/).filter({ visible: true }).first().innerText()))![1]);
    await expect(box).toHaveAccessibleDescription(new RegExp(`${left} letters left`));
    await page.keyboard.press("Enter");
    await expect(heading).toHaveAccessibleDescription(mode.changed);
  });

  test("a change in an item goes by the item's own words, and no handle lies on a price or on words", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const price = field(page, "price-list", "/items/0/price");
    const name = (await field(page, "price-list", "/items/0/name").innerText()).trim();
    for (const size of touch ? [{ width: 390, height: 844 }] : [{ width: 1280, height: 800 }]) {
      await page.setViewportSize(size);
      const over = await page.evaluate(() => {
        const out: string[] = [];
        for (const host of document.querySelectorAll('[data-hl-strip="options"]')) {
          const pill = host.shadowRoot!.querySelector("button span")!.getBoundingClientRect();
          const wrap = host.closest("[data-hl-b]")!;
          for (const mark of wrap.querySelectorAll("[data-hl-f]")) {
            const range = document.createRange();
            range.selectNodeContents(mark);
            for (const r of range.getClientRects()) if (r.width > 1 && r.left < pill.right - 1 && r.right > pill.left + 1 && r.top + r.height * 0.15 < pill.bottom && r.bottom - r.height * 0.15 > pill.top) out.push(`${mark.textContent}`);
          }
        }
        return out;
      });
      expect(over).toEqual([]);
    }
    await byKey(page, price);
    await sheet(page).getByRole("textbox").first().fill("9");
    await page.keyboard.press("Enter");
    const yes = sheet(page).getByRole("button", { name: /^Yes, / });
    if (await yes.isVisible()) await yes.press("Enter");
    await closed(page);
    await activate(page, editBar(page).getByRole("button", { name: "1 change", exact: true }), touch);
    await expect(sheet(page, "Your changes").getByText(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}, price: `))).toBeVisible();
  });

  test("Enter does what a tap does, and a button or a link is one stop", async ({ page }) => {
    const label = field(page, "closing-cta", "/action/label");
    const link = page.locator('[data-block="closing-cta"] a[href]').filter({ has: page.locator('[data-hl-f="/action/label"]') }).first();
    await expect(label).toHaveAttribute("tabindex", "-1");
    await expect(link).toHaveAccessibleDescription(/Press Enter to change this/);
    for (const key of ["Enter", " "]) {
      await link.focus();
      const href = page.url();
      await page.keyboard.press(key);
      await expect(page.locator("[contenteditable=true]")).toBeFocused();
      expect(page.url()).toBe(href);
      await page.keyboard.press("Escape");
      await expect(page.locator("[contenteditable=true]")).toHaveCount(0);
      await expect(link).toBeFocused();
      // The count of the letters goes with the typing.
      await expect(label).not.toHaveAttribute("aria-describedby", /./);
    }
    // The browser's own shortcut for a link is left alone.
    expect(await link.evaluate((node) => {
      let left = false;
      addEventListener("click", (event) => { left = !event.defaultPrevented; event.preventDefault(); }, { once: true });
      node.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true, detail: 0 }));
      return left;
    })).toBe(true);
    await expect(page.locator("dialog[open], [contenteditable=true]")).toHaveCount(0);
    await axeClean(page);
  });
}

/** The same on the sample page, whose hours, team and questions a wide screen shows beside the panel. */
export function wideCases(open: (page: Page, browserName: string) => Promise<void>): void {
  test("the phone and the email in the page are one stop each, and Enter opens their words", async ({ page, browserName }, testInfo) => {
    await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    await open(page, browserName);
    for (const [scheme, pointer] of [["tel:", "/phone"], ["mailto:", "/email"]] as const) {
      const link = page.locator(`[data-block="business-details"] a[href^="${scheme}"]`).first();
      await expect(field(page, "business-details", pointer)).toHaveAttribute("tabindex", "-1");
      await link.focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("[contenteditable=true]")).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(link).toBeFocused();
    }
    await axeClean(page);
  });

  test("the hours have a name when the keyboard reaches them", async ({ page, browserName }) => {
    await open(page, browserName);
    const hours = field(page, "business-details", "/hours");
    await expect(page.getByRole("group", { name: "Opening hours", exact: true })).toHaveCount(1);
    await expect(hours).toHaveAttribute("role", "group");
    await hours.focus();
    await axeClean(page);
  });

  test("on a wide screen the thing being changed stays in sight, below the site's bar", async ({ page, browserName }, testInfo) => {
    test.skip(isTouch(testInfo), "the side panel is for a wide screen");
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, browserName);
    for (const [width, height] of [[1280, 800], [1440, 900]] as const) {
      await page.setViewportSize({ width, height });
      for (const [block, pointer] of [["business-details", "/hours"], ["team", "/photo"], ["photo-text", "/image"]] as const) {
        const thing = field(page, block, pointer);
        // The rig has a file for the business only: there the rest of the sample is no thing to change.
        if ((await thing.count()) === 0 || !(await thing.getAttribute("tabindex"))) continue;
        await page.evaluate(() => window.scrollTo(0, 0));
        await thing.focus();
        await page.keyboard.press("Enter");
        await expect(page.locator("dialog[open]")).toBeVisible();
        await inSight(page, thing, `${pointer} at ${width}`);
        await page.keyboard.press("Escape");
        await closed(page);
      }
      const dots = page.locator('[data-block="faq"]').getByRole("button", { name: /: options$/ }).first();
      if ((await dots.count()) === 0) continue;
      await byKey(page, dots);
      await expect(sheet(page, "Question")).toBeVisible();
      await inSight(page, page.locator('[data-block="faq"] [data-hl-target]'), `question 1 at ${width}`);
      await page.keyboard.press("Escape");
      await closed(page);
    }
  });

  test("on a wide screen Closed or different hours is as tall as the panel", async ({ page, browserName }, testInfo) => {
    test.skip(isTouch(testInfo), "the side panel is for a wide screen");
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, browserName);
    await byKey(page, field(page, "business-details", "/hours"));
    const hours = (await sheet(page, "Hours").boundingBox())!;
    await byKey(page, sheet(page).getByRole("button", { name: "A day off or different hours" }));
    const day = (await sheet(page, "Closed or different hours").boundingBox())!;
    expect(hours.height).toBeGreaterThanOrEqual(899);
    expect(day.height).toBe(hours.height);
  });
}

/** The thing's top is below whatever of the site is fixed over the page's top, and what fits is above the editor's bar. */
export async function inSight(page: Page, thing: Locator, where: string): Promise<void> {
  await expect
    .poll(() => thing.evaluate((node) => {
      const r = node.getBoundingClientRect();
      let cover = 0;
      for (const n of document.querySelectorAll("body *")) {
        const pos = getComputedStyle(n).position;
        const b = n.getBoundingClientRect();
        if ((pos === "fixed" || pos === "sticky") && !n.contains(node) && b.top <= 1 && b.height > 0 && b.height < innerHeight / 2 && b.width > innerWidth / 2) cover = Math.max(cover, b.bottom);
      }
      const bar = document.getElementById("hl-edit-host")!.shadowRoot!.querySelector(".bar")!.getBoundingClientRect().top;
      const fits = r.height < bar - cover - 16;
      return r.top >= cover - 0.5 && (fits ? r.bottom <= bar + 0.5 : r.top < bar) ? "in sight" : `top ${Math.round(r.top)}, bottom ${Math.round(r.bottom)}, site's bar ${Math.round(cover)}, editor's bar ${Math.round(bar)}`;
    }), { message: where })
    .toBe("in sight");
}
