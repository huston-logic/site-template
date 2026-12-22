// One script per job (ids in src/edit-mode/jobs.ts): the shortest way an owner has in today's editor, on the sample page in
// the demo. A job with no way throws CannotDo with the reason. Every tap goes through the driver; find things with locators,
// never with fixed words from the page (the sample page's words may change).
import type { Locator, Page } from "@playwright/test";
import { CannotDo, samplePhoto, type TapDriver } from "./driver";

export { CannotDo };
export type JobScript = (d: TapDriver, page: Page) => Promise<void>;

const sheet = (page: Page): Locator => page.getByRole("dialog");
/** A button of the open sheet, card or dialog, by its exact name. */
const press = (page: Page, name: string): Locator => sheet(page).getByRole("button", { name, exact: true });

export const SCRIPTS: Record<string, JobScript> = {
  "closed-day": async () => {
    throw new CannotDo("Opening hours are weekly only: there is nowhere to give one day's hours.");
  },
  "fix-words": async (d, page) => {
    await d.tap(page.locator('[data-block="hero"] [data-hl-f="/title"]').first());
    await d.tap(press(page, "Text"));
    await d.tap(press(page, "Change the words"));
    await d.type("Fresh bread, every morning", { replace: true });
    await d.tap(press(page, "Done"));
  },
  "swap-photo": async (d, page) => {
    await d.tap(page.locator("main [data-hl-photo]").first());
    await d.tap(press(page, "Image"));
    await d.pickFile(press(page, "Take or choose a photo"), samplePhoto());
    await d.tap(press(page, "Save"));
  },
};

/** For a tier 1 job, the one sentence an owner would type into the ask line instead. */
export const SENTENCES: Record<string, string> = {
  "closed-day": "We're closed Friday",
  "fix-words": "Change the headline to Fresh bread, every morning",
  "swap-photo": "Swap the first photo",
};
