import { expect, test } from "@playwright/test";
import { askAbout, changeWords, chat, demoHeadline, holdBack, isTouch, press, sheet } from "./edit-sheet-support";
import { bar, open } from "./chat-support";

// What three owners met in the last round (2026-12-29): a press that is lost, a change said in words nobody uses or not shown where it is,
// and an answer with nothing to press.

test("one press on Undo undoes while Your changes is open beside the page, whatever else the bar holds", async ({ page, browserName }, testInfo) => {
  test.skip(isTouch(testInfo), "a computer's side panel");
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, browserName);
  await askAbout(page, demoHeadline(page), false, "make this shorter");
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  await expect(chat(page)).toBeVisible();
  await bar(page).getByRole("button", { name: "1 change", exact: true }).click();
  await expect(sheet(page, "Your changes")).toBeVisible();
  const at = await bar(page).getByRole("button", { name: /^Undo/ }).evaluate((node) => { const r = node.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await page.mouse.click(at[0], at[1]);
  await expect(demoHeadline(page)).not.toHaveText("A shorter headline");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});

test("a second press on Undo waits its turn while the first is on its way", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const was = await demoHeadline(page).innerText();
  await expect(demoHeadline(page)).toHaveAttribute("tabindex", "0");
  await changeWords(page, demoHeadline(page), touch, "First words");
  await changeWords(page, demoHeadline(page), touch, "Second words");
  const answer = await holdBack(page, "**/owner/edit/history");
  const undo = bar(page).getByRole("button", { name: /^Undo/ });
  await press(undo, touch);
  await press(undo, touch);
  answer.letGo();
  await expect(demoHeadline(page)).toHaveText(was);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});
