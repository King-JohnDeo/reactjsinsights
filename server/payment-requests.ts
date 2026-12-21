import { createHmac, timingSafeEqual } from "node:crypto";
import {
  add,
  check,
  patch,
  rows,
  token,
  type DB,
  type Row,
  type Form,
} from "./db.ts";
import { post, balance } from "./billing.ts";

export const requestCommands = [
  "Invoice link",
  "Request UPI",
  "Regenerate UPI",
  "Cancel UPI",
  "Resolve excess",
];
const active = (r: Row) =>
  r.kind === "PaymentRequest" && ["Pending", "Processing"].includes(r.status);
const merchant = (org: string) => "mock:" + org;
const date = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
function transition(
  db: DB,
  org: string,
  r: Row,
  status: string,
  reason: string,
  extra: Partial<Row> = {},
) {
  patch(db, org, r.id, { status, ...extra });
  add(db, org, "Audit", {
    ref: r.id,
    invoice: r.invoice,
    name: "UPI " + status,
    notes: reason,
    date: date(),
    amount: r.amount,
  });
}
function outstanding(data: Row[], invoice: Row) {
  return invoice.status === "Cancelled" ||
    !data.some(
      (g) =>
        g.kind === "Guest" && g.id === invoice.guest && g.status !== "Left",
    )
    ? 0
    : balance(data, invoice);
}
export function reconcile(db: DB, org: string) {
  const data = rows(db, org);
  for (const r of data) {
    const request = active(r);
    if (
      !request &&
      !(
        r.kind === "Reminder" &&
        ["Queued", "Retry", "Sending"].includes(r.status)
      )
    )
      continue;
    const inv = data.find((i) => i.kind === "Invoice" && i.id === r.invoice);
    const left = inv ? outstanding(data, inv) : 0;
    if (request && (r.expiresAt ?? 0) <= Date.now())
      transition(db, org, r, "Expired", "Link expired");
    else if (
      request &&
      (left < r.amount ||
        (r.status === "Processing" && left !== r.startingBalance))
    )
      transition(db, org, r, "Cancelled", "Outstanding balance changed");
    else if (!request && left !== r.amount)
      patch(db, org, r.id, { status: "Cancelled" });
  }
}
export function ownerRequest(
  db: DB,
  org: string,
  f: Form,
  amount: number,
  mock: boolean,
) {
  const data = rows(db, org);
  const old = data.find((r) => r.id === f.id && r.kind === "PaymentRequest");
  if (f.action === "Resolve excess") {
    const excess = data.find(
      (r) =>
        r.kind === "Reconciliation" && r.id === f.id && r.status === "Open",
    );
    check(
      excess && f.reason?.trim().length >= 4 && f.reason.length <= 150,
      "Provide a reconciliation reference",
    );
    patch(db, org, excess.id, { status: "Resolved", notes: f.reason.trim() });
    add(db, org, "Audit", {
      name: "Unapplied capture resolved",
      amount: excess.amount,
      invoice: excess.invoice,
      ref: excess.id,
      notes: f.reason.trim(),
      date: date(),
    });
    return;
  }
  const invoice = data.find(
    (i) =>
      i.kind === "Invoice" && i.id === f.invoice && i.status !== "Cancelled",
  );
  check(invoice, "Invoice unavailable");
  if (f.action === "Invoice link") {
    if (!invoice.linkKey) patch(db, org, invoice.id, { linkKey: token() });
    return;
  }
  check(mock, "UPI gateway unavailable");
  if (f.action === "Cancel UPI" || f.action === "Regenerate UPI") {
    check(
      old &&
        old.invoice === invoice.id &&
        old.status !== "Processing" &&
        old.status !== "Paid",
      "Request unavailable",
    );
    if (old.status === "Pending")
      transition(db, org, old, "Cancelled", f.action);
    else check(f.action === "Regenerate UPI");
    if (f.action === "Cancel UPI") return;
  }
  check(["Request UPI", "Regenerate UPI"].includes(f.action));
  const due = outstanding(data, invoice);
  check(
    Number.isSafeInteger(amount) && amount > 0 && amount <= due,
    "Refresh and check the outstanding balance",
  );
  check(["1", "24", "48", "168"].includes(f.hours), "Invalid expiry");
  check(
    !data.some(
      (r) => active(r) && r.invoice === invoice.id && r.id !== old?.id,
    ),
    "Cancel or regenerate the current link first",
  );
  if (f.action === "Request UPI") check(!old);
  const id = add(db, org, "PaymentRequest", {
    property: invoice.property,
    guest: invoice.guest,
    invoice: invoice.id,
    amount,
    merchant: merchant(org),
    linkKey: token(),
    expiresAt: Date.now() + Number(f.hours) * 3600000,
    status: "Pending",
    date: date(),
    method: "UPI",
    ref: old?.id || "",
  });
  add(db, org, "Audit", {
    name: "UPI Pending",
    ref: id,
    amount,
    invoice: invoice.id,
    date: date(),
  });
}
export function begin(db: DB, org: string, key: string) {
  reconcile(db, org);
  const data = rows(db, org);
  const r = data.find((x) => x.kind === "PaymentRequest" && x.linkKey === key);
  check(
    r && r.status === "Pending" && r.merchant === merchant(org),
    "Link unavailable",
  );
  const invoice = data.find((x) => x.kind === "Invoice" && x.id === r.invoice);
  check(invoice);
  const due = outstanding(data, invoice);
  check(r.amount > 0 && r.amount <= due);
  transition(db, org, r, "Processing", "Mock checkout started", {
    attempt: token(),
    startingBalance: due,
  });
}

