// Build 12, "Pristine by construction": POST /owner/edit/looks, the check of an owner's outside links. `fetch` is a mock: nothing
// here reaches the network.
import { CANT } from "../../src/edit-mode/limits.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkLinks } from "./edit-mode/looks.ts";
import { accessToken, makeOwnerRig, rigAccessJwk, RIG_SITE, RIG_TEAM, type OwnerRig } from "./edit-mode-rig.ts";

interface Call {
  url: string;
  method: string;
  redirect: string | undefined;
  headers: Record<string, string>;
  signal: boolean;
}

type Answer = (url: string, method: string, signal: AbortSignal | undefined) => Response | Promise<Response>;

const recorded = (answer: Answer): { fetch: typeof fetch; calls: Call[] } => {
  const calls: Call[] = [];
  const mock = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push({ url, method, redirect: init?.redirect, headers: Object.fromEntries(new Headers(init?.headers)), signal: init?.signal instanceof AbortSignal });
    return answer(url, method, init?.signal ?? undefined);
  }) as typeof fetch;
  return { fetch: mock, calls };
};

const status = (code: number): Response => new Response(null, { status: code, ...(code >= 300 && code < 400 ? { headers: { location: "https://elsewhere.example.org/login" } } : {}) });
/** The address's last path part is the status it answers with. */
const byPath: Answer = (url) => status(Number(url.split("/").pop()));
const link = (name: string | number) => `https://links.example.org/${name}`;

async function rigWith(answer: Answer): Promise<{ rig: OwnerRig; calls: Call[] }> {
  const rig = await makeOwnerRig({});
  const jwk = await rigAccessJwk();
  const { fetch: mock, calls } = recorded(answer);
  rig.ctx.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => (new URL(String(input)).host === RIG_TEAM ? Response.json({ keys: [jwk] }) : mock(input, init))) as typeof fetch;
  return { rig, calls };
}

async function send(rig: OwnerRig, body: unknown, headers: Record<string, string> = {}, method = "POST"): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await rig.handle(
    new Request(`${RIG_SITE}/owner/edit/looks`, {
      method,
      headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json", ...headers },
      ...(method === "POST" ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
    }),
  );
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

/** The log lines written while `work` runs. */
async function logged(work: () => Promise<unknown>): Promise<string[]> {
  const lines: string[] = [];
  const log = console.log;
  console.log = (line: unknown) => void lines.push(String(line));
  try {
    await work();
  } finally {
    console.log = log;
  }
  return lines;
}

test("only 404 and 410 are gone; every other status answers", async () => {
  for (const code of [200, 204, 301, 302, 307, 308, 400, 401, 403, 404, 410, 429, 500, 502, 503, 522]) {
    const { fetch: mock, calls } = recorded(byPath);
    const found = await checkLinks([link(code)], mock);
    assert.deepEqual(found.dead, code === 404 || code === 410 ? [{ href: link(code), why: "gone" }] : [], String(code));
    assert.equal(calls.length, 1, `${code}: one request, redirects not followed`);
  }
});

test("each address is asked with HEAD, redirects manual, a time limit and only a plain User-Agent", async () => {
  const { fetch: mock, calls } = recorded(byPath);
  await checkLinks([link(200)], mock);
  assert.deepEqual(calls, [{ url: link(200), method: "HEAD", redirect: "manual", headers: { "user-agent": "site-link-check" }, signal: true }]);
});

test("405 or 501 to HEAD asks once more with GET, the same way", async () => {
  for (const code of [405, 501]) {
    const { fetch: mock, calls } = recorded((url, method) => status(method === "HEAD" ? code : 404));
    const found = await checkLinks([link("menu")], mock);
    assert.deepEqual(found.dead, [{ href: link("menu"), why: "gone" }]);
    assert.deepEqual(calls.map((call) => call.method), ["HEAD", "GET"]);
    assert.deepEqual(calls[1], { ...calls[0], method: "GET" });
  }
  const { fetch: mock } = recorded(() => status(405));
  assert.deepEqual((await checkLinks([link("x")], mock)).dead, [], "a GET refused the same way still answers");
});

test("a network failure or a wait past the limit is no-answer", async () => {
  const failing = recorded(() => Promise.reject(new TypeError("fetch failed")));
  assert.deepEqual((await checkLinks([link("a")], failing.fetch)).dead, [{ href: link("a"), why: "no-answer" }]);
  const slow = recorded((_url, _method, signal) => new Promise<Response>((_resolve, reject) => signal?.addEventListener("abort", () => reject(signal.reason))));
  // AbortSignal.timeout does not keep Node running by itself, and nothing else is waiting here.
  const awake = setTimeout(() => {}, 5000);
  assert.deepEqual((await checkLinks([link("b")], slow.fetch, 20)).dead, [{ href: link("b"), why: "no-answer" }]);
  clearTimeout(awake);
});

test("the checks of one request run together", async () => {
  let waiting = 0;
  let most = 0;
  const together = recorded(async () => {
    most = Math.max(most, ++waiting);
    await new Promise((resolve) => setTimeout(resolve, 5));
    waiting -= 1;
    return status(200);
  });
  await checkLinks([1, 2, 3, 4].map(link), together.fetch);
  assert.equal(most, 4);
});

/**
 * The platform's own queue: six requests may wait for their headers at once and the rest wait their turn, with their clocks
 * already running. Addresses whose path starts with "hang" never answer.
 */
function sixAtOnce(): { fetch: typeof fetch; calls: string[] } {
  const calls: string[] = [];
  let open = 0;
  const queue: (() => void)[] = [];
  const mock = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const hangs = /^\/hang/.test(new URL(url).pathname);
    const signal = init?.signal as AbortSignal;
    calls.push(url);
    if (open >= 6) await new Promise<void>((resolve) => queue.push(resolve));
    open += 1;
    try {
      signal.throwIfAborted();
      // A healthy host takes a moment to answer, as a real one does.
      if (!hangs) await new Promise((resolve) => setTimeout(resolve, 10));
      signal.throwIfAborted();
      if (!hangs) return status(200);
      return await new Promise<Response>((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    } finally {
      open -= 1;
      queue.shift()?.();
    }
  }) as typeof fetch;
  return { fetch: mock, calls };
}

test("hanging hosts do not use up the other links' time: five at a time, each clock starting with its own check", async () => {
  const hanging = Array.from({ length: 6 }, (_, i) => link(`hang-${i}`));
  const healthy = Array.from({ length: 4 }, (_, i) => link(`ok-${i}`));
  const platform = sixAtOnce();
  const awake = setTimeout(() => {}, 5000);
  const found = await checkLinks([...hanging, ...healthy], platform.fetch, 40);
  clearTimeout(awake);
  assert.deepEqual(found.dead, hanging.map((href) => ({ href, why: "no-answer" })));
  assert.equal(platform.calls.length, 10);
});

test("at most five checks are out at once, and every one is made", async () => {
  let waiting = 0;
  let most = 0;
  const counted = recorded(async () => {
    most = Math.max(most, ++waiting);
    await new Promise((resolve) => setTimeout(resolve, 5));
    waiting -= 1;
    return status(410);
  });
  const found = await checkLinks(Array.from({ length: 10 }, (_, i) => link(i)), counted.fetch);
  assert.equal(most, 5);
  assert.equal(found.dead.length, 10);
});

test("a GET after a refused HEAD shares the check's time limit, so one link never takes two", async () => {
  const signals: (AbortSignal | null | undefined)[] = [];
  const mock = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    signals.push(init?.signal);
    return status(init?.method === "HEAD" ? 405 : 200);
  }) as typeof fetch;
  await checkLinks([link("a")], mock);
  assert.equal(signals.length, 2);
  assert.equal(signals[0], signals[1]);
});

