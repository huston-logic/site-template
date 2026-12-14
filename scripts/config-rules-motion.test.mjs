// Tests for the motion part of scripts/config-rules.mjs: three booleans, all off in the template, and site.config.ts carries them.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { siteConfig } from "../site.config.ts";
import { motionFor } from "../src/motion/config.ts";
import { configProblems } from "./config-rules.mjs";

function config() {
  return {
    domain: { workerName: "example-site" },
    business: { timeZone: "America/Chicago" },
    contact: { destination: "sheet", pipelineUrl: null, sheetWriter: "apps-script", rateLimitIds: { production: "2001", preview: "2002" }, rateLimit: { limit: 5, periodSeconds: 60 } },
  };
}

describe("configProblems: motion", () => {
  test("missing, partial and full settings pass", () => {
    assert.deepEqual(configProblems(config()), []);
    assert.deepEqual(configProblems({ ...config(), motion: {} }), []);
    assert.deepEqual(configProblems({ ...config(), motion: { arrive: true } }), []);
    assert.deepEqual(configProblems({ ...config(), motion: { heroEntrance: true, arrive: true, press: false } }), []);
  });
  test("a value that is not true or false is refused", () => {
    for (const bad of ["yes", 1, null, {}]) {
      const problems = configProblems({ ...config(), motion: { arrive: bad } });
      assert.equal(problems.length, 1, JSON.stringify(bad));
      assert.match(problems[0], /motion\.arrive must be true or false/);
    }
  });
  test("an unknown key or a non-object is refused", () => {
    assert.match(configProblems({ ...config(), motion: { parallax: true } })[0], /motion\.parallax is not a motion option/);
    assert.match(configProblems({ ...config(), motion: true })[0], /motion must be an object/);
  });
  test("the template ships with every option off", () => {
    assert.deepEqual(motionFor(siteConfig), { heroEntrance: false, arrive: false, press: false });
    assert.deepEqual(motionFor({}), { heroEntrance: false, arrive: false, press: false });
  });
});
