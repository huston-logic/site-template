// Tests for the reviews switch (`editor.editMode.reviews`) in scripts/config-rules.mjs. Fixture configs only.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { configProblems } from "./config-rules.mjs";
import { siteConfig } from "../site.config.ts";

function site(editMode) {
  return {
    domain: { workerName: "example-site" },
    contact: { destination: "sheet", pipelineUrl: null, sheetWriter: "apps-script", rateLimitIds: { production: "2001", preview: "2002" }, rateLimit: { limit: 5, periodSeconds: 60 } },
    editor: {
      enabled: true,
      ownerEmails: ["owner@example.test"],
      access: { teamDomain: "example-team", aud: "abc123" },
      github: { owner: "example-org", repo: "example-site", appId: "12345", installationId: "67890", botLogin: "example-bot[bot]" },
      workersSubdomain: "example-sub",
      dailyChangeLimit: 10,
      rateLimitId: "2003",
      kv: { oauth: "a".repeat(32), editor: "b".repeat(32) },
      ignoredChecks: [],
      editMode,
    },
  };
}

describe("configProblems: editor.editMode.reviews", () => {
  test("missing, off, or on with Edit mode on has no problems", () => {
    assert.deepEqual(configProblems(site({ enabled: true })), []);
    assert.deepEqual(configProblems(site({ enabled: false, reviews: false })), []);
    assert.deepEqual(configProblems(site({ enabled: true, reviews: true })), []);
  });

  test("on without Edit mode, or without the editor, says what to turn on first", () => {
    const problems = configProblems(site({ enabled: false, reviews: true }));
    assert.equal(problems.length, 1);
    assert.match(problems[0], /editor\.editMode\.reviews is true, but editor\.editMode\.enabled is not/);
    const off = site({ enabled: true, reviews: true });
    off.editor.enabled = false;
    assert.match(configProblems(off)[0], /editor\.editMode\.reviews is true, but editor\.enabled is not/);
  });

  test("anything but true or false is named", () => {
    for (const reviews of ["on", null, 1, { enabled: true }]) assert.deepEqual(configProblems(site({ enabled: true, reviews })), ["site.config.ts  editor.editMode.reviews must be true or false"]);
  });

  test("it is off in the template", () => {
    assert.equal(siteConfig.editor.editMode.reviews, false);
  });
});
