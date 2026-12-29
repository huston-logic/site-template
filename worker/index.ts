// The Worker entry named by wrangler.jsonc `main`. The contact form (/api/*) always goes straight to the contact Worker,
// so it never depends on the editor. The owner's editor (spec, "Paths and modes") answers only on the site's own host in
// production, and only on its own paths; everything else is a plain 404. This is the one file that imports the OAuth library.
import { type OAuthHelpers, OAuthProvider } from "@cloudflare/workers-oauth-provider";
import { siteConfig } from "../site.config.ts";
import { workerConfig } from "./config.ts";
import contactWorker from "./contact.ts";
import { log, type EditorEnv } from "./env.ts";
import { buildAsk, buildEditor } from "./editor/factory.ts";
import { presentSecretNames } from "./editor/connections.ts";
import { editorActive, isEditorPath, missingBindings } from "./editor/gate.ts";
import { plainText } from "./http.ts";
import { handleMcp } from "./editor/mcp.ts";
import { handleOwner } from "./editor/owner-routes.ts";
import { scheduledTick } from "./editor/watch.ts";
import { requestNotifier } from "./editor/request-email.ts";
import { comesDownOnItsOwn } from "./timed.ts";

type ProviderEnv = EditorEnv & { OAUTH_PROVIDER?: OAuthHelpers };

const AUTHORIZE_PATH = "/owner/connect";
const REGISTER_PATH = "/oauth/register";
const TOKEN_PATH = "/oauth/token";
const MCP_PATH = "/mcp";

const plain = (status: number, message: string): Response => plainText(status, `${message}\n`);

const notFound = (): Response => plain(404, "Not found.");

/** The owner's email from the token's grant props (set by the consent page), or null when the props are not what we wrote. */
function emailFrom(props: unknown): string | null {
  if (typeof props !== "object" || props === null) return null;
  const email = (props as { email?: unknown }).email;
  return typeof email === "string" && email !== "" ? email : null;
}

function createProvider(origin: string): OAuthProvider<ProviderEnv> {
  const { editor: config } = workerConfig;
  return new OAuthProvider<ProviderEnv>({
    apiRoute: MCP_PATH,
    apiHandler: {
      async fetch(request, env, ctx) {
        const email = emailFrom(ctx.props);
        if (email === null) {
          log("mcp_bad_grant");
          return plain(401, "This sign-in is not valid. Connect again from your AI app.");
        }
        return handleMcp(request, {
          editor: buildEditor(workerConfig, env),
          email,
          config,
          ...(env.EDITOR_RATE_LIMIT ? { rateLimit: env.EDITOR_RATE_LIMIT } : {}),
        });
      },
    },
    defaultHandler: {
      async fetch(request, env, ctx) {
        const { pathname } = new URL(request.url);
        if (pathname !== "/owner" && !pathname.startsWith("/owner/")) return notFound();
        const oauth = env.OAUTH_PROVIDER;
        if (!oauth) throw new Error("workers-oauth-provider did not supply its helpers.");
        const editor = buildEditor(workerConfig, env);
        const ask = buildAsk(workerConfig, env, editor, { waitUntil: (work) => ctx.waitUntil(work) });
        return handleOwner(request, {
          editor,
          config,
          oauth,
          theme: siteConfig.editor.pageColors,
          ...(ask ? { ask } : {}),
          ...(env.ASSETS ? { assets: env.ASSETS } : {}),
          ...(env.EDITOR_KV ? { kv: env.EDITOR_KV } : {}),
          notify: requestNotifier(workerConfig, env),
          connections: workerConfig,
          secrets: presentSecretNames(env),
          timedAuto: comesDownOnItsOwn(workerConfig, env),
          ...(env.EDITOR_RATE_LIMIT ? { rateLimit: env.EDITOR_RATE_LIMIT } : {}),
        });
      },
    },
    authorizeEndpoint: AUTHORIZE_PATH,
    tokenEndpoint: TOKEN_PATH,
    clientRegistrationEndpoint: REGISTER_PATH,
    scopesSupported: ["site.edit"],
    accessTokenTTL: 3600,
    resourceMetadata: { resource: `${origin}${MCP_PATH}`, resource_name: `${config.siteName} site editor` },
    // Fixed fields only: the library's default logs the error description, which can quote what a client sent.
    onError: ({ code, status }) => {
      log("oauth_error", { code, status });
    },
  });
}

/** Names the pieces of one editor request: the two paths a stranger can call that write to OAUTH_KV are rate limited per IP. */
const RATE_LIMITED = new Set([REGISTER_PATH, AUTHORIZE_PATH]);

async function handleEditor(request: Request, env: ProviderEnv, ctx: ExecutionContext, url: URL): Promise<Response> {
  const missing = missingBindings(workerConfig, env);
  if (missing.length > 0) {
    log("editor_not_configured", { count: missing.length });
    return plain(500, "The site editor isn't set up yet.");
  }
  if (RATE_LIMITED.has(url.pathname) && env.EDITOR_RATE_LIMIT) {
    const { success } = await env.EDITOR_RATE_LIMIT.limit({ key: `ip:${request.headers.get("CF-Connecting-IP") ?? "unknown"}` });
    if (!success) {
      log("editor_rate_limited");
      const response = plain(429, "Too many requests. Wait a minute and try again.");
      response.headers.set("retry-after", "60");
      return response;
    }
  }
  // A copy of env: the library stores its helpers on the env it is given, and those belong to this request.
  return createProvider(url.origin).fetch(request, { ...env }, ctx);
}

// The booking lock is a Durable Object; the runtime finds the class through the entry's exports (wrangler.jsonc).
export { BookingLock } from "./booking/lock-object.ts";
// The try-it demo ask box's meter is a Durable Object too, always exported; wrangler.jsonc binds it only while the demo ask is on.
export { TryItMeter } from "./try-it/meter-object.ts";

export default {
  async scheduled(controller: ScheduledController, env: ProviderEnv): Promise<void> {
    await scheduledTick(controller, env, workerConfig, () => contactWorker.scheduled(controller, env));
  },
  async fetch(request: Request, env: ProviderEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return contactWorker.fetch(request, env, ctx);
    // The section pieces are served only through /owner/edit/sections; never from the public side (wrangler.jsonc runs the Worker first for this path).
    if (url.pathname.startsWith("/_sections/")) return notFound();
    // The owner's guide and notes are files in the build, served only through the signed-in /owner/guide and /owner/notes routes.
    if (url.pathname.startsWith("/_owner/")) return notFound();
    if (!editorActive(workerConfig, env, url) || !isEditorPath(url.pathname)) return notFound();
    return handleEditor(request, env, ctx, url);
  },
} satisfies ExportedHandler<ProviderEnv>;
