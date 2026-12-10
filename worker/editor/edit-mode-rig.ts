// Test support for the browser check of Edit mode (tests/a11y/edit-mode.spec.ts): the real `handleOwner` over the editor's fakes,
// behind a faked Cloudflare Access sign-in. Not production code; nothing imports it from the Worker.
import { DEFAULT_UPLOADS } from "../config.ts";
import { resetAccessKeyCache } from "./access.ts";
import { FakeGitHub } from "./fake-github.ts";
import { handleOwner, type OAuthHelpersLike, type OwnerContext } from "./owner-routes.ts";
import type { ThemeColors } from "./owner-page.ts";
import { seedFiles } from "./test-support.ts";
import { makeUploadsEditor, type UploadsEditor } from "./uploads-test-support.ts";

export const RIG_SITE = "https://example.test";
const TEAM = "example-team.cloudflareaccess.com";
const AUD = "aud-tag-0123456789abcdef";
const THEME: ThemeColors = { white: "#ffffff", ink: "#1c1917", ink2: "#44403c", silver: "#f5f5f4", silver2: "#e7e5e4", green: "#1e4fa3", greenDeep: "#173b7a", rust: "#9a3412", line: "#d6d3d1", tint: "#e8eefa" };
const RS256 = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) } as const;
const b64json = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

let keys: Promise<{ pair: CryptoKeyPair; jwk: JsonWebKey }> | null = null;
function accessKeys(): Promise<{ pair: CryptoKeyPair; jwk: JsonWebKey }> {
  keys ??= (async () => {
    const pair = (await crypto.subtle.generateKey(RS256, true, ["sign", "verify"])) as CryptoKeyPair;
    return { pair, jwk: { ...((await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey), kid: "k1", use: "sig", alg: "RS256" } };
  })();
  return keys;
}

export async function accessToken(email = "owner@example.test"): Promise<string> {
  const { pair } = await accessKeys();
  const head = b64json({ alg: "RS256", typ: "JWT", kid: "k1" });
  const now = Date.now() / 1000;
  const body = b64json({ iss: `https://${TEAM}`, aud: [AUD], email, nbf: now - 600, exp: now + 3600 });
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${Buffer.from(sig).toString("base64url")}`;
}

export interface OwnerRig {
  t: UploadsEditor;
  ctx: OwnerContext;
  /** Runs a request the way the Worker would, signed in as the owner. */
  handle(request: Request): Promise<Response>;
}

/** The editor on a site made of `pages` (path of the page file in the repo to its JSON text), with uploads and Edit mode on. */
export async function makeOwnerRig(pages: Record<string, string>): Promise<OwnerRig> {
  const { jwk } = await accessKeys();
  resetAccessKeyCache();
  const files = Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => !path.startsWith("src/content/pages/")));
  const t = makeUploadsEditor({
    github: new FakeGitHub({ ...files, ...pages }),
    config: { access: { teamDomain: TEAM, aud: AUD }, uploads: { ...DEFAULT_UPLOADS, enabled: true }, editMode: true },
  });
  const ctx: OwnerContext = { editor: t.editor, config: t.config, oauth: {} as OAuthHelpersLike, theme: THEME, fetch: (async () => Response.json({ keys: [jwk] })) as typeof fetch };
  return { t, ctx, handle: async (request) => handleOwner(request, ctx) };
}
