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
import { jobProblem, needsReason, requireSamplePage, wantsSentence } from "./taps/judge";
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
  await page.getByRole("dialog").getByRole("button", { name: "Ask", exact: true }).tap();
  const box = page.getByRole("dialog").getByRole("textbox", { name: "Ask for a change" });
  await expect(box).toBeVisible();
  await box.fill(sentence);
  await page.getByRole("dialog").getByRole("button", { name: "Ask AI", exact: true }).tap();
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
  expect(d.result().taps).toBe(1);
  await d.type("A new heading", { replace: true });
  expect(d.result().taps).toBe(1);
  await d.tap(press("Done"));
  expect(await d.saved()).toBe(true);
  expect(d.result()).toMatchObject({ taps: 2, done: true });

  const screens = d.result().screens.length;
  await d.scrollTo(page.locator("main [data-hl-photo]").first());
  expect(d.result()).toMatchObject({ taps: 2 });
  expect(d.result().screens).toHaveLength(screens);

  await d.tap(page.locator("main [data-hl-photo]").first());
  await d.pickFile(press("Choose a photo"), samplePhoto());
  expect(d.result().taps).toBe(4);

  const result = d.result();
  expect(result.screens.length).toBeGreaterThan(1);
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

test("a screen opened again is counted again, and only a date or time box takes setDate", async ({ page, browserName }, testInfo) => {
  test.skip(testInfo.project.name !== PHONE, "phone only");
  await openTryDemo(page, browserName, ["photo-text"]);
  const d = new TapDriver(page);
  const photo = page.locator("main [data-hl-photo]").first();
  await d.tap(photo);
  await d.tap(page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }));
  await d.tap(photo);
  const { screens } = d.result();
  expect(screens).toHaveLength(2);
  expect(screens[1]).toBe(screens[0]);
  await page.setContent('<input aria-label="Name"><input type="time" aria-label="Opens">');
  await expect(d.setDate(page.getByLabel("Name"), "Sam")).rejects.toThrow("not a date or a time");
  await expect(page.getByLabel("Name")).toHaveValue("");
  await d.setDate(page.getByLabel("Opens"), "07:30");
  await expect(page.getByLabel("Opens")).toHaveValue("07:30");
});

test("a change that is not on the page is not proven", async ({ page, browserName }, testInfo) => {
  test.skip(testInfo.project.name !== PHONE, "phone only");
  await openTryDemo(page, browserName, ["photo-text"]);
  const d = new TapDriver(page);
  const press = (name: string) => page.getByRole("dialog").getByRole("button", { name, exact: true });
  const heading = page.locator('[data-block="photo-text"] [data-hl-f="/heading"]');
  const photo = page.locator("main [data-hl-photo]").first();
  await d.tap(photo);
  await d.pickFile(press("Choose a photo"), samplePhoto());
  // Saved as soon as it is picked.
  await d.expectPhoto(photo);
  // Undone: the page no longer shows it, and the check says so.
  await d.tap(press("Close"));
  await d.tap(page.getByRole("region", { name: "Edit mode demo" }).getByRole("button", { name: /^Undo/ }).first());
  await expect(d.expectPhoto(photo)).rejects.toThrow("picked photo");
  await expect(d.expectShown(heading, "Words nobody typed")).rejects.toThrow("does not show");
  await expect(d.expectDrafted("Words nobody typed")).rejects.toThrow("does not hold");
});

test("the judge: the sample page is required, and a sentence counts only where the ceiling says so", ({}, testInfo) => {
  test.skip(testInfo.project.name !== PHONE, "phone only");
  expect(() => requireSamplePage(200)).not.toThrow();
  expect(() => requireSamplePage(404)).toThrow(`${SAMPLE_PAGE} is not in this build`);

  const job = JOBS.find((j) => j.tier === 1)!;
  const other = JOBS.find((j) => j.tier === 2)!;
  const done: TapResult = { taps: 4, screens: [], choices: [], done: true };
  expect(wantsSentence(job, { ceiling: 4 }, false)).toBe(false);
  expect(wantsSentence(job, { ceiling: 4 }, true)).toBe(true);
  expect(wantsSentence(job, { ceiling: 4, sentence: true }, false)).toBe(true);
  expect(wantsSentence(other, { ceiling: 4 }, true)).toBe(false);
  expect(needsReason(job, { ceiling: 4 })).toBe(true);
  expect(needsReason(job, { ceiling: 4, sentence: true })).toBe(false);
  expect(needsReason(job, { ceiling: null })).toBe(true);

  expect(jobProblem(job, { ceiling: 4 }, done, null)).toBeNull();
  expect(jobProblem(job, { ceiling: 3 }, done, null)).toContain("more taps");
  expect(jobProblem(job, { ceiling: null }, done, null)).toContain("lower the ceiling");
  expect(jobProblem(job, { ceiling: 4 }, { ...done, done: false }, null)).toContain("no change was saved");
  expect(jobProblem(job, { ceiling: 4 }, done, "no way")).toContain("now cannot: no way");
  expect(jobProblem(job, { ceiling: null }, done, "no way")).toBeNull();
  expect(jobProblem(job, { ceiling: 4, sentence: true }, done, null)).toContain("sentence");
  expect(jobProblem(job, { ceiling: 4, sentence: true }, { ...done, sentence: true }, null)).toBeNull();
});

