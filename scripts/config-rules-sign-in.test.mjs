// Tests for editor.signInLink in scripts/config-rules.mjs. Fixture configs only.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { configProblems } from "./config-rules.mjs";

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
