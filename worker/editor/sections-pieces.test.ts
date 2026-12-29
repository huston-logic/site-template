import { CANT } from "../../src/edit-mode/limits.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { accessToken, makeOwnerRig, RIG_SITE } from "./edit-mode-rig.ts";
import type { AssetsLike } from "./types.ts";

const PIECES = JSON.stringify({ sections: [{ type: "faq", variant: "default", title: "FAQ", description: "Questions", rhythm: "section", joinsHero: false, position: "any", maxPerPage: 1, pickable: true, html: "<div>q</div>" }] });

function assetsOf(files: Record<string, string>, seen: string[] = []): AssetsLike {
  return {
    fetch: async (request) => {
      const { pathname } = new URL(request.url);
      seen.push(pathname);
      const body = files[pathname];
      return body === undefined ? new Response("missing", { status: 404 }) : new Response(body);
    },
  };
}

async function get(rig: Awaited<ReturnType<typeof makeOwnerRig>>, path: string, method = "GET"): Promise<Response> {
  return rig.handle(new Request(`${RIG_SITE}${path}`, { method, headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }));
}

test("GET /owner/edit/sections returns the build's pieces file through ASSETS, uncached", async () => {
  const seen: string[] = [];
  const rig = await makeOwnerRig({}, { assets: assetsOf({ "/_sections/pieces.json": PIECES }, seen) });
  const response = await get(rig, "/owner/edit/sections");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match(response.headers.get("content-type") ?? "", /application\/json/);
  assert.equal(await response.text(), PIECES);
  assert.deepEqual(seen, ["/_sections/pieces.json"]);
});

test("the pieces route says 404 in build 1's words when the file or the binding is missing", async () => {
  for (const options of [{ assets: assetsOf({}) }, {}]) {
    const rig = await makeOwnerRig({}, options);
    const response = await get(rig, "/owner/edit/sections");
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { ok: false, message: CANT.old });
  }
});

test("the pieces route is GET only and 404 while Edit mode is off", async () => {
  const rig = await makeOwnerRig({}, { assets: assetsOf({ "/_sections/pieces.json": PIECES }) });
  assert.equal((await get(rig, "/owner/edit/sections", "POST")).status, 405);
  const off = await makeOwnerRig({}, { assets: assetsOf({ "/_sections/pieces.json": PIECES }) });
  off.ctx.config = { ...off.ctx.config, editMode: false };
  assert.equal((await get(off, "/owner/edit/sections")).status, 404);
});
