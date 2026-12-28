// Which of a site's page files the browser specs may pick to work on (edit-sheet-support.ts). Import-free, so the rules are tested on a
// made-up list of files (scripts/page-picks.test.mjs): the template has no sample sites to try them on.

export interface PageFile { file: string; path?: string; title?: string; status?: string; demo?: unknown; menu?: { label?: string; places?: string[] }; blocks?: { type?: unknown }[] }

/** The live pages that are the site's own. A page file with a `demo` key is a made-up business's sample site, which the owner's editor leaves alone. */
export const ownPages = (files: readonly PageFile[]): PageFile[] => files.filter((file) => file.status === "live" && typeof file.path === "string" && file.demo === undefined);

/** The page a job that adds to a list goes to, a live page without such a list to start on, and which list it is: questions where a page has them, else services. */
export function addJobPages(files: readonly PageFile[], serves: (type: unknown, need: "faq" | "services") => boolean): { need: "faq" | "services"; on: string; from: string } {
  // Home first: it is the first page the editor looks on.
  const pages = [...ownPages(files)].sort((a, b) => Number(b.path === "/") - Number(a.path === "/"));
  const has = (file: PageFile, need: "faq" | "services"): boolean => file.blocks?.some((block) => serves(block.type, need)) === true;
  const need = pages.some((file) => has(file, "faq")) ? "faq" : "services";
  const on = pages.find((file) => has(file, need));
  const from = pages.find((file) => !has(file, need));
  if (!on || !from) throw new Error("The specs need a list of questions or services on a live page, and a live page without it.");
  return { need, on: on.path as string, from: from.path as string };
}
