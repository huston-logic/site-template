// Tests for editor.signInLink in scripts/config-rules.mjs. Fixture configs only.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { configProblems, wranglerText } from "./config-rules.mjs";

const site = (editor) => ({
  domain: { workerName: "example-site" },
  business: { timeZone: "America/Chicago" },
  contact: { destination: "sheet", pipelineUrl: null, sheetWriter: "apps-script", rateLimitIds: { production: "2001", preview: "2002" }, rateLimit: { limit: 5, periodSeconds: 60 } },
  editor,
});

describe("configProblems: editor.signInLink", () => {
  test("off, or missing, passes with the editor off", () => {
    assert.deepEqual(configProblems(site({ enabled: false, signInLink: false })), []);
    assert.deepEqual(configProblems(site({ enabled: false })), []);
  });
  test("must be true or false", () => {
    const problems = configProblems(site({ enabled: false, signInLink: "yes" }));
    assert.equal(problems.length, 1);
    assert.match(problems[0], /signInLink must be true or false/);
  });
  test("on without the editor is refused, so the link is never dead", () => {
    const problems = configProblems(site({ enabled: false, signInLink: true }));
    assert.equal(problems.length, 1);
    assert.match(problems[0], /signInLink is true, but editor\.enabled is not/);
  });
});

const on = (extra = {}) => ({
  ...site({
    enabled: true,
    ownerEmails: ["owner@example.test"],
    access: { teamDomain: "example-team", aud: "abc123" },
    github: { owner: "example-org", repo: "example-site", appId: "12345", installationId: "67890", botLogin: "example-bot[bot]" },
    workersSubdomain: "example-sub",
    dailyChangeLimit: 10,
    rateLimitId: "2003",
    kv: { oauth: "a".repeat(32), editor: "b".repeat(32) },
    ignoredChecks: [],
    ...extra,
  }),
});

describe("wranglerText: editor.signInLink", () => {
  test("on turns the workers.dev address off, where /owner is a 404, and keeps preview addresses", () => {
    const text = wranglerText(on({ signInLink: true }));
    assert.match(text, /"workers_dev": false,\n {2}"preview_urls": true,/);
  });
  test("off leaves the file as it was", () => {
    assert.doesNotMatch(wranglerText(on({ signInLink: false })), /workers_dev|preview_urls/);
    assert.equal(wranglerText(on({})), wranglerText(on({ signInLink: false })));
  });
});
