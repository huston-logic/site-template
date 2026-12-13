import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { editMarkersFor } from "./build.ts";
import { tryItFor } from "./try-it-build.ts";

const config = (tryIt?: { enabled: boolean; previews: boolean }, owner = false) => ({
  domain: { productionBranch: "main" },
  editor: { enabled: owner, editMode: { enabled: owner, ...(tryIt ? { tryIt } : {}) } },
});
const PROD = { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" };
const PREVIEW = { WORKERS_CI: "1", WORKERS_CI_BRANCH: "feat/x" };

describe("tryItFor", () => {
  it("a production build carries it only with tryIt.enabled", () => {
    assert.equal(tryItFor(config({ enabled: false, previews: true }), PROD), false);
    assert.equal(tryItFor(config({ enabled: true, previews: false }), PROD), true);
    assert.equal(tryItFor(config(), PROD), false);
  });
  it("a Workers Builds build that names no branch counts as production", () => {
    assert.equal(tryItFor(config({ enabled: true, previews: false }), { WORKERS_CI: "1" }), true);
    assert.equal(tryItFor(config({ enabled: false, previews: true }), { WORKERS_CI: "1" }), false);
  });
  it("a preview carries it only with tryIt.previews", () => {
    assert.equal(tryItFor(config({ enabled: true, previews: false }), PREVIEW), false);
    assert.equal(tryItFor(config({ enabled: false, previews: true }), PREVIEW), true);
    assert.equal(tryItFor(config(), PREVIEW), false);
  });
  it("a local or GitHub CI build always carries it", () => {
    assert.equal(tryItFor(config({ enabled: false, previews: false }), {}), true);
    assert.equal(tryItFor(config(), { GITHUB_SHA: "abc" }), true);
  });
});

describe("editMarkersFor", () => {
  it("every non-production build carries markers", () => {
    assert.equal(editMarkersFor(config(), {}), true);
    assert.equal(editMarkersFor(config(), PREVIEW), true);
  });
  it("production carries them for the owner's Edit mode or for try-it, not otherwise", () => {
    assert.equal(editMarkersFor(config(), PROD), false);
    assert.equal(editMarkersFor(config({ enabled: false, previews: true }), PROD), false);
    assert.equal(editMarkersFor(config(undefined, true), PROD), true);
    assert.equal(editMarkersFor(config({ enabled: true, previews: false }), PROD), true);
  });
});

describe("the hours mark", () => {
  it("is written only through field(), which gives nothing in a build without markers", () => {
    const source = readFileSync(new URL("../blocks/library/business-details/BusinessDetailsBlock.tsx", import.meta.url), "utf8");
    assert.match(source, /<dl className="mt-3 text-body" \{\.\.\.mark\("\/hours"\)\}>/);
    assert.doesNotMatch(source, /data-hl-f/);
    assert.match(source, /const mark = \(pointer: string\) => \(real \? field\(pointer\) : \{\}\);/);
    assert.equal(editMarkersFor(config(), PROD), false);
  });
});
