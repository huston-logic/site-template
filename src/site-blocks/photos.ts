// Smaller copies of this site's own photos, for a section that draws a photo at its own size (docs: README.md in this folder,
// "Photos in your own sections"). Site-owned: the template ships it empty and never changes it. The key is the photo's public
// address; `small` and `phone` are files you made beside it, each with its own size. A photo with no entry has no smaller copy,
// except an uploaded one with a phone copy beside it (<id>-small.webp), which photoFile finds by itself.
//
//   "/images/team/sam.jpg": {
//     small: { src: "/images/team/sam-640.webp", width: 640, height: 427 },
//     phone: { src: "/images/team/sam-400.webp", width: 400, height: 267 },
//   },
import type { Copy } from "../lib/image-size.ts";

export const photoCopies: Record<string, { small?: Copy; phone?: Copy }> = {};
