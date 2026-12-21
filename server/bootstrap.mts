import { connectMongo } from "./mongo.ts";
import { database, initialize } from "./atlas.ts";
const mobile = process.env.PG_ADMIN_MOBILE || "";
try {
  if (process.env.NODE_ENV !== "production" || !/^[6-9]\d{9}$/.test(mobile))
    throw Error();
  const c = await connectMongo();
  try {
    const db = await database();
    await initialize(db);
    await db
      .collection("users")
      .insertOne({
        org: "platform",
        mobile,
        name: "Administrator",
        role: "SUPER_ADMIN",
        active: true,
        createdAt: new Date(),
      });
    console.log("Administrator created");
  } finally {
    await c.destroy();
  }
} catch {
  console.error(
    "Bootstrap failed. Verify production settings and check for an existing administrator.",
  );
  process.exitCode = 1;
}
