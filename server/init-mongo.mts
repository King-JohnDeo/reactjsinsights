import { database, initialize } from "./atlas.ts";
import { connectMongo } from "./mongo.ts";
try {
  const c = await connectMongo();
  try {
    await initialize(await database());
    console.log("pg360 indexes ready");
  } finally {
    await c.destroy();
  }
} catch {
  console.error("Index setup failed. Check permissions and existing indexes.");
  process.exitCode = 1;
}
