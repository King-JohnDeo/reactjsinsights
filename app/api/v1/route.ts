import {
  beginOtp,
  confirmOtp,
  otpProvider,
  challengeSeconds,
} from "@/server/otp";
import { indianNumber } from "@/server/twilio";
import { acceptsOrigin } from "@/server/origin";
import { database, authenticated, principal, login } from "@/server/atlas";
import { gateway, configured } from "@/server/providers";
import { pick, reserve } from "@/server/assistant";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import sharp from "sharp";
import {
  Problem,
  auth,
  issue,
  open,
  session,
  hash,
  tx,
  check,
  demo,
} from "@/server/db";
import { rows } from "@/server/db";
import { execute, money } from "@/server/service";
const limits = new Map<string, number>();
export async function POST(req: NextRequest) {
  const reply = (data: object, status = 200) =>
    NextResponse.json(data, {
      status,
      headers: { "Cache-Control": "no-store" },
    });
  if (!acceptsOrigin(req.headers.get("origin")))
    return reply({ code: "ORIGIN_DENIED", error: "Unauthorized origin" }, 403);
  const signedOut = () =>
    reply(
      {
        error: "Sign in to continue",
        demo,
        ready: demo || !!otpProvider(),
      },
      401,
    );
  const multipart = req.headers
    .get("content-type")
    ?.startsWith("multipart/form-data");
  if (
    !multipart &&
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reply({ error: "Expected JSON" }, 415);
  const db = demo ? open() : undefined;
  try {
    const key = req.cookies.get("pg")?.value || "";
    let data: FormData | undefined;
    if (multipart) {
      const size = Number(req.headers.get("content-length"));
      check(size > 0 && size <= 3100000, "Choose a JPEG or PNG up to 3 MB.");
      const actor = db
        ? session(db, key)
        : await principal(await database(), key);
      if (actor?.role !== "PG_OWNER") return signedOut();
      data = await req.formData();
    }
    const body = data ? data.get("command") : await req.text();
    check(typeof body === "string");
    check(body.length <= 64000);
    const f = z
      .record(z.string().max(40), z.string().max(50000))
      .parse(JSON.parse(body));
    const bucket =
      (["otp", "verify", "demoLogin"].includes(f.action) ? "auth" : hash(key)) +
      Math.floor(Date.now() / 60000);
    const count = (limits.get(bucket) || 0) + 1;
    if (limits.size > 10000) limits.clear();
    limits.set(bucket, count);
    if (count > (bucket.startsWith("auth") ? 30 : 180))
      return reply({ error: "Try again in a minute" }, 429);
    let photo: Buffer | undefined;
    if (data) {
      check(["Add guest", "Edit guest", "Collect rent"].includes(f.action));
      const file = data.get("photo");
      check(
        file instanceof File && file.size > 0 && file.size <= 3000000,
        "Choose a JPEG or PNG up to 3 MB.",
      );
      try {
        const bytes = Buffer.from(await file.arrayBuffer());
        const signature = bytes.subarray(0, 8).toString("hex");
        check(
          signature.startsWith("ffd8ff") || signature === "89504e470d0a1a0a",
        );
        const image = sharp(bytes, { limitInputPixels: 16000000 }).rotate();
        photo =
          f.action === "Collect rent"
            ? await image
                .resize(2400, 2400, { fit: "inside", withoutEnlargement: true })
                .jpeg({ quality: 92 })
                .toBuffer()
            : await image
                .resize(384, 384, { fit: "cover" })
                .jpeg({ quality: 85 })
                .toBuffer();
      } catch {
        throw new Problem(
          "Choose a valid JPEG or PNG photo up to 16 megapixels.",
        );
      }
    }
    if (f.action === "demoLogin") {
      if (!demo || !db) return reply({ error: "Demo login unavailable" }, 403);
      const mobile = f.account === "admin" ? "9000000000" : "9000000001";
      return tx(db, () => {
        const account = db
          .prepare(
            "select mobile from users where mobile=? and org=? and active=1",
          )
          .get(mobile, f.account === "admin" ? "platform" : "sunrise");
        if (!account) return reply({ error: "Demo account unavailable" }, 403);
        const key = issue(db, mobile);
        const user = session(db, key);
        check(user);
        const response = reply({
          ...execute(db, user, { action: "read" }),
          providers: { sms: false, whatsapp: false, payments: false },
        });
        response.cookies.set("pg", key, {
          httpOnly: true,
          sameSite: "strict",
          maxAge: 28800,
          path: "/",
        });
        return response;
      });
    }
    if (!demo && ["otp", "verify"].includes(f.action)) {
      const provider = otpProvider();
      check(provider, "Mobile verification unavailable");
      const mobile = indianNumber(f.mobile || "");
      const atlas = await database();
      if (f.action === "otp") {
        const challenge = await beginOtp(atlas, mobile, provider);
        const res = reply({ pending: true });
        res.cookies.set("__Host-pg-otp", challenge, {
          httpOnly: true,
          sameSite: "strict",
          secure: true,
          maxAge: challengeSeconds,
          path: "/",
        });
        return res;
      }
      const valid = await confirmOtp(
        atlas,
        mobile,
        req.cookies.get("__Host-pg-otp")?.value || "",
        f.code || "",
        provider,
      );
      if (!valid)
        return reply(
          {
            error: "Invalid or expired code. Try again or request a new code.",
          },
          400,
        );
      const res = reply({});
      res.cookies.set("__Host-pg-otp", "", {
        httpOnly: true,
        sameSite: "strict",
        secure: true,
        maxAge: 0,
        path: "/",
      });
      res.cookies.set("pg", await login(atlas, mobile), {
        httpOnly: true,
        sameSite: "strict",
        secure: true,
        maxAge: 28800,
        path: "/",
      });
      return res;
    }
    if (f.method === "Online") {
      const owner = db
        ? session(db, key)
        : await principal(await database(), key);
      check(
        owner?.role === "PG_OWNER" &&
          f.action === "Collect rent" &&
          /^[a-zA-Z0-9_-]{1,100}$/.test(f.ref),
        "Provide a gateway reference",
      );
      const invoice = !db
        ? await (
            await database()
          )
            .collection("records")
            .findOne({ org: owner.org, id: f.invoice, kind: "Invoice" })
        : rows(db, owner.org).find(
            (x) => x.kind === "Invoice" && x.id === f.invoice,
          );
      check(invoice);
      const result = await gateway("PAYMENTS", {
        action: "verify",
        reference: f.ref,
        invoice: invoice.id,
        organization: owner.org,
      });
      check(
        result.status === "captured" &&
          result.currency === "INR" &&
          result.reference === f.ref &&
          result.organization === owner.org &&
          result.invoice === invoice.id &&
          result.paise === money(f.amount) &&
          result.date === f.date,
        "Payment verification failed",
      );
    }
    if (f.action === "Ask") {
      const actor = db
        ? session(db, key)
        : await principal(await database(), key);
      if (!actor) return reply({ error: "Session expired", demo }, 401);
      if (db) tx(db, () => reserve(db, actor.org, f.name));
      else
        check(
          await authenticated(key, (workspace, user) => {
            reserve(workspace, user.org, f.name);
            return true;
          }),
          "Session expired",
        );
      Object.assign(f, await pick(f.name, actor.role === "SUPER_ADMIN"));
    }
    const providers = {
      payments: configured("PAYMENTS"),
      sms: configured("SMS"),
      whatsapp: configured("WHATSAPP"),
    };
    if (!db) {
      if (f.action === "logout") {
        if (key)
          await (
            await database()
          )
            .collection("sessions")
            .deleteOne({ key: hash(key) });
        const res = reply({});
        res.cookies.delete("pg");
        return res;
      }
      if (!key) return signedOut();
      const snapshot = await authenticated(key, (workspace, user) =>
        execute(workspace, user, f, photo),
      );
      return snapshot ? reply({ ...snapshot, providers }) : signedOut();
    }
    return tx(db, () => {
      if (f.action === "otp" || f.action === "verify") {
        const result = auth(db, f);
        if (result.error) return reply({ error: result.error }, 401);
        const response = reply({ code: result.code });
        if (result.key)
          response.cookies.set("pg", result.key, {
            httpOnly: true,
            sameSite: "strict",
            secure: !demo,
            maxAge: 28800,
            path: "/",
          });
        return response;
      }
      if (f.action === "logout") {
        db.prepare("delete from sessions where key=?").run(hash(key));
        const res = reply({});
        res.cookies.delete("pg");
        return res;
      }
      const user = session(db, key);
      if (!user) return signedOut();
      return reply({ ...execute(db, user, f, photo), providers });
    });
  } catch (e) {
    if (e instanceof Problem) return reply({ error: e.message }, 400);
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return reply({ error: "Invalid input" }, 400);
    if (!db && !(e instanceof Error && "code" in e && e.code === 11000))
      return reply({ error: "Service unavailable. Please retry." }, 503);
    console.error(
      JSON.stringify({
        event: "request_failed",
        type: e instanceof Error ? e.name : "unknown",
      }),
    );
    return reply(
      { error: "Could not save. Check for duplicate entries." },
      409,
    );
  } finally {
    db?.close();
  }
}
