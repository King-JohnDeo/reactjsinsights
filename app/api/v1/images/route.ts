import { database, principal, runTransaction } from "@/server/atlas";
import type { mongo } from "mongoose";
import { token } from "@/server/db";
import sharp from "sharp";
import type { NextRequest } from "next/server";
import { open, session, tx, demo, add, type LocalDB } from "@/server/db";
const denied = () =>
  Response.json({ error: "Image unavailable" }, { status: 404 });
function access(db: LocalDB, req: NextRequest) {
  const owner = session(db, req.cookies.get("pg")?.value || ""),
    target = req.nextUrl.searchParams.get("id") || "";
  if (
    owner?.role !== "PG_OWNER" ||
    !db
      .prepare(
        "select id from records where org=? and id=? and kind in ('Guest','Bed')",
      )
      .get(owner.org, target)
  )
    return;
  return { org: owner.org, target };
}
async function authorize(
  req: NextRequest,
  db: mongo.Db,
  session?: mongo.ClientSession,
) {
  const actor = await principal(
    db,
    req.cookies.get("pg")?.value || "",
    session,
  );
  const target = req.nextUrl.searchParams.get("id");
  if (!target || actor?.role !== "PG_OWNER") return;
  const org = actor.org;
  if (
    await db
      .collection("records")
      .findOne(
        { org, id: target, kind: { $in: ["Guest", "Bed"] } },
        { session },
      )
  )
    return { org, target };
}
export async function GET(req: NextRequest) {
  if (!demo) {
    try {
      const atlas = await database(),
        a = await authorize(req, atlas);
      if (!a) return denied();
      const image = await atlas.collection("images").findOne(a);
      if (!image) return denied();
      return new Response(new Uint8Array(image.body.buffer), {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": "private,no-store",
          "Cross-Origin-Resource-Policy": "same-origin",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch {
      return denied();
    }
  }
  const db = open();
  try {
    const a = access(db, req);
    if (!a) return denied();
    const image = db
      .prepare("select body from images where org=? and target=?")
      .get(a.org, a.target);
    if (!image) return denied();
    return new Response(new Uint8Array(image.body as Uint8Array), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private,no-store",
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } finally {
    db?.close();
  }
}
export async function PUT(req: NextRequest) {
  const size = Number(req.headers.get("content-length"));
  const origin = process.env.PG_ORIGIN || (demo ? "http://localhost:3000" : "");
  if (
    !origin ||
    req.headers.get("origin") !== origin ||
    !(size > 0 && size <= 3000000)
  )
    return denied();
  const db = demo ? open() : undefined;
  try {
    if (!(db ? access(db, req) : await authorize(req, await database())))
      return denied();
    const data = Buffer.from(await req.arrayBuffer());
    if (
      data.length !== size ||
      !(
        (data[0] === 255 && data[1] === 216) ||
        data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
      )
    )
      return denied();
    const jpeg = await sharp(data, { limitInputPixels: 16000000 })
      .rotate()
      .resize(1800, 1800, { fit: "inside", withoutEnlargement: true })
      .jpeg()
      .toBuffer();
    if (!db)
      return await runTransaction(async (atlas, session) => {
        const a = await authorize(req, atlas, session);
        if (!a) return denied();
        await atlas
          .collection("images")
          .updateOne(
            a,
            { $set: { body: jpeg, updatedAt: new Date() } },
            { upsert: true, session },
          );
        await atlas
          .collection("records")
          .insertOne(
            {
              id: token(),
              org: a.org,
              at: new Date().toISOString(),
              kind: "Audit",
              name: "Image updated",
              ref: a.target,
            },
            { session },
          );
        return Response.json({ ok: true });
      });
    return tx(db, () => {
      const a = access(db, req);
      if (!a) return denied();
      db.prepare("insert or replace into images values(?,?,?)").run(
        a.org,
        a.target,
        jpeg,
      );
      add(db, a.org, "Audit", { name: "Image updated", ref: a.target });
      return Response.json({ ok: true });
    });
  } catch {
    return denied();
  } finally {
    db?.close();
  }
}
