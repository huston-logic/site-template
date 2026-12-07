// What an address in the catch-all route names. Pure and import-free, so the route and its test share it.
export type Target = { kind: "page"; path: string } | { kind: "item"; pagePath: string; slug: string } | { kind: "thanks" };

export type TargetContext = { thanksPath: string; catalogPagePath: string | null };

/** The thank-you page, a catalog piece (two segments, the first the catalog page), a page of one or two segments, or nothing. */
export function targetFor(segments: readonly string[], { thanksPath, catalogPagePath }: TargetContext): Target | undefined {
  const address = `/${segments.join("/")}`;
  if (address === thanksPath) return { kind: "thanks" };
  if (segments.length === 1) return { kind: "page", path: address };
  if (segments.length === 2) {
    if (catalogPagePath !== null && catalogPagePath !== "/" && catalogPagePath === `/${segments[0]}`) return { kind: "item", pagePath: catalogPagePath, slug: segments[1] as string };
    return { kind: "page", path: address };
  }
  return undefined;
}

/** Every address the catch-all builds: each live page but `/` and the blog (own routes), each piece, and the thanks page. */
export function staticParams(input: TargetContext & { pagePaths: readonly string[]; itemSlugs: readonly string[]; blogPath: string }): { path: string[] }[] {
  const pages = input.pagePaths.filter((path) => path !== "/" && path !== input.blogPath).map((path) => ({ path: path.slice(1).split("/") }));
  const catalogPage = input.catalogPagePath;
  const pieces = catalogPage === null || catalogPage === "/" ? [] : input.itemSlugs.map((slug) => ({ path: [catalogPage.slice(1), slug] }));
  return [...pages, ...pieces, { path: input.thanksPath.slice(1).split("/") }];
}
