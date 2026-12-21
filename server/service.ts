import {
  reconcile,
  requestCommands,
  ownerRequest,
} from "./payment-requests.ts";
import { Workspace } from "./workspace.ts";
import { configured } from "./providers.ts";
import { parse } from "csv-parse/sync";
import { answer } from "./assistant.ts";
import { remind, settings } from "./jobs.ts";
import { bill, post, balance } from "./billing.ts";
import {
  type DB,
  type Form,
  type User,
  type Row,
  check,
  rows,
  add,
  token,
  demo,
  patch,
} from "./db.ts";
export const today = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 10);
export function money(s: string) {
  check(/^\d{1,7}(\.\d{1,2})?$/.test(s || "0"), "Enter a valid amount");
  return Math.round(Number(s || 0) * 100);
}
export function label(s: string) {
  check(s?.trim() && s.length <= 100, "Enter a name or label");
  return s.trim();
}
export function date(s: string) {
  check(
    /^20\d\d-\d\d-\d\d$/.test(s) &&
      Number.isFinite(Date.parse(s)) &&
      new Date(s).toISOString().startsWith(s),
    "Invalid date",
  );
  return s;
}
export function execute(db: DB, user: User, f: Form, photo?: Buffer) {
  const { org, role } = user,
    admin = role === "SUPER_ADMIN",
    action = f.action;
  if (demo && !admin && org === "sunrise" && !rows(db, org).length) {
    const property = add(db, org, "Property", { name: user.name });
    for (const floor of ["Ground floor", "First floor", "Second floor"])
      for (let i = 1; i <= 3; i++)
        for (const bed of ["A", "B", "C"])
          add(db, org, "Bed", {
            property,
            floor,
            room: String(
              100 *
                (1 +
                  ["Ground floor", "First floor", "Second floor"].indexOf(
                    floor,
                  )) +
                i,
            ),
            bed,
            status:
              floor === "Second floor" && i === 3 && bed === "C"
                ? "Maintenance"
                : "Available",
            rent: 850000,
            notes: "AC · Attached bath",
          });
    const beds = rows(db, org).filter((x) => x.kind === "Bed");
    [
      "Meera Rao",
      "Dev Kumar",
      "Asha Shah",
      "Anil Raj",
      "Arjun Das",
      "Priya Nair",
      "Ananya Sen",
      "Rahul Roy",
      "Kiran Reddy",
      "Isha Jain",
      "Ravi Patel",
      "Vijay Singh",
      "Neha Gupta",
      "Deepak Sharma",
      "Sana Ali",
      "Nikhil Verma",
      "Shreya Rao",
      "Suresh Babu",
    ].forEach((name, i) => {
      const date = new Date(Date.parse(today()) - (i * 3 + 2) * 86400000)
        .toISOString()
        .slice(0, 10);
      add(db, org, "Guest", {
        name,
        property,
        bed: beds[i].id,
        status: "Occupied",
        mobile: "80000000" + String(i).padStart(2, "0"),
        rent: 850000,
        advance: 1000000,
        date,
        consent: "No",
      });
    });
    bill(db, org, today());
    rows(db, org)
      .filter((x) => x.kind === "Guest")
      .forEach((x, i) =>
        add(db, org, "Deposit", {
          property,
          guest: x.id,
          amount: i % 3 ? 1000000 : 500000,
          method: "Cash",
          date: x.date,
        }),
      );
    rows(db, org)
      .filter((x) => x.kind === "Invoice" && x.date <= today())
      .forEach((x, i) => {
        if (i % 4)
          add(db, org, "Payment", {
            property,
            guest: x.guest,
            invoice: x.id,
            amount: i % 5 ? x.amount : 400000,
            method: "UPI",
            date: x.date,
          });
      });
  }
  if (!admin) bill(db, org, today());
  if (!admin) reconcile(db, org);
  const items = rows(db, org);
  const get = (kind: string, id: string) => {
    const record = items.find((x) => x.kind === kind && x.id === id);
    check(record, "Record unavailable");
    return record;
  };
  function savePhoto(id: string, kind: "avatar" | "proof" = "avatar") {
    if (!photo) return;
    const target = kind + ":" + id;
    if (db instanceof Workspace) db.pendingImage = { target, body: photo };
    else
      db.prepare("insert or replace into images values(?,?,?)").run(
        org,
        target,
        photo,
      );
    patch(
      db,
      org,
      id,
      kind === "proof" ? { proofVersion: token() } : { photoVersion: token() },
    );
  }
  if (action !== "read") {
    check(/^[a-f0-9-]{36}$/.test(f.request || ""), "Missing operation ID");
    if (db instanceof Workspace) {
      check(!db.requests.has(f.request), "Already saved");
      db.requests.add(f.request);
    } else
      check(
        db
          .prepare("insert or ignore into requests values(?,?)")
          .run(org, f.request).changes,
        "Already saved",
      );
    if (action === "Ask") {
      const question = label(f.name);
      add(db, org, "Chat", {
        name: question,
        notes: answer(items, f.tool, question, today(), admin, db),
        date: today(),
        status: f.adapter,
      });
    } else if (action === "Support") {
      add(db, "platform", "Ticket", {
        name: label(f.name),
        guest: org,
        status: "Open",
        date: today(),
      });
    } else if (admin) {
      if (action === "Queue invitation") {
        const x = get("Invitation", f.id);
        check(
          x.status === "Unsent" && configured("SMS"),
          "SMS disabled or invitation already queued",
        );
        patch(db, org, x.id, {
          status: "Queued",
          channel: "SMS",
          date: today(),
        });
      } else if (action === "Create plan") {
        const limit = Number(f.limit);
        check(Number.isInteger(limit) && limit >= 0 && limit <= 100000);
        add(db, org, "Plan", {
          name: label(f.name),
          amount: money(f.amount),
          limit,
        });
      } else if (action === "Assign plan") {
        const plan = get("Plan", f.plan);
        check(
          (db instanceof Workspace
            ? db.owners.some((o) => o.org === f.id)
            : db
                .prepare(
                  "select org from users where role='PG_OWNER' and org=?",
                )
                .get(f.id)) &&
            date(f.end) >= today() &&
            ["Trial", "Paid"].includes(f.status),
        );
        const subscription = {
          name: plan.name,
          amount: f.status === "Paid" ? plan.amount : 0,
          limit: plan.limit,
          status: f.status,
          date: today(),
          end: f.end,
        };
        add(db, f.id, "Subscription", subscription);
        add(db, org, "Sale", { ...subscription, guest: f.id });
      } else if (action === "Resolve") {
        get("Ticket", f.id);
        patch(db, org, f.id, { status: "Resolved" });
      } else if (action === "Register business") {
        check(/^\d{10}$/.test(f.mobile));
        const id = token();
        if (db instanceof Workspace) {
          const account = {
            org: id,
            mobile: f.mobile,
            name: label(f.name),
            role: "PG_OWNER",
            active: true,
          };
          db.owners.push(account);
          db.created.push(account);
        } else
          db.prepare(
            "insert into users(mobile,org,role,active,name) values(?,?,'PG_OWNER',1,?)",
          ).run(f.mobile, id, label(f.name));
        add(db, org, "Invitation", {
          name: f.name,
          mobile: f.mobile,
          status: "Unsent",
          guest: id,
        });
      } else if (action === "Suspend" || action === "Reactivate") {
        if (db instanceof Workspace) {
          const owner = db.owners.find((o) => o.org === f.id);
          check(owner);
          owner.active = action === "Reactivate";
          db.accessChanges.set(f.id, owner.active);
        } else {
          check(
            db
              .prepare(
                "update users set active=? where org=? and role='PG_OWNER'",
              )
              .run(Number(action === "Reactivate"), f.id).changes,
          );
          db.prepare(
            "delete from sessions where mobile in(select mobile from users where org=?)",
          ).run(f.id);
        }
      } else check(false, "Unauthorized action");
    } else {
      const free = (id: string) => {
        const bed = get("Bed", id);
        check(
          bed.status === "Available" &&
            !items.some(
              (g) => g.kind === "Guest" && g.bed === id && g.status !== "Left",
            ),
          "Bed unavailable",
        );
        return bed;
      };
      const details = () => {
        check(
          /^\d{10}$/.test(f.mobile) &&
            !items.some(
              (g) =>
                g.kind === "Guest" &&
                g.status !== "Left" &&
                g.mobile === f.mobile &&
                (action !== "Edit guest" || g.id !== f.id),
            ),
          "Invalid or duplicate mobile",
        );
        return {
          name: label(f.name),
          mobile: f.mobile,
          email: f.email?.slice(0, 150),
          contact: f.contact?.slice(0, 100),
          consent: f.consent === "Yes" ? "Yes" : "No",
        };
      };
      const deposit = (g: Row, amount: number, when: string) => {
        check(
          ["Cash", "UPI", "Bank transfer"].includes(f.method) &&
            amount > 0 &&
            amount +
              items
                .filter((x) => x.kind === "Deposit" && x.guest === g.id)
                .reduce((a, x) => a + x.amount, 0) <=
              g.advance,
          "Check deposit amount",
        );
        add(db, org, "Deposit", {
          property: g.property,
          guest: g.id,
          date: when,
          amount,
          method: f.method,
        });
      };
      if (requestCommands.includes(action)) {
        ownerRequest(db, org, f, money(f.amount), demo);
      } else if (action === "Import CSV") {
        get("Property", f.property);
        let records: string[][];
        try {
          records = parse(f.csv, {
            bom: true,
            trim: true,
            skip_empty_lines: true,
          });
        } catch {
          check(false, "Invalid CSV");
        }
        check(
          records.shift()?.join(",") ===
            "name,mobile,date,floor,room,bed,rent,advance" &&
            records.length > 0 &&
            records.length <= 100,
          "Check CSV headers and use 1–100 rows",
        );
        for (const [
          name,
          mobile,
          date,
          floor,
          room,
          number,
          rent,
          advance,
        ] of records) {
          const bed = items.find(
            (x) =>
              x.kind === "Bed" &&
              x.property === f.property &&
              x.floor === floor &&
              x.room === room &&
              x.bed === number,
          );
          check(bed, "Missing bed for " + name.slice(0, 40));
          execute(db, user, {
            action: "Add guest",
            request: crypto.randomUUID(),
            name,
            mobile,
            date,
            bed: bed.id,
            rent,
            advance,
          });
        }
      } else if (action === "Record expense") {
        get("Property", f.property);
        check(money(f.amount) > 0 && date(f.date) <= today());
        add(db, org, "Expense", {
          property: f.property,
          amount: money(f.amount),
          name: label(f.name),
          date: f.date,
          notes: f.notes?.slice(0, 200),
        });
      } else if (action === "Reminder settings") {
        settings(f);
        add(db, org, "Schedule", {
          notes: f.notes,
          channel: f.channel,
          name: label(f.name),
          date: f.date,
          status: f.status,
        });
      } else if (action === "Send reminder") {
        remind(db, org, today(), f.invoice);
      } else if (action === "Deposit") {
        const g = get("Guest", f.id);
        check(g.status !== "Left");
        deposit(g, money(f.amount), today());
      } else if (action === "Checkout") {
        const g = get("Guest", f.id);
        check(
          g.status !== "Left" && date(f.date) === today(),
          "Confirm checkout today",
        );
        const held = items
          .filter((x) => x.kind === "Deposit" && x.guest === g.id)
          .reduce((a, x) => a + x.amount, 0);
        const damage = money(f.damage),
          other = money(f.other);
        const invoices = items.filter(
          (x) => x.kind === "Invoice" && x.guest === g.id,
        );
        let remaining = held - damage - other;
        let arrears = 0;
        for (const x of invoices) {
          const due = balance(items, x);
          if (x.date > today()) {
            check(x.amount === due, "Reverse future payments before checkout");
            patch(db, org, x.id, { status: "Cancelled" });
            continue;
          }
          arrears += due;
          const offset = Math.min(Math.max(remaining, 0), due);
          if (offset)
            add(db, org, "Payment", {
              guest: g.id,
              property: g.property,
              invoice: x.id,
              date: today(),
              amount: offset,
              method: "Deposit offset",
            });
          remaining -= due;
        }
        check(
          money(f.held) === held && money(f.arrears) === arrears,
          "Balances changed. Refresh before confirming.",
        );
        patch(db, org, g.id, { status: "Left" });
        add(db, org, "Settlement", {
          guest: g.id,
          property: g.property,
          date: today(),
          amount: remaining,
          advance: held,
          rent: arrears,
          status:
            remaining === 0
              ? "Settled"
              : remaining > 0
                ? "Refund due"
                : "Guest owes",
          name: "Damage ₹" + damage / 100 + " · Other ₹" + other / 100,
        });
      } else if (action === "Settle") {
        const x = get("Settlement", f.id);
        check(
          x.status !== "Settled" &&
            ["Cash", "UPI", "Bank transfer"].includes(f.method),
        );
        patch(db, org, x.id, { status: "Settled" });
        let applied = 0;
        if (x.amount < 0)
          for (const inv of items.filter(
            (i) =>
              i.kind === "Invoice" &&
              i.guest === x.guest &&
              i.status !== "Cancelled",
          )) {
            const due = balance(items, inv);
            if (due > 0) {
              applied += due;
              add(db, org, "Payment", {
                guest: x.guest,
                property: x.property,
                invoice: inv.id,
                date: today(),
                amount: due,
                method: f.method,
                name: "Final settlement",
              });
            }
          }
        add(db, org, x.amount > 0 ? "Refund" : "Settlement collection", {
          guest: x.guest,
          property: x.property,
          amount: Math.abs(x.amount) - applied,
          rent: applied,
          date: today(),
          method: f.method,
          ref: x.id,
        });
      } else if (action === "Collect rent") {
        const invoice = get("Invoice", f.invoice),
          g = get("Guest", invoice.guest);
        check(
          !f.guest || f.guest === invoice.guest,
          "Invoice does not belong to the selected guest",
        );
        check(
          g.status !== "Left" && date(f.date) <= today() && f.date >= g.date,
        );
        const payment = post(db, org, g, invoice, money(f.amount), f);
        savePhoto(payment, "proof");
      } else if (action === "Reverse") {
        const p = get("Payment", f.id);
        check(
          p.amount > 0 &&
            get("Guest", p.guest).status !== "Left" &&
            !items.some((x) => x.kind === "Payment" && x.notes === p.id),
          "Cannot reverse payment",
        );
        add(db, org, "Payment", {
          invoice: p.invoice,
          guest: p.guest,
          amount: -p.amount,
          property: p.property,
          date: today(),
          method: p.method,
          notes: p.id,
          name: label(f.reason),
        });
      } else if (action === "Add guest") {
        const bed = free(f.bed),
          rent = money(f.rent),
          advance = money(f.advance);
        check(
          rent > 0 && date(f.date) <= today(),
          "Check joining date and rent",
        );
        const guest = add(db, org, "Guest", {
          ...details(),
          property: bed.property,
          bed: bed.id,
          date: f.date,
          rent,
          advance,
          status: "Occupied",
        });
        savePhoto(guest);
        bill(db, org, today());
        const updated = rows(db, org);
        if (money(f.received))
          deposit(
            updated.find((x) => x.id === guest)!,
            money(f.received),
            f.date,
          );
        if (money(f.first))
          post(
            db,
            org,
            updated.find((x) => x.id === guest)!,
            updated.find((x) => x.kind === "Invoice" && x.guest === guest)!,
            money(f.first),
            f,
          );
        add(db, org, "Move", {
          guest,
          bed: bed.id,
          date: f.date,
          name: bed.floor + " / " + bed.room + " / " + bed.bed,
        });
      } else if (["Transfer", "Notice", "Edit guest"].includes(action)) {
        const g = get("Guest", f.id);
        check(g.status !== "Left");
        if (action === "Transfer") {
          const bed = free(f.bed);
          check(bed.property === g.property);
          patch(db, org, g.id, { bed: bed.id });
          add(db, org, "Move", {
            guest: g.id,
            bed: bed.id,
            date: today(),
            name: bed.floor + " / " + bed.room + " / " + bed.bed,
          });
        }
        if (action === "Notice") {
          check(date(f.end) >= today());
          patch(db, org, g.id, {
            status: "Notice",
            end: f.end,
            notes: today(),
          });
        }
        if (action === "Edit guest") {
          patch(db, org, g.id, details());
          savePhoto(g.id);
        }
      } else if (action === "Add property")
        add(db, org, "Property", { name: label(f.name) });
      else if (action === "Add room") {
        get("Property", f.property);
        const floor = label(f.floor),
          room = label(f.room),
          rent = money(f.rent);
        check(
          !items.some(
            (x) =>
              x.kind === "Bed" &&
              x.property === f.property &&
              x.floor === floor &&
              x.room === room,
          ),
          "Room exists",
        );
        const beds = f.beds.split(",").map(label);
        check(
          beds.length <= 100 && new Set(beds).size === beds.length,
          "Use up to 100 unique bed labels",
        );
        for (const bed of beds)
          add(db, org, "Bed", {
            floor,
            room,
            property: f.property,
            rent,
            bed,
            status: "Available",
            notes: label(f.ac) + " · " + label(f.bath),
          });
      } else if (action === "Manage bed" || action === "Bed status") {
        if (action === "Manage bed") f.id = free(f.bed).id;
        get("Bed", f.id);
        check(
          ["Reserved", "Maintenance", "Available"].includes(f.status) &&
            !items.some(
              (x) =>
                x.kind === "Guest" && x.bed === f.id && x.status !== "Left",
            ),
        );
        patch(db, org, f.id, { status: f.status });
      } else check(false, "Unauthorized action");
    }
    if (!admin) reconcile(db, org);
    add(db, org, "Audit", {
      name: action,
      ref: f.id || f.invoice || "",
      mobile: user.mobile,
      date: today(),
    });
  }
  const businesses: Row[] = admin
    ? db instanceof Workspace
      ? db.owners.map(
          (o) =>
            ({
              id: o.org,
              name: o.name,
              mobile: o.mobile,
              status: o.active ? "Active" : "Suspended",
            }) as Row,
        )
      : (db
          .prepare(
            "select org as id,name,mobile,case active when 1 then 'Active' else 'Suspended' end status from users where role='PG_OWNER'",
          )
          .all() as Row[])
    : [];
  const usage: Record<string, unknown>[] = admin
    ? db instanceof Workspace
      ? db.usage
      : db
          .prepare(
            "select kind,count(*) as n from records where org!='platform' and kind in ('Property','Guest','Reminder','Usage','Bed') group by kind",
          )
          .all()
    : [];
  return {
    mockRequests: demo,
    user,
    usage,
    items: rows(db, org),
    businesses,
    day: today(),
  };
}
