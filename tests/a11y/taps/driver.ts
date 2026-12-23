// The tap counter (design build 12, section 4.2). A job script does what an owner would do through these verbs only, so it
// cannot miscount: `tap` is the one verb that counts. Typing, picking a file, picking a date or a time and scrolling are free;
// a tap into a box to start typing is a `tap`.
import { readFileSync } from "node:fs";
import { expect, type FileChooser, type Locator, type Page } from "@playwright/test";
import { readCount, readSurface, readTyping } from "../../../scripts/tap-surface.mjs";
import { webkitHeaders } from "../edit-sheet-support";

export type TapResult = {
  taps: number;
  /** The title of each sheet, card or dialog the owner had to read, in order. */
  screens: string[];
  /** For each screen, how many things on it could be pressed when it opened. */
  choices: number[];
  done: boolean;
  why?: string;
  /** For a tier 1 job: whether one sentence typed into the ask line saved the change. */
  sentence?: boolean;
};

/** The editor has no way to do this job today. */
export class CannotDo extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "CannotDo";
  }
}

export type FilePayload = { name: string; mimeType: string; buffer: Buffer };

/** A photo as a camera roll would hand one over. */
export function samplePhoto(name = "bowl-and-lemons.jpg"): FilePayload {
  return { name, mimeType: "image/jpeg", buffer: readFileSync(`public/images/examples/${name}`) };
}

export const SAMPLE_PAGE = "/blocks/sample";

/** Waits until the demo's script has drawn its bar: nothing may be tapped before. */
export async function demoReady(page: Page): Promise<void> {
  await expect(page.getByRole("region", { name: "Edit mode demo" })).toContainText(/No changes yet|\d+ changes?/, { timeout: 15_000 });
}

/** Opens the sample business page in the demo. */
export async function openSample(page: Page, browserName: string): Promise<void> {
  await webkitHeaders(page, browserName);
  await page.goto(`${SAMPLE_PAGE}?try-it`);
  await demoReady(page);
}

const ACTION_TIMEOUT = 8_000;
const PROOF_TIMEOUT = 5_000;
const DATE_TYPES = ["date", "time", "datetime-local"];

/** The demo keeps a draft a site: hl-try-draft, and hl-try-draft:<path> for a page that stands for a site of its own. */
const draftHolds = (words: string): boolean => Object.keys(sessionStorage).some((key) => key.startsWith("hl-try-draft") && (sessionStorage.getItem(key) ?? "").includes(words));

export class TapDriver {
  private taps = 0;
  private readonly screens: string[] = [];
  private readonly choices: number[] = [];
  private lastTitle: string | null = null;
  private startCount: number | null = null;
  private done = false;
  private picked: FilePayload | null = null;

  constructor(private readonly page: Page) {}

  async tap(target: Locator, { at }: { at?: { x: number; y: number } } = {}): Promise<void> {
    await this.act(async () => {
      await target.tap({ timeout: ACTION_TIMEOUT, position: at });
      this.taps += 1;
    });
  }

  /** Types into the box that has the cursor (tap it first if none has). `replace` selects what is there and types over it. */
  async type(text: string, opts: { replace?: boolean } = {}): Promise<void> {
    // The keyboard's return key is a tap on a phone: a script taps the screen's own button instead, which counts.
    if (/[\r\n]/.test(text)) throw new Error("type: a new line would press the keyboard's return key; tap a button instead.");
    await this.act(async () => {
      await expect.poll(() => this.page.evaluate(readTyping), { message: "type: no box has the cursor; tap it first", timeout: ACTION_TIMEOUT }).toBe(true);
      if (opts.replace) {
        await this.page.keyboard.press("ControlOrMeta+a");
        if (text === "") await this.page.keyboard.press("Delete");
      }
      await this.page.keyboard.type(text);
    });
  }

  /**
   * The phone keyboard's Next, from one box to the next while typing: part of typing, so not counted. It must do that and nothing
   * more: it lands in another box that takes words, and it neither saves nor closes anything. Done, or any key that acts, is a tap.
   */
  async next(): Promise<void> {
    await this.act(async () => {
      const where = (): Promise<string> => this.page.evaluate(() => {
        let at = document.activeElement;
        while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
        return `${at?.id ?? ""}|${at?.getAttribute("enterkeyhint") ?? ""}`;
      });
      const [from, count] = [await where(), await this.count()];
      if (!from.endsWith("|next")) throw new Error("next: the box with the cursor does not show Next on a phone's keyboard.");
      await this.page.keyboard.press("Enter");
      await expect.poll(where, { message: "next: the cursor did not move on", timeout: ACTION_TIMEOUT }).not.toBe(from);
      if (!(await this.page.evaluate(readTyping)) || (await this.count()) !== count) throw new Error("next: the key did more than go to the next box.");
    });
  }

