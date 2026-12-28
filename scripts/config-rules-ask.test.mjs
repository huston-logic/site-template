// Tests for the ask box's settings (`editor.editMode.ai`) in scripts/config-rules.mjs. Fixture configs only.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { configProblems, configWarnings, wranglerText } from "./config-rules.mjs";

const ai = (overrides = {}) => ({ enabled: true, model: "claude-haiku-5-5", monthlyCredits: 100, dailyCredits: 30, ...overrides });

function site(editMode, editor = {}) {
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
      ...editor,
    },
  };
}

describe("configProblems: editor.editMode.ai", () => {
  test("Edit mode alone, with or without an ai block, has no problems", () => {
    assert.deepEqual(configProblems(site({ enabled: true })), []);
    assert.deepEqual(configProblems(site({ enabled: true, ai: ai({ enabled: false }) })), []);
    assert.deepEqual(configProblems(site({ enabled: false, ai: ai({ enabled: false }) })), []);
  });

  test("a complete enabled block has no problems, both models", () => {
    assert.deepEqual(configProblems(site({ enabled: true, ai: ai() })), []);
    assert.deepEqual(configProblems(site({ enabled: true, ai: ai({ planModel: "claude-haiku-5-5" }) })), []);
    assert.deepEqual(configProblems(site({ enabled: true, ai: ai({ model: "claude-sonnet-5-5", monthlyCredits: 1000, dailyCredits: 1000 }) })), []);
  });

  test("the ask box cannot be on while Edit mode is off", () => {
    const problems = configProblems(site({ enabled: false, ai: ai() }));
    assert.equal(problems.length, 1);
    assert.match(problems[0], /editor\.editMode\.ai\.enabled is true, but editor\.editMode\.enabled is not/);
  });

  test("each bad value fails with a plain message naming it", () => {
    const cases = [
      [{ planModel: "gpt-9" }, /editor\.editMode\.ai\.planModel must be one of "claude-haiku-5-5", "claude-sonnet-5-5"/],
      [{ model: "gpt-9" }, /editor\.editMode\.ai\.model must be one of "claude-haiku-5-5", "claude-sonnet-5-5"/],
      [{ monthlyCredits: 0 }, /editor\.editMode\.ai\.monthlyCredits must be a whole number from 1 to 1000/],
      [{ monthlyCredits: 1001 }, /editor\.editMode\.ai\.monthlyCredits must be a whole number from 1 to 1000/],
      [{ monthlyCredits: 10.5 }, /editor\.editMode\.ai\.monthlyCredits must be a whole number/],
      [{ dailyCredits: "30" }, /editor\.editMode\.ai\.dailyCredits must be a whole number/],
      [{ dailyCredits: 101 }, /editor\.editMode\.ai\.dailyCredits \(101\) is more than monthlyCredits \(100\)/],
      [{ enabled: "yes" }, /editor\.editMode\.ai\.enabled must be true or false/],
      [{ extra: 1 }, /editor\.editMode\.ai\.extra is not an ask box setting/],
    ];
    for (const [override, pattern] of cases) {
      const problems = configProblems(site({ enabled: true, ai: ai(override) }));
      assert.equal(problems.length, 1, `${JSON.stringify(override)} gave ${JSON.stringify(problems)}`);
      assert.match(problems[0], pattern);
    }
    assert.match(configProblems(site({ enabled: true, ai: "on" }))[0], /editor\.editMode\.ai must be/);
  });
});

describe("wranglerText: ANTHROPIC_API_KEY", () => {
  test("listed only while the editor, Edit mode and the ask box are all on", () => {
    assert.match(wranglerText(site({ enabled: true, ai: ai() })), /"GITHUB_APP_PRIVATE_KEY", "ANTHROPIC_API_KEY"\]/);
    for (const c of [site({ enabled: true }), site({ enabled: true, ai: ai({ enabled: false }) }), site({ enabled: false, ai: ai() }), site({ enabled: true, ai: ai() }, { enabled: false })]) {
      assert.doesNotMatch(wranglerText(c), /ANTHROPIC_API_KEY/);
    }
  });
});

describe("configProblems: editor.editMode.ai.bigAsks", () => {
  test("missing, zero and a whole number up to 10 have no problems", () => {
    assert.deepEqual(configProblems(site({ enabled: true, ai: ai() })), []);
    assert.deepEqual(configProblems(site({ enabled: true, ai: ai({ bigAsks: { perMonth: 0, selfServe: false } }) })), []);
    assert.deepEqual(configProblems(site({ enabled: true, ai: ai({ bigAsks: { perMonth: 10, selfServe: true } }) })), []);
    assert.deepEqual(configProblems(site({ enabled: true, ai: ai({ enabled: false, bigAsks: { perMonth: 0, selfServe: false } }) })), []);
  });

  test("each bad value fails with a plain message naming it", () => {
    const cases = [
      [{ perMonth: 11, selfServe: false }, /bigAsks\.perMonth must be a whole number from 0 to 10, not 11/],
      [{ perMonth: -1, selfServe: false }, /bigAsks\.perMonth must be a whole number from 0 to 10/],
      [{ perMonth: 1.5, selfServe: false }, /bigAsks\.perMonth must be a whole number from 0 to 10/],
      [{ perMonth: "2", selfServe: false }, /bigAsks\.perMonth must be a whole number from 0 to 10/],
      [{ perMonth: 2, selfServe: "no" }, /bigAsks\.selfServe must be true or false/],
      [{ perMonth: 2, selfServe: false, extra: 1 }, /bigAsks\.extra is not a big builds setting/],
    ];
    for (const [bigAsks, pattern] of cases) {
      const problems = configProblems(site({ enabled: true, ai: ai({ bigAsks }) }));
      assert.equal(problems.length, 1, JSON.stringify(bigAsks));
      assert.match(problems[0], pattern);
    }
    assert.match(configProblems(site({ enabled: true, ai: ai({ bigAsks: [] }) }))[0], /bigAsks must be \{ perMonth, selfServe \}/);
  });

  test("the default, 2 a month, is no problem and no warning while the ask box or the editor is off", () => {
    const off = ai({ enabled: false, bigAsks: { perMonth: 2, selfServe: false } });
    for (const c of [site({ enabled: true, ai: off }, { agencyEmail: "hello@agency.example" }), site({ enabled: true, ai: off }, { enabled: false, workersSubdomain: null })]) {
      assert.deepEqual(configProblems(c), []);
      assert.deepEqual(configWarnings(c), []);
    }
  });
});

