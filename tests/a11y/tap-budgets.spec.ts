// How many taps each owner job takes on the sample page, on a phone (design build 12, sections 4.2 and 11). One test per job:
// no job may take more taps than its ceiling (tests/a11y/taps/ceilings.ts), and no job that could be done may stop working.
// `npm run report:taps` runs this file with TAP_REPORT set and prints the numbers.
import { appendFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { JOBS } from "../../src/edit-mode/jobs";
import { readCount } from "../../scripts/tap-surface.mjs";
import { openTryDemo } from "./edit-sheet-support";
import { CEILINGS } from "./taps/ceilings";
import { openSample, SAMPLE_PAGE, samplePhoto, TapDriver, type TapResult } from "./taps/driver";
import { CannotDo, SCRIPTS, SENTENCES } from "./taps/scripts";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

/** The numbers are a phone's: one project runs them. */
const PHONE = "mobile";

const report = (id: string, result: TapResult): void => {
  if (process.env.TAP_REPORT) appendFileSync(process.env.TAP_REPORT, `${JSON.stringify({ id, ...result })}\n`);
};

/** Types one sentence into the ask line and sends it: true when that alone saved a change. */
async function trySentence(page: Page, sentence: string): Promise<boolean> {
  const start = (await page.evaluate(readCount)) ?? 0;
  await page.locator("main [data-hl-f]").first().tap();
  const box = page.getByRole("dialog").getByRole("textbox", { name: "Ask for a change" });
  await expect(box).toBeVisible();
  // With no ask box (today's demo) the line is greyed out.
  if (!(await box.isEditable())) return false;
  await box.fill(sentence);
  await page.getByRole("dialog").getByRole("button", { name: "Send", exact: true }).tap();
  return expect
    .poll(async () => (await page.evaluate(readCount)) ?? start, { timeout: 8_000 })
    .toBeGreaterThan(start)
    .then(() => true, () => false);
}

test("typing, a file pick, a date and a scroll are not taps", async ({ page, browserName }, testInfo) => {
  test.skip(testInfo.project.name !== PHONE, "phone only");
  await openTryDemo(page, browserName, ["photo-text", "faq", "closing-cta"]);
  const d = new TapDriver(page);
  const press = (name: string) => page.getByRole("dialog").getByRole("button", { name, exact: true });

  await d.tap(page.locator('[data-block="photo-text"] [data-hl-f="/heading"]'));
  await d.tap(press("Text"));
  await d.tap(press("Change the words"));
  expect(d.result().taps).toBe(3);
  await d.type("A new heading", { replace: true });
  expect(d.result().taps).toBe(3);
  await d.tap(press("Done"));
  expect(await d.saved()).toBe(true);
  expect(d.result()).toMatchObject({ taps: 4, done: true });

  const screens = d.result().screens.length;
  await d.scrollTo(page.locator("main [data-hl-photo]").first());
  expect(d.result()).toMatchObject({ taps: 4 });
  expect(d.result().screens).toHaveLength(screens);

  await d.tap(page.locator("main [data-hl-photo]").first());
  await d.tap(press("Image"));
  await d.pickFile(press("Take or choose a photo"), samplePhoto());
  expect(d.result().taps).toBe(7);

  const result = d.result();
  expect(result.screens.length).toBeGreaterThan(2);
  expect(result.choices).toHaveLength(result.screens.length);
  for (const n of result.choices) expect(n).toBeGreaterThan(0);
  // A screen is one title: it is not counted again while it stays.
  result.screens.forEach((title, i) => expect(title).not.toBe(result.screens[i - 1]));
});

test("picking a date is not a tap, and words are typed only where the cursor is", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== PHONE, "phone only");
  await page.setContent('<input type="date" aria-label="Day"><input aria-label="Name"><button>Go</button>');
  const d = new TapDriver(page);
  await d.setDate(page.getByLabel("Day"), "2026-12-24");
  await expect(page.getByLabel("Day")).toHaveValue("2026-12-24");
  expect(d.result().taps).toBe(0);
  await expect(d.type("a\n")).rejects.toThrow("return key");
  await d.tap(page.getByLabel("Name"));
  await d.type("Sam");
  await d.type("Alex", { replace: true });
  await expect(page.getByLabel("Name")).toHaveValue("Alex");
  expect(d.result()).toEqual({ taps: 1, screens: [], choices: [], done: false });
});

test("every job has a ceiling, and every one above its budget or not doable says why", ({}, testInfo) => {
  test.skip(testInfo.project.name !== PHONE, "phone only");
  expect(Object.keys(CEILINGS).sort()).toEqual(JOBS.map((job) => job.id).sort());
  for (const id of [...Object.keys(SCRIPTS), ...Object.keys(SENTENCES)]) expect(JOBS.map((job) => job.id)).toContain(id);
  for (const job of JOBS) {
    const { ceiling, reason } = CEILINGS[job.id];
    if (ceiling === null || ceiling > job.budget) expect(reason?.trim(), `${job.id}: ${ceiling} taps against a budget of ${job.budget} needs a reason`).toBeTruthy();
  }
});

for (const job of JOBS) {
  test(`job ${job.n}, ${job.id}: no more taps than its ceiling`, async ({ page, browserName }, testInfo) => {
    test.skip(testInfo.project.name !== PHONE, "phone only");
    const script = SCRIPTS[job.id];
    test.skip(!script, "no script for this job yet (tests/a11y/taps/scripts.ts)");
    test.skip((await page.request.get(SAMPLE_PAGE)).status() === 404, `this build has no ${SAMPLE_PAGE}`);
    test.setTimeout(90_000);

    await openSample(page, browserName);
    const driver = new TapDriver(page);
    let cannot: string | null = null;
    try {
      await script(driver, page);
      // A script whose job ends with no change left (hide, then show again) checks the save itself, part way through.
      if (!driver.result().done) await driver.saved();
    } catch (error) {
      if (!(error instanceof CannotDo)) {
        report(job.id, { ...driver.result(), done: false, why: `script failed: ${(error as Error).message.split("\n")[0]}` });
        throw error;
      }
      cannot = error.message;
    }
    const result: TapResult = { ...driver.result(), ...(cannot === null ? {} : { done: false, why: cannot }) };
    if (job.tier === 1 && SENTENCES[job.id]) {
      // A fresh tab, so the sentence starts from the untouched page.
      const fresh = await page.context().newPage();
      await openSample(fresh, browserName);
      result.sentence = await trySentence(fresh, SENTENCES[job.id]);
      await fresh.close();
    }
    if (cannot === null && !result.done) result.why = "script failed: the script finished but no change was saved";
    report(job.id, result);

    const { ceiling } = CEILINGS[job.id];
    if (cannot !== null) {
      expect(ceiling, `${job.id} could be done in ${ceiling} taps before and now cannot: ${cannot}`).toBeNull();
      return;
    }
    expect(result.done, `${job.id}: the script finished but no change was saved`).toBe(true);
    expect(ceiling, `${job.id} can be done now, in ${result.taps} taps: lower the ceiling from null (tests/a11y/taps/ceilings.ts)`).not.toBeNull();
    expect(result.taps, `${job.id} takes more taps than it did`).toBeLessThanOrEqual(ceiling as number);
  });
}
