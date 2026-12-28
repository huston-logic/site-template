// Server only (it reads files at build time): the size of any photo on the site, so a section that draws a photo at its own
// size (not cropped into a slot) can work for the site's own photos and for the ones the owner uploads. Smaller copies
// come from src/site-blocks/photos.ts and, for an uploaded photo, from the phone copy the editor put beside it. An unknown or unreadable file stops the build and names the file.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { photoCopies } from "../site-blocks/photos.ts";
import { imageSize, type Copy } from "./image-size.ts";

export type PhotoFile = { width: number; height: number; small?: Copy; phone?: Copy };

const cache = new Map<string, PhotoFile>();

const UPLOAD = /^\/images\/uploads\/[a-z0-9]{8}\.webp$/;

type Size = { width: number; height: number };
/** Whether `copy` can be `photo` made smaller: not wider, and of the same shape when each side may be a pixel off by rounding. */
const isCopyOf = (copy: Size, photo: Size): boolean =>
  copy.width <= photo.width + 1 && (copy.width - 1) * (photo.height - 1) <= (photo.width + 1) * (copy.height + 1) && (photo.width - 1) * (copy.height - 1) <= (copy.width + 1) * (photo.height + 1);

/**
 * The phone copy the editor put beside an uploaded photo (`<id>-small.webp`), or undefined: most uploads have none, and that is never an
 * error. One of another shape, or wider, is left from an older photo of that name, so none is served.
 */
function uploadedCopy(src: string, photo: Size, root: string): Copy | undefined {
  if (!UPLOAD.test(src)) return undefined;
  const copy = src.replace(/\.webp$/, "-small.webp");
  try {
    const size = imageSize(readFileSync(join(root, "public", copy)));
    return size !== null && isCopyOf(size, photo) ? { src: copy, ...size } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The size of the photo at `src` (a public address such as /images/uploads/k3x9q2mz.webp), read from its file under public/,
 * with the smaller copies the site lists for it. For an uploaded photo the site lists no small copy of, `small` is the phone copy beside it. `root` is the project folder (default: where the build runs).
 */
export function photoFile(src: string, root: string = process.cwd()): PhotoFile {
  const key = `${root}\0${src}`;
  const known = cache.get(key);
  if (known) return known;
  if (!/^\/[^?#\\]+$/.test(src) || src.split("/").includes("..")) throw new Error(`photoFile: "${src}" is not a public address of a photo (like /images/team/sam.jpg).`);
  let bytes: Uint8Array;
  try {
    bytes = readFileSync(join(root, "public", src));
  } catch {
    throw new Error(`photoFile: there is no file public${src}. Add the photo, or fix the address.`);
  }
  const size = imageSize(bytes);
  if (size === null) throw new Error(`photoFile: public${src} is not a JPEG, PNG or WebP picture the build can read.`);
  const copies = photoCopies[src];
  const small = copies?.small ?? uploadedCopy(src, size, root);
  const found: PhotoFile = { ...size, ...(small ? { small } : {}), ...(copies?.phone ? { phone: copies.phone } : {}) };
  cache.set(key, found);
  return found;
}
