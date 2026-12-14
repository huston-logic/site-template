import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, test } from "node:test";
import { readGa4Month } from "./ga4.ts";
import type { FetchLike } from "./shared.ts";

const realLog = console.log;
beforeEach(() => {
  console.log = () => {};
});
afterEach(() => {
  console.log = realLog;
});

const fixture = (name: string): string => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const ok = (name: string) => new Response(fixture(name), { status: 200, headers: { "content-type": "application/json" } });

function fake(answer: (body: Record<string, unknown>) => Response): { fetch: FetchLike; bodies: Record<string, unknown>[]; urls: string[]; auth: string[] } {
  const bodies: Record<string, unknown>[] = [];
  const urls: string[] = [];
  const auth: string[] = [];
  const fetch: FetchLike = async (url, init) => {
    urls.push(url);
    auth.push(String((init.headers as Record<string, string>).authorization));
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    bodies.push(body);
    return answer(body);
  };
  return { fetch, bodies, urls, auth };
}

const metricNames = (body: Record<string, unknown>): string[] => (body.metrics as { name: string }[]).map((m) => m.name);

function normal(body: Record<string, unknown>): Response {
  if (!body.dimensions) return ok("ga4-total.json");
  const dim = (body.dimensions as { name: string }[])[0]?.name;
  return dim === "sessionSourceMedium" ? ok("ga4-sources.json") : ok("ga4-campaigns.json");
}

test("reads visits, the top sources and the campaigns, with cost only where recorded", async () => {
  const world = fake(normal);
  const result = await readGa4Month({ propertyId: "123456789", month: "2026-11", token: "tok", fetch: world.fetch });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.visits, 1240);
  assert.equal(result.value.sources.length, 5);
  assert.deepEqual(result.value.sources[0], { name: "google / organic", visits: 640 });
  // "(not set)" is not a campaign; a campaign with no recorded cost has no cost field at all.
  assert.deepEqual(result.value.campaigns, [
    { name: "Spring example", visits: 90, keyEvents: 7, cost: 123.46 },
    { name: "Unlinked example", visits: 50, keyEvents: 2 },
  ]);
  assert.equal(world.urls[0], "https://analyticsdata.googleapis.com/v1beta/properties/123456789:runReport");
  assert.deepEqual(world.bodies[0]?.dateRanges, [{ startDate: "2026-11-01", endDate: "2026-11-30" }]);
  assert.ok(world.auth.every((a) => a === "Bearer tok"));
});

test("asks again without cost when the property refuses the metric, and leaves cost out", async () => {
  const world = fake((body) => {
    if (body.dimensions && metricNames(body).includes("advertiserAdCost")) return new Response("{}", { status: 400 });
    return normal(body);
  });
  const result = await readGa4Month({ propertyId: "123456789", month: "2026-11", token: "tok", fetch: world.fetch });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.ok(result.value.campaigns.every((c) => !("cost" in c)));
});

test("a property not shared with the service account is a plain not connected reason", async () => {
  const world = fake(() => new Response(fixture("forbidden.json"), { status: 403 }));
  const result = await readGa4Month({ propertyId: "123456789", month: "2026-11", token: "tok", fetch: world.fetch });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.reason, "not_shared");
  assert.match(result.message, /^not connected: add the service account as a Viewer/);
  assert.doesNotMatch(result.message, /123456789/);
});

test("404, 500, a network error and a broken answer are each a failure, never a throw", async () => {
  for (const [status, reason] of [[404, "not_found"], [500, "unavailable"]] as const) {
    const result = await readGa4Month({ propertyId: "123456789", month: "2026-11", token: "t", fetch: fake(() => new Response("{}", { status })).fetch });
    assert.equal(result.ok === false && result.reason, reason);
  }
  const down = await readGa4Month({ propertyId: "123456789", month: "2026-11", token: "t", fetch: async () => { throw new Error("offline"); } });
  assert.equal(down.ok === false && down.reason, "unavailable");
  const odd = await readGa4Month({ propertyId: "123456789", month: "2026-11", token: "t", fetch: fake(() => Response.json({ rows: "nope" })).fetch });
  assert.equal(odd.ok === false && odd.reason, "bad_answer");
});

test("a bad month or property id is refused before any call", async () => {
  const world = fake(normal);
  assert.equal((await readGa4Month({ propertyId: "123456789", month: "2026-13", token: "t", fetch: world.fetch })).ok, false);
  assert.equal((await readGa4Month({ propertyId: "G-ABC", month: "2026-11", token: "t", fetch: world.fetch })).ok, false);
  assert.equal(world.urls.length, 0);
});

test("no logged line holds the property id or the token", async () => {
  const lines: string[] = [];
  console.log = (line: unknown) => lines.push(String(line));
  await readGa4Month({ propertyId: "123456789", month: "2026-11", token: "secret-token", fetch: fake(() => new Response("{}", { status: 403 })).fetch });
  assert.ok(lines.length > 0);
  assert.ok(lines.every((l) => !l.includes("123456789") && !l.includes("secret-token")));
});
