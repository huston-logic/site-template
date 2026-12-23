import { expect, test } from "@playwright/test";
import { siteConfig } from "../../site.config";
import { sampleSite } from "../../src/content/sample-site";
import { todayIn } from "../../src/settings/notice";
import { bodyOf, follow, LEAD_CASES } from "./changes-lead-cases";
import { expectNoWrites, isTouch, watch, webkitHeaders } from "./edit-sheet-support";
import { dayAfter, SAMPLE } from "./hours-support";

// The demo's twin of edit-mode-changes-lead.spec.ts: the same rows lead to the same places, from the tab's own draft. The changes are
// put in through the editor's own request function, which in the demo asks nothing of the network.
const TODAY = todayIn(siteConfig.business.timeZone, new Date());

for (const entry of LEAD_CASES) {
  test(`the demo's Your changes: ${entry.name}`, async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.setViewportSize(touch ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    await webkitHeaders(page, browserName);
    // The one opening a spec has into the script: its own request function, handed out as it starts.
    await page.route("**/_try-it/editor.js", async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace("  afterHydration(start, 0);", "  window.hlSpec = function (url, body) { return api('POST', url, body).then(function (res) { return refresh().then(function () { return res; }); }); };\n  afterHydration(start, 0);") });
    });
    const seen = watch(page);
    await page.goto(`${SAMPLE}?try-it`);
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const reply = await page.evaluate(([route, body]) => (window as unknown as { hlSpec(url: string, body: unknown): Promise<unknown> }).hlSpec(`/owner/edit/${route}`, JSON.parse(body)), [entry.route ?? "draft", JSON.stringify(bodyOf(entry.body, dayAfter(TODAY, 9), sampleSite.items.team[0].slug, SAMPLE))]);
    expect(reply).toMatchObject({ ok: true });
    await follow(page, bar, entry, touch, `demo-${testInfo.project.name}`);
    expectNoWrites(seen);
  });
}
