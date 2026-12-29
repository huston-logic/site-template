// The demo's twins of the editor's layers (../../layers/index.ts), by marker.
import type { LayerMarker } from "../../layers/index.ts";
import { TRY_IT_BUTTONS_SCRIPT } from "./buttons.ts";
import { TRY_IT_CHAT_SCRIPT } from "./chat.ts";
import { TRY_IT_FORMAT_SCRIPT } from "./format.ts";
import { TRY_IT_HOURS_SCRIPT } from "./hours.ts";
import { TRY_IT_LISTS_SCRIPT } from "./lists.ts";
import { TRY_IT_LOOKS_SCRIPT } from "./looks.ts";
import { TRY_IT_NUDGES_SCRIPT } from "./nudges.ts";
import { TRY_IT_PHOTOS_SCRIPT } from "./photos.ts";
import { TRY_IT_POST_SCRIPT } from "./post.ts";
import { TRY_IT_QUICK_SCRIPT } from "./quick.ts";

export const TRY_IT_LAYERS: Readonly<Record<LayerMarker, string>> = {
  "/*HL_CHAT*/": TRY_IT_CHAT_SCRIPT,
  "/*HL_FORMAT*/": TRY_IT_FORMAT_SCRIPT,
  "/*HL_QUICK*/": TRY_IT_QUICK_SCRIPT,
  "/*HL_HOURS*/": TRY_IT_HOURS_SCRIPT,
  "/*HL_LISTS*/": TRY_IT_LISTS_SCRIPT,
  "/*HL_PHOTOS*/": TRY_IT_PHOTOS_SCRIPT,
  "/*HL_POST*/": TRY_IT_POST_SCRIPT,
  "/*HL_BUTTONS*/": TRY_IT_BUTTONS_SCRIPT,
  "/*HL_NUDGES*/": TRY_IT_NUDGES_SCRIPT,
  "/*HL_LOOKS*/": TRY_IT_LOOKS_SCRIPT,
  // The view is the owner's own: it asks for nothing, so the demo has nothing to answer.
  "/*HL_VISITOR*/": "",
};
