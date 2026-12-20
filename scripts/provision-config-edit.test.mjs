import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { setConfigValues } from "./provision/config-edit.mjs";

const real = readFileSync(new URL("../site.config.ts", import.meta.url), "utf8");

async function load(text) {
  const dir = mkdtempSync(join(tmpdir(), "prov-config-"));
  const file = join(dir, "site.config.ts");
  writeFileSync(file, text);
  return (await import(pathToFileURL(file).href)).siteConfig;
}

const ALL = {
  businessName: "Acme Co",
  url: "https://acme.example",
  workerName: "acme-site",
  siteEmail: "hello@acme.example",
  schedulerUrl: "https://cal.example/acme",
  turnstileSiteKey: "0x4AAAAAAAtest",
  destination: "pipeline",
  sheetWriter: "service-account",
  pipelineUrl: "https://pipeline.acme.example",
  rateLimitIds: { production: "2004", preview: "2005" },
  editor: {
    enabled: true,
    ownerEmails: ["a@acme.example", "b@acme.example"],
    teamDomain: "acme-team",
    aud: "abc123",
    github: { owner: "huston-logic", repo: "acme-site", appId: "111", installationId: "222", botLogin: "acme-app[bot]" },
    workersSubdomain: "acme-sub",
    rateLimitId: "2006",
    signInLink: true,
    kv: { oauth: "a".repeat(32), editor: "b".repeat(32) },
    editModeEnabled: true,
    aiEnabled: true,
    uploads: { enabled: true, bucket: "acme-site-uploads" },
  },
};

test("every key lands in the file and the file still imports", async () => {
  const c = await load(setConfigValues(real, ALL));
  assert.equal(c.business.name, "Acme Co");
  assert.equal(c.domain.url, "https://acme.example");
  assert.equal(c.domain.workerName, "acme-site");
  assert.equal(c.contact.siteEmail, "hello@acme.example");
  assert.equal(c.contact.schedulerUrl, "https://cal.example/acme");
  assert.equal(c.contact.turnstileSiteKey, "0x4AAAAAAAtest");
  assert.equal(c.contact.destination, "pipeline");
  assert.equal(c.contact.sheetWriter, "service-account");
  assert.equal(c.contact.pipelineUrl, "https://pipeline.acme.example");
  assert.deepEqual(c.contact.rateLimitIds, { production: "2004", preview: "2005" });
  assert.equal(c.editor.enabled, true);
  assert.deepEqual(c.editor.ownerEmails, ["a@acme.example", "b@acme.example"]);
  assert.equal(c.editor.access.teamDomain, "acme-team");
  assert.equal(c.editor.access.aud, "abc123");
  assert.deepEqual(c.editor.github, { owner: "huston-logic", repo: "acme-site", appId: "111", installationId: "222", botLogin: "acme-app[bot]" });
  assert.equal(c.editor.workersSubdomain, "acme-sub");
  assert.equal(c.editor.rateLimitId, "2006");
  assert.equal(c.editor.signInLink, true);
  assert.deepEqual(c.editor.kv, { oauth: "a".repeat(32), editor: "b".repeat(32) });
  assert.equal(c.editor.editMode.enabled, true);
  assert.equal(c.editor.editMode.ai.enabled, true);
  assert.equal(c.editor.uploads.enabled, true);
  assert.equal(c.editor.uploads.bucket, "acme-site-uploads");
});

test("editor.uploads.enabled changes without touching editor.enabled or editMode.enabled (Edit mode is on by default)", async () => {
  const c = await load(setConfigValues(real, { editor: { uploads: { enabled: true } } }));
  assert.equal(c.editor.uploads.enabled, true);
  assert.equal(c.editor.enabled, false);
  assert.equal(c.editor.editMode.enabled, true);
  assert.equal(c.editor.editMode.ai.enabled, false);
});

test("a value with a quote or a dollar sign is escaped", async () => {
  const c = await load(setConfigValues(real, { businessName: 'Joe "the $& Plumber"' }));
  assert.equal(c.business.name, 'Joe "the $& Plumber"');
});

test("only the lines asked for change", () => {
  const out = setConfigValues(real, { editor: { uploads: { enabled: true } } });
  const a = real.split("\n");
  const b = out.split("\n");
  assert.equal(a.length, b.length);
  assert.equal(a.filter((line, i) => line !== b[i]).length, 1);
});

test("an unknown path throws", () => {
  assert.throws(() => setConfigValues("export const siteConfig = { a: {} } as const;", { businessName: "x" }), /site\.config\.ts: business\.name not found exactly once/);
});

test("a key that appears twice at the same level throws", () => {
  const dup = "export const siteConfig = { business: { name: 1, name: 2 } } as const;";
  assert.throws(() => setConfigValues(dup, { businessName: "x" }), /business\.name not found exactly once/);
});

test("keys inside comments and strings are ignored", async () => {
  const text = 'export const siteConfig = { business: { /* name: "no" */ note: "name: x", name: "old" } } as const;';
  const out = setConfigValues(text, { businessName: "new" });
  assert.match(out, /name: "new"/);
  assert.match(out, /\/\* name: "no" \*\//);
});

test("a fully provisioned site.config.ts passes the repo's own config check", async () => {
  const { configProblems } = await import("./config-rules.mjs");
  const { editor, ...rest } = ALL;
  // The ask box needs Edit mode; both on, as the command writes them once every editor value is known.
  const c = await load(setConfigValues(real, { ...rest, destination: "sheet", sheetWriter: "apps-script", pipelineUrl: undefined, editor }));
  assert.deepEqual(configProblems(c), []);
});
