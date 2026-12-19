import { connectMongo, pingMongo } from "./mongo.ts";
try {
  const [a, b] = await Promise.all([connectMongo(), connectMongo()]);
  try {
    const result = await pingMongo();
    if (a !== b || !a.db) throw new Error("Pool check failed");
    await a.db
      .collection("records")
      .findOne({}, { projection: { _id: 1 }, maxTimeMS: 4000 });
    console.log(JSON.stringify({ ...result, read: true, poolReused: true }));
  } finally {
    await a.destroy();
  }
} catch (error) {
  const e = error as { name?: string; code?: number; message?: string };
  const reason =
    e.code === 8000 || e.code === 18
      ? "authentication"
      : e.code === 13
        ? "authorization"
        : e.message === "Invalid MongoDB configuration"
          ? "configuration"
          : e.name === "MongooseServerSelectionError"
            ? "network or Atlas access list"
            : "connection or read";
  console.error(JSON.stringify({ ok: false, reason }));
  process.exitCode = 1;
}
