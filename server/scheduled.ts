import { reconcile } from "./payment-requests.ts";
import { applyCommand, database, runTransaction } from "./atlas.ts";
import { bill } from "./billing.ts";
import { check, rows } from "./db.ts";
import { type Atomic, remind, deliver } from "./jobs.ts";
import { today } from "./service.ts";
import type { Account } from "./workspace.ts";

export async function processAtlasJobs() {
  const db = await database();
  const accounts = db
    .collection<Account>("users")
    .find({ active: true }, { projection: { org: 1 } });
  let processed = 0;
  for await (const { org } of accounts) {
    const atomic: Atomic = (work) =>
      runTransaction(async (atlas, session) => {
        const user = await atlas
          .collection<Account>("users")
          .findOne({ org, active: true }, { session });
        check(user, "Inactive account");
        return applyCommand(atlas, session, user, work);
      });
    const day = today();
    const jobs = await atomic((state) => {
      if (org !== "platform") {
        bill(state, org, day);
        reconcile(state, org);
        remind(
          state,
          org,
          day,
          undefined,
          new Date(Date.now() + 19800000).toISOString().slice(11, 16),
        );
      }
      return rows(state, org).filter(
        (x) => x.kind === "Reminder" || x.kind === "Invitation",
      );
    });
    await deliver(atomic, org, day, jobs);
    processed++;
  }
  return processed;
}
