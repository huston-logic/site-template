// Which part of a photo to keep when its slot crops it (Edit mode build 12, spec 7.3): the busiest part, or a face where the
// browser can find one, as one of the five places a photo's `focus` can name. Pure numbers and import-free apart from types.
import type { ImageFocus } from "../blocks/schema.ts";

/** Shapes this close show nearly the whole photo, so there is nothing to choose. */
const SAME_SHAPE = 0.05;
/** A side must hold this much more than the middle to be chosen, so a photo with no clear subject stays centered. */
const CLEARLY = 1.02;

/** How much of a list of equal cells the span from `from` to `to` (0 to 1) holds, counting cells it cuts in part. */
function heldBy(cells: readonly number[], from: number, to: number): number {
  return cells.reduce((sum, value, at) => sum + value * Math.max(0, Math.min(to * cells.length, at + 1) - Math.max(from * cells.length, at)), 0);
}

/**
 * The place to keep. `energy` is rows of cells from the top (`energyOf`); the ratios are width over height; `face` is in parts of
 * the photo from its top left corner (0 to 1). A photo wider than its slot loses its sides (left, center or right); a taller one
 * loses its top and bottom.
 */
export function pickFocus(energy: readonly number[][], photoRatio: number, slotRatio: number, face?: { x: number; y: number; w: number; h: number }): ImageFocus {
  if (!(photoRatio > 0 && slotRatio > 0) || Math.abs(photoRatio / slotRatio - 1) <= SAME_SHAPE) return "center";
  const sides = photoRatio > slotRatio;
  const shown = sides ? slotRatio / photoRatio : photoRatio / slotRatio;
  const windows: { focus: ImageFocus; from: number }[] = [
    { focus: "center", from: (1 - shown) / 2 },
    { focus: sides ? "left" : "top", from: 0 },
    { focus: sides ? "right" : "bottom", from: 1 - shown },
  ];
  if (face) {
    const middle = sides ? face.x + face.w / 2 : face.y + face.h / 2;
    const away = (from: number): number => Math.abs(from + shown / 2 - middle);
    return windows.reduce((best, next) => (away(next.from) < away(best.from) ? next : best)).focus;
  }
  const line = sides ? (energy[0] ?? []).map((_, x) => energy.reduce((sum, row) => sum + (row[x] ?? 0), 0)) : energy.map((row) => row.reduce((sum, value) => sum + value, 0));
  const [center, ...edges] = windows.map(({ focus, from }) => ({ focus, held: heldBy(line, from, from + shown) }));
  const best = edges[1].held > edges[0].held ? edges[1] : edges[0];
  return best.held > center.held * CLEARLY ? best.focus : "center";
}

/** Edge strength per cell of a `cells` by `cells` grid over RGBA pixels: how much each pixel's lightness differs from the next one across and down, averaged. */
export function energyOf(pixels: Uint8ClampedArray, width: number, height: number, cells = 12): number[][] {
  // A see-through pixel is judged as it looks on white.
  const light = (x: number, y: number): number => {
    const at = (y * width + x) * 4;
    const solid = pixels[at + 3] / 255;
    return (0.299 * pixels[at] + 0.587 * pixels[at + 1] + 0.114 * pixels[at + 2]) * solid + 255 * (1 - solid);
  };
  const sums = Array.from({ length: cells }, () => new Array<number>(cells).fill(0));
  const counts = Array.from({ length: cells }, () => new Array<number>(cells).fill(0));
  for (let y = 0; y < height; y++) {
    const row = Math.floor((y * cells) / height);
    for (let x = 0; x < width; x++) {
      const col = Math.floor((x * cells) / width);
      const here = light(x, y);
      sums[row][col] += (x + 1 < width ? Math.abs(light(x + 1, y) - here) : 0) + (y + 1 < height ? Math.abs(light(x, y + 1) - here) : 0);
      counts[row][col] += 1;
    }
  }
  return sums.map((row, y) => row.map((sum, x) => (counts[y][x] === 0 ? 0 : sum / counts[y][x])));
}
