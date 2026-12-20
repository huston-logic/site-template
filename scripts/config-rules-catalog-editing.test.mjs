// Tests for catalog editing's setting (`editor.editMode.catalog`) in scripts/config-rules.mjs. Fixture configs only.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { configProblems } from "./config-rules.mjs";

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

describe("configProblems: editor.editMode.catalog", () => {
  test("missing, off, or on with Edit mode on has no problems", () => {
    assert.deepEqual(configProblems(site({ enabled: true })), []);
    assert.deepEqual(configProblems(site({ enabled: false, catalog: { enabled: false } })), []);
    assert.deepEqual(configProblems(site({ enabled: true, catalog: { enabled: true } })), []);
  });

  test("on without Edit mode is a problem that says what to turn on first", () => {
    const problems = configProblems(site({ enabled: false, catalog: { enabled: true } }));
    assert.equal(problems.length, 1);
    assert.match(problems[0], /editor\.editMode\.catalog\.enabled is true, but editor\.editMode\.enabled is not/);
  });

  test("a wrong shape is named", () => {
    for (const catalog of ["on", null, [], {}, { enabled: "yes" }]) {
      assert.match(configProblems(site({ enabled: true, catalog }))[0], /editor\.editMode\.catalog must be \{ enabled: true \} or \{ enabled: false \}/);
    }
    assert.match(configProblems(site({ enabled: true, catalog: { enabled: false, extra: 1 } }))[0], /editor\.editMode\.catalog\.extra is not a catalog editing setting/);
  });
});

test("catalog editing on while the editor is off is a problem (Edit mode alone is the template default and is fine)", () => {
  const off = (editMode) => ({ ...site(editMode), editor: { ...site(editMode).editor, enabled: false } });
  assert.deepEqual(configProblems(off({ enabled: true, catalog: { enabled: false } })), []);
  assert.match(configProblems(off({ enabled: true, catalog: { enabled: true } }))[0], /catalog\.enabled is true, but editor\.enabled is not/);
});