test("the ask box on while the editor is off is a problem; Edit mode on with the editor off is not", () => {
  const c = site({ enabled: true, ai: { enabled: false, model: "claude-haiku-5-5", monthlyCredits: 100, dailyCredits: 30, bigAsks: { perMonth: 0, selfServe: false } } }, { enabled: false });
  assert.deepEqual(configProblems(c), []);
  const on = site({ enabled: true, ai: { enabled: true, model: "claude-haiku-5-5", monthlyCredits: 100, dailyCredits: 30, bigAsks: { perMonth: 0, selfServe: false } } }, { enabled: false });
  assert.match(configProblems(on)[0], /ai\.enabled is true, but editor\.enabled is not/);
});

describe("Build it for me: its other settings", () => {
  const on = ai({ bigAsks: { perMonth: 2, selfServe: false } });
  test("the checks a build waits for are a list of names, or left out", () => {
    for (const requiredChecks of [undefined, ["check", "a11y"]]) assert.deepEqual(configProblems(site({ enabled: true, ai: on }, { requiredChecks })), []);
    for (const requiredChecks of [[], "check", [""], [" check"], [1], null]) assert.match(configProblems(site({ enabled: true, ai: on }, { requiredChecks }))[0], /editor\.requiredChecks must be a list of check names/);
  });
  test("a missing setting it waits for is one warning, not a failure of its own", () => {
    const agencyEmail = "hello@agency.example";
    assert.deepEqual(configWarnings(site({ enabled: true, ai: on }, { agencyEmail })), []);
    const github = { owner: "example-org", repo: "example-site", appId: "12345", installationId: "67890", botLogin: null };
    assert.deepEqual(configWarnings(site({ enabled: true, ai: on }, { agencyEmail, workersSubdomain: null })), ["site.config.ts  Build it for me stays hidden until editor.workersSubdomain is set"]);
    assert.deepEqual(configWarnings(site({ enabled: true, ai: on }, { agencyEmail, workersSubdomain: null, github })), ["site.config.ts  Build it for me stays hidden until editor.workersSubdomain and editor.github.botLogin are set"]);
    // Left out, it is on, as in the Worker.
    assert.match(configWarnings(site({ enabled: true, ai: ai() }, { agencyEmail, workersSubdomain: null }))[0], /stays hidden until editor\.workersSubdomain is set/);
  });
  test("the ask box on and perMonth 0 is worth saying, and only then", () => {
    const agencyEmail = "hello@agency.example";
    const zero = { bigAsks: { perMonth: 0, selfServe: false } };
    const said = configWarnings(site({ enabled: true, ai: ai(zero) }, { agencyEmail, workersSubdomain: null }));
    assert.equal(said.length, 1);
    assert.match(said[0], /Build it for me is off: editor\.editMode\.ai\.bigAsks\.perMonth is 0/);
    assert.deepEqual(configWarnings(site({ enabled: true, ai: ai({ ...zero, enabled: false }) }, { agencyEmail })), []);
    assert.deepEqual(configWarnings(site({ enabled: true, ai: ai() }, { agencyEmail })), []);
  });
  test("selfServe without the job big-ask-scope in ci.yml is worth saying", () => {
    const agencyEmail = "hello@agency.example";
    const self = site({ enabled: true, ai: ai({ bigAsks: { perMonth: 2, selfServe: true } }) }, { agencyEmail });
    for (const ciWorkflow of [null, "jobs:\n  check:\n", "# big-ask-scope:\njobs:\n  check:\n"]) assert.match(configWarnings(self, { ciWorkflow })[0], /has no job big-ask-scope/);
    assert.deepEqual(configWarnings(self, { ciWorkflow: "jobs:\n  check:\n\n  big-ask-scope:\n    runs-on: x\n" }), []);
    assert.deepEqual(configWarnings(site({ enabled: true, ai: on }, { agencyEmail }), { ciWorkflow: null }), []);
  });
  test("turning it on changes nothing in wrangler.jsonc", () => {
    assert.equal(wranglerText(site({ enabled: true, ai: on })), wranglerText(site({ enabled: true, ai: ai() })));
  });
});
