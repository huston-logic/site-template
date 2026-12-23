import { expect, type Locator, type Page } from "@playwright/test";
import { press } from "./edit-sheet-support";

/** What three photos show, as typed below. */
export const THREE = ["A bowl of lemons on the counter", "Two pears by the window", "A tray of warm rolls"];

/** On "Your new photos" with three photos: the first box, then only the keyboard, then Save. An open caption box is a stop of its own. */
export async function threeByHand(page: Page, view: Locator, touch: boolean): Promise<void> {
  const boxes = view.getByRole("textbox", { name: /^What does this photo show\?/ });
  await expect(boxes).toHaveCount(3);
  await expect(view.locator('ul[role="list"]').and(view.getByRole("list", { name: "Your new photos" })).getByRole("listitem")).toHaveCount(3);
  await expect(boxes.nth(0)).toHaveAttribute("enterkeyhint", "next");
  await expect(boxes.nth(1)).toHaveAttribute("enterkeyhint", "next");
  await expect(boxes.nth(2)).toHaveAttribute("enterkeyhint", "done");
  await press(view.getByRole("button", { name: /^Add a caption.*photo 2/ }), touch);
  await press(boxes.nth(0), touch);
  // Pasted over two lines: one line, with a space.
  await boxes.nth(0).evaluate((node, text) => {
    const data = new DataTransfer();
    data.setData("text/plain", text);
    if (node.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }))) document.execCommand("insertText", false, text);
  }, THREE[0].replace(" on ", "\r\non "));
  await expect(boxes.nth(0)).toHaveValue(THREE[0]);
  await page.keyboard.press("Enter");
  await expect(boxes.nth(1)).toBeFocused();
  await page.keyboard.type(THREE[1]);
  await page.keyboard.press("Shift+Enter");
  await expect(view.getByRole("textbox", { name: /^Caption \(optional\)/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(boxes.nth(2)).toBeFocused();
  await page.keyboard.type(THREE[2]);
  await page.keyboard.press("Enter");
  const save = view.getByRole("button", { name: "Save", exact: true });
  await expect(save).toBeFocused();
  await expect(view, "Enter in a box never saves").toBeVisible();
  for (const [n, words] of THREE.entries()) await expect(boxes.nth(n)).toHaveValue(words);
  if (touch) await save.tap();
  else await page.keyboard.press("Enter");
}
