import { expect, type Locator, type Page } from "@playwright/test";
import { closureNotice, dayAfter, formatDates, weekdayName, type SpecialHours } from "../../src/settings/special-hours";
import { activate, axeClean, press, sheet, askBox, editorHost, answered } from "./edit-sheet-support";

// What the owner's and the demo's hours specs share (Edit mode build 12, PR 4): the sample page's rows and announcement, days counted
// from the editor's own today, and the moves every one of them makes.
export const SAMPLE = "/blocks/sample";
export const weekly = (page: Page): Locator => page.locator('[data-block="business-details"] [data-hl-f="/hours"]');
export const special = (page: Page): Locator => page.locator('[data-block="business-details"] [data-hl-f="/specialHours"]');
export const announcement = (page: Page): Locator => page.locator('[data-hl-doc="settings:notice"] [data-hl-f="/text"]');
export const closed = (from: string, to = from): SpecialHours => ({ from, to, closed: true });
export const days = (from: string, to: string, today: string): string => formatDates(from, to, today);
export { closureNotice, dayAfter, weekdayName };

/** The saved line's own words (this part of the editor says when a last day takes effect; the sample site has no rebuild). */
export const laterLine = (date: string, today: string): string => `It shows through ${formatDates(date, date, today).replace(/^[A-Z][a-z]+, /, "")}. After that it comes down the next time you publish a change.`;

export async function openHours(page: Page, touch: boolean): Promise<Locator> {
  await weekly(page).scrollIntoViewIfNeeded();
  if (touch) await weekly(page).locator("dd").first().tap();
  else await activate(page, weekly(page), false);
  const view = sheet(page, "Hours");
  await expect(view).toBeVisible();
  await expect(view.getByRole("button", { name: "A day off or different hours" })).toBeFocused();
  return view;
}

/** Hours, then A day off or different hours. */
export async function openClosure(page: Page, touch: boolean): Promise<Locator> {
  const hours = await openHours(page, touch);
  await activate(page, hours.getByRole("button", { name: "A day off or different hours" }), touch);
  const view = sheet(page, "Closed or different hours");
  await expect(view).toBeVisible();
  await expect(view.getByLabel("Which day?")).toBeFocused();
  return view;
}

/** Every button of the open screen is one line of words, at least 44 px tall, and inside the screen; boxes too. */
export async function expectFits(page: Page): Promise<void> {
  const bad = await page.evaluate(() => {
    const root = document.getElementById("hl-edit-host")?.shadowRoot;
    // With nothing open, the answer stands in the line over the bar.
    const open = [...(root?.querySelectorAll("dialog[open]") ?? [])].pop() ?? root?.querySelector(".chatline")?.closest(".bar");
    if (!open) return ["nothing is open"];
    const out: string[] = [];
    for (const node of open.querySelectorAll<HTMLElement>("button, input:not([type=checkbox]), label.opt, textarea, a")) {
      const box = node.getBoundingClientRect();
      // A sample ask is a sentence to send, not a label.
      if (box.width === 0 || node.matches(".grab, [data-sample]")) continue;
      const name = (node.getAttribute("aria-label") ?? node.textContent ?? "").trim() || node.id;
      if (box.height < 43.5) out.push(`${name}: ${box.height} px tall`);
      if (box.left < -0.5 || box.right > window.innerWidth + 0.5) out.push(`${name}: outside the screen`);
      if (node.matches("button")) {
        const range = document.createRange();
        range.selectNodeContents(node);
        const tops = [...range.getClientRects()].map((r) => r.top);
        if (tops.length > 0 && Math.max(...tops) - Math.min(...tops) > 8) out.push(`${name}: takes two lines`);
      }
    }
    return out;
  });
  expect(bad).toEqual([]);
}

/** One line of the open screen, apart from the copy a screen reader hears. */
export const says = (view: Locator, text: string): Locator => view.locator("p").filter({ hasText: text });

export const save = (view: Locator, touch: boolean): Promise<void> => press(view.getByRole("button", { name: "Save", exact: true }), touch);

/** "next Friday", from the open ask line: the two dates to tap, and what each one saves. The answer to the last one stands. */
export async function askWhichDay(page: Page, touch: boolean, today: string): Promise<{ from: string; note: Locator }> {
  // Two days from now, so it is never today's own weekday, which has only the one reading.
  const first = dayAfter(today, 2);
  const second = dayAfter(first, 7);
  const day = weekdayName(first);
  const which = editorHost(page).getByRole("group", { name: `Which ${day} do you mean?` });
  const send = async (words: string): Promise<void> => {
    await askBox(page).fill(words);
    await press(editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
    await expect(which.getByRole("button")).toHaveText([formatDates(first, first), formatDates(second, second)]);
    await expect(which.getByRole("button").first()).toBeFocused();
  };
  await send(`open next ${day} 10 to 2`);
  await expectFits(page);
  // The longest date there is stays inside its button, on the narrowest phone too.
  expect(await which.getByRole("button").evaluateAll((all) => all.map((one) => {
    one.textContent = "Wednesday, September 23, 2027";
    return one.scrollWidth <= one.clientWidth;
  })), "the words fit their buttons").toEqual([true, true]);
  await axeClean(page);
  await press(which.getByRole("button").first(), touch);
  await expect(says(answered(page), `Done: open ${days(first, first, today)}, 10 am to 2 pm.`)).toBeVisible();
  await expect(which).toHaveCount(0);
  // The date that was tapped is gone, so the keyboard is on what comes next, never nowhere.
  expect(await page.evaluate(() => document.activeElement !== document.body), "the keyboard is somewhere").toBe(true);
  await send(`We are closed next ${day}`);
  await press(which.getByRole("button").last(), touch);
  return { from: second, note: says(answered(page), `Done: closed ${days(second, second, today)}.`) };
}
