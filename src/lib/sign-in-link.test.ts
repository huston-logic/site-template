import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { signInLinkFor } from "./sign-in-link.ts";

const config = (editor: boolean, link?: boolean) => ({
  domain: { productionBranch: "main" },
  editor: { enabled: editor, ...(link === undefined ? {} : { signInLink: link }) },
});
const PROD = { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" };
const PREVIEW = { WORKERS_CI: "1", WORKERS_CI_BRANCH: "feat/x" };

describe("signInLinkFor", () => {
  it("shows only with the setting on, the editor on and a production build", () => {
    assert.equal(signInLinkFor(config(true, true), PROD), true);
    assert.equal(signInLinkFor(config(true, true), { WORKERS_CI: "1" }), true);
  });
  it("never renders without the editor (never a dead link)", () => {
    assert.equal(signInLinkFor(config(false, true), PROD), false);
  });
  it("is off by default and when the setting is off", () => {
    assert.equal(signInLinkFor(config(true), PROD), false);
    assert.equal(signInLinkFor(config(true, false), PROD), false);
  });
  it("is off in a preview and in a local build", () => {
    assert.equal(signInLinkFor(config(true, true), PREVIEW), false);
    assert.equal(signInLinkFor(config(true, true), {}), false);
  });
  it("the template's own settings leave it off", () => {
    const text = readFileSync(new URL("../../site.config.ts", import.meta.url), "utf8");
    assert.match(text, /signInLink: false as boolean/);
  });
});
