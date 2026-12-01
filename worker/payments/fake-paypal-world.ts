// Test support: a PayPal and a Google Sheet that live in memory. The Sheet runs the REAL docs/apps-script/contact-sheet.gs in a
// sandbox over a fake spreadsheet, so the tests judge the script the owner pastes, not a copy of it. Nothing leaves the process.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// ---- the Sheet ----

export class FakeSheet {
  tabs = new Map<string, string[][]>();
  /** Every message the script was sent, in order. */
  messages: Record<string, unknown>[] = [];
  /** The next answers: "down" is a 500, "lost" runs the script and then loses its answer. */
  next: ("down" | "lost")[] = [];
  down = false;
  private locked = false;
  private readonly doPost: (e: { postData: { contents: string } }) => { text: string };

  constructor(secret: string, tabs: string[]) {
    for (const tab of tabs) this.tabs.set(tab, [["header"]]);
    const range = (rows: string[][], row: number, column: number, height: number, width: number) => {
      const read = () => Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => rows[row - 1 + r]?.[column - 1 + c] ?? ""));
      return {
        getValues: read,
        getDisplayValues: read,
        setNumberFormat: (format: string) => assert.equal(format, "@", "cells are written as plain text"),
        setValues: (values: string[][]) => {
          assert.ok(this.locked, "a cell was written outside the script lock");
          values.forEach((cells, r) => {
            assert.equal(cells.length, width);
            while (rows.length < row + r) rows.push([]);
            const target = rows[row - 1 + r] as string[];
            cells.forEach((cell, c) => {
              while (target.length < column + c) target.push("");
              target[column - 1 + c] = cell;
            });
          });
        },
      };
    };
    const sheet = (rows: string[][]) => ({
      getLastRow: () => rows.length,
      getMaxColumns: () => 26,
      getRange: (row: number, column: number, height: number, width: number) => range(rows, row, column, height, width),
    });
    const context = vm.createContext({
      PropertiesService: { getScriptProperties: () => ({ getProperty: (name: string) => (name === "SHEET_SECRET" ? secret : null) }) },
      LockService: {
        getScriptLock: () => ({
          waitLock: () => {
            this.locked = true;
          },
          releaseLock: () => {
            this.locked = false;
          },
        }),
      },
      SpreadsheetApp: {
        flush: () => undefined,
        getActiveSpreadsheet: () => ({
          getSheetByName: (name: string) => {
            const rows = this.tabs.get(name);
            return rows ? sheet(rows) : null;
          },
        }),
      },
      ContentService: { MimeType: { JSON: "json" }, createTextOutput: (text: string) => ({ text, setMimeType: () => ({ text }) }) },
    });
    vm.runInContext(readFileSync(new URL("../../docs/apps-script/contact-sheet.gs", import.meta.url), "utf8"), context);
    this.doPost = context["doPost"] as typeof this.doPost;
  }

  /** The tab's rows without its header. */
  rows(tab: string): string[][] {
    return (this.tabs.get(tab) ?? []).slice(1);
  }

  add(tab: string, row: string[]): void {
    (this.tabs.get(tab) as string[][]).push([...row]);
  }

  /** What the script answers to one message, as JSON. */
  send(message: Record<string, unknown>): Record<string, unknown> {
    const output = this.doPost({ postData: { contents: JSON.stringify(message) } });
    assert.equal(this.locked, false, "the script lock was left held");
    return JSON.parse(output.text) as Record<string, unknown>;
  }

  fetch(init: RequestInit): Response {
    const message = JSON.parse(String(init.body)) as Record<string, unknown>;
    this.messages.push(message);
    const mood = this.next.shift();
    if (this.down || mood === "down") return json({}, 500);
    const answer = this.send(message);
    if (mood === "lost") throw new Error("the answer was lost");
    return json(answer);
  }
}

// ---- PayPal ----

interface FakeOrder {
  id: string;
  requestId: string;
  customId: string;
  value: string;
  currency: string;
  status: "PAYER_ACTION_REQUIRED" | "APPROVED" | "COMPLETED";
  returnUrl: string;
  captures: { id: string; status: string; value: string; at: string }[];
  created: number;
}

export class FakePayPal {
  orders: FakeOrder[] = [];
  calls: string[] = [];
  captureRequestIds: string[] = [];
  /** What the next capture does: "decline" is PayPal's 422, "lost" takes the money and loses the answer, "pending" leaves it pending, "down" is a 503, "odd-refusal" is a 422 the code does not know, "odd-capture" a status it does not know, "already" a 422 ORDER_ALREADY_CAPTURED while the read still lags. */
  next: ("decline" | "lost" | "pending" | "down" | "odd-refusal" | "odd-capture" | "already")[] = [];
  /** The only keys each host accepts. */
  keys: Record<string, string> = { "api-m.paypal.com": "live-id:live-secret", "api-m.sandbox.paypal.com": "sandbox-id:sandbox-secret" };
  private readonly clock: () => number;
  constructor(clock: () => number) {
    this.clock = clock;
  }

