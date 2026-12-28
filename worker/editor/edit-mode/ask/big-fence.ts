// The fence of a big build (docs/superpowers/specs/2026-12-13-edit-mode-big-asks-design.md, B3): the only paths a build may change, and
// how. One list for the Worker (big-runner.ts, on the built branch and again at the exact head) and for the repository's own check
// (scripts/big-ask-scope.mjs). Import-free. Anything not named here is refused; nothing is allowed by leaving it out.

export const BIG_ASK_FENCE = {
  /** The new section's own folder: flat, TypeScript only, every file new, with a definition.ts. No dot in a name, so no test or .d.ts. */
  section: /^src\/site-blocks\/([a-z][a-z0-9]*(?:-[a-z0-9]+)*)\/[A-Za-z][A-Za-z0-9-]*\.tsx?$/,
  /** The two lists a site's own section is added to (src/site-blocks/README.md, step 4): edited, never made or removed. */
  registration: ["src/site-blocks/definitions.ts", "src/site-blocks/components.tsx"],
  /** Pages that place the section: edited or new, never removed. */
  page: /^src\/content\/pages\/[a-z0-9]+(?:-{1,2}[a-z0-9]+)*\.json$/,
  /** New pictures only. The owner's own uploads folder is not a build's to write. */
  image: /^public\/images\/(?!uploads\/)(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*[a-z0-9]+(?:-[a-z0-9]+)*\.(?:webp|png|jpe?g)$/,
  /** Written by `npm run blocks:catalog` from the section's definition, never by the agent. */
  generated: ["docs/BLOCKS.md", "docs/blocks.json", "docs/EDITING-LANES.md"],
  /** A build is one section and the pages that show it. */
  maxFiles: 60,
} as const;

/** GitHub's word for what happened to a file; `previous` is where a renamed file was. */
export interface FenceFile {
  path: string;
  status: string;
  previous?: string;
}
export interface FenceProblem {
  path: string;
  reason: string;
}

const within = (list: readonly string[], path: string): boolean => list.includes(path);

function problemOf({ path, status, previous }: FenceFile): string | null {
  // A rename takes a file away from where it was, which may be anywhere.
  if (previous !== undefined) return "a build may not move or rename a file";
  const allowed = BIG_ASK_FENCE.section.test(path)
    ? ["added"]
    : within(BIG_ASK_FENCE.registration, path) || within(BIG_ASK_FENCE.generated, path)
      ? ["modified"]
      : BIG_ASK_FENCE.page.test(path)
        ? ["added", "modified"]
        : BIG_ASK_FENCE.image.test(path)
          ? ["added"]
          : null;
  if (allowed === null) return "a build may not touch this file";
  return allowed.includes(status) ? null : `a build may only ${allowed.map((word) => (word === "added" ? "add" : "edit")).join(" or ")} this file, and it was ${status}`;
}

/** Why a build leaves the fence, or an empty list. `complete` false means the list of files may have been cut, which is refused. */
export function fenceProblems(files: readonly FenceFile[], complete = true): FenceProblem[] {
  const problems = files.flatMap((file) => {
    const reason = problemOf(file);
    return reason === null ? [] : [{ path: file.path, reason }];
  });
  if (!complete || files.length > BIG_ASK_FENCE.maxFiles) problems.push({ path: "(the whole build)", reason: `it changes more than ${BIG_ASK_FENCE.maxFiles} files` });
  const folders = new Set(files.flatMap((file) => BIG_ASK_FENCE.section.exec(file.path)?.[1] ?? []));
  if (folders.size > 1) problems.push({ path: "src/site-blocks/", reason: "a build adds one section, and this adds more" });
  // definition.ts being new is what makes the folder a new one: every section has one, so an older section's folder cannot pass.
  for (const folder of folders) {
    const definition = `src/site-blocks/${folder}/definition.ts`;
    if (!files.some((file) => file.path === definition && file.status === "added")) problems.push({ path: definition, reason: "the new section has no definition of its own" });
  }
  if (folders.size === 0) problems.push({ path: "src/site-blocks/", reason: "it adds no section" });
  return problems;
}
