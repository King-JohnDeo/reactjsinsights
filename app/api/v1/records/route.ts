import { database, principal } from "@/server/atlas";
import type { NextRequest } from "next/server";
import { open, session, demo } from "@/server/db";
export async function GET(req: NextRequest) {
  const db = demo ? open() : undefined;
  try {
    const key = req.cookies.get("pg")?.value || "";
    const user = db ? session(db, key) : await principal(await database(), key);
    if (!user)
      return Response.json({ error: "Sign in required" }, { status: 401 });
    const q = req.nextUrl.searchParams,
      page = Number(q.get("page") ?? 1),
      limit = Number(q.get("limit") ?? 25);
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > 100000 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    )
      return Response.json({ error: "Invalid pagination" }, { status: 400 });
    const kind = q.get("kind"),
      property = q.get("property");
    if (!db) {
      const filter = {
        org: user.org,
        ...(kind ? { kind } : {}),
        ...(property ? { property } : {}),
      };
      const rows = await (
        await database()
      )
        .collection("records")
        .find(filter, { projection: { _id: 0 } })
        .sort({ at: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit + 1)
        .toArray();
      return Response.json(
        {
          page,
          limit,
          hasMore: rows.length > limit,
          items: rows.slice(0, limit),
        },
        { headers: { "Cache-Control": "private,no-store" } },
      );
    }
    const data = db
      .prepare(
        "select * from records where org=? and (? is null or kind=?) and (? is null or json_extract(data,'$.property')=?) order by rowid desc limit ? offset ?",
      )
      .all(
        user.org,
        kind,
        kind,
        property,
        property,
        limit + 1,
        (page - 1) * limit,
      );
    return Response.json(
      {
        page,
        limit,
        hasMore: data.length > limit,
        items: data
          .slice(0, limit)
          .map(({ data, ...r }) => ({ ...JSON.parse(String(data)), ...r })),
      },
      { headers: { "Cache-Control": "private,no-store" } },
    );
  } catch {
    return Response.json({ error: "Service unavailable" }, { status: 503 });
  } finally {
    db?.close();
  }
}