test("every job has a ceiling, and every one above its budget or not doable says why", ({}, testInfo) => {
  test.skip(testInfo.project.name !== PHONE, "phone only");
  expect(Object.keys(CEILINGS).sort()).toEqual(JOBS.map((job) => job.id).sort());
  expect(Object.keys(SCRIPTS).sort()).toEqual(JOBS.map((job) => job.id).sort());
  for (const id of Object.keys(SENTENCES)) expect(JOBS.map((job) => job.id)).toContain(id);
  for (const job of JOBS) {
    const entry = CEILINGS[job.id];
    if (entry.sentence) {
      expect(job.tier, `${job.id}: only a tier 1 job meets its budget by a sentence`).toBe(1);
      expect(SENTENCES[job.id], `${job.id} needs its sentence`).toBeTruthy();
    }
    if (needsReason(job, entry)) expect(entry.reason?.trim(), `${job.id}: ${entry.ceiling} taps against a budget of ${job.budget} needs a reason`).toBeTruthy();
  }
});

for (const job of JOBS) {
  test(`job ${job.n}, ${job.id}: no more taps than its ceiling`, async ({ page, browserName }, testInfo) => {
    test.skip(testInfo.project.name !== PHONE, "phone only");
    requireSamplePage((await page.request.get(SAMPLE_PAGE)).status());
    test.setTimeout(90_000);

    await openSample(page, browserName);
    const driver = new TapDriver(page);
    let cannot: string | null = null;
    try {
      await SCRIPTS[job.id](driver, page);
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
    const entry = CEILINGS[job.id];
    if (SENTENCES[job.id] && wantsSentence(job, entry, !!process.env.TAP_REPORT)) {
      // A fresh tab, so the sentence starts from the untouched page. A probe that breaks is a sentence that saved nothing.
      const fresh = await page.context().newPage();
      result.sentence = await openSample(fresh, browserName)
        .then(() => trySentence(fresh, SENTENCES[job.id]))
        .catch(() => false);
      await fresh.close();
    }
    if (cannot === null && !result.done) result.why = "script failed: the script finished but no change was saved";
    report(job.id, result);

    const problem = jobProblem(job, entry, result, cannot);
    expect(problem, problem ?? "").toBeNull();
  });
}

// Build 13: a request reaches a person in three taps: the thing, Send to a person, and Send to a person once the words are typed.
test("a request to a person takes three taps", async ({ page, browserName }, testInfo) => {
  test.skip(testInfo.project.name !== PHONE, "phone only");
  await openTryDemo(page, browserName, ["photo-text", "faq", "closing-cta"]);
  const d = new TapDriver(page);
  // A picture built into a section's design: the thing an owner cannot change themselves.
  await page.evaluate(() => {
    const wrap = document.querySelectorAll("[data-hl-page] > [data-hl-b]")[1]!;
    const img = document.createElement("img");
    img.id = "fixed-test-img";
    img.src = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
    img.alt = "";
    img.width = 240;
    img.height = 120;
    img.style.display = "block";
    wrap.prepend(img);
  });
  await d.tap(page.locator("#fixed-test-img"));
  await d.tap(page.getByRole("dialog").getByRole("button", { name: "Send to a person", exact: true }));
  await d.type("Please change this picture.");
  await d.tap(page.getByRole("dialog").getByRole("button", { name: "Send to a person", exact: true }));
  await expect(page.getByRole("dialog").getByRole("status")).toHaveText("Nothing was sent, because this is a demo. On your own site, this sends your request to Huston Logic.");
  expect(d.result().taps).toBe(3);
});