export function signMock(body: string, secret: string) {
  check(secret.length >= 32);
  return createHmac("sha256", secret).update(body).digest("hex");
}
export function mockEvent(r: Row, success: boolean) {
  check(r.kind === "PaymentRequest" && r.status === "Processing" && r.attempt);
  return JSON.stringify({
    org: r.org,
    merchant: r.merchant,
    request: r.id,
    attempt: r.attempt,
    invoice: r.invoice,
    reference: "mock_" + r.attempt,
    paise: r.amount,
    currency: "INR",
    status: success ? "captured" : "failed",
    time: Date.now(),
  });
}
// Called inside a single tenant transaction. Never trust a browser-supplied payment result.
export function receiveMock(
  db: DB,
  body: string,
  signature: string,
  secret: string,
) {
  check(
    /^[a-f0-9]{64}$/.test(signature) &&
      timingSafeEqual(
        Buffer.from(signature, "hex"),
        Buffer.from(signMock(body, secret), "hex"),
      ),
    "Bad signature",
  );
  const e = JSON.parse(body);
  check(
    typeof e.org === "string" &&
      Number.isSafeInteger(e.time) &&
      Math.abs(Date.now() - e.time) <= 300000 &&
      e.currency === "INR" &&
      Number.isSafeInteger(e.paise) &&
      e.paise > 0 &&
      ["captured", "failed"].includes(e.status),
  );
  const org = e.org;
  const data = rows(db, org);
  const r = data.find((x) => x.kind === "PaymentRequest" && x.id === e.request);
  check(
    r &&
      r.merchant === merchant(org) &&
      e.merchant === r.merchant &&
      e.invoice === r.invoice &&
      r.attempt &&
      r.attempt === e.attempt &&
      /^mock_[a-f0-9]{64}$/.test(e.reference),
  );
  const prior = data.find(
    (x) => x.kind === "GatewayEvent" && x.ref === e.reference,
  );
  if (prior) {
    check(
      prior.requestId === r.id &&
        prior.amount === e.paise &&
        prior.status === e.status,
    );
    return;
  }
  const invoice = data.find((x) => x.kind === "Invoice" && x.id === r.invoice);
  const g = data.find((x) => x.kind === "Guest" && x.id === r.guest);
  check(invoice && g && invoice.guest === g.id);
  const fields = {
    requestId: r.id,
    property: r.property,
    invoice: r.invoice,
    guest: r.guest,
    ref: e.reference,
    merchant: r.merchant,
    amount: e.paise,
    date: date(),
  };
  add(db, org, "GatewayEvent", { ...fields, status: e.status });
  if (e.status === "failed") {
    if (r.status === "Processing")
      transition(db, org, r, "Failed", "Gateway declined");
    return;
  }
  const due = outstanding(data, invoice);
  if (
    r.status !== "Processing" ||
    (r.expiresAt ?? 0) <= Date.now() ||
    due !== r.startingBalance ||
    e.paise !== r.amount ||
    due < e.paise ||
    data.some((p) => p.kind === "Payment" && p.ref === e.reference)
  ) {
    add(db, org, "Reconciliation", {
      ...fields,
      status: "Open",
      name: "Unapplied capture",
      startingBalance: due,
    });
    if (r.status === "Processing")
      transition(
        db,
        org,
        r,
        (r.expiresAt ?? 0) <= Date.now() ? "Expired" : "Failed",
        "Capture held for review",
      );
    return;
  }
  const id = post(db, org, g, invoice, e.paise, {
    date: date(),
    method: "UPI",
    ref: e.reference,
  });
  patch(db, org, id, { requestId: r.id, merchant: r.merchant });
  transition(db, org, r, "Paid", id);
  reconcile(db, org);
}
