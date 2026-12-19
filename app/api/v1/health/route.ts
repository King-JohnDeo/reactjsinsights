import { connection } from "next/server";
import { pingMongo } from "@/server/mongo";

export async function GET() {
  await connection();
  const headers = { "Cache-Control": "no-store" };
  try {
    return Response.json(await pingMongo(), { headers });
  } catch {
    return Response.json(
      { ok: false, error: "Database unavailable" },
      { status: 503, headers },
    );
  }
}
