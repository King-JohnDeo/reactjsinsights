import { test } from "node:test";
import assert from "node:assert/strict";
import { open, add, rows, tx, token, patch } from "../server/db.ts";
import {
  ownerRequest,
  begin,
  mockEvent,
  receiveMock,
  signMock,
  reconcile,
} from "../server/payment-requests.ts";
import { balance, post } from "../server/billing.ts";
import { execute, today } from "../server/service.ts";
function setup() {
  const db = open(":memory:"),
    org = "owner",
    secret = token(),
    property = "p";
  const guest = add(db, org, "Guest", {
    property,
    status: "Occupied",
    date: today(),
    rent: 10000,
  });
  const invoice = add(db, org, "Invoice", {
    property,
    guest,
    amount: 10000,
    date: today(),
  });
  const list = () => rows(db, org);
  const find = (kind: string) =>
    list()
      .filter((x) => x.kind === kind)
      .at(-1)!;
  const request = (
    amount = 6000,
    hours = "24",
    action = "Request UPI",
    id = "",
  ) =>
    tx(db, () =>
      ownerRequest(db, org, { invoice, hours, action, id }, amount, true),
    );
  const start = () =>
    tx(db, () => begin(db, org, find("PaymentRequest").linkKey!));
  const send = (s: string, sig = signMock(s, secret)) =>
    tx(db, () => receiveMock(db, s, sig, secret));
  const cash = (amount: number) =>
    tx(db, () =>
      execute(
        db,
        { org, role: "PG_OWNER", name: "Owner", mobile: "9000000000" },
        {
          action: "Collect rent",
          invoice,
          amount: String(amount / 100),
          date: today(),
          method: "Cash",
          request: crypto.randomUUID(),
        },
      ),
    );
  return { db, org, invoice, list, find, request, start, send, cash };
}
test("fixed invoice link, tenant boundaries, invalid amount and expiry", () => {
  const { db, org, invoice, find, request } = setup();
  request(0, "24", "Invoice link");
  const key = find("Invoice").linkKey;
  request(0, "24", "Invoice link");
  assert.ok(key);
  assert.equal(find("Invoice").linkKey, key);
  assert.throws(() =>
    ownerRequest(db, "other", { invoice, action: "Invoice link" }, 0, true),
  );
  assert.throws(() =>
    ownerRequest(
      db,
      org,
      { invoice, action: "Request UPI", hours: "1" },
      100,
      false,
    ),
  );
  assert.throws(() => request(10001));
  assert.throws(() => request(0));
  assert.throws(() => request(1, "2"));
  for (const hours of ["1", "24", "48", "168"]) {
    request(100, hours);
    const r = find("PaymentRequest");
    assert.ok(
      Math.abs(r.expiresAt! - Date.now() - Number(hours) * 3600000) < 5000,
    );
    patch(db, org, r.id, { expiresAt: Date.now() - 1 });
    reconcile(db, org);
    assert.equal(find("PaymentRequest").status, "Expired");
  }
});
test("repeat starts, parallel requests, wrong merchant, invalid signatures and replays", () => {
  const { request, start, find, send, list } = setup();
  request();
  assert.throws(() => request());
  start();
  assert.throws(start);
  const body = mockEvent(find("PaymentRequest"), true);
  assert.throws(() => send(body, "1".repeat(64)));
  for (const bad of [
    { org: "other" },
    { merchant: "mock:other" },
    { currency: "USD" },
    { time: 0 },
    { invoice: "other" },
    { attempt: "forged" },
  ])
    assert.throws(() => send(JSON.stringify({ ...JSON.parse(body), ...bad })));
  assert.equal(find("Payment"), undefined);
  send(body);
  send(body);
  assert.throws(start);
  assert.equal(find("PaymentRequest").status, "Paid");
  assert.equal(find("Payment").merchant, "mock:owner");
  assert.equal(balance(list(), find("Invoice")), 4000);
  assert.equal(list().filter((r) => r.kind === "Payment").length, 1);
  assert.throws(() => request(4001));
  request(4000);
});
test("cash settles first, cancels reminders and quarantines late capture once", () => {
  const { db, org, invoice, request, start, find, send, list, cash } = setup();
  add(db, org, "Reminder", {
    invoice,
    status: "Queued",
    amount: 10000,
    date: today(),
  });
  request();
  start();
  const body = mockEvent(find("PaymentRequest"), true);
  cash(10000);
  send(body);
  send(body);
  assert.equal(find("Reminder").status, "Cancelled");
  assert.equal(find("PaymentRequest").status, "Cancelled");
  assert.equal(balance(list(), find("Invoice")), 0);
  assert.equal(list().filter((x) => x.kind === "Reconciliation").length, 1);
  const id = find("Reconciliation").id;
  ownerRequest(
    db,
    org,
    { action: "Resolve excess", id, reason: "Test return #4" },
    0,
    true,
  );
  assert.equal(find("Reconciliation").status, "Resolved");
});
test("regeneration retires the old URL, failure and cancellation are terminal", () => {
  const { db, org, find, request, start, send } = setup();
  request();
  const old = find("PaymentRequest");
  request(2000, "1", "Regenerate UPI", old.id);
  assert.throws(() => begin(db, org, old.linkKey!));
  start();
  send(mockEvent(find("PaymentRequest"), false));
  assert.equal(find("PaymentRequest").status, "Failed");
  assert.throws(start);
  request();
  request(0, "1", "Cancel UPI", find("PaymentRequest").id);
  assert.throws(start);
  assert.equal(find("Payment"), undefined);
});
test("changed balance at capture and excess capture never over-credit rent", () => {
  for (const late of [true, false]) {
    const { db, org, find, request, start, send, list } = setup();
    request();
    start();
    const body = JSON.parse(mockEvent(find("PaymentRequest"), true));
    if (late)
      post(db, org, find("Guest"), find("Invoice"), 5000, {
        method: "Cash",
        date: today(),
      });
    else body.paise = 11000;
    send(JSON.stringify(body));
    assert.equal(find("Reconciliation").amount, body.paise);
    assert.equal(balance(list(), find("Invoice")), late ? 5000 : 10000);
  }
});

test("partial cash keeps a payable link and retires an oversized one", () => {
  const { request, find, cash, start } = setup();
  request(5000);
  cash(2500);
  assert.equal(find("PaymentRequest").status, "Pending");
  cash(3000);
  assert.equal(find("PaymentRequest").status, "Cancelled");
  assert.throws(start);
});
test("expired in-flight capture stays out of the ledger and requires review", () => {
  const { db, org, request, start, find, send } = setup();
  request(10000);
  start();
  const r = find("PaymentRequest");
  patch(db, org, r.id, { expiresAt: Date.now() - 1 });
  send(mockEvent(r, true));
  assert.equal(find("PaymentRequest").status, "Expired");
  assert.equal(find("Payment"), undefined);
  assert.equal(find("Reconciliation").status, "Open");
});
test("successful full payment ends reminders and cannot be collected again", () => {
  const { db, org, invoice, request, start, find, send, list, cash } = setup();
  add(db, org, "Reminder", { invoice, status: "Retry", amount: 10000 });
  request(10000);
  start();
  send(mockEvent(find("PaymentRequest"), true));
  assert.equal(find("Reminder").status, "Cancelled");
  assert.equal(balance(list(), find("Invoice")), 0);
  assert.throws(() => cash(100));
  assert.throws(() => request(100));
  assert.equal(find("Payment").requestId, find("PaymentRequest").id);
});
