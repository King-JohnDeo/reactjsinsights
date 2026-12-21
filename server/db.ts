import { localDemo } from "./origin.ts";
import { Workspace } from "./workspace.ts";
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, randomInt } from "node:crypto";
export const demo = localDemo();
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const token = () => randomBytes(32).toString("hex");
export class Problem extends Error {}
export function check(ok: unknown, message = "Invalid request"): asserts ok {
  if (!ok) throw new Problem(message);
}
export type Form = Record<string, string>;
export type Row = {
  linkKey?: string;
  expiresAt?: number;
  merchant?: string;
  attempt?: string;
  startingBalance?: number;
  requestId?: string;
  documentId?: string;
  documentType?: import("./document-types.ts").DocumentType;
  photoVersion?: string;
  proofVersion?: string;
  id: string;
  org: string;
  kind: string;
  at: string;
  name: string;
  mobile: string;
  property: string;
  floor: string;
  room: string;
  bed: string;
  status: string;
  guest: string;
  invoice: string;
  date: string;
  rent: number;
  amount: number;
  advance: number;
  method: string;
  ref: string;
  notes: string;
  consent: string;
  end: string;
  limit: number;
  email: string;
  contact: string;
  channel: string;
};
export function open(
  file = demo
    ? process.env.PG_BROWSER_DB === "1"
      ? "browser.sqlite"
      : "demo.sqlite"
    : "pg.sqlite",
) {
  const db = new DatabaseSync(file);
  db.exec(`pragma busy_timeout=5000;
create table if not exists users(mobile text primary key,org text unique,role text,active integer,name text,code text,expiry integer,attempts integer default 0);
create table if not exists sessions(key text primary key,mobile text,expires integer);
create table if not exists records(id text primary key,org text not null,kind text not null,at text,data text check(json_valid(data)));
create unique index if not exists unique_bed on records(org,json_extract(data,'$.property'),json_extract(data,'$.floor'),json_extract(data,'$.room'),json_extract(data,'$.bed')) where kind='Bed';
create unique index if not exists occupied on records(org,json_extract(data,'$.bed')) where kind='Guest' and json_extract(data,'$.status')!='Left';
create unique index if not exists period on records(org,json_extract(data,'$.guest'),json_extract(data,'$.date')) where kind='Invoice';
create unique index if not exists reference on records(org,json_extract(data,'$.ref')) where kind='Payment' and json_extract(data,'$.ref')!='';
create unique index if not exists payment_link on records(json_extract(data,'$.linkKey')) where json_extract(data,'$.linkKey') is not null;
create unique index if not exists active_payment_request on records(org,json_extract(data,'$.invoice')) where kind='PaymentRequest' and json_extract(data,'$.status') in ('Pending','Processing');
create unique index if not exists payment_event on records(org,json_extract(data,'$.ref')) where kind='GatewayEvent';
create index if not exists scope on records(org,kind,at);
create table if not exists images(org text,target text,body blob,primary key(org,target));
create table if not exists requests(org text,id text,primary key(org,id));`);
  if (demo)
    for (const [phone, org, name] of [
      ["9000000000", "platform", "Administrator"],
      ["9000000001", "sunrise", "Sunrise Residency"],
      ["9000000002", "lake", "Lake View PG"],
    ])
      db.prepare(
        "insert or ignore into users(mobile,org,role,active,name) values(?,?,?,1,?)",
      ).run(phone, org, org === "platform" ? "SUPER_ADMIN" : "PG_OWNER", name);
  return db;
}
export type LocalDB = ReturnType<typeof open>;
export type DB = LocalDB | Workspace;
export function tx<T>(db: LocalDB, fn: () => T) {
  db.exec("begin immediate");
  try {
    const result = fn();
    db.exec("commit");
    return result;
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
}
export function rows(db: DB, org: string): Row[] {
  if (db instanceof Workspace) return db.records.filter((r) => r.org === org);
  return db
    .prepare("select * from records where org=? order by rowid")
    .all(org)
    .map(({ data, ...r }) => ({ ...JSON.parse(String(data)), ...r }));
}
export function add(db: DB, org: string, kind: string, data: Partial<Row>) {
  const id = token();
  if (db instanceof Workspace) {
    db.records.push({
      ...data,
      id,
      org,
      kind,
      at: new Date().toISOString(),
    } as Row);
    db.inserted.add(id);
    return id;
  }
  db.prepare("insert into records values(?,?,?,?,?)").run(
    id,
    org,
    kind,
    new Date().toISOString(),
    JSON.stringify(data),
  );
  return id;
}
export function patch(db: DB, org: string, id: string, data: Partial<Row>) {
  if (db instanceof Workspace) {
    const record = db.records.find((r) => r.id === id && r.org === org);
    check(record);
    Object.assign(record, data);
    if (!db.inserted.has(id)) db.changed.add(id);
    return;
  }
  check(
    db
      .prepare(
        "update records set data=json_patch(data,?) where org=? and id=?",
      )
      .run(JSON.stringify(data), org, id).changes,
  );
}
export type User = { mobile: string; org: string; role: string; name: string };
export function session(db: LocalDB, key: string) {
  return db
    .prepare(
      "select u.mobile,u.org,role,name from sessions s join users u on u.mobile=s.mobile where key=? and expires>? and active=1",
    )
    .get(hash(key), Date.now()) as User | undefined;
}
export function auth(db: LocalDB, f: Form) {
  check(demo, "Mobile verification provider unavailable");
  check(/^\d{10}$/.test(f.mobile));
  const now = Date.now();
  if (f.action === "otp") {
    const code = String(randomInt(100000, 1000000));
    db.prepare(
      "update users set code=?,expiry=?,attempts=0 where mobile=? and active=1",
    ).run(hash(code), now + 300000, f.mobile);
    return { code };
  }
  const ok = db
    .prepare(
      "update users set attempts=attempts+1 where mobile=? and active=1 and expiry>? and attempts<5 returning code",
    )
    .get(f.mobile, now);
  if (!ok || ok.code !== hash(f.code || ""))
    return { error: "Invalid or expired code" };
  db.prepare("update users set code=null where mobile=?").run(f.mobile);
  return { key: issue(db, f.mobile) };
}
export function issue(db: LocalDB, mobile: string) {
  const key = token();
  db.prepare("insert into sessions values(?,?,?)").run(
    hash(key),
    mobile,
    Date.now() + 28800000,
  );
  return key;
}
