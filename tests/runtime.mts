import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
test("SQLite runtime", () => {
  const db = new DatabaseSync(":memory:");
  assert.equal(db.prepare("select 1 as n").get()?.n, 1);
  db.close();
});
import { open, add, rows, tx } from "../server/db.ts";
test("tenant scope and rollback", () => {
  const db = open(":memory:");
  add(db, "a", "guest", {});
  assert.equal(rows(db, "b").length, 0);
  assert.throws(() =>
    tx(db, () => {
      add(db, "b", "room", {});
      throw Error();
    }),
  );
  assert.equal(rows(db, "b").length, 0);
});
import { execute } from "../server/service.ts";
test("owners cannot register a business", () => {
  const db = open(":memory:");
  assert.throws(
    () =>
      execute(
        db,
        { name: "Owner", mobile: "9000000001", role: "PG_OWNER", org: "a" },
        { action: "Register business", request: crypto.randomUUID() },
      ),
    /Unauthorized/,
  );
});
test("one occupant per bed", () => {
  const db = open(":memory:");
  const g = { bed: "101", status: "Occupied" };
  add(db, "a", "Guest", g);
  assert.throws(() => add(db, "a", "Guest", g));
  add(db, "b", "Guest", g);
});
import { anchor } from "../server/dates.ts";
import { bill } from "../server/billing.ts";
test("month ends preserve anchor", () => {
  assert.deepEqual(
    [1, 2, 3].map((i) => anchor("2027-01-31", i)),
    ["2027-02-28", "2027-03-31", "2027-04-30"],
  );
  assert.equal(anchor("2024-01-30", 1), "2024-02-29");
  assert.equal(anchor("2026-12-19", 1), "2027-01-19");
});
test("billing retries do not duplicate periods", () => {
  const db = open(":memory:");
  add(db, "a", "Guest", { date: "2027-01-31", rent: 100, status: "Occupied" });
  for (let i = 0; i < 2; i++) bill(db, "a", "2027-03-31");
  assert.equal(rows(db, "a").length, 4);
});
import { remind } from "../server/jobs.ts";
test("reminders use residual and suppress retries", () => {
  const db = open(":memory:"),
    guest = add(db, "a", "Guest", { consent: "Yes" }),
    invoice = add(db, "a", "Invoice", {
      guest,
      amount: 700,
      date: "2027-01-01",
    });
  add(db, "a", "Payment", { invoice, amount: 200 });
  remind(db, "a", "2027-01-01", invoice);
  assert.equal(rows(db, "a").at(-1)?.amount, 500);
  assert.throws(() => remind(db, "a", "2027-01-01", invoice));
  add(db, "a", "Payment", { invoice, amount: 500 });
  assert.throws(() => remind(db, "a", "2027-01-02", invoice));
});
import { today } from "../server/service.ts";
test("partial rent and settlement, release and replay", () => {
  const db = open(":memory:"),
    user = { org: "a", role: "PG_OWNER", name: "Test", mobile: "9000000001" };
  const run = (action: string, f: Record<string, string>) =>
    tx(db, () =>
      execute(db, user, { action, request: crypto.randomUUID(), ...f }),
    );
  const property = add(db, "a", "Property", { name: "Home" }),
    bed = add(db, "a", "Bed", { property, status: "Available" });
  const f = {
    name: "Guest",
    mobile: "9000001001",
    date: today(),
    bed,
    rent: "1000",
    first: "200",
    advance: "1500",
    received: "1500",
    method: "UPI",
  };
  const g = run("Add guest", f).items.find((x) => x.kind === "Guest")!;
  assert.throws(() => run("Add guest", f));
  const id = crypto.randomUUID();
  const result = run("Checkout", {
    id: g.id,
    request: id,
    date: today(),
    held: "1500",
    arrears: "800",
    damage: "100",
  });
  assert.equal(
    result.items.find((x) => x.kind === "Settlement")?.amount,
    60000,
  );
  assert.throws(
    () => run("Checkout", { request: id, id: g.id }),
    /Already saved/,
  );
  run("Add guest", f);
  assert.throws(
    () =>
      run("Deposit", {
        id: add(db, "b", "Guest", {}),
        amount: "1",
        method: "Cash",
      }),
    /unavailable/,
  );
});
test("CSV import is atomic on duplicate mobile", () => {
  const db = open(":memory:"),
    user = { org: "a", role: "PG_OWNER", name: "Test", mobile: "9000000001" };
  const property = add(db, "a", "Property", { name: "Home" });
  for (const bed of ["A", "B"])
    add(db, "a", "Bed", {
      property,
      bed,
      room: "1",
      floor: "G",
      status: "Available",
    });
  const csv =
    "name,mobile,date,floor,room,bed,rent,advance\nA,9000000001," +
    today() +
    ",G,1,A,500,0\nB,9000000001," +
    today() +
    ",G,1,B,500,0";
  assert.throws(
    () =>
      tx(db, () =>
        execute(db, user, {
          action: "Import CSV",
          request: crypto.randomUUID(),
          property,
          csv,
        }),
      ),
    /duplicate mobile/,
  );
  assert.equal(rows(db, "a").length, 3);
});
import { session, issue } from "../server/db.ts";
import { reserve } from "../server/assistant.ts";
test("suspension invalidates sessions, admin snapshot excludes guest data", () => {
  const db = open(":memory:"),
    user = {
      org: "platform",
      role: "SUPER_ADMIN",
      name: "Admin",
      mobile: "9000000000",
    };
  const run = (action: string, f: Record<string, string>) =>
    tx(db, () =>
      execute(db, user, { action, request: crypto.randomUUID(), ...f }),
    );
  const mobile = "9000000005";
  const id = run("Register business", {
    mobile,
    name: "Guesthouse",
  }).businesses.find((b) => b.mobile === mobile)!.id;
  const key = issue(db, mobile);
  assert.equal(session(db, key)?.org, id);
  add(db, id, "Guest", { name: "Private resident" });
  const result = run("Suspend", { id });
  assert.equal(session(db, key), undefined);
  assert.equal(JSON.stringify(result).includes("Private resident"), false);
  run("Reactivate", { id });
  assert.equal(session(db, key), undefined);
});
test("AI usage respects plan caps and tenant scope", () => {
  const db = open(":memory:");
  add(db, "a", "Subscription", { limit: 1 });
  reserve(db, "a", "Beds?");
  assert.throws(() => reserve(db, "a", "Beds?"), /limit/);
  reserve(db, "b", "Beds?");
});
test("settling a shortfall clears the invoice without counting damage as rent", () => {
  const db = open(":memory:"),
    user = { org: "a", role: "PG_OWNER", name: "Test", mobile: "9000000001" };
  const run = (action: string, f: Record<string, string>) =>
    tx(db, () =>
      execute(db, user, { action, request: crypto.randomUUID(), ...f }),
    );
  const property = add(db, "a", "Property", { name: "Home" }),
    bed = add(db, "a", "Bed", { property, status: "Available" });
  const g = run("Add guest", {
    name: "Guest",
    mobile: "9000001001",
    date: today(),
    bed,
    rent: "1000",
    advance: "100",
    received: "100",
    method: "UPI",
  }).items.find((x) => x.kind === "Guest")!;
  const settlement = run("Checkout", {
    id: g.id,
    date: today(),
    held: "100",
    arrears: "1000",
    damage: "200",
  }).items.find((x) => x.kind === "Settlement")!;
  assert.equal(settlement.amount, -110000);
  const data = run("Settle", { id: settlement.id, method: "Cash" }).items;
  assert.equal(data.find((x) => x.kind === "Payment")?.amount, 100000);
  assert.equal(
    data.find((x) => x.kind === "Settlement collection")?.amount,
    10000,
  );
  assert.throws(() => run("Settle", { id: settlement.id, method: "Cash" }));
});
