import { acceptsOrigin } from "@/server/origin";
import { database, authenticated, principal, login } from "@/server/atlas";
import { gateway, configured } from "@/server/providers";
import { pick, reserve } from "@/server/assistant";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  Problem,
  auth,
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
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return reply({ error: "Expected JSON" }, 415);
  const db = demo ? open() : undefined;
  try {
    const body = await req.text();
    check(body.length <= 64000);
    const f = z
      .record(z.string().max(40), z.string().max(50000))
      .parse(JSON.parse(body));
    const key = req.cookies.get("pg")?.value || "";
    const bucket =
      (["otp", "verify"].includes(f.action) ? "auth" : hash(key)) +
      Math.floor(Date.now() / 60000);
    const count = (limits.get(bucket) || 0) + 1;
    if (limits.size > 10000) limits.clear();
    limits.set(bucket, count);
    if (count > (bucket.startsWith("auth") ? 30 : 180))
      return reply({ error: "Try again in a minute" }, 429);
    if (!demo && ["otp", "verify"].includes(f.action)) {
      check(
        configured("OTP") && /^\d{10}$/.test(f.mobile),
        "Mobile verification unavailable",
      );
      check(f.action === "otp" || /^\d{6}$/.test(f.code), "Invalid code");
      const atlas = await database();
      const user = await atlas
        .collection("users")
        .findOne({ mobile: f.mobile, active: true });
      const result = user
        ? await gateway("OTP", {
            action: f.action,
            mobile: f.mobile,
            code: f.action === "verify" ? f.code : undefined,
          })
        : {};
      if (f.action === "otp") return reply({ pending: true });
      if (result.verified !== true || result.mobile !== f.mobile || !user)
        return reply({ error: "Invalid or expired verification" }, 401);
      const res = reply({});
      res.cookies.set("pg", await login(atlas, f.mobile), {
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
    const signedOut = () =>
      reply(
        {
          error: "Sign in to continue",
          demo,
          ready: demo || configured("OTP"),
        },
        401,
      );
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
        execute(workspace, user, f),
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
      return reply({ ...execute(db, user, f), providers });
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
