// The logo rules Edit mode shows and enforces (build 7, E1). The words are data, so the owner's editor, the demo and the Worker
// say the same sentences; `{w}` and `{h}` in a sentence are the file's size. Import-free apart from the settings limits.
import { LOGO_MAX_RATIO, LOGO_MIN_HEIGHT, LOGO_MIN_WIDTH } from "../settings/brand.ts";

export { LOGO_MAX_RATIO, LOGO_MIN_HEIGHT, LOGO_MIN_WIDTH };

export const LOGO_ALT_MAX = 200;

export const LOGO_TIPS: string[] = [
  "SVG is the best kind of logo file, but an SVG can carry hidden code, so this site doesn't take one from an upload. Send your SVG to Huston Logic with the button below and they'll add it.",
  "To change it yourself now, use a PNG with a clear (see-through) background. JPEG and WebP work too.",
  "Wide and short works best, like a sign: at least 160 by 80 pixels, and about 600 by 200 is ideal. It shows 40 pixels tall at the top of every page.",
  "Two versions help: one with your business name (upload that one here) and one with only the mark, for the little icon in the browser tab (send that one to Huston Logic).",
];

export const LOGO_WORDS = {
  svg: "This is an SVG file. SVG files can carry hidden code, so this site doesn't take them from an upload. Export your logo as a PNG (in most design apps: Export, then PNG, at twice the size) and choose that, or send the SVG to Huston Logic and they'll add it for you.",
  notImage: "This file isn't a PNG, JPEG, WebP or HEIC image, so it can't be your logo. Export your logo as a PNG and choose that.",
  tooSmall: "Your logo is {w} by {h} pixels. It needs to be at least 160 pixels wide and 80 tall to stay sharp. Export it larger (about 600 by 200 works well) and choose it again.",
  tooTall: "Your logo is {w} by {h} pixels, taller than it is wide, so it won't fit the top of the page. Use a version with the name beside the mark, or trim the empty space above and below it.",
  tooWide: "Your logo is {w} by {h} pixels, more than 6 times wider than it is tall, so it would be too small to read. Use a shorter version, or trim the empty space at its sides.",
  noAlt: "Type your business name as the logo shows it. Screen readers read it out, and it names the link to your home page.",
  altTooLong: "Keep the description to 200 characters or fewer.",
  notPhoto: "That file is a PDF. Choose a picture of your logo instead.",
  missing: "That logo file isn't in your uploads any more. Choose it again.",
};

export const fillLogoWords = (text: string, width: number, height: number): string => text.replaceAll("{w}", String(width)).replaceAll("{h}", String(height));

/** The sentence for the first rule a logo of this size breaks, or null when it fits. */
export function logoProblem(width: number, height: number): string | null {
  if (width < LOGO_MIN_WIDTH || height < LOGO_MIN_HEIGHT) return fillLogoWords(LOGO_WORDS.tooSmall, width, height);
  if (height > width) return fillLogoWords(LOGO_WORDS.tooTall, width, height);
  if (width / height > LOGO_MAX_RATIO) return fillLogoWords(LOGO_WORDS.tooWide, width, height);
  return null;
}