  approve(order: FakeOrder | undefined = this.orders.at(-1)): FakeOrder {
    assert.ok(order);
    order.status = "APPROVED";
    return order;
  }

  /** Captures that took money, over every order. */
  get taken(): number {
    return this.orders.reduce((sum, order) => sum + order.captures.filter((capture) => capture.status === "COMPLETED").length, 0);
  }

  private view(order: FakeOrder): Record<string, unknown> {
    return {
      id: order.id,
      status: order.status,
      purchase_units: [
        {
          custom_id: order.customId,
          amount: { currency_code: order.currency, value: order.value },
          ...(order.captures.length > 0 ? { payments: { captures: order.captures.map((capture) => ({ id: capture.id, status: capture.status, amount: { currency_code: order.currency, value: capture.value }, create_time: capture.at })) } } : {}),
        },
      ],
      links: [
        { rel: "self", href: `https://api-m.paypal.com/v2/checkout/orders/${order.id}` },
        { rel: "payer-action", href: `https://www.paypal.com/checkoutnow?token=${order.id}` },
      ],
    };
  }

  fetch(url: string, init: RequestInit): Response {
    const { hostname, pathname } = new URL(url);
    const method = init.method ?? "GET";
    const headers = (init.headers ?? {}) as Record<string, string>;
    this.calls.push(`${method} ${hostname}${pathname.replace(/ORDER\d+/, "{id}")}`);
    const wanted = this.keys[hostname];
    if (pathname === "/v1/oauth2/token") {
      assert.equal(String(init.body), "grant_type=client_credentials");
      if (headers["authorization"] !== `Basic ${btoa(wanted ?? "")}`) return json({ error: "invalid_client" }, 401);
      return json({ access_token: `token-${hostname}`, expires_in: 31668 });
    }
    assert.equal(headers["authorization"], `Bearer token-${hostname}`);
    if (method === "POST" && pathname === "/v2/checkout/orders") {
      const body = JSON.parse(String(init.body)) as { intent: string; purchase_units: { custom_id: string; description: string; amount: { currency_code: string; value: string } }[]; payment_source: { paypal: { experience_context: Record<string, string> } } };
      const unit = body.purchase_units[0];
      const context = body.payment_source.paypal.experience_context;
      const requestId = headers["paypal-request-id"] ?? "";
      assert.ok(unit && requestId.length > 0 && requestId.length <= 108);
      assert.equal(body.intent, "CAPTURE");
      assert.equal(context["user_action"], "PAY_NOW");
      assert.equal(context["landing_page"], "GUEST_CHECKOUT");
      assert.equal(context["shipping_preference"], "NO_SHIPPING");
      assert.equal(context["payment_method_preference"], "IMMEDIATE_PAYMENT_REQUIRED");
      assert.ok(unit.custom_id.length <= 255 && unit.description.length <= 127);
      assert.match(unit.amount.value, /^\d+\.\d{2}$/);
      const again = this.orders.find((order) => order.requestId === requestId);
      if (again) return json(this.view(again));
      const order: FakeOrder = { id: `ORDER${String(this.orders.length + 1).padStart(12, "0")}`, requestId, customId: unit.custom_id, value: unit.amount.value, currency: unit.amount.currency_code, status: "PAYER_ACTION_REQUIRED", returnUrl: context["return_url"] ?? "", captures: [], created: this.clock() };
      this.orders.push(order);
      return json(this.view(order), 201);
    }
    const match = /^\/v2\/checkout\/orders\/([A-Z0-9]+)(\/capture)?$/.exec(pathname);
    const order = this.orders.find((candidate) => candidate.id === match?.[1]);
    if (!match || !order) return json({ name: "RESOURCE_NOT_FOUND" }, 404);
    if (method === "GET") return json(this.view(order));
    const requestId = headers["paypal-request-id"] ?? "";
    this.captureRequestIds.push(requestId);
    const problem = (issue: string) => json({ name: "UNPROCESSABLE_ENTITY", details: [{ issue }] }, 422);
    if (order.captures.length > 0) return problem("ORDER_ALREADY_CAPTURED");
    if (order.status !== "APPROVED") return problem("ORDER_NOT_APPROVED");
    const mood = this.next.shift();
    if (mood === "down") return json({ name: "INTERNAL_SERVER_ERROR" }, 503);
    if (mood === "odd-refusal") return problem("SOMETHING_NEW");
    if (mood === "already") {
      order.status = "COMPLETED";
      return problem("ORDER_ALREADY_CAPTURED");
    }
    if (mood === "decline") return problem("INSTRUMENT_DECLINED");
    order.status = "COMPLETED";
    order.captures.push({ id: `CAP${order.id}`, status: mood === "pending" ? "PENDING" : mood === "odd-capture" ? "IN_A_NEW_STATE" : "COMPLETED", value: order.value, at: new Date(this.clock()).toISOString() });
    if (mood === "lost") throw new Error("the answer was lost");
    return json(this.view(order), 201);
  }
}
