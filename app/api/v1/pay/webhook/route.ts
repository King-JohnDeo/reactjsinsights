import { demo, open, tx } from "@/server/db";
import { receiveMock } from "@/server/payment-requests";
export async function POST(req: Request) {
  const secret = process.env.PG_MOCK_WEBHOOK_SECRET;
  if (!demo || !secret || secret.length < 32)
    return new Response(null, { status: 404 });
  const db = open();
  try {
    const body = await req.text();
    if (body.length > 4096) return new Response(null, { status: 413 });
    tx(db, () =>
      receiveMock(db, body, req.headers.get("x-pg-signature") || "", secret),
    );
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 400 });
  } finally {
    db.close();
  }
}
