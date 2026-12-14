import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, test } from "node:test";
import { readSearchMonth } from "./search-console.ts";
import type { FetchLike } from "./shared.ts";

const realLog = console.log;
beforeEach(() => {
  console.log = () => {};
});
afterEach(() => {
  console.log = realLog;
});

const fixture = (name: string): string => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

function fake(answer: (body: Record<string, unknown>) => Response): { fetch: FetchLike; urls: string[]; bodies: Record<string, unknown>[] } {
  const urls: string[] = [];
  const bodies: Record<string, unknown>[] = [];
  const fetch: FetchLike = async (url, init) => {
    urls.push(url);
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    bodies.push(body);
    return answer(body);
  };
  return { fetch, urls, bodies };
}

const normal = (body: Record<string, unknown>): Response => new Response(fixture(body.dimensions ? "search-queries.json" : "search-total.json"));

test("reads the month's clicks, impressions and top searches", async () => {
  const world = fake(normal);
  const result = await readSearchMonth({ site: "sc-domain:example.com", month: "2026-02", token: "t", fetch: world.fetch });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.clicks, 210);
  assert.equal(result.value.impressions, 9800);
  assert.equal(result.value.topQueries.length, 3);
  assert.deepEqual(result.value.topQueries[0], { query: "example widgets", clicks: 80, impressions: 900 });
  assert.equal(world.urls[0], "https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Aexample.com/searchAnalytics/query");
  assert.equal(world.bodies[0]?.startDate, "2026-02-01");
  assert.equal(world.bodies[0]?.endDate, "2026-02-28");
  assert.equal(world.bodies[1]?.rowLimit, 5);
});

test("a month with no searches is zero, not a failure", async () => {
  const world = fake(() => Response.json({}));
  const result = await readSearchMonth({ site: "https://www.example.com/", month: "2026-11", token: "t", fetch: world.fetch });
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.value, { clicks: 0, impressions: 0, topQueries: [] });
});

test("not shared with the service account gives the plain reason", async () => {
  const result = await readSearchMonth({ site: "sc-domain:example.com", month: "2026-11", token: "t", fetch: fake(() => new Response(fixture("forbidden.json"), { status: 403 })).fetch });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "not_shared");
    assert.match(result.message, /^not connected: add the service account as a user/);
  }
});

test("a bad site, a bad month, a network error and a broken answer", async () => {
  const world = fake(normal);
  assert.equal((await readSearchMonth({ site: "example.com", month: "2026-11", token: "t", fetch: world.fetch })).ok, false);
  assert.equal((await readSearchMonth({ site: "sc-domain:example.com", month: "nov", token: "t", fetch: world.fetch })).ok, false);
  assert.equal(world.urls.length, 0);
  const down = await readSearchMonth({ site: "sc-domain:example.com", month: "2026-11", token: "t", fetch: async () => { throw new Error("x"); } });
  assert.equal(down.ok === false && down.reason, "unavailable");
  const odd = await readSearchMonth({ site: "sc-domain:example.com", month: "2026-11", token: "t", fetch: fake(() => Response.json([1])).fetch });
  assert.equal(odd.ok === false && odd.reason, "bad_answer");
});
