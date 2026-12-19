import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { connectMongo } from "../../server/mongo.ts";
import { applyCommand, database, principal } from "../../server/atlas.ts";
import { execute, today } from "../../server/service.ts";
import { hash, token, type Form } from "../../server/db.ts";

async function testAtlas() {
  const c = await connectMongo();
  try {
    const db = await database();
    const org = token(),
      key = token();
    const owner = {
      org,
      role: "PG_OWNER",
      name: "Rollback test",
      mobile: "test-" + token(),
    };
    await c.getClient().withSession(async (session) => {
      session.startTransaction();
      try {
        await db
          .collection("users")
          .insertOne({ ...owner, active: true }, { session });
        await db
          .collection("sessions")
          .insertOne(
            {
              key: hash(key),
              org,
              mobile: owner.mobile,
              expires: new Date(Date.now() + 60000),
            },
            { session },
          );
        assert.deepEqual(await principal(db, key, session), owner);
        assert.equal(await principal(db, token(), session), undefined);
        const run = (action: string, fields: Form) =>
          applyCommand(db, session, owner, (state, user) =>
            execute(state, user, { action, request: randomUUID(), ...fields }),
          );
        const property = (await run("Add property", { name: "Test" })).items[0]
          .id;
        const bed = (
          await run("Add room", {
            property,
            floor: "G",
            room: "1",
            beds: "A",
            rent: "7000",
            ac: "AC",
            bath: "Attached bath",
          })
        ).items.find((x) => x.kind === "Bed")!;
        assert.ok(bed);
        const result = await run("Add guest", {
          bed: bed.id,
          name: "Test",
          mobile: "9000000001",
          date: today(),
          rent: "7000",
          first: "2000",
          method: "Cash",
          advance: "3000",
          received: "3000",
        });
        const guest = result.items.find((x) => x.kind === "Guest")!;
        assert.equal(
          result.items.find((x) => x.kind === "Payment")?.amount,
          200000,
        );
        assert.equal(
          result.items.find((x) => x.kind === "Deposit")?.amount,
          300000,
        );
        await assert.rejects(
          run("Add guest", { bed: bed.id }),
          /Bed unavailable/,
        );
        const closed = await run("Checkout", {
          id: guest.id,
          date: today(),
          held: "3000",
          arrears: "5000",
        });
        assert.equal(
          closed.items.find((x) => x.kind === "Settlement")?.amount,
          -200000,
        );
        assert.equal(
          (await run("read", {})).items.find((x) => x.kind === "Guest")?.status,
          "Left",
        );
      } finally {
        await session.abortTransaction();
      }
    });
    for (const table of ["users", "sessions", "requests", "records"]) {
      assert.equal(await db.collection(table).countDocuments({ org }), 0);
    }
    console.log(
      "Atlas session, guest allocation, rent, deposit, checkout and rollback verified",
    );
  } finally {
    await c.destroy();
  }
}
testAtlas().catch((e) => {
  console.error(
    "Atlas integration failed",
    e instanceof assert.AssertionError
      ? "assertion"
      : typeof e?.code === "number"
        ? e.code
        : "transaction",
  );
  process.exitCode = 1;
});
