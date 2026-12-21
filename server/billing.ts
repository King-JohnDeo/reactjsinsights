import { type DB, type Row, type Form, rows, add, check } from "./db.ts";
import { anchor } from "./dates.ts";
export function bill(db: DB, org: string, day: string) {
  const data = rows(db, org),
    existing = new Set(
      data.filter((x) => x.kind === "Invoice").map((x) => x.guest + x.date),
    );
  const horizon = new Date(Date.parse(day) + 7 * 86400000)
    .toISOString()
    .slice(0, 10);
  const [y, m] = day.split("-").map(Number);
  const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const cutoff = horizon > end ? horizon : end;
  for (const g of data.filter(
    (x) => x.kind === "Guest" && x.status !== "Left",
  )) {
    for (let i = 0; ; i++) {
      const date = anchor(g.date, i);
      if (date > cutoff) break;
      if (!existing.has(g.id + date))
        add(db, org, "Invoice", {
          guest: g.id,
          property: g.property,
          date,
          amount: g.rent,
          end: anchor(g.date, i + 1),
        });
    }
  }
}
export function balance(data: Row[], invoice: Row) {
  return (
    invoice.amount -
    data
      .filter((x) => x.kind === "Payment" && x.invoice === invoice.id)
      .reduce((a, x) => a + x.amount, 0)
  );
}
export function post(
  db: DB,
  org: string,
  g: Row,
  invoice: Row,
  amount: number,
  f: Form,
) {
  check(
    ["Cash", "UPI", "Bank transfer", "Online"].includes(f.method) &&
      amount > 0 &&
      amount <= balance(rows(db, org), invoice),
    "Check payment method or amount",
  );
  return add(db, org, "Payment", {
    guest: g.id,
    property: g.property,
    invoice: invoice.id,
    date: f.date,
    method: f.method,
    amount,
    ref: f.ref?.trim().slice(0, 120) || "",
  });
}
