import { acceptsOrigin } from "@/server/origin";
import { runTransaction } from "@/server/atlas";
import { open, tx, rows, check, demo, token, type Row } from "@/server/db";
import { balance } from "@/server/billing";
import {
  begin,
  mockEvent,
  receiveMock,
  reconcile,
  signMock,
} from "@/server/payment-requests";

// The loopback simulator never uses the credentials of a live provider.
const mockSecret = demo ? process.env.PG_MOCK_WEBHOOK_SECRET || token() : "";
const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};
function summary(data: Row[], key: string, name: string) {
  const link = data.find(
    (x) => x.linkKey === key && ["Invoice", "PaymentRequest"].includes(x.kind),
  );
  check(link);
  const request = link.kind === "PaymentRequest" ? link : undefined;
  const inv = data.find(
    (i) => i.kind === "Invoice" && i.id === (request?.invoice ?? link.id),
  );
  check(inv && inv.status !== "Cancelled");
  const due = balance(data, inv);
  const payment =
    request &&
    data.find((p) => p.kind === "Payment" && p.requestId === request.id);
  return {
    owner: name,
    date: inv.date,
    due,
    amount: request?.amount,
    status: request?.status ?? (due ? "Outstanding" : "Paid"),
    expiresAt: request?.expiresAt,
    mock: demo && !!request,
    receipt: payment
      ? {
          number: payment.id,
          date: payment.date,
          amount: payment.amount,
          reversed: data.some(
            (p) => p.kind === "Payment" && p.notes === payment.id,
          ),
        }
      : undefined,
  };
}
export async function POST(req: Request) {
  if (!acceptsOrigin(req.headers.get("origin")))
    return new Response(null, { status: 403 });
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 1024
  )
    return new Response(null, { status: 400 });
  const db = demo ? open() : undefined;
  try {
    const { key, action } = await req.json();
    check(typeof key === "string" && /^[a-f0-9]{64}$/.test(key));
    if (!db) {
      check(action === "read");
      const view = await runTransaction(async (atlas, session) => {
        const records = atlas.collection<Row>("records");
        const inv = await records.findOne(
          { kind: "Invoice", linkKey: key },
          { session },
        );
        check(inv);
        const owner = await atlas
          .collection("users")
          .findOne(
            { org: inv.org, role: "PG_OWNER", active: true },
            { session, projection: { name: 1 } },
          );
        check(owner);
        const payments = await records
          .find(
            { org: inv.org, kind: "Payment", invoice: inv.id },
            { session, projection: { kind: 1, invoice: 1, amount: 1 } },
          )
          .toArray();
        return summary([inv, ...payments], key, owner.name);
      });
      return Response.json(view, { headers });
    }
    const result = tx(db, () => {
      const owner = db
        .prepare(
          "select u.org,u.name from users u join records r on r.org=u.org where u.active=1 and u.role='PG_OWNER' and r.kind in ('Invoice','PaymentRequest') and json_extract(r.data,'$.linkKey')=?",
        )
        .get(key);
      check(owner);
      const org = String(owner.org);
      reconcile(db, org);
      if (action === "begin") begin(db, org, key);
      else if (action === "success" || action === "failure") {
        const r = rows(db, org).find((x) => x.linkKey === key);
        check(r);
        // Only local demo mode can simulate gateway decisions.
        const body = mockEvent(r, action === "success");
        receiveMock(db, body, signMock(body, mockSecret), mockSecret);
      } else check(action === "read");
      return summary(rows(db, org), key, String(owner.name));
    });
    return Response.json(result, { headers });
  } catch {
    return Response.json(
      { error: "Link unavailable or already processed." },
      { status: 404, headers },
    );
  } finally {
    db?.close();
  }
}
