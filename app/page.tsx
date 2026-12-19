"use client";
import Attachment from "./attachment";
import { due } from "@/server/dates";
import { useState, useEffect } from "react";
import { Building2, ShieldAlert } from "lucide-react";
import type { Form, Row, User } from "@/server/db";
const brand = (
  <div className="brand">
    <Building2 /> PG360
  </div>
);
type State = {
  providers: { sms: boolean; whatsapp: boolean; payments: boolean };
  usage: { kind: string; n: number }[];
  user: User;
  items: Row[];
  businesses: Row[];
  day: string;
};
async function api(f: Form) {
  const res = await fetch("/api/v1", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(f),
  });
  return { ...(await res.json()), statusCode: res.status };
}
export default function Home() {
  const [data, set] = useState<State>(),
    [message, msg] = useState(""),
    [demo, dev] = useState(false),
    [ready, enable] = useState<boolean>(),
    [mobile, phone] = useState(""),
    [code, otp] = useState(""),
    [originState, setOrigin] = useState<"ok" | "open" | "dismissed">("ok"),
    [busy, wait] = useState(true);
  async function send(f: Form) {
    wait(true);
    try {
      const r = await api(f);
      if (
        r.statusCode === 403 &&
        (r.code === "ORIGIN_DENIED" || r.error === "Unauthorized origin")
      ) {
        msg("");
        setOrigin("open");
        return false;
      }
      setOrigin("ok");
      if (r.statusCode === 401 || f.action === "logout") {
        set(undefined);
        otp("");
        if (r.demo !== undefined) {
          dev(r.demo);
          enable(r.ready);
          if (r.demo) phone("9000000001");
        }
      }
      if (r.error) {
        msg(
          r.error === "Sign in to continue" && f.action === "read"
            ? ""
            : r.error,
        );
        return false;
      }
      if (r.pending) otp("pending");
      if (r.code) otp(r.code);
      if (r.user) set(r);
      msg("");
      return true;
    } catch {
      msg("Connection failed. Please retry.");
      return false;
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      void navigator.serviceWorker.register("/sw.js");
    void Promise.resolve().then(() => send({ action: "read" }));
  }, []);
  return (
    <main className="pg">
      {!data ? (
        <section className="login card stack">
          {brand}
          {busy && <div className="skeleton" />}
          <h1>{busy ? "Loading…" : code ? "Verify mobile" : "Welcome back"}</h1>
          {demo ? (
            <small>
              Development only · Owner 9000000001 or admin 9000000000{" "}
              {code && " · OTP " + code}
            </small>
          ) : (
            !busy &&
            ready === false &&
            originState === "ok" && <p>Mobile verification is unavailable.</p>
          )}
          {originState === "dismissed" && (
            <button onClick={() => setOrigin("open")}>
              View sign-in issue
            </button>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                (await send({
                  action: code ? "verify" : "otp",
                  mobile,
                  code: String(f.get("code")),
                })) &&
                code
              )
                await send({ action: "read" });
            }}
          >
            <label>
              Mobile number
              <input
                required
                pattern="[0-9]{10}"
                value={mobile}
                disabled={!!code}
                onChange={(e) => phone(e.target.value)}
              />
            </label>
            {code && (
              <label>
                Verification code
                <input name="code" required pattern="[0-9]{6}" />
              </label>
            )}
            <button disabled={busy || !ready} className="primary">
              {code ? "Verify and sign in" : "Get verification code"}
            </button>
          </form>
          {code && <button onClick={() => otp("")}>Change number</button>}
        </section>
      ) : (
        <Workspace {...data} send={send} message={message} />
      )}
      {message && <p role="alert">{message}</p>}
      {originState === "open" && (
        <dialog
          role="alertdialog"
          aria-labelledby="origin-title"
          aria-describedby="origin-description"
          ref={(dialog) => {
            if (dialog && !dialog.open) dialog.showModal();
          }}
          onCancel={() => setOrigin("dismissed")}
        >
          <h2 className="line" id="origin-title">
            Unauthorized origin <ShieldAlert aria-hidden="true" />
          </h2>
          <p id="origin-description">
            PG360 doesn’t recognize this website address. Open the official
            PG360 link or contact your administrator.
          </p>
          <div className="line">
            <button onClick={() => setOrigin("dismissed")}>Close</button>
            <button
              className="primary"
              onClick={() => window.location.reload()}
            >
              Reload page
            </button>
          </div>
        </dialog>
      )}
    </main>
  );
}
type Props = State & { message: string; send: (f: Form) => Promise<boolean> };
import {
  Sparkles,
  Home as House,
  BedDouble,
  Users,
  Wallet,
  Menu,
  LogOut,
  Plus,
  ArrowRight,
} from "lucide-react";
type Field = string | [string, string[], string[]?];
const fields: Record<string, Field[]> = {
  "Register business": ["name:Business name", "mobile:Owner mobile"],
};
const rupee = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
  }).format(n / 100);
