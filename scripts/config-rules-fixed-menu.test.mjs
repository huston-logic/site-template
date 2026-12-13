// Tests for the fixedMenu part of scripts/config-rules.mjs: the setting is a boolean, and site.config.ts carries it.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { siteConfig } from "../site.config.ts";
import { configProblems } from "./config-rules.mjs";

function config() {
  return {
    domain: { workerName: "example-site" },
    business: { timeZone: "America/Chicago" },
    contact: { destination: "sheet", pipelineUrl: null, sheetWriter: "apps-script", rateLimitIds: { production: "2001", preview: "2002" }, rateLimit: { limit: 5, periodSeconds: 60 } },
  };
}

describe("configProblems: fixedMenu", () => {
  test("missing, false and true pass", () => {
    assert.deepEqual(configProblems(config()), []);
    assert.deepEqual(configProblems({ ...config(), fixedMenu: false }), []);
    assert.deepEqual(configProblems({ ...config(), fixedMenu: true }), []);
  });
  test("a value that is not true or false is refused", () => {
    for (const bad of ["yes", "true", 1, 0, null, {}, []]) {
      const problems = configProblems({ ...config(), fixedMenu: bad });
      assert.equal(problems.length, 1, JSON.stringify(bad));
      assert.match(problems[0], /fixedMenu must be true or false/);
    }
  });
  test("site.config.ts sets it, as a boolean", () => {
    assert.equal(typeof siteConfig.fixedMenu, "boolean");
  });
});
