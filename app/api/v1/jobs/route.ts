import { processAtlasJobs } from "@/server/scheduled";
import { demo } from "@/server/db";
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (
    demo ||
    !secret ||
    req.headers.get("authorization") !== "Bearer " + secret
  )
    return Response.json({ ok: false }, { status: 403 });
  try {
    return Response.json({ ok: true, processed: await processAtlasJobs() });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