  /** Counts the tap that opens the phone's chooser, not the choice made in it. */
  async pickFile(trigger: Locator, file: FilePayload | FilePayload[]): Promise<void> {
    await this.act(async () => {
      const chooser: Promise<FileChooser | Error> = this.page.waitForEvent("filechooser", { timeout: ACTION_TIMEOUT }).catch((error: Error) => error);
      await trigger.tap({ timeout: ACTION_TIMEOUT });
      this.taps += 1;
      const opened = await chooser;
      if (opened instanceof Error) throw opened;
      await opened.setFiles(file);
      this.picked = Array.isArray(file) ? file[file.length - 1] : file;
    });
  }

  /** Picking a date or a time is free (`value` as the input takes it: 2026-12-24, or 14:30). */
  async setDate(input: Locator, value: string): Promise<void> {
    await this.act(async () => {
      // Any other box is words, and words go through `type`, where a missing tap into the box shows.
      const type = await input.getAttribute("type", { timeout: ACTION_TIMEOUT });
      if (!DATE_TYPES.includes(type ?? "")) throw new Error(`setDate: that box is not a date or a time (type ${type ?? "none"}); tap it and use type.`);
      await input.fill(value, { timeout: ACTION_TIMEOUT });
    });
  }

  async scrollTo(target: Locator): Promise<void> {
    await this.act(() => target.scrollIntoViewIfNeeded({ timeout: ACTION_TIMEOUT }));
  }

  // A count that rose is not proof that the job was done (an added item alone raises it), so a script proves what it typed or
  // picked before the job is counted. These three are free: they only read.

  /** The page shows the words there. */
  async expectShown(target: Locator, text: string): Promise<void> {
    const message = `not done: the page does not show ${JSON.stringify(text)}`;
    await expect(target, message).toBeVisible({ timeout: PROOF_TIMEOUT });
    await expect(target, message).toContainText(text, { timeout: PROOF_TIMEOUT });
  }

  /** The photo there (the box or the img) is the one the last `pickFile` handed over. */
  async expectPhoto(target: Locator): Promise<void> {
    if (!this.picked) throw new Error("expectPhoto: no photo was picked.");
    const wanted = `data:${this.picked.mimeType};base64,${this.picked.buffer.toString("base64")}`;
    await expect
      .poll(
        () =>
          target.evaluate((el, src) => {
            const img = el instanceof HTMLImageElement ? el : el.querySelector("img");
            return !!img && img.getClientRects().length > 0 && (img.currentSrc || img.src) === src;
          }, wanted),
        { message: "not done: the page does not show the picked photo", timeout: PROOF_TIMEOUT },
      )
      .toBe(true);
  }

  /** For a change the editor does not draw before publishing (a new post, a search title): the demo's draft holds the words. */
  async expectDrafted(text: string): Promise<void> {
    await expect
      .poll(() => this.page.evaluate(draftHolds, JSON.stringify(text).slice(1, -1)), {
        message: `not done: the draft does not hold ${JSON.stringify(text)}`,
        timeout: PROOF_TIMEOUT,
      })
      .toBe(true);
  }

  /** True once the bar counts at least one more change than when the script began. */
  async saved(): Promise<boolean> {
    const start = await this.begin();
    try {
      await expect.poll(async () => (await this.count()) ?? -1, { timeout: 5_000 }).toBeGreaterThan(start);
      this.done = true;
    } catch {
      this.done = false;
    }
    return this.done;
  }

  result(): TapResult {
    return { taps: this.taps, screens: [...this.screens], choices: [...this.choices], done: this.done };
  }

  /** The count, or null while the page is changing or has no bar. */
  private async count(): Promise<number | null> {
    return this.page.evaluate(readCount).catch(() => null);
  }

  private async begin(): Promise<number> {
    this.startCount ??= (await this.count()) ?? 0;
    return this.startCount;
  }

  private async act(action: () => Promise<void>): Promise<void> {
    await this.begin();
    await this.page.evaluate(() => Object.assign(window, { hlTapHere: true }));
    await action();
    await this.settle();
  }

  /** Waits for the editor to stop changing (and, after a change of page, for the demo to be back), then notes the screen. */
  private async settle(): Promise<void> {
    let surface: { title: string; choices: number } | null = null;
    let before = "";
    for (let i = 0; i < 20; i += 1) {
      await this.page.waitForTimeout(150);
      try {
        if (!(await this.page.evaluate(() => "hlTapHere" in window))) {
          await this.page.waitForLoadState("load");
          if (new URL(this.page.url()).searchParams.has("try-it")) await demoReady(this.page);
          await this.page.evaluate(() => Object.assign(window, { hlTapHere: true }));
        }
        surface = await this.page.evaluate(readSurface);
      } catch (error) {
        // The page was navigating under the read: read again.
        if (i === 19) throw error;
        continue;
      }
      const now = JSON.stringify(surface);
      if (now === before) break;
      before = now;
    }
    // Closed and opened again is a screen to read again.
    if (!surface) this.lastTitle = null;
    else if (surface.title !== this.lastTitle) {
      this.screens.push(surface.title);
      this.choices.push(surface.choices);
      this.lastTitle = surface.title;
    }
  }
}
