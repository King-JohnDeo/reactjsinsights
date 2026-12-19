import { trustedOrigin } from "./origin.ts";
import { Workspace } from "./workspace.ts";
import { configured } from "./providers.ts";
import { type Row, type DB, type Form, check, add, rows } from "./db.ts";
import { balance } from "./billing.ts";
export function settings(f: Form) {
  check(
    /^(-?\d,){2}-?\d$/.test(f.notes) &&
      new Set(f.notes.split(",").map(Number)).size === 3 &&
      f.notes.split(",").every((x) => Number(x) >= -7) &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(f.date) &&
      ["On", "Off"].includes(f.status) &&
      ["SMS", "WhatsApp"].includes(f.channel) &&
      f.name.includes("{amount}"),
    "Use three distinct offsets from -7 to 9 and include {amount}",
  );
}
export function remind(
  db: DB,
  org: string,
  day: string,
  manual?: string,
  time = "00:00",
) {
  const data = rows(db, org),
    config = data.filter((x) => x.kind === "Schedule").at(-1);
  if (!manual && (!config || config.status !== "On" || time < config.date))
    return;
  for (const x of data.filter(
    (x) => x.kind === "Invoice" && x.status !== "Cancelled",
  )) {
    if (
      manual
        ? x.id !== manual
        : !config?.notes
            .split(",")
            .map(Number)
            .includes((Date.parse(day) - Date.parse(x.date)) / 86400000)
    )
      continue;
    const guest = data.find((g) => g.id === x.guest),
      amount = balance(data, x);
    const previous = data.filter(
      (r) => r.kind === "Reminder" && r.invoice === x.id,
    );
    if (
      guest?.consent !== "Yes" ||
      guest.status === "Left" ||
      amount <= 0 ||
      previous.length >= 3 ||
      previous.some((r) => r.date === day)
    )
      continue;
    const name = (config?.name || "Rent due {date}: ₹{amount}")
      .replaceAll("{amount}", String(amount / 100))
      .replaceAll("{date}", x.date);
    add(db, org, "Reminder", {
      guest: x.guest,
      invoice: x.id,
      property: x.property,
      amount,
      name,
      status: configured(config?.channel === "SMS" ? "SMS" : "WHATSAPP")
        ? "Queued"
        : "Provider disabled · Preview",
      channel: config?.channel || "WhatsApp",
      date: day,
    });
    if (manual) return;
  }
  check(
    !manual,
    "Check consent, outstanding amount or reminder limit (one per day, three per invoice)",
  );
}

import { gateway } from "./providers.ts";
import { patch } from "./db.ts";
export type Atomic = <T>(work: (db: DB) => T) => Promise<T>;
export async function deliver(
  atomic: Atomic,
  org: string,
  day: string,
  records: Row[],
) {
  for (const job of records.filter(
    (x) =>
      ["Reminder", "Invitation"].includes(x.kind) &&
      ["Queued", "Retry", "Sending"].includes(x.status),
  )) {
    const payload = await atomic((db) => {
      const data = rows(db, org),
        current = data.find((x) => x.id === job.id)!;
      if (
        !current ||
        current.status !== job.status ||
        current.ref !== job.ref ||
        (current.status === "Sending" &&
          Date.now() - Number(current.ref) < 120000)
      )
        return;
      const invoice = data.find((x) => x.id === job.invoice),
        guest = data.find((x) => x.id === job.guest);
      const invite = job.kind === "Invitation";
      const valid = invite
        ? db instanceof Workspace
          ? db.owners.some((o) => o.org === job.guest && o.active)
          : db
              .prepare("select 1 from users where org=? and active=1")
              .get(job.guest)
        : invoice &&
          guest &&
          guest.status !== "Left" &&
          guest.consent === "Yes" &&
          balance(data, invoice) === job.amount;
      if (!valid || job.date !== day) {
        patch(db, org, job.id, { status: "Cancelled" });
        return;
      }
      patch(db, org, job.id, {
        status: "Sending",
        ref: String(Date.now()),
        limit: (job.limit || 0) + 1,
      });
      return {
        idempotencyKey: job.id,
        mobile: invite ? job.mobile : guest!.mobile,
        message: invite
          ? "Your PG360 invitation for " +
            job.name +
            ". Sign in at " +
            trustedOrigin()
          : job.name,
      };
    });
    if (!payload) continue;
    let status: string;
    try {
      const result = await gateway(
        job.channel === "SMS" ? "SMS" : "WHATSAPP",
        payload,
      );
      check(result.accepted === true);
      status = result.delivered === true ? "Delivered" : "Accepted";
    } catch {
      status = (job.limit || 0) >= 2 ? "Failed" : "Retry";
    }
    await atomic((db) => {
      const current = rows(db, org).find((r) => r.id === job.id);
      if (
        current?.status === "Sending" &&
        current.limit === (job.limit || 0) + 1
      )
        patch(db, org, job.id, { status });
    });
  }
}
