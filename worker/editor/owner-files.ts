// The owner's guide and notes: files the build writes under /_owner/ while the editor is on. They are served only here, behind the
// owner's sign-in (the Worker answers the public side of /_owner/ with a 404, worker/index.ts). The mapping is strict: a fixed list of
// shapes, never a path built from what was asked for.
import { BASE_HEADERS } from "../http.ts";
import type { AssetsLike } from "./types.ts";

export type OwnerSection = "guide" | "notes";

export interface OwnerFileTarget {
  section: OwnerSection;
  /** The path of the file in the build. */
  asset: string;
  contentType: string;
  html: boolean;
}

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
};

const GUIDE_FILE = /^([a-z0-9-]+)\.(jpg|png|webp|js|css)$/;
const NOTE_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const HTML = "text/html; charset=utf-8";

/** Maps an owner address to the build's file, or null when it is not one of the shapes (the caller then answers 404). */
export function ownerFileTarget(path: string): OwnerFileTarget | null {
  if (path === "/owner/guide") return { section: "guide", asset: "/_owner/guide/index.html", contentType: HTML, html: true };
  if (path === "/owner/notes") return { section: "notes", asset: "/_owner/notes/index.html", contentType: HTML, html: true };
  const guide = path.startsWith("/owner/guide/") ? GUIDE_FILE.exec(path.slice("/owner/guide/".length)) : null;
  if (guide) return { section: "guide", asset: `/_owner/guide/${guide[1]}.${guide[2]}`, contentType: TYPES[guide[2] as string] as string, html: false };
  const month = path.startsWith("/owner/notes/") ? path.slice("/owner/notes/".length) : "";
  if (NOTE_MONTH.test(month)) return { section: "notes", asset: `/_owner/notes/${month}.html`, contentType: HTML, html: true };
  return null;
}

/** Reads one file through ASSETS. The assets service may answer a redirect for a file name (it tidies .html); follow at most two inside /_owner/. */
export async function readOwnerAsset(assets: AssetsLike | undefined, asset: string, origin: string): Promise<ArrayBuffer | null> {
  if (!assets) return null;
  try {
    let target = asset;
    for (let hop = 0; hop < 3; hop += 1) {
      const response = await assets.fetch(new Request(new URL(target, origin), { redirect: "manual" }));
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        const next = location ? new URL(location, origin) : null;
        if (!next || next.origin !== new URL(origin).origin || !next.pathname.startsWith("/_owner/")) return null;
        target = next.pathname;
        continue;
      }
      return response.ok ? await response.arrayBuffer() : null;
    }
  } catch {
    // The same answer as a file that is not there.
  }
  return null;
}

/** The headers of a served owner file: never cached, and a page gets the owner CSP (a script only on the guide, for its print button). */
export function ownerFileHeaders(target: OwnerFileTarget, baseCsp: string): Headers {
  const headers = new Headers({ ...BASE_HEADERS, "content-type": target.contentType, "cache-control": "no-store" });
  if (target.html) {
    headers.set("referrer-policy", "no-referrer");
    headers.set("content-security-policy", target.section === "guide" ? baseCsp.replace("default-src 'none';", "default-src 'none'; script-src 'self';") : baseCsp);
  } else {
    headers.set("content-security-policy", "default-src 'none'; sandbox");
  }
  return headers;
}