function Workspace({
  providers,
  usage,
  user,
  send,
  message,
  items,
  businesses,
  day,
}: Props) {
  const admin = user.role === "SUPER_ADMIN";
  const tabs = admin
    ? [
        "Overview",
        "Businesses",
        "Invitations",
        "Audit",
        "More",
        "Subscriptions",
        "Support",
      ]
    : ["Home", "Rooms", "Guests", "Payments", "More", "Reminders", "Reports"];
  const [page, go] = useState(tabs[0]),
    [modal, show] = useState(""),
    [form, fill] = useState<Form>({}),
    [toast, say] = useState(""),
    [saving, lock] = useState(false);
  const [step, next] = useState(0),
    [profile, view] = useState(""),
    [query, search] = useState(""),
    [filter, choose] = useState("Active");
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page, profile]);
  const open = (title: string, id = "", defaults: Form = {}) => {
    next(0);
    show(title);
    fill({ action: title, id, request: crypto.randomUUID(), ...defaults });
  };
  const list = (kind: string) => items.filter((x) => x.kind === kind);
  const button = (s: string, id = "", defaults: Form = {}) => (
    <button className="primary" onClick={() => open(s, id, defaults)}>
      {s}
    </button>
  );
  const stats = (values: Record<string, string | number>) => (
    <div className="grid">
      {Object.entries(values).map(([k, v]) => (
        <section className="card" key={k}>
          <small>{k}</small>
          <strong>{v}</strong>
        </section>
      ))}
    </div>
  );
  const empty = <p className="muted">Nothing here yet.</p>;
  const plans = list("Plan"),
    sales = list("Sale");
  const adminPages: Record<string, React.ReactNode> = {
    Subscriptions: (
      <section className="card stack">
        {button("Create plan")}
        {plans.map((p) => (
          <div key={p.id}>
            {p.name} · {rupee(p.amount)} · {p.limit} questions / month
          </div>
        ))}
        <h2>Subscription history</h2>
        {sales
          .slice()
          .reverse()
          .map((x) => (
            <p key={x.id}>
              {businesses.find((b) => b.id === x.guest)?.name} · {x.name} ·{" "}
              {x.status} · {rupee(x.amount)} · Renewal {x.end}
            </p>
          ))}
      </section>
    ),
    Support: (
      <section className="card">
        <h2>Support tickets</h2>
        {list("Ticket").map((t) => (
          <div className="row line" key={t.id}>
            {businesses.find((b) => b.id === t.guest)?.name} · {t.name} ·{" "}
            {t.status}
            {t.status === "Open" && button("Resolve", t.id)}
          </div>
        ))}
      </section>
    ),
  };
  const overview = (
    <>
      {stats({
        "Registered businesses": businesses.length,
        "Active businesses": businesses.filter((b) => b.status === "Active")
          .length,
        "Invitations pending": list("Invitation").filter(
          (x) => x.status === "Unsent",
        ).length,
        "Recorded subscriptions": rupee(
          sales.reduce((a, x) => a + x.amount, 0),
        ),
        ...Object.fromEntries(
          usage.map((x) => [
            x.kind === "Usage"
              ? "AI requests"
              : x.kind === "Reminder"
                ? "Reminder previews"
                : x.kind + " count",
            x.n,
          ]),
        ),
      })}
      <section className="card">
        <div className="line">
          <h2>PG businesses</h2>
          {button("Register business")}
        </div>
        {businesses.map((b) => (
          <div className="row line" key={b.id}>
            <div>
              <b>{b.name}</b>
              <small>
                {b.mobile} · {b.status}
              </small>
            </div>
            {plans.length > 0 && button("Assign plan", b.id)}
            {button(b.status === "Active" ? "Suspend" : "Reactivate", b.id)}
          </div>
        ))}
      </section>
    </>
  );
  const properties = list("Property");
  const [selected, select] = useState(""),
    [mode, toggle] = useState(false);
  const property = selected || properties[0]?.id;
  const local = (kind: string) =>
    list(kind).filter((x) => x.property === property);
  const beds = local("Bed");
  const guestAt = (id: string) =>
    local("Guest").find((g) => g.bed === id && g.status !== "Left");
  const available = beds.filter(
    (x) => x.status === "Available" && !guestAt(x.id),
  );
  const picker = (
    <div className="line">
      <select
        style={{ width: "auto" }}
        aria-label="Property"
        value={property || ""}
        onChange={(e) => select(e.target.value)}
      >
        {properties.map((x) => (
          <option value={x.id} key={x.id}>
            {x.name}
          </option>
        ))}
      </select>
      {button("Add property")}
    </div>
  );
  const location = (b?: Row) => (b ? [b.floor, b.room, b.bed].join(" / ") : "");
  const register = (b?: Row) =>
    open("Add guest", "", {
      bed: b?.id || "",
      date: day,
      rent: b ? String(b.rent / 100) : "",
      consent: "No",
    });
  const guests = local("Guest");
  const active = guests.filter((g) => g.status !== "Left");
  const current = guests.find((g) => g.id === profile);
  const showGuest = (id: string) => {
    view(id);
    go("Guests");
  };
  const invoices = local("Invoice").filter((x) => x.status !== "Cancelled"),
    payments = local("Payment");
  const paid = (x: Row) =>
    payments
      .filter((p) => p.invoice === x.id)
      .reduce((a, p) => a + p.amount, 0);
  const left = (x: Row) => x.amount - paid(x);
  const statusOf = (x: Row) =>
    !left(x)
      ? "Paid"
      : x.date < day
        ? "Overdue"
        : paid(x)
          ? "Partial"
          : "Unpaid";
  const dueInvoices = invoices.filter((x) => x.date <= day);
  const unpaid = invoices.filter(
    (x) => left(x) > 0 && active.some((g) => g.id === x.guest),
  );
  const total = (xs: Row[], fn = (x: Row) => x.amount) =>
    xs.reduce((a, x) => a + fn(x), 0);
  const guestName = (x: Row) => guests.find((g) => g.id === x.guest)?.name;
  const collect = (x?: Row) =>
    open("Collect rent", "", {
      invoice: x?.id || "",
      amount: x ? String(left(x) / 100) : "",
      date: day,
      method: "UPI",
    });
  const invoiceRows = (xs: Row[]) =>
    xs.length
      ? xs.map((x) => (
          <div className="row line" key={x.id}>
            <div>
              <b>{guestName(x)}</b>
              <small>
                {x.date} · {statusOf(x)} · {rupee(left(x))} left of{" "}
                {rupee(x.amount)}
              </small>
            </div>
            {unpaid.includes(x) && (
              <button onClick={() => collect(x)}>Collect rent</button>
            )}
          </div>
        ))
      : empty;
  const receipt = (x: Row) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          [
            user.name,
            x.kind,
            x.id,
            guestName(x),
            x.date,
            rupee(x.amount),
            x.method,
            x.ref,
            x.name,
          ].join("\n"),
        ],
        { type: "text/plain" },
      ),
    );
    a.download = "PG360-" + x.id + ".txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const ledger = (
    <>
      {picker}
      <section className="card">
        <h2>Rent invoices</h2>
        {invoiceRows(
          [...invoices].sort((a, b) => a.date.localeCompare(b.date)),
        )}
      </section>
      <section className="card">
        <h2>Payments</h2>
        {payments
          .slice()
          .reverse()
          .map((p) => (
            <div key={p.id} className="line row">
              <div>
                {guestName(p)} · {rupee(p.amount)}
                <small>
                  {p.method} {p.date} {p.ref} {p.name}
                </small>
              </div>
              <button onClick={() => receipt(p)}>Receipt</button>
              {p.amount > 0 &&
                active.some((g) => g.id === p.guest) &&
                !payments.some((x) => x.notes === p.id) &&
                button("Reverse", p.id)}
            </div>
          ))}
      </section>
    </>
  );
  const held = (g: Row) =>
    total(local("Deposit").filter((x) => x.guest === g.id));
  const arrears = (g: Row) =>
    total(
      dueInvoices.filter((x) => x.guest === g.id),
      left,
    );
  const settlements = local("Settlement");
  const advance = (
    <section className="card">
      <h2>Security deposits</h2>
      {stats({
        Expected: rupee(total(active, (g) => g.advance)),
        Held: rupee(total(active, held)),
        Pending: rupee(total(active, (g) => g.advance - held(g))),
        "Refunds due": rupee(
          total(settlements.filter((x) => x.status === "Refund due")),
        ),
      })}
      {settlements.map((x) => (
        <div key={x.id} className="row line">
          {guestName(x)} · {x.status} · {rupee(Math.abs(x.amount))}
          {x.status !== "Settled" && button("Settle", x.id)}
        </div>
      ))}
    </section>
  );
  const guestList = (
    <>
      {picker}
      {current ? (
        <section className="card stack">
          <button onClick={() => view("")}>All guests</button>
          <h2>{current.name}</h2>
          <Attachment
            key={current.id}
            target={current.id}
            title="Identity document"
          />
          <div>
            {current.mobile} · {current.status} ·{" "}
            {location(beds.find((b) => b.id === current.bed))}
            <br />
            Joined {current.date} · {rupee(current.rent)} / month
            <br />
            {current.email} {current.contact} {current.end}
          </div>
          {current.status !== "Left" && (
            <div className="line">
              {button("Edit guest", current.id, {
                name: current.name,
                mobile: current.mobile,
                email: current.email || "",
                contact: current.contact || "",
                consent: current.consent,
              })}
              {button("Transfer", current.id)}
              {button("Deposit", current.id)}
              {button("Checkout", current.id, {
                date: day,
                held: String(held(current) / 100),
                arrears: String(arrears(current) / 100),
              })}
              {button("Notice", current.id)}
            </div>
          )}
          <b>
            Deposit received {rupee(held(current))} of {rupee(current.advance)}
          </b>
          <b>
            {current.status === "Left"
              ? "Checked out"
              : "Next due " + due(current.date, day)}{" "}
            · Outstanding{" "}
            {rupee(
              total(
                dueInvoices.filter((x) => x.guest === current.id),
                left,
              ),
            )}
          </b>
          {invoiceRows(unpaid.filter((x) => x.guest === current.id))}
          <h2>History</h2>
          {items
            .filter((x) => x.guest === current.id)
            .reverse()
            .map((x) => (
              <div key={x.id} className="row">
                {x.date} · {x.kind} {x.name} {x.status}{" "}
                {x.amount ? rupee(x.amount) : ""}
                {["Deposit", "Refund", "Settlement collection"].includes(
                  x.kind,
                ) && <button onClick={() => receipt(x)}>Receipt</button>}
              </div>
            ))}
        </section>
      ) : (
        <section className="card stack">
          <button className="primary" onClick={() => register()}>
            Add guest
          </button>
          {button("Import CSV", "", { property })}
          <input
            aria-label="Search"
            placeholder="Search name or mobile"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="Status"
            value={filter}
            onChange={(e) => choose(e.target.value)}
          >
            {["Active", "Notice", "Left", "All"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          {!guests.length && empty}
          {guests
            .filter(
              (g) =>
                (filter === "All" ||
                  (filter === "Active"
                    ? g.status !== "Left"
                    : filter === g.status)) &&
                (g.name + g.mobile).toLowerCase().includes(query.toLowerCase()),
            )
            .map((g) => (
              <button key={g.id} onClick={() => showGuest(g.id)}>
                {g.name} · {location(beds.find((b) => b.id === g.bed))}
                <ArrowRight />
              </button>
            ))}
        </section>
      )}
    </>
  );
  const rooms = (
    <>
      {picker}
      <div className="line">
        {button("Add room", "", { property })}
        {available.length > 0 && button("Manage bed", "")}
        <button onClick={() => toggle(!mode)}>
          View by {mode ? "occupancy" : "rent"}
        </button>
      </div>
      {!beds.length && <p>Add your first room to start allocating beds.</p>}
      {Array.from(new Set(beds.map((b) => b.floor))).map((floor) => {
        const group = beds.filter((b) => b.floor === floor);
        return (
          <section key={floor}>
            <h2>{floor}</h2>
            <div className="grid">
              {Array.from(new Set(group.map((b) => b.room))).map((room) => {
                const roomBeds = group.filter((b) => b.room === room);
                return (
                  <div className="card" key={room}>
                    <h2>Room {room}</h2>
                    <Attachment target={roomBeds[0].id} title="Room photo" />
                    <small>
                      {roomBeds[0].notes} · {rupee(roomBeds[0].rent)}
                    </small>
                    <div className="beds">
                      {roomBeds.map((b) => {
                        const g = guestAt(b.id),
                          status = g
                            ? mode
                              ? dueInvoices
                                  .filter((x) => x.guest === g.id && left(x))
                                  .map(statusOf)[0] || "Paid"
                              : g.status
                            : b.status;
                        return (
                          <button
                            key={b.id}
                            className={status}
                            onClick={() =>
                              g
                                ? showGuest(g.id)
                                : status === "Available"
                                  ? register(b)
                                  : open("Bed status", b.id)
                            }
                          >
                            <BedDouble />
                            {b.bed}
                            <small>{status}</small>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
  const allocation: Field = [
    "bed:Available bed",
    available.map((b) => b.id),
    available.map(location),
  ];
  const personal: Field[] = [
    "name:Full name",
    "mobile:Mobile number",
    "email:Email:email:optional",
    "contact:Emergency contact:text:optional",
    ["consent:Reminder consent", ["No", "Yes"]],
  ];
  const method: Field = [
    "method:Payment method",
    ["Cash", "UPI", "Bank transfer"],
  ];
  const steps: Field[][] = [
    [...personal, "date:Joining date:date"],
    [allocation],
    [
      "rent:Monthly rent (₹):number",
      "advance:Advance required (₹):number:optional",
      "received:Advance received (₹):number:optional",
      "first:First rent received (₹):number:optional",
      method,
    ],
  ];
  const monthly = invoices.filter((x) => x.date.startsWith(day.slice(0, 7)));
  const schedule = list("Schedule").at(-1);
  const live = schedule?.channel === "SMS" ? providers.sms : providers.whatsapp;
  const reminderButton = button("Send reminder");
  const reminders = (
    <>
      {picker}
      <section className="card stack">
        <h2>Reminder history</h2>
        <p>
          {live ? "Delivery enabled" : "Preview only · No messages are sent."}{" "}
          Automatic schedule {schedule?.status || "Off"} ·{" "}
          {schedule?.notes || "-3,0,3"} days at {schedule?.date || "09:00"} IST
        </p>
        {button("Reminder settings", "", {
          notes: schedule?.notes || "-3,0,3",
          date: schedule?.date || "09:00",
          channel: schedule?.channel || "WhatsApp",
          name: schedule?.name || "Rent due {date}: ₹{amount}",
          status: schedule?.status || "Off",
        })}
        {reminderButton}
        {local("Reminder")
          .reverse()
          .map((r) => (
            <p key={r.id}>
              {r.date} · {guestName(r)} · {r.channel} · {r.name} · {r.status}
            </p>
          ))}
      </section>
    </>
  );
  const [period, range] = useState("Month"),
    [when, onDate] = useState(day);
  const prefix = when.slice(
    0,
    period === "Month" ? 7 : period === "Year" ? 4 : 10,
  );
  const within = (x: Row) => x.date.startsWith(prefix);
  const cash = payments.filter(
    (x) => x.method !== "Deposit offset" && within(x),
  );
  const costs = local("Expense").filter(within);
  const reportRows = [
    ...cash,
    ...costs,
    ...local("Refund").filter(within),
    ...local("Deposit").filter(within),
    ...local("Settlement collection").filter(within),
  ];
  const expense = button("Record expense", "", { property, date: day });
  const summary = {
    "Rent collected": rupee(total(cash)),
    "Operating expenses": rupee(total(costs)),
    "Net operating cash flow": rupee(total(cash) - total(costs)),
    "Unpaid on period invoices": rupee(total(dueInvoices.filter(within), left)),
    Refunded: rupee(total(local("Refund").filter(within))),
    "Occupied now": active.length + " / " + beds.length,
    "Active deposits held now": rupee(total(active, held)),
  };
  const exportCSV = () => {
    const lines = [
      ["Date", "Type", "Name", "Paise"],
      ...reportRows.map((x) => [
        x.date,
        x.kind,
        guestName(x) || x.name,
        String(x.amount),
      ]),
      ...Object.entries(summary).map(([k, v]) => [k, String(v)]),
    ];
    const a = document.createElement("a");
    a.download = "PG360-" + prefix + ".csv";
    a.href = URL.createObjectURL(
      new Blob(
        [
          "\uFEFF" +
            lines
              .map((row) =>
                row
                  .map(
                    (v) =>
                      '"' +
                      String(v)
                        .replace(/^[=+@-]/, "'$&")
                        .replaceAll('"', '""') +
                      '"',
                  )
                  .join(","),
              )
              .join("\r\n"),
        ],
        { type: "text/csv" },
      ),
    );
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const reports = (
    <>
      {picker}
      <section className="card stack">
        <div className="grid">
          <label>
            Period
            <select value={period} onChange={(e) => range(e.target.value)}>
              {["Day", "Month", "Year"].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Containing
            <input
              type="date"
              value={when}
              onChange={(e) => onDate(e.target.value || day)}
            />
          </label>
        </div>
        <div className="line">
          {expense}
          <button onClick={exportCSV}>Export CSV</button>
          <button onClick={() => window.print()}>Print</button>
        </div>
        {stats(summary)}
        {reportRows.map((x) => (
          <div className="row line" key={x.id}>
            {x.date} · {x.kind} · {guestName(x) || x.name}{" "}
            {x.notes?.length < 60 ? x.notes : ""}
            <b>{rupee(x.amount)}</b>
          </div>
        ))}
      </section>
    </>
  );
  const countStatus = (status: string) =>
    active.filter((g) => {
      const due = dueInvoices.filter((x) => x.guest === g.id);
      return status === "Overdue"
        ? due.some((x) => left(x) > 0 && x.date < day)
        : status === "Paid"
          ? due.every((x) => !left(x))
          : status === "Partial"
            ? due.some((x) => left(x) && paid(x))
            : due.some((x) => !paid(x));
    }).length;
  const income = total(
    payments.filter(
      (x) =>
        x.date.startsWith(day.slice(0, 7)) && x.method !== "Deposit offset",
    ),
  );
  const percent = Math.round((100 * active.length) / (beds.length || 1));
  const history = Array.from({ length: 6 }, (_, i) => {
    const date = new Date(day);
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() - 5 + i);
    const month = date.toISOString().slice(0, 7);
    return {
      month,
      label: date.toLocaleDateString("en-IN", {
        month: "short",
        timeZone: "UTC",
      }),
      value: total(
        payments.filter(
          (x) => x.date.startsWith(month) && x.method !== "Deposit offset",
        ),
      ),
    };
  });
  const home = (
    <>
      {picker}
      <section className="hero line">
        <div>
          <small>Rent collected this month</small>
          <strong>{rupee(income)}</strong>
          <span>
            {rupee(total(dueInvoices, left))} outstanding across all periods
          </span>
        </div>
        <div
          className="ring"
          style={{
            background: "conic-gradient(#b5efbe " + percent + "%,#ffffff38 0)",
          }}
        >
          <div>
            {percent}%<small>Occupied</small>
          </div>
        </div>
      </section>
      {stats({
        Guests: active.length,
        Rooms: new Set(beds.map((b) => JSON.stringify([b.floor, b.room]))).size,
        Beds: beds.length,
        "Available beds": available.length,
      })}
      <div className="line">
        <button className="primary" onClick={() => register()}>
          <Plus />
          Add guest
        </button>
        <button onClick={() => collect()}>Collect rent</button>
        {reminderButton}
        {expense}
        <button onClick={() => go("Rooms")}>View rooms</button>
      </div>
      {stats({
        Occupied: active.length,
        "Expected this month": rupee(total(monthly)),
        "Paid guests": countStatus("Paid"),
        "Unpaid guests": countStatus("Unpaid"),
        "Partial payments": countStatus("Partial"),
        "Overdue guests": countStatus("Overdue"),
        "Due today": unpaid.filter((x) => x.date === day).length,
        Upcoming: unpaid.filter((x) => x.date > day).length,
      })}
      <section className="card">
        <h2>Rent collections</h2>
        <div className="bars">
          {history.map((x) => (
            <div key={x.month} title={rupee(x.value)}>
              <small>{rupee(x.value)}</small>
              <div
                style={{
                  height: Math.max(
                    2,
                    (90 * x.value) /
                      Math.max(...history.map((h) => h.value), 1),
                  ),
                }}
              />
              <small>{x.label}</small>
            </div>
          ))}
        </div>
        <b>Monthly invoices paid</b>
        <progress
          aria-label="Rent collected"
          style={{ width: "100%", accentColor: "#08664f" }}
          value={total(monthly, paid)}
          max={total(monthly) || 1}
        />
        {rupee(total(monthly, paid))} of {rupee(total(monthly))}
      </section>
      {advance}
      <section className="card">
        <h2>Needs attention</h2>
        {invoiceRows(unpaid.filter((x) => x.date <= day))}
      </section>
    </>
  );
  const owner = !property ? (
    <section className="card">
      <h2>Set up your first property</h2>
      {button("Add property")}
    </section>
  ) : page === "Reports" ? (
    reports
  ) : page === "Reminders" ? (
    reminders
  ) : page === "Rooms" ? (
    rooms
  ) : page === "Guests" ? (
    guestList
  ) : page === "Payments" ? (
    <>
      {ledger}
      {advance}
    </>
  ) : (
    home
  );
  const forms: Record<string, Field[]> = {
    ...fields,
    "Create plan": [
      "name:Plan name",
      "amount:Price (₹):number",
      "limit:Monthly AI requests:number",
    ],
    "Assign plan": [
      ["plan:Plan", plans.map((x) => x.id), plans.map((x) => x.name)],
      ["status:Subscription record only", ["Trial", "Paid"]],
      "end:Renewal date:date",
    ],
    Ask: ["name:Your question"],
    Support: ["name:Describe your issue"],
    "Record expense": [
      [
        "name:Category",
        [
          "Food and groceries",
          "Electricity",
          "Water",
          "Staff salaries",
          "Building rent",
          "Internet",
          "Maintenance",
          "Other",
        ],
      ],
      "date:Expense date:date",
      "amount:Amount (₹):number",
      "notes:Notes:text:optional",
    ],
    "Reminder settings": [
      ["status:Automatic reminders", ["On", "Off"]],
      ["channel:Channel", ["SMS", "WhatsApp"]],
      "notes:Three day offsets",
      "date:Time (IST):time",
      "name:Template with {amount} and {date}",
    ],
    "Send reminder": [
      [
        live
          ? "invoice:Queue delivery to consenting guest"
          : "invoice:Preview only · requires guest consent",
        unpaid.map((x) => x.id),
        unpaid.map(
          (x) => guestName(x) + " · " + x.date + " · " + rupee(left(x)),
        ),
      ],
    ],
    Deposit: ["amount:Deposit instalment (₹):number", method],
    Checkout: [
      "date:Actual checkout today:date",
      "damage:Damage (₹):number:optional",
      "other:Other deductions (₹):number:optional",
    ],
    Settle: [method],
    "Collect rent": [
      [
        "invoice:Invoice",
        unpaid.map((x) => x.id),
        unpaid.map(
          (x) => guestName(x) + " · " + x.date + " · " + rupee(left(x)),
        ),
      ],
      "amount:Amount (₹):number",
      "date:Payment date:date",
      providers.payments
        ? ["method:Payment method", ["Cash", "UPI", "Bank transfer", "Online"]]
        : method,
      "ref:Reference:text:optional",
    ],
    Reverse: ["reason:Reason for reversal"],
    "Add guest": steps[step],
    "Manage bed": [allocation, ["status:Status", ["Reserved", "Maintenance"]]],
    Transfer: [allocation],
    "Edit guest": personal,
    Notice: ["end:Expected departure:date"],
    "Add property": ["name:Property name"],
    "Add room": [
      [
        "property:Property",
        properties.map((x) => x.id),
        properties.map((x) => x.name),
      ],
      "floor:Floor name",
      "room:Room number",
      "beds:Bed labels separated by commas",
      "rent:Default monthly rent (₹):number",
      ["ac:Cooling", ["AC", "Non-AC"]],
      ["bath:Bathroom", ["Attached bath", "Shared bath"]],
    ],
    "Bed status": [["status:Status", ["Available", "Reserved", "Maintenance"]]],
  };
  const controls = forms[modal] || [];
  return (
    <>
      <header className="line">
        {brand}
        <b>{user.name}</b>
        <button onClick={() => send({ action: "logout" })}>
          <LogOut />
          Sign out
        </button>
      </header>
      <div className="shell">
        <nav>
          {tabs.map((t, i) => {
            const Icon =
              [House, BedDouble, Users, Wallet, Menu][i] || ArrowRight;
            return (
              <button
                key={t}
                className={page === t ? "active" : ""}
                onClick={() => go(t)}
              >
                <Icon />
                {t}
              </button>
            );
          })}
        </nav>
        <div className="stack">
          <div className="line">
            <h1>{page}</h1>
            <small>{day} · IST</small>
          </div>
          {page === "More" ? (
            <section className="card grid">
              <b>
                {user.role} · {user.mobile}
              </b>
              {tabs.slice(5).map((t) => (
                <button key={t} onClick={() => go(t)}>
                  <Plus />
                  {t}
                </button>
              ))}
            </section>
          ) : admin ? (
            (adminPages[page] ??
            (["Overview", "Businesses"].includes(page) ? (
              overview
            ) : (
              <section className="card">
                {list(page === "Invitations" ? "Invitation" : page).map((x) => (
                  <p key={x.id}>
                    {x.name} · {x.mobile} · {x.status} {x.at}
                    {providers.sms &&
                      x.kind === "Invitation" &&
                      x.status === "Unsent" &&
                      button("Queue invitation", x.id)}
                  </p>
                ))}
                {!items.length && empty}
              </section>
            )))
          ) : (
            owner
          )}
        </div>
      </div>
      <button
        className="assistant primary"
        aria-label="PG360 Assistant"
        onClick={() => open("Ask")}
      >
        <Sparkles />
      </button>
      {modal && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={() => show("")}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (modal === "Add guest" && step < 2) {
                next(step + 1);
                return;
              }
              lock(true);
              const ok = await send(form);
              lock(false);
              if (ok) {
                if (modal === "Ask") {
                  open("Ask");
                  return;
                }
                show("");
                say(modal + " saved");
                setTimeout(() => say(""), 3000);
              }
            }}
          >
            {modal === "Ask" && (
              <div className="stack">
                <h2>PG360 Assistant</h2>
                <small>
                  All properties · Read only · Keep personal details out of
                  questions
                </small>
                {list("Chat")
                  .slice(-5)
                  .map((c) => (
                    <div className="row" key={c.id}>
                      <small>
                        {c.status} · {c.name}
                      </small>
                      {c.notes}
                    </div>
                  ))}
                {(admin
                  ? ["Platform usage"]
                  : ["Overdue rent", "Available beds", "Monthly report"]
                ).map((name) => (
                  <button
                    type="button"
                    key={name}
                    onClick={() => fill({ ...form, name })}
                  >
                    {name}
                  </button>
                ))}
                {!admin && (
                  <button type="button" onClick={() => open("Support")}>
                    Contact support
                  </button>
                )}
              </div>
            )}
            <h2>
              {modal}
              {modal === "Add guest" ? " · " + (step + 1) + "/3" : ""}
            </h2>
            {modal === "Add guest" && step === 1 && (
              <p>{properties.find((p) => p.id === property)?.name}</p>
            )}
            {modal === "Import CSV" ? (
              <label>
                Up to 100 rows with header{" "}
                <code style={{ overflowWrap: "anywhere" }}>
                  name,mobile,date,floor,room,bed,rent,advance
                </code>
                <input
                  required
                  type="file"
                  accept=".csv"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) fill({ ...form, csv: await file.text() });
                  }}
                />
              </label>
            ) : (
              !controls.length && (
                <p>
                  Confirm this action for{" "}
                  {businesses.find((b) => b.id === form.id)?.name ||
                    "this record"}
                  ?
                </p>
              )
            )}
            {controls.map((field) => {
              const [raw, options, labels] =
                typeof field === "string" ? [field] : field;
              const [key, title, type = "text", optional] = raw.split(":");
              const props = {
                required: !optional,
                value: form[key] || "",
                onChange: (
                  e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
                ) =>
                  fill({
                    ...form,
                    [key]: e.target.value,
                    ...(key === "bed"
                      ? {
                          rent: String(
                            (beds.find((b) => b.id === e.target.value)?.rent ||
                              0) / 100,
                          ),
                        }
                      : {}),
                  }),
              };
              return (
                <label key={key}>
                  {title}
                  {options ? (
                    <select {...props}>
                      <option value="">Choose…</option>
                      {options.map((o, i) => (
                        <option key={o} value={o}>
                          {labels?.[i] || o}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      {...props}
                      type={type}
                      step={type === "number" ? ".01" : undefined}
                      min={type === "number" ? 0 : undefined}
                    />
                  )}
                </label>
              );
            })}
            {modal === "Checkout" && (
              <p>
                Held ₹{form.held} · Rent owed ₹{form.arrears}
                <br />
                Refund (negative means guest owes){" "}
                {rupee(
                  Math.round(
                    100 *
                      (+form.held -
                        +form.arrears -
                        Number(form.damage || 0) -
                        Number(form.other || 0)),
                  ),
                )}
              </p>
            )}
            {modal === "Add guest" && step === 2 && (
              <p>
                Pending advance ₹
                {Number(form.advance || 0) - Number(form.received || 0)} ·
                Pending rent ₹{Number(form.rent || 0) - Number(form.first || 0)}
              </p>
            )}
            {message && <p role="alert">{message}</p>}
            <div className="line">
              <button
                type="button"
                onClick={() => (step ? next(step - 1) : show(""))}
              >
                {step ? "Back" : "Cancel"}
              </button>
              <button className="primary" disabled={saving}>
                {saving
                  ? "Working…"
                  : modal === "Add guest" && step < 2
                    ? "Next"
                    : "Confirm"}
                <ArrowRight />
              </button>
            </div>
          </form>
        </dialog>
      )}
      {toast && <aside role="status">{toast}</aside>}
    </>
  );
}
