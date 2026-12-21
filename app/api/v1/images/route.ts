import { acceptsOrigin } from "@/server/origin";
import { database, principal, runTransaction } from "@/server/atlas";
import type { mongo } from "mongoose";
import { isDocumentType } from "@/server/document-types";
import { token } from "@/server/db";
import sharp from "sharp";
import type { NextRequest } from "next/server";
import { open, session, tx, demo, add, type LocalDB } from "@/server/db";
const denied = () =>
  Response.json({ error: "Image unavailable" }, { status: 404 });
function isProof(req: NextRequest) {
  return (
    req.method === "GET" && req.nextUrl.searchParams.get("view") === "proof"
  );
}
function documents(req: NextRequest) {
  return req.nextUrl.searchParams.get("view") === "document";
}
function documentKey(guest: string, id: string) {
  return "document:" + guest + ":" + id;
}
function identity(req: NextRequest) {
  return documents(req) || req.headers.has("x-pg-document-type");
}
function gallery(req: NextRequest) {
  return req.nextUrl.searchParams.get("view") === "room";
}
function roomKey(target: string, photo: string) {
  return "room:" + target + ":" + photo;
}
function imageTarget(req: NextRequest, id: string) {
  if (documents(req))
    return documentKey(id, req.nextUrl.searchParams.get("photo") || "");
  if (gallery(req))
    return roomKey(id, req.nextUrl.searchParams.get("photo") || "");
  if (isProof(req)) return "proof:" + id;
  return req.nextUrl.searchParams.get("view") === "avatar"
    ? "avatar:" + id
    : id;
}
function access(db: LocalDB, req: NextRequest) {
  const owner = session(db, req.cookies.get("pg")?.value || ""),
    target = req.nextUrl.searchParams.get("id") || "";
  if (
    owner?.role !== "PG_OWNER" ||
    !db
      .prepare(
        identity(req)
          ? "select id from records where org=? and id=? and kind='Guest'"
          : gallery(req)
            ? "select id from records where org=? and id=? and kind='Bed'"
            : isProof(req)
              ? "select id from records where org=? and id=? and kind='Payment'"
              : "select id from records where org=? and id=? and kind in ('Guest','Bed')",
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
    await db.collection("records").findOne(
      {
        org,
        id: target,
        kind: identity(req)
          ? "Guest"
          : gallery(req)
            ? "Bed"
            : isProof(req)
              ? "Payment"
              : { $in: ["Guest", "Bed"] },
      },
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
      const target = imageTarget(req, a.target);
      const image = await atlas
        .collection("images")
        .findOne({ org: a.org, target });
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
      .get(a.org, imageTarget(req, a.target));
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
export async function PATCH(req: NextRequest) {
  return writeImage(req, true);
}
export async function PUT(req: NextRequest) {
  return writeImage(req, false);
}
async function writeImage(req: NextRequest, labelOnly: boolean) {
  const documentType = req.headers.get("x-pg-document-type");
  const photo = req.nextUrl.searchParams.get("photo");
  if (
    (labelOnly || identity(req)) &&
    (!isDocumentType(documentType) ||
      (req.nextUrl.searchParams.has("view") && !documents(req)))
  )
    return denied();
  if (
    documents(req) &&
    ((labelOnly && !photo) || (photo !== null && !/^[a-f0-9]{64}$/.test(photo)))
  )
    return denied();
  const metadata = isDocumentType(documentType)
    ? {
        documentType,
        ...(documents(req) && photo ? { documentId: photo } : {}),
      }
    : {};
  const name = documents(req)
    ? photo
      ? "Document updated"
      : "Document added"
    : labelOnly
      ? "Document type updated"
      : gallery(req)
        ? "Room photo added"
        : "Image updated";
  const storageKey = (guest: string, id: string) =>
    documents(req)
      ? documentKey(guest, photo || id)
      : gallery(req)
        ? roomKey(guest, id)
        : guest;
  const mustExist = labelOnly || (documents(req) && !!photo);
  const size = Number(req.headers.get("content-length"));
  if (
    !acceptsOrigin(req.headers.get("origin")) ||
    (!labelOnly && !(size > 0 && size <= 3000000))
  )
    return denied();
  const db = demo ? open() : undefined;
  try {
    if (!(db ? access(db, req) : await authorize(req, await database())))
      return denied();
    let jpeg: Buffer | undefined;
    if (!labelOnly) {
      const data = Buffer.from(await req.arrayBuffer());
      if (
        data.length !== size ||
        !(
          (data[0] === 255 && data[1] === 216) ||
          data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
        )
      )
        return denied();
      jpeg = await sharp(data, { limitInputPixels: 16000000 })
        .rotate()
        .resize(1800, 1800, { fit: "inside", withoutEnlargement: true })
        .jpeg()
        .toBuffer();
    }
    if (!db)
      return await runTransaction(async (atlas, session) => {
        const a = await authorize(req, atlas, session);
        if (!a) return denied();
        const id = token();
        const target = storageKey(a.target, id);
        if (
          mustExist &&
          !(await atlas
            .collection("images")
            .findOne(
              { org: a.org, target },
              { session, projection: { _id: 1 } },
            ))
        )
          return denied();
        if (jpeg)
          await atlas
            .collection("images")
            .updateOne(
              { org: a.org, target },
              { $set: { body: jpeg, updatedAt: new Date() } },
              { upsert: true, session },
            );
        await atlas.collection("records").insertOne(
          {
            id,
            org: a.org,
            at: new Date().toISOString(),
            kind: "Audit",
            name,
            ...metadata,
            ref: a.target,
          },
          { session },
        );
        return Response.json(
          gallery(req) || documents(req) ? { ok: true, id } : { ok: true },
        );
      });
    return tx(db, () => {
      const a = access(db, req);
      if (!a) return denied();
      if (
        mustExist &&
        !db
          .prepare("select 1 from images where org=? and target=?")
          .get(a.org, storageKey(a.target, ""))
      )
        return denied();
      const id = add(db, a.org, "Audit", {
        name,
        ...metadata,
        ref: a.target,
      });
      if (jpeg)
        db.prepare("insert or replace into images values(?,?,?)").run(
          a.org,
          storageKey(a.target, id),
          jpeg,
        );
      return Response.json(
        gallery(req) || documents(req) ? { ok: true, id } : { ok: true },
      );
    });
  } catch {
    return denied();
  } finally {
    db?.close();
  }
}

export async function DELETE(req: NextRequest) {
  const photo = req.nextUrl.searchParams.get("photo") || "";
  if (
    !acceptsOrigin(req.headers.get("origin")) ||
    !(documents(req) || (gallery(req) && !identity(req))) ||
    !/^(legacy|[a-f0-9]{64})$/.test(photo)
  )
    return denied();
  const key = (id: string) =>
    photo === "legacy"
      ? id
      : documents(req)
        ? documentKey(id, photo)
        : roomKey(id, photo);
  const audit = documents(req)
    ? { name: "Document removed", documentId: photo }
    : { name: "Room photo removed", notes: photo };
  const db = demo ? open() : undefined;
  try {
    if (!db)
      return await runTransaction(async (atlas, session) => {
        const a = await authorize(req, atlas, session);
        if (!a) return denied();
        const result = await atlas
          .collection("images")
          .deleteOne({ org: a.org, target: key(a.target) }, { session });
        if (!result.deletedCount) return denied();
        await atlas.collection("records").insertOne(
          {
            ...audit,
            id: token(),
            kind: "Audit",
            at: new Date().toISOString(),
            org: a.org,
            ref: a.target,
          },
          { session },
        );
        return Response.json({ ok: true });
      });
    return tx(db, () => {
      const a = access(db, req);
      if (!a) return denied();
      if (
        !db
          .prepare("delete from images where org=? and target=?")
          .run(a.org, key(a.target)).changes
      )
        return denied();
      add(db, a.org, "Audit", { ...audit, ref: a.target });
      return Response.json({ ok: true });
    });
  } catch {
    return denied();
  } finally {
    db?.close();
  }
}
