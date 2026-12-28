import { log } from "../env.ts";
import { cleanWebp } from "./webp-clean.ts";

export const MAX_WEB_BYTES = 450 * 1024;
const LONG_SIDE = 1600;
const PREVIEW_SIDE = 480;
/** The catalog grid's card file (spec R8): a 4:5 cover crop of at most 150 KB, WebP quality tried in this order. */
export const CARD_WIDTH = 720;
export const CARD_HEIGHT = 900;
export const MAX_CARD_BYTES = 150 * 1024;
const CARD_QUALITIES: readonly number[] = [78, 70, 62];
/**
 * The phone copy: the whole photo at most 800 wide, for a section that can open a page on a phone (`phoneCopy` in src/blocks/schema.ts).
 * It is a help, never a condition: a photo it cannot be made for is saved without one. Width and WebP quality, in the order tried; the
 * last is smaller, so the most detailed photos end with a copy too.
 */
export const SMALL_WIDTH = 800;
export const MAX_SMALL_BYTES = 150 * 1024;
const SMALL_LADDER: readonly (readonly [number, number])[] = [
  [SMALL_WIDTH, 78],
  [SMALL_WIDTH, 68],
  [SMALL_WIDTH, 58],
  [640, 58],
];
/** Long side and WebP quality, in the order tried; the first result within MAX_WEB_BYTES wins. */
const LADDER: readonly (readonly [number, number])[] = [
  [1600, 82],
  [1600, 75],
  [1280, 72],
  [1280, 60],
];

export type ConvertResult =
  | { ok: true; web: Uint8Array; preview: Uint8Array; card: Uint8Array; small: Uint8Array | null; width: number; height: number }
  | { ok: false; reason: "not_image" | "too_detailed" | "quota" | "damaged" };

/** A one-chunk stream over the same bytes (no copy), for each Images call. */
const streamOf = (bytes: Uint8Array): ReadableStream<Uint8Array> =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });

const isQuota = (error: unknown): boolean => {
  if (typeof error !== "object" || error === null) return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  return code === 9422 || String(code).includes("9422") || (typeof message === "string" && message.includes("9422"));
};

async function readAll(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The phone copy, from the original and never larger than the web file (`width`, `longSide`); null when no try fits, or when the binding refuses or answers with something broken. Never throws. */
async function phoneCopy(images: ImagesBinding, bytes: Uint8Array, width: number, longSide: number): Promise<Uint8Array | null> {
  try {
    for (const [most, quality] of SMALL_LADDER) {
      // A photo no wider than the last try has had it already.
      if (most < SMALL_WIDTH && width <= most) break;
      const result = await images
        .input(streamOf(bytes))
        .transform({ width: Math.min(most, width), height: longSide, fit: "scale-down" })
        .output({ format: "image/webp", quality });
      const out = await readAll(result.image());
      if (out.length <= MAX_SMALL_BYTES) return cleanWebp(out);
    }
  } catch (error) {
    log(isQuota(error) ? "uploads_quota" : "uploads_small_failed");
  }
  return null;
}

/**
 * Turns a phone photo (JPEG, PNG, WebP, HEIC) into a web-ready WebP of at most 450 KB, a small JPEG preview, a 720 by 900 WebP card of
 * at most 150 KB and, when the web file is wider than 800 or over 150 KB, a phone copy at most 800 wide of at most 150 KB.
 */
export async function convertPhoto(images: ImagesBinding, bytes: Uint8Array): Promise<ConvertResult> {
  try {
    const info = await images.info(streamOf(bytes));
    if (info.format === "image/svg+xml" || !("width" in info)) return { ok: false, reason: "not_image" };
    if (!(info.width > 0) || !(info.height > 0)) return { ok: false, reason: "damaged" };
    let web: Uint8Array | null = null;
    let longSide = LONG_SIDE;
    for (const [side, quality] of LADDER) {
      const result = await images
        .input(streamOf(bytes))
        .transform({ width: side, height: side, fit: "scale-down" })
        .output({ format: "image/webp", quality });
      const out = await readAll(result.image());
      if (out.length <= MAX_WEB_BYTES) {
        web = out;
        longSide = side;
        break;
      }
    }
    if (!web) return { ok: false, reason: "too_detailed" };
    const cleaned = cleanWebp(web);
    if (!cleaned) return { ok: false, reason: "damaged" };
    const previewResult = await images
      .input(streamOf(bytes))
      .transform({ width: PREVIEW_SIDE, height: PREVIEW_SIDE, fit: "scale-down" })
      .output({ format: "image/jpeg", quality: 70 });
    const preview = await readAll(previewResult.image());
    // The card is cut from the original, centred: the owner's photo has no focus point yet.
    let card: Uint8Array | null = null;
    for (const quality of CARD_QUALITIES) {
      const result = await images
        .input(streamOf(bytes))
        .transform({ width: CARD_WIDTH, height: CARD_HEIGHT, fit: "cover", gravity: "center" })
        .output({ format: "image/webp", quality });
      const out = await readAll(result.image());
      if (out.length <= MAX_CARD_BYTES) {
        card = out;
        break;
      }
    }
    if (!card) return { ok: false, reason: "too_detailed" };
    const cleanedCard = cleanWebp(card);
    if (!cleanedCard) return { ok: false, reason: "damaged" };
    const scale = Math.min(1, longSide / info.width, longSide / info.height);
    const width = Math.max(1, Math.round(info.width * scale));
    const height = Math.max(1, Math.round(info.height * scale));
    const small = width > SMALL_WIDTH || cleaned.length > MAX_SMALL_BYTES ? await phoneCopy(images, bytes, width, longSide) : null;
    return { ok: true, web: cleaned, preview, card: cleanedCard, small, width, height };
  } catch (error) {
    if (isQuota(error)) {
      log("uploads_quota");
      return { ok: false, reason: "quota" };
    }
    return { ok: false, reason: "not_image" };
  }
}
