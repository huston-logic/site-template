import { expect, test } from "@playwright/test";
import { activate, axeClean, changeWords, headline, isTouch, ownerSession } from "./edit-sheet-support";

// A published change that a required check stops (build 13, 4.4): the bar says so in plain words and the changed words stay.
// The rig sends no email, so the line says nothing about who was told (the told line is worker/editor/edit-mode-stopped.test.ts).
const LINE = "Saved. It isn't live yet. Something on our side stopped it.";

test("a stopped change: the bar's line, and the changed words still on the page", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await ownerSession(page, context, browserName);
  const github = rig.t.github as unknown as { pulls: readonly { headSha: string }[]; setChecks(sha: string, runs: unknown[]): void };

  await page.goto("/");
  const bar = page.getByRole("region", { name: "Edit mode" });
  const shown = bar.locator(".ol").filter({ hasText: LINE });
  const node = headline(page);
  // The words can be typed only once the editor has drawn its bar: a press before that goes to a page with no editor on it yet.
  await expect(bar).toBeVisible();
  await changeWords(page, node, touch, "A headline I typed");
  await activate(page, bar.getByRole("button", { name: "Publish" }), touch);
  const dialog = page.getByRole("dialog", { name: "Ready to publish" });
  await expect(dialog).toContainText("A headline I typed");
  // The script polls every 15 seconds, from a timer made when it publishes: fake the clock from here on.
  await page.clock.install();
  await activate(page, dialog.getByRole("button", { name: "Publish" }), touch);
  await expect(bar.getByText("Going live. About five minutes. You can close this.")).toBeVisible();

  github.setChecks(github.pulls[0].headSha, [{ name: "a11y", status: "completed", conclusion: "failure" }]);
  await page.clock.fastForward(16_000);
  await expect(shown).toBeVisible();
  // Read out once, in the live region that never moves (WCAG 4.1.3); the visible line is moved as its words change, so it stays quiet.
  await expect(bar.locator(".sr[aria-live=polite]")).toHaveText(LINE);
  await expect(shown).toHaveAttribute("aria-live", "off");
  await expect(node).toHaveText("A headline I typed");
  await axeClean(page);

  // Opened again later, it says the same and shows the same.
  await page.reload();
  await expect(shown).toBeVisible();
  await expect(node).toHaveText("A headline I typed");
});
