// The call budget: no editor request may make more than 25 outgoing calls (fetch) on a site of 40 pages, 60 items and 10 forms.
// Workers Free allows 50 per request; 25 leaves room for a retry of every read and for a bigger site than this one.
// Every route is driven through the real GitHub client against a fake internet (call-budget-support.ts) with a COLD cache of file texts,
// the worst case. CALL_TABLE=1 prints the table of calls per route; CALL_TABLE_JSON=<file> also writes it as JSON.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { test } from "node:test";
import { registry } from "../../src/blocks/definitions.ts";
import { BUDGET, bigSiteFiles, countOf, World } from "./call-budget-support.ts";
import { scenarios } from "./call-budget-routes.ts";
import { FakeGitHub } from "./fake-github.ts";
import { readSite, validateSet } from "./site-reader.ts";

interface Row {
  route: string;
  cold: number;
  warm: number | null;
  hosts: Record<string, number>;
  binding: Record<string, number>;
  bindingWarm: Record<string, number> | null;
}

test("the fixture site is 40 pages, 60 items and 10 forms, and passes the editor's own validation", async () => {
  const files = bigSiteFiles();
  assert.equal(countOf(files, "src/content/pages/"), 40);
  assert.equal(countOf(files, "src/content/collections/"), 60);
  assert.equal(countOf(files, "src/content/forms/"), 10);
  const snapshot = await readSite(new FakeGitHub(files));
  assert.equal(snapshot.pages.size, 40);
  assert.equal(snapshot.items.size, 60);
  assert.equal(snapshot.forms.size, 10);
  assert.equal(snapshot.settings.size, 8);
  assert.deepEqual(snapshot.settingsErrors, {});
  assert.deepEqual(validateSet(snapshot, snapshot.pages, registry, []), []);
});

async function measure(name: string, cache: "cold" | "warm"): Promise<Row["cold"] extends number ? { total: number; hosts: Record<string, number>; binding: Record<string, number> } : never> {
  const scenario = scenarios.find((entry) => entry.name === name);
  if (!scenario) throw new Error(`no scenario ${name}`);
  const world = new World(scenario.world);
  const prepared = scenario.prep ? await scenario.prep(world) : undefined;
  if (cache === "warm") world.warm();
  else await world.cold();
  const answer = await scenario.run(world, prepared);
  assert.deepEqual(world.problems, [], `${name} made a call the fake internet does not serve`);
  assert.ok(scenario.ok(answer), `${name} did not do what it was meant to measure: ${answer.status} ${JSON.stringify(answer.body).slice(0, 300)}`);
  return { total: world.counter.externalTotal, hosts: world.counter.byHost(), binding: { ...world.counter.binding } };
}

/** Drives every route on a cold cache (and, for the table, a warm one) and returns what each called. */
async function measureAll(printing: boolean): Promise<Row[]> {
  const rows: Row[] = [];
  // The editor logs one line per event; the table is easier to read without them.
  const log = console.log;
  console.log = () => {};
  try {
    for (const scenario of scenarios) {
      const cold = await measure(scenario.name, "cold");
      const warm = printing ? await measure(scenario.name, "warm") : null;
      rows.push({ route: scenario.name, cold: cold.total, warm: warm?.total ?? null, hosts: cold.hosts, binding: cold.binding, bindingWarm: warm?.binding ?? null });
    }
  } finally {
    console.log = log;
  }
  return rows;
}

function printTable(rows: Row[]): void {
  const hostsText = (hosts: Record<string, number>) => Object.entries(hosts).map(([host, n]) => `${host.replace("api.", "").replace(".com", "")} ${n}`).join(", ");
  const bindingText = (binding: Record<string, number>) => Object.entries(binding).map(([kind, n]) => `${kind} ${n}`).join(", ") || "none";
  console.log("\n| Route | Outgoing calls (cold) | Outgoing calls (warm) | By host (cold) | Cloudflare calls (cold) | Cloudflare calls (warm) |\n|---|---|---|---|---|---|");
  for (const row of rows) console.log(`| ${row.route} | ${row.cold} | ${row.warm} | ${hostsText(row.hosts)} | ${bindingText(row.binding)} | ${bindingText(row.bindingWarm ?? {})} |`);
  console.log(`\nWorst route: ${[...rows].sort((a, b) => b.cold - a.cold)[0]?.route} (${Math.max(...rows.map((row) => row.cold))} calls)`);
  if (process.env.CALL_TABLE_JSON) writeFileSync(process.env.CALL_TABLE_JSON, JSON.stringify(rows, null, 2));
}

test(`every route is driven and its calls are counted${process.env.CALL_TABLE === "1" ? " (printing the table)" : ""}`, { timeout: 120_000 }, async () => {
  const printing = process.env.CALL_TABLE === "1";
  const rows = await measureAll(printing);
  assert.equal(rows.length, scenarios.length);
  if (printing) printTable(rows);
});

test(`no editor request makes more than ${BUDGET} outgoing calls`, { timeout: 120_000 }, async () => {
  const rows = await measureAll(false);
  const over = rows.filter((row) => row.cold > BUDGET).sort((a, b) => b.cold - a.cold);
  assert.equal(over.length, 0, `Over the call budget:\n${over.map((row) => `${row.route}: ${row.cold} outgoing calls (budget ${BUDGET})`).join("\n")}`);
});
