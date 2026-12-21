import { reconcile } from "./payment-requests.ts";
import { open, tx, demo, rows } from "./db.ts";
import { today } from "./service.ts";
import { bill } from "./billing.ts";
import { remind, deliver } from "./jobs.ts";
import { processAtlasJobs } from "./scheduled.ts";
import { connectMongo } from "./mongo.ts";
async function tick() {
  if (!demo) {
    try {
      await processAtlasJobs();
    } catch {
      console.error("Atlas job run failed");
      if (process.argv.includes("--once")) process.exitCode = 1;
    } finally {
      if (process.argv.includes("--once"))
        await connectMongo()
          .then((c) => c.destroy())
          .catch(() => undefined);
    }
    return;
  }
  const db = open();
  try {
    for (const { org } of db
      .prepare("select org from users where active=1")
      .all()) {
      try {
        tx(db, () => {
          const day = today();
          if (org === "platform") return;
          bill(db, String(org), day);
          reconcile(db, String(org));
          remind(
            db,
            String(org),
            day,
            undefined,
            new Date(Date.now() + 19800000).toISOString().slice(11, 16),
          );
        });
        await deliver(
          async (work) => tx(db, () => work(db)),
          String(org),
          today(),
          rows(db, String(org)),
        );
      } catch {
        console.error(JSON.stringify({ event: "worker_retry" }));
      }
    }
  } finally {
    db.close();
  }
}
await tick();
if (!process.argv.includes("--once"))
  setTimeout(async function loop() {
    await tick();
    setTimeout(loop, 60000);
  }, 60000);
