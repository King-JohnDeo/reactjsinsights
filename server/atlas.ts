import type { mongo } from "mongoose";
import { connectMongo } from "./mongo.ts";
import { Workspace, type Account } from "./workspace.ts";
import { check, hash, token, type Row, type User } from "./db.ts";

export async function database() {
  const { db } = await connectMongo();
  if (!db) throw Error("Database unavailable");
  return db;
}
export async function initialize(db: mongo.Db) {
  await db.collection("users").createIndexes([
    { key: { mobile: 1 }, unique: true },
    { key: { org: 1 }, unique: true },
  ]);
  await db
    .collection("sessions")
    .createIndexes([
      { key: { key: 1 }, unique: true },
      { key: { org: 1 } },
      { key: { expires: 1 }, expireAfterSeconds: 0 },
    ]);
  await db
    .collection("requests")
    .createIndex({ org: 1, id: 1 }, { unique: true });
  await db
    .collection("images")
    .createIndex({ org: 1, target: 1 }, { unique: true });
  await db.collection("records").createIndexes([
    { key: { org: 1, id: 1 }, unique: true },
    {
      key: { org: 1, invoice: 1 },
      unique: true,
      partialFilterExpression: {
        kind: "PaymentRequest",
        status: { $in: ["Pending", "Processing"] },
      },
      name: "active_payment_request",
    },
    { key: { linkKey: 1 }, unique: true, sparse: true, name: "payment_link" },
    {
      key: { org: 1, kind: 1, ref: 1 },
      unique: true,
      partialFilterExpression: { kind: "GatewayEvent" },
      name: "payment_event",
    },
    { key: { org: 1, kind: 1, at: 1 } },
    { key: { org: 1, property: 1, kind: 1 } },
    {
      key: { org: 1, property: 1, floor: 1, room: 1, bed: 1 },
      unique: true,
      partialFilterExpression: { kind: "Bed" },
      name: "unique_bed",
    },
    {
      key: { org: 1, bed: 1 },
      unique: true,
      partialFilterExpression: {
        kind: "Guest",
        status: { $in: ["Occupied", "Notice"] },
      },
      name: "occupied",
    },
    {
      key: { org: 1, guest: 1, date: 1 },
      unique: true,
      partialFilterExpression: { kind: "Invoice" },
      name: "invoice_period",
    },
    {
      key: { org: 1, ref: 1 },
      unique: true,
      partialFilterExpression: { kind: "Payment", ref: { $gt: "" } },
      name: "payment_reference",
    },
    {
      key: { org: 1, invoice: 1, date: 1 },
      unique: true,
      partialFilterExpression: { kind: "Reminder" },
      name: "daily_reminder",
    },
  ]);
}
export async function principal(
  db: mongo.Db,
  key: string,
  session?: mongo.ClientSession,
): Promise<User | undefined> {
  if (!key) return;
  const login = await db
    .collection("sessions")
    .findOne({ key: hash(key), expires: { $gt: new Date() } }, { session });
  if (!login) return;
  const user = await db
    .collection<Account>("users")
    .findOne(
      { org: login.org, mobile: login.mobile, active: true },
      { session },
    );
  if (!user) return;
  const { mobile, org, role, name } = user;
  return { mobile, org, role, name };
}
export async function login(db: mongo.Db, mobile: string) {
  const account = await db
    .collection("users")
    .findOne({ active: true, mobile });
  check(account, "Account unavailable");
  const key = token();
  await db.collection("sessions").insertOne({
    key: hash(key),
    org: account.org,
    mobile,
    expires: new Date(Date.now() + 28800000),
  });
  return key;
}
export async function runTransaction<T>(
  fn: (db: mongo.Db, session: mongo.ClientSession) => Promise<T>,
) {
  const c = await connectMongo();
  const db = c.db;
  if (!db) throw Error("Database unavailable");
  return c.getClient().withSession((session) =>
    session.withTransaction(() => fn(db, session), {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
    }),
  );
}

export async function applyCommand<T>(
  db: mongo.Db,
  session: mongo.ClientSession,
  user: User,
  fn: (state: Workspace, user: User) => T,
) {
  const state = new Workspace();
  const org = user.org;
  const records = db.collection<Row>("records");
  state.records = await records
    .find({ org }, { session, projection: { _id: 0 } })
    .sort({ at: 1, _id: 1 })
    .toArray();
  const admin = user.role === "SUPER_ADMIN" && org === "platform";
  check(
    admin || (user.role === "PG_OWNER" && org !== "platform"),
    "Access denied",
  );
  if (admin) {
    state.owners = await db
      .collection<Account>("users")
      .find(
        { role: "PG_OWNER" },
        {
          session,
          projection: {
            _id: 0,
            org: 1,
            mobile: 1,
            name: 1,
            role: 1,
            active: 1,
          },
        },
      )
      .toArray();
    state.usage = await records
      .aggregate(
        [
          {
            $match: {
              org: { $ne: "platform" },
              kind: { $in: ["Property", "Guest", "Reminder", "Usage", "Bed"] },
            },
          },
          { $group: { _id: "$kind", n: { $sum: 1 } } },
          { $project: { _id: 0, kind: "$_id", n: 1 } },
        ],
        { session },
      )
      .toArray();
  }
  const result = fn(state, user);
  if (!state.requests.size && !state.inserted.size && !state.changed.size)
    return result;
  // Conflict on concurrent writes to the same business, including disjoint invoices.
  const lock = await db
    .collection("users")
    .updateOne({ org, active: true }, { $inc: { revision: 1 } }, { session });
  check(lock.matchedCount, "Account unavailable");
  if (state.requests.size)
    await db.collection("requests").insertMany(
      [...state.requests].map((id) => ({ org, id, at: new Date() })),
      { session },
    );
  if (state.created.length)
    await db
      .collection<Account>("users")
      .insertMany(state.created, { session });
  for (const [target, active] of state.accessChanges) {
    check(admin);
    await db
      .collection("users")
      .updateOne(
        { org: target, role: "PG_OWNER" },
        { $set: { active } },
        { session },
      );
    await db.collection("sessions").deleteMany({ org: target }, { session });
  }
  if (state.pendingImage) {
    const { target, body } = state.pendingImage;
    await db
      .collection("images")
      .updateOne(
        { org, target },
        { $set: { body, updatedAt: new Date() } },
        { upsert: true, session },
      );
  }
  const changed = state.records.filter((x) => state.changed.has(x.id));
  if (changed.length)
    await records.bulkWrite(
      changed.map((row) => ({
        replaceOne: { filter: { org, id: row.id }, replacement: row },
      })),
      { session },
    );
  const inserted = state.records.filter((x) => state.inserted.has(x.id));
  for (const x of inserted)
    check(
      x.org === org ||
        (admin && x.kind === "Subscription") ||
        (x.kind === "Ticket" && x.org === "platform"),
      "Invalid scope",
    );
  if (inserted.length)
    await records.insertMany(
      inserted.map((x) => ({ ...x })),
      { session },
    );
  return result;
}
export function authenticated<T>(
  key: string,
  fn: (state: Workspace, user: User) => T,
) {
  return runTransaction(async (db, session) => {
    const actor = await principal(db, key, session);
    if (!actor) return undefined;
    return applyCommand(db, session, actor, fn);
  });
}
