// Made the pictures in tests/fixtures/pictures/ that the busy owner (scripts/busy-owner.mjs) "uploads". Run by hand, never in CI:
//   node scripts/busy-owner-pictures.mjs                    all of them
//   node scripts/busy-owner-pictures.mjs photo-small.webp   only the ones named
// They stand in for what the site's converter (worker/uploads/convert.ts) makes of a detailed phone photo: a WebP 1600 pixels on its
// long side just under the 450 KB it allows, the 720 by 900 card and the 800 wide phone copy under 150 KB each, and a small picture an owner may upload too. The picture
// is drawn by ffmpeg (a fractal with fine grain), so there is no photo to license. Needs ffmpeg with libwebp.
import { execFileSync } from "node:child_process";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cleanWebp } from "../worker/uploads/webp-clean.ts";

const DIR = fileURLToPath(new URL("../tests/fixtures/pictures/", import.meta.url));

/** Each picture: its size, the grain that makes it as heavy as a real photo, and the most bytes the converter would let through. */
const PICTURES = [
  { name: "photo.webp", width: 1600, height: 1067, grain: 6, quality: 82, most: 450 * 1024 },
  { name: "photo-card.webp", width: 720, height: 900, grain: 0, quality: 70, most: 150 * 1024 },
  { name: "photo-small.webp", width: 800, height: 534, grain: 6, quality: 78, most: 150 * 1024 },
  { name: "small.webp", width: 640, height: 480, grain: 6, quality: 82, most: 450 * 1024 },
];

const named = process.argv.slice(2);
for (const { name, width, height, grain, quality, most } of PICTURES.filter((picture) => named.length === 0 || named.includes(picture.name))) {
  const file = `${DIR}${name}`;
  const filter = `scale=${width}:${height},hue=h=200:s=0.6,noise=alls=${grain}:allf=t:all_seed=7`;
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", `mandelbrot=size=${width}x${height}:start_scale=0.02:maxiter=400`, "-frames:v", "1", "-vf", filter, "-c:v", "libwebp", "-quality", String(quality), file]);
  const clean = cleanWebp(new Uint8Array(readFileSync(file)));
  if (clean === null) throw new Error(`${name} is not a picture the site would store.`);
  writeFileSync(file, clean);
  const { size } = statSync(file);
  console.log(`${name}: ${width} by ${height}, ${Math.round(size / 1024)} KB`);
  if (size > most) throw new Error(`${name} is ${size} bytes, over the ${most} the converter allows. Lower its grain.`);
}
