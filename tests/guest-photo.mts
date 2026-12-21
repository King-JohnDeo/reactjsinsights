import { test } from "node:test";
import assert from "node:assert/strict";
import { open, add, rows, tx } from "../server/db.ts";
import { execute, today } from "../server/service.ts";

function fixture() {
  const db = open(":memory:");
  const owner = {
    org: "a",
    role: "PG_OWNER",
    name: "Owner",
    mobile: "9000000001",
  };
  const property = add(db, owner.org, "Property", { name: "House" });
  const bed = add(db, owner.org, "Bed", { property, status: "Available" });
  const form = {
    name: "Guest",
    mobile: "9000001001",
    date: today(),
    bed,
    rent: "1000",
    method: "UPI",
  };
  function save(
    action: string,
    values: Record<string, string>,
    photo?: Buffer,
  ) {
    return tx(db, () =>
      execute(
        db,
        owner,
        { ...form, ...values, action, request: crypto.randomUUID() },
        photo,
      ),
    );
  }
  return { db, save };
}
test("guest avatars are independent of identity documents and optional on edit", () => {
  const { db, save } = fixture();
  try {
    const guest = save("Add guest", {}, Buffer.from("original")).items.find(
      (g) => g.kind === "Guest",
    )!;
    assert.ok(guest.photoVersion);
    db.prepare("insert into images values(?,?,?)").run(
      "a",
      guest.id,
      Buffer.from("document"),
    );
    const read = (target: string) =>
      db
        .prepare(
          "select cast(body as text) as value from images where org=? and target=?",
        )
        .get("a", target)?.value;
    assert.equal(read("avatar:" + guest.id), "original");
    const edited = save("Edit guest", {
      id: guest.id,
      name: "Edited",
    }).items.find((g) => g.id === guest.id)!;
    assert.equal(edited.photoVersion, guest.photoVersion);
    const updated = save(
      "Edit guest",
      { id: guest.id },
      Buffer.from("replacement"),
    ).items.find((g) => g.id === guest.id)!;
    assert.notEqual(updated.photoVersion, guest.photoVersion);
    assert.equal(read("avatar:" + guest.id), "replacement");
    assert.equal(read(guest.id), "document");
  } finally {
    db.close();
  }
});
test("registration rolls back photo and guest together on an invalid advance", () => {
  const { db, save } = fixture();
  try {
    assert.throws(
      () =>
        save(
          "Add guest",
          { received: "100", advance: "50" },
          Buffer.from("photo"),
        ),
      /Check deposit amount/,
    );
    assert.equal(rows(db, "a").filter((g) => g.kind === "Guest").length, 0);
    assert.equal(db.prepare("select * from images").all().length, 0);
  } finally {
    db.close();
  }
});

test("payment proof belongs to one payment, separate from the guest photo", () => {
  const { db, save } = fixture();
  try {
    const { items } = save("Add guest", {}, Buffer.from("avatar"));
    const invoice = items.find((r) => r.kind === "Invoice")!;
    const values = { invoice: invoice.id, amount: "200" };
    const result = save("Collect rent", values, Buffer.from("proof"));
    const payment = result.items.find((r) => r.kind === "Payment")!;
    assert.ok(payment.proofVersion);
    assert.equal(
      db
        .prepare(
          "select cast(body as text) as value from images where org=? and target=?",
        )
        .get("a", "proof:" + payment.id)?.value,
      "proof",
    );
    assert.equal(
      db
        .prepare(
          "select cast(body as text) as value from images where org=? and target=?",
        )
        .get("a", "avatar:" + invoice.guest)?.value,
      "avatar",
    );
    const next = save("Collect rent", values).items.filter(
      (r) => r.kind === "Payment",
    );
    assert.equal(next.length, 2);
    assert.equal(next[1].proofVersion, undefined);
    assert.throws(() =>
      save("Collect rent", { ...values, amount: "9999" }, Buffer.from("bad")),
    );
    assert.equal(db.prepare("select count(*) as n from images").get()?.n, 2);
  } finally {
    db.close();
  }
});
test("rent collection rejects an invoice for a different guest", () => {
  const { db, save } = fixture();
  try {
    const invoice = save("Add guest", {}).items.find(
      (x) => x.kind === "Invoice",
    )!;
    assert.throws(
      () =>
        save("Collect rent", {
          guest: "other",
          invoice: invoice.id,
          amount: "100",
        }),
      /selected guest/,
    );
    assert.equal(rows(db, "a").filter((x) => x.kind === "Payment").length, 0);
  } finally {
    db.close();
  }
});
