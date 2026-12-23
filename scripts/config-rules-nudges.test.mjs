// Tests for the site's questions (`editor.editMode.nudges`) in scripts/config-rules.mjs. Fixture configs only.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { siteConfig } from "../site.config.ts";
import { configProblems } from "./config-rules.mjs";

const site = (editMode, enabled = true) => ({
  domain: { workerName: "example-site" },
  contact: { destination: "sheet", pipelineUrl: null, sheetWriter: "apps-script", rateLimitIds: { production: "2001", preview: "2002" }, rateLimit: { limit: 5, periodSeconds: 60 } },
  editor: {
    enabled,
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
});

describe("configProblems: editor.editMode.nudges", () => {
  test("the template ships them on, for the US", () => assert.deepEqual(siteConfig.editor.editMode.nudges, { enabled: true, country: "US" }));

  test("missing, on or off has no problems, with Edit mode or the editor on or off", () => {
    for (const nudges of [undefined, { enabled: true, country: "US" }, { enabled: false, country: "US" }]) {
      for (const enabled of [true, false]) for (const mode of [true, false]) assert.deepEqual(configProblems(site({ enabled: mode, ...(nudges ? { nudges } : {}) }, enabled)), []);
    }
  });

  test("a country with no list of holidays is refused, on or off", () => {
    for (const country of ["ZZ", "us", "", "constructor"]) for (const enabled of [true, false]) {
      assert.match(configProblems(site({ enabled: true, nudges: { enabled, country } }))[0], /editor\.editMode\.nudges\.country is .* has no list of holidays.*"US"/);
    }
  });

  test("a wrong shape is named", () => {
    for (const nudges of ["on", null, [], {}, { enabled: true }, { enabled: "yes", country: "US" }, { enabled: true, country: 1 }]) {
      assert.match(configProblems(site({ enabled: true, nudges }))[0], /editor\.editMode\.nudges must be \{ enabled: true or false, country: "US" \}/);
    }
    assert.match(configProblems(site({ enabled: true, nudges: { enabled: true, country: "US", every: 1 } }))[0], /editor\.editMode\.nudges\.every is not one of its settings/);
  });
});
