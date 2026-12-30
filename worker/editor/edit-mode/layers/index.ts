// The editor's layers, in the order they run. Each has a marker in script.ts, a file here and a twin for the demo in ../try-it/layers/.
// docs/EDITING.md, "Layers and shared rules".
import { BUSINESS_SCRIPT } from "./business.ts";
import { BUTTONS_SCRIPT } from "./buttons.ts";
import { CHAT_SCRIPT } from "./chat.ts";
import { FORMAT_SCRIPT } from "./format.ts";
import { HOURS_SCRIPT } from "./hours.ts";
import { LISTS_SCRIPT } from "./lists.ts";
import { LOOKS_SCRIPT } from "./looks.ts";
import { MENU_SCRIPT } from "./menu.ts";
import { NUDGES_SCRIPT } from "./nudges.ts";
import { PHOTOS_SCRIPT } from "./photos.ts";
import { POST_SCRIPT } from "./post.ts";
import { QUICK_SCRIPT } from "./quick.ts";
import { VISITOR_SCRIPT } from "./visitor.ts";

export const LAYERS = [
  ["/*HL_CHAT*/", CHAT_SCRIPT],
  ["/*HL_FORMAT*/", FORMAT_SCRIPT],
  ["/*HL_QUICK*/", [QUICK_SCRIPT, MENU_SCRIPT].join("\n")],
  ["/*HL_HOURS*/", [HOURS_SCRIPT, BUSINESS_SCRIPT].join("\n")],
  ["/*HL_LISTS*/", LISTS_SCRIPT],
  ["/*HL_PHOTOS*/", PHOTOS_SCRIPT],
  ["/*HL_POST*/", POST_SCRIPT],
  ["/*HL_BUTTONS*/", BUTTONS_SCRIPT],
  ["/*HL_NUDGES*/", NUDGES_SCRIPT],
  ["/*HL_LOOKS*/", LOOKS_SCRIPT],
  ["/*HL_VISITOR*/", VISITOR_SCRIPT],
] as const satisfies readonly (readonly [string, string])[];

export type LayerMarker = (typeof LAYERS)[number][0];
