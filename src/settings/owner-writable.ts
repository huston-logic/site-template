// What the site editor can write, in one import-free list: the editor's commit allow-list (worker/editor/site-reader.ts)
// ends here, and the rule that no test may pin the site's own content reads it (src/content/no-content-pins.test.ts).
// The owner can change any of these at any time, so no code and no test may expect a particular value in one.
import { SETTINGS_NAMES, settingsPath } from "./names.ts";
import { FONTS_PATH, PALETTE_PATH } from "../brand/generated.ts";
import { PAGE_FILE_RE } from "../blocks/schema.ts";
import { CONTACT_FORM_ID, FORM_DIR, formFilePath } from "../forms/schema.ts";
import { REGISTRY_PATH } from "../forms/registry.ts";

/** Single files: the settings files and the files the editor generates. */
export const OWNER_WRITABLE_FILES: readonly string[] = [...SETTINGS_NAMES.map(settingsPath), PALETTE_PATH, FONTS_PATH, REGISTRY_PATH];

/** Folders whose files the editor writes: page files, item files, form files and uploads. */
export const OWNER_WRITABLE_DIRS: readonly string[] = ["src/content/pages/", "src/content/collections/", `${FORM_DIR}/`, "public/images/uploads/", "public/files/"];

/** True for a repo path the editor may write. The contact form's file is code (it wires the Worker), so it is not one. */
export function isOwnerWritable(path: string): boolean {
  if (OWNER_WRITABLE_FILES.includes(path)) return true;
  if (path === formFilePath(CONTACT_FORM_ID)) return false;
  if (path.startsWith("src/content/pages/")) return PAGE_FILE_RE.test(path);
  return OWNER_WRITABLE_DIRS.some((dir) => path.startsWith(dir));
}
