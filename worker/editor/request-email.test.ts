import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { WorkerConfig } from "../config.ts";
import { accessToken, makeOwnerRig, RIG_SITE, type OwnerRig } from "./edit-mode-rig.ts";
import { requestNotifier } from "./request-email.ts";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

type Sent = { from: string; to: string[]; reply_to: string; subject: string; text: string; key: string };

/** The mail service: records what it is asked to send, and answers `status` for the addresses in `failing`. */
function mail(failing: string[] = [], status = 500): Sent[] {
  const sent: Sent[] = [];
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    assert.equal(String(url), "https://api.resend.com/emails");
    const body = JSON.parse(String(init?.body)) as Omit<Sent, "key">;
    sent.push({ ...body, key: new Headers(init?.headers).get("idempotency-key") ?? "" });
    return new Response("{}", { status: failing.includes(body.to[0] ?? "") ? status : 200 });
  }) as typeof fetch;
  return sent;
}

const config = (agencyEmail: string | null = "team@agency.example"): WorkerConfig => ({ workerName: "fake-site", siteEmail: "hello@fake.example", fromName: "Fake Site", editor: { agencyEmail, siteName: "Fake Site", siteUrl: RIG_SITE } }) as unknown as WorkerConfig;

async function rig(options: { siteEnv?: string; agency?: string | null } = {}): Promise<OwnerRig> {
  const r = await makeOwnerRig({}, { strictKv: true });
  r.ctx.notify = requestNotifier(config(options.agency === undefined ? "team@agency.example" : options.agency), { RESEND_API_KEY: "re_test", SITE_ENV: options.siteEnv ?? "production" });
  return r;
}

const send = async (r: OwnerRig, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> => {
  const response = await r.handle(new Request(`${RIG_SITE}/owner/edit/request`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" }, body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
};

const good = { words: "Add a booking page.\n> Subject: not this", page: "/about", what: "This part of the page: Our work" };
const issueLink = "https://github.com/fake/fake/issues/1";

test("a request emails Huston Logic and copies the owner, each quoting what was typed as data", async () => {
  const sent = mail();
  const r = await rig();
  const done = await send(r, good);
  assert.equal(done.status, 200);
  assert.equal(done.body.message, "Sent to Huston Logic. Grant replies within two business days, by email to owner@example.test.");
  assert.equal(done.body.email, "owner@example.test");
  assert.equal(done.body.emailed, true);
  assert.deepEqual(sent, [
    {
      key: "fake-site-request-1-agency",
      from: "Fake Site <hello@fake.example>",
      to: ["team@agency.example"],
      reply_to: "owner@example.test",
      subject: "A request from Fake Site",
      text: [
        "A request from Fake Site, sent from Edit mode.",
        "",
        `Site: ${RIG_SITE}`,
        "From: owner@example.test",
        `Issue: ${issueLink}`,
        "",
        "Their words:",
        "> Add a booking page.",
        "> > Subject: not this",
        "",
        "Page:",
        "> /about",
        "",
        "What was tapped:",
        "> This part of the page: Our work",
        "",
        "Replying to this email writes to the owner.",
      ].join("\n"),
    },
    {
      key: "fake-site-request-1-owner",
      from: "Fake Site <hello@fake.example>",
      to: ["owner@example.test"],
      reply_to: "team@agency.example",
      subject: "Your request reached Huston Logic",
      text: ["You sent this from Fake Site:", "", "> Add a booking page.", "> > Subject: not this", "", "Grant replies within two business days."].join("\n"),
    },
  ]);
});

test("with no agency address the site's own address gets it", async () => {
  const sent = mail();
  const r = await rig({ agency: null });
  await send(r, good);
  assert.deepEqual(sent[0]?.to, ["hello@fake.example"]);
});

test("the same words again send no email", async () => {
  const sent = mail();
  const r = await rig();
  const first = await send(r, good);
  const again = await send(r, good);
  assert.deepEqual(again.body, first.body);
  assert.equal(sent.length, 2);
});

test("a failed email never fails the request, and the line then leaves out by email", async () => {
  mail(["team@agency.example"], 400);
  const r = await rig();
  const done = await send(r, good);
  assert.equal(done.status, 200);
  assert.equal(done.body.emailed, false);
  assert.equal(done.body.message, "Sent to Huston Logic. Grant replies within two business days.");
  assert.equal(r.t.github.issues.length, 1);
});

test("a preview sends nothing", async () => {
  const sent = mail();
  const r = await rig({ siteEnv: "preview" });
  const done = await send(r, good);
  assert.equal(done.status, 200);
  assert.equal(done.body.emailed, false);
  assert.equal(sent.length, 0);
});

test("the address in the line is the signed-in one, never one the request names", async () => {
  const sent = mail();
  const r = await rig();
  const done = await send(r, { ...good, email: "someone@else.example", ownerEmail: "someone@else.example" });
  assert.equal(done.body.email, "owner@example.test");
  assert.equal(sent.some((one) => one.to.includes("someone@else.example")), false);
});