test("repeats are asked once, addresses that are not checkable never, and only ten are asked", async () => {
  const { fetch: mock, calls } = recorded(() => status(404));
  const extras = [link(1), "/menu", "mailto:a@example.com", "https://10.0.0.1/", "https://example.com:8080/", "http://example.com/"];
  const found = await checkLinks([...Array.from({ length: 11 }, (_, i) => link(i + 1)), ...extras], mock);
  assert.equal(calls.length, 10);
  assert.equal(found.skipped, 1);
  assert.deepEqual(found.dead.map((entry) => entry.href), Array.from({ length: 10 }, (_, i) => link(i + 1)));
});

test("the route answers with what is dead and how many it left out, and logs counts only", async () => {
  const { rig, calls } = await rigWith(byPath);
  let done: Awaited<ReturnType<typeof send>> | undefined;
  const lines = await logged(async () => void (done = await send(rig, { links: [link(200), link(410), link(404), "/about", link(200)] })));
  assert.equal(done?.status, 200);
  assert.deepEqual(done?.body, { ok: true, dead: [{ href: link(410), why: "gone" }, { href: link(404), why: "gone" }], skipped: 0, words: [] });
  assert.equal(calls.length, 3);
  assert.deepEqual(lines.map((line) => JSON.parse(line) as unknown), [{ event: "looks_checked", checked: 3, dead: 2, skipped: 0, words: 0 }]);
});

test("more than 40 links, a list that is not one and a body over the cap are refused in words, with nothing asked", async () => {
  const { rig, calls } = await rigWith(byPath);
  assert.equal((await send(rig, { links: Array.from({ length: 40 }, () => "/a") })).status, 200);
  for (const [body, code, message] of [
    [{ links: Array.from({ length: 41 }, (_, i) => link(i)) }, 400, "Check at most 40 links at a time."],
    [{ links: "https://example.com" }, 400, "Say which links to check."],
    [{ links: [5] }, 400, "Say which links to check."],
    [{}, 400, "Say which links to check."],
    [JSON.stringify({ links: [link("x".repeat(17_000))] }), 413, CANT.tooMuch],
  ] as const) {
    const refused = await send(rig, body);
    assert.equal(refused.status, code, message);
    assert.deepEqual(refused.body, { ok: false, message });
  }
  assert.equal(calls.length, 0);
});

test("the route is the site's own page's POST only", async () => {
  const { rig, calls } = await rigWith(byPath);
  assert.equal((await send(rig, { links: [link(200)] }, { origin: "https://evil.example.org" })).status, 403);
  assert.equal((await send(rig, null, {}, "GET")).status, 405);
  rig.ctx.config = { ...rig.ctx.config, editMode: false };
  assert.equal((await send(rig, { links: [link(200)] })).status, 404);
  assert.equal(calls.length, 0);
});
