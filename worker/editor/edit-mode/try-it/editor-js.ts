// The try-it editor script (docs/superpowers/specs/2026-12-10-edit-mode-build-3-design.md, T4), written to out/_try-it/editor.js by
// scripts/finish-build.mjs: a boot line, then build 1's script with its ask marker replaced by the try-it layer (and the ask box
// before it while the demo ask is on, else the screens of its sample answers and the samples themselves) and each layer followed by the demo's twin (layers/index.ts). EDIT_SCRIPT itself is untouched, so the owner's editor.js stays as it is.
import { ALT_MAX } from "../../../../src/edit-mode/fields.ts";
import { ASK_LIMITS, ASK_MARKER } from "../ask/contract.ts";
import { ASK_SCRIPT } from "../ask-script.ts";
import { editScript } from "../script.ts";
import { ASK_ANSWERS_SCRIPT } from "../layers/ask-answers.ts";
import { TRY_IT_ASK_SCRIPT } from "./layers/ask-samples.ts";
import { TRY_IT_LIMITS } from "./contract.ts";
import { TRY_IT_LAYERS } from "./layers/index.ts";
import { TRY_IT_SCRIPT } from "./script.ts";
import type { ThemeColors } from "../../owner-page.ts";

export interface TryItEditorOptions {
  /** The owner page's colors (`editor.pageColors`). */
  colors: ThemeColors;
  photoBytes: number;
  /** The site's IANA time zone (`business.timeZone`): the date of an item the visitor adds. */
  timeZone?: string;
  /** The site's menu is fixed (`fixedMenu`): the demo's new page form leaves out "Show it in the menu". */
  fixedMenu?: boolean;
  /** The demo ask box is on (production build, `tryIt.ai.enabled`). */
  ai: boolean;
  /** `contact.turnstileSiteKey`; the demo ask needs it (a local host uses Cloudflare's test key). */
  turnstileSiteKey: string | null;
  /** Script text that goes before everything else (the build passes the color judge, scripts/brand-judge.mjs, which defines `window.HLJudge`). The Worker never reads files, so the build supplies it. */
  prelude?: string;
}

/** The boot line: JSON on one line, with "<" and the two line separators escaped. Public values only. */
function bootLine(opts: TryItEditorOptions): string {
  const boot = {
    colors: opts.colors,
    uploadsOn: true,
    photoBytes: opts.photoBytes,
    timeZone: opts.timeZone ?? "UTC",
    altMax: ALT_MAX,
    // Only the demo has the documents of a page that stands for a made-up site of its own (data-hl-own).
    ownPages: true,
    ...(opts.fixedMenu ? { fixedMenu: true } : {}),
    ...(opts.ai ? { ask: { maxAskChars: ASK_LIMITS.maxAskChars } } : {}),
    tryIt: { ai: opts.ai, turnstileSiteKey: opts.turnstileSiteKey },
  };
  const json = JSON.stringify(boot).replace(/</g, "\\u003c").replace(new RegExp("[" + String.fromCharCode(0x2028, 0x2029) + "]", "g"), (c) => "\\u" + c.charCodeAt(0).toString(16));
  return `var HL_EDIT_BOOT = ${json};\n`;
}

export function tryItEditorJs(opts: TryItEditorOptions): string {
  return (opts.prelude ?? "") + bootLine(opts) + editScript(TRY_IT_LAYERS).replace(ASK_MARKER + "\n", () => (opts.ai ? ASK_SCRIPT + "\n" + TRY_IT_SCRIPT : ASK_ANSWERS_SCRIPT + TRY_IT_SCRIPT + TRY_IT_ASK_SCRIPT) + "\n");
}

/** The options the build uses: the site's own colors and Turnstile key, and the demo ask only on a production build with it on. */
export function tryItOptionsFor(config: {
  editor: { pageColors: ThemeColors; editMode: { tryIt: { enabled: boolean; ai: { enabled: boolean } } } };
  contact: { turnstileSiteKey: string | null };
  business?: { timeZone?: string };
  fixedMenu?: boolean;
}, production: boolean): TryItEditorOptions {
  const tryIt = config.editor.editMode.tryIt;
  return {
    colors: config.editor.pageColors,
    photoBytes: TRY_IT_LIMITS.maxPhotoBytes,
    timeZone: config.business?.timeZone ?? "UTC",
    ...(config.fixedMenu === true ? { fixedMenu: true } : {}),
    ai: production && tryIt.enabled && tryIt.ai.enabled,
    turnstileSiteKey: config.contact.turnstileSiteKey,
  };
}
