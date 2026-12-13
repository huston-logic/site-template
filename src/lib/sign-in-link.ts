// Whether the footer shows the owner's "Site owner? Sign in" link (docs/EDITING.md, "The sign-in link"). Import-free so a
// test can run it. The link leads to /owner, which only the Worker's editor answers, and the editor runs only in
// production on the site's own domain (worker/index.ts), so the link shows only where that page exists: the setting is on,
// the editor is on, and the build is the production build. Anywhere else (a preview, a local build) it would be a dead link.
import { isProductionBuild } from "./build-target.ts";

export type SignInLinkConfig = {
  domain: { productionBranch: string };
  editor: { enabled: boolean; signInLink?: boolean };
};

export function signInLinkFor(config: SignInLinkConfig, env: Record<string, string | undefined>): boolean {
  if (config.editor.signInLink !== true || config.editor.enabled !== true) return false;
  return isProductionBuild(env, config.domain.productionBranch);
}
