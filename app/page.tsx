"use client";
import CollectRent, { PaymentMethods } from "./collect-rent";
import NeedsAttention from "./needs-attention";
import SecurityDeposits from "./security-deposits";
import RentCollections from "./rent-collections";
import OccupancyPanel from "./occupancy-panel";
import { occupancy, roomFilters, type RoomFilter } from "@/server/occupancy";
import ProfileMenu from "./profile-menu";
import PropertyPicker from "./property-picker";
import { GuestAvatar, PhotoPicker } from "./guest-avatar";
import Requests from "./payment-requests";
import { Phone, Upload, MapPin, ArrowLeft } from "lucide-react";
import LoginResidence from "./login-residence";
import { Smartphone, KeyRound } from "lucide-react";
import { guestActions, TransferBeds, CheckoutSummary } from "./guest-actions";
import RoomFields from "./room-fields";
import RoomPhoto from "./room-photo";
import Attachment from "./attachment";
import { due } from "@/server/dates";
import { useState, useEffect, useRef } from "react";
import {
  Building2,
  HousePlus,
  SlidersHorizontal,
  DoorOpen,
  Wrench,
  CalendarClock,
  Search,
  ChevronRight,
  ChevronLeft,
  CircleCheck,
  CircleDashed,
  CircleAlert,
  CalendarDays,
  ChevronDown,
  PieChart,
  Clock3,
  ShieldAlert,
  ShieldCheck,
  UserRoundPlus,
  Check,
  X,
} from "lucide-react";
import type { Form, Row, User } from "@/server/db";

const localDate = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const localTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

function DashboardClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    function refresh() {
      window.clearTimeout(timer);
      const current = new Date();
      setNow(current);
      timer = window.setTimeout(refresh, 60000 - (current.getTime() % 60000));
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return (
    <time
      className="dashboard-clock"
      dateTime={now.toISOString()}
      title="India Standard Time"
    >
      <Clock3 aria-hidden="true" />
      <span>{localDate.format(now)}</span>
      <b>{localTime.format(now).toUpperCase()} IST</b>
    </time>
  );
}
const brand = (
  <div className="brand">
    <Building2 /> PG360
  </div>
);
type State = {
  mockRequests: boolean;
  providers: { sms: boolean; whatsapp: boolean; payments: boolean };
  usage: { kind: string; n: number }[];
  user: User;
  items: Row[];
  businesses: Row[];
  day: string;
};
async function api(f: Form, photo?: File) {
  const data = photo ? new FormData() : undefined;
  if (photo && data) {
    data.set("command", JSON.stringify(f));
    data.set("photo", photo);
  }
  const res = await fetch("/api/v1", {
    method: "POST",
    headers: data ? undefined : { "Content-Type": "application/json" },
    body: data ?? JSON.stringify(f),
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
    [seconds, countdown] = useState(0),
    [originState, setOrigin] = useState<"ok" | "open" | "dismissed">("ok"),
    [busy, wait] = useState(true);
  const generation = useRef(0);
  const watching = data?.items.some(
    (r) =>
      r.kind === "PaymentRequest" &&
      ["Pending", "Processing"].includes(r.status),
  );
  useEffect(() => {
    if (!watching || busy) return;
    let stopped = false,
      loading = false;
    const refresh = async () => {
      if (document.hidden || loading) return;
      loading = true;
      const revision = generation.current;
      try {
        const next = await api({ action: "read" });
        if (stopped || revision !== generation.current) return;
        if (next.user) set(next);
        else if (next.statusCode === 401) set(undefined);
      } catch {
        /* Retry on focus or next tick. */
      } finally {
        loading = false;
      }
    };
    const timer = window.setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [watching, busy]);
  async function send(f: Form, photo?: File) {
    generation.current++;
    wait(true);
    try {
      const r = await api(f, photo);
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
      if (r.pending) {
        otp("pending");
        countdown(60);
      }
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
    if (!seconds || !code) return;
    const timer = setTimeout(() => countdown(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds, code]);
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      void navigator.serviceWorker.register("/sw.js");
    void Promise.resolve().then(() => send({ action: "read" }));
  }, []);
  return (
    <main className={data ? "pg" : "pg login-page"}>
      {!data ? (
        <section className="login">
          <div className="login-art">
            {brand}
            <div className="login-copy">
              Your properties.
              <br />
              One dashboard.
            </div>
            <p>Manage rooms, guests and rent in one place.</p>
            <LoginResidence />
          </div>
          <div className="login-panel">
            <div className="login-symbol">
              {code ? <KeyRound /> : <Smartphone />}
            </div>
            <h1>{code ? "Verify mobile" : "Welcome back"}</h1>
            <p>
              {code
                ? "Enter the six-digit code to continue."
                : "Sign in with your registered mobile number."}
            </p>
            {demo && code && (
              <small className="demo-code">Development only · OTP {code}</small>
            )}
            {!demo && !busy && ready === false && originState === "ok" && (
              <p role="alert">Mobile verification is unavailable.</p>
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
                  type="tel"
                  required
                  inputMode="tel"
                  autoComplete="tel-national"
                  pattern={demo ? "[0-9]{10}" : "(\\+91)?[6-9][0-9]{9}"}
                  placeholder="10-digit Indian number"
                  value={mobile}
                  disabled={!!code}
                  onChange={(e) => phone(e.target.value)}
                />
              </label>
              {code && (
                <label>
                  Verification code
                  <input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    name="code"
                    maxLength={6}
                    placeholder="000000"
                    required
                    pattern="[0-9]{6}"
                  />
                </label>
              )}
              <button disabled={busy || !ready} className="primary">
                {busy
                  ? "Please wait…"
                  : code
                    ? "Verify and sign in"
                    : "Get verification code"}{" "}
                <ArrowRight aria-hidden="true" />
              </button>
            </form>
            {message && <p role="alert">{message}</p>}
            {demo && !code && (
              <div className="login-demo">
                <b>Development access</b>
                <small>Owner 9000000001 · Admin 9000000000</small>
                <button
                  disabled={busy}
                  onClick={() =>
                    send({ action: "demoLogin", account: "owner" })
                  }
                >
                  Open owner dashboard
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    send({ action: "demoLogin", account: "admin" })
                  }
                >
                  Open admin dashboard
                </button>
              </div>
            )}
            {code && !demo && (
              <>
                <small>
                  If this number is registered, enter the six-digit SMS code
                  within five minutes.
                </small>
                <button
                  disabled={busy || seconds > 0}
                  onClick={() => send({ action: "otp", mobile })}
                >
                  {seconds ? "Resend in " + seconds + "s" : "Resend code"}
                </button>
              </>
            )}
            {code && (
              <button
                disabled={busy}
                onClick={() => {
                  otp("");
                  msg("");
                }}
              >
                Change number
              </button>
            )}
          </div>
        </section>
      ) : (
        <Workspace {...data} send={send} message={message} />
      )}
      {data && message && <p role="alert">{message}</p>}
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
type Props = State & {
  message: string;
  send: (f: Form, photo?: File) => Promise<boolean>;
};
import {
  Sparkles,
  Home as House,
  BedDouble,
  Users,
  Wallet,
  Menu,
  Plus,
  ArrowRight,
} from "lucide-react";
type Field = string | [string, string[], string[]?];
const fields: Record<string, Field[]> = {
  "Register business": ["name:Business name", "mobile:Owner mobile"],
};
const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
});
const rupee = (n: number) => currency.format(n / 100);

function RentAmount({ income }: { income: number }) {
  const amount = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = amount.current;
    const bar = node?.closest(".rent-summary")?.querySelector("progress");
    if (!node || !bar || !income) return;
    let frame = 0;
    function start() {
      const fill = bar
        ?.getAnimations()
        .find(
          (a) => a instanceof CSSAnimation && a.animationName === "rent-fill",
        );
      if (!fill || !node) return;
      cancelAnimationFrame(frame);
      const tick = () => {
        const progress = fill.effect?.getComputedTiming().progress;
        if (progress == null || progress >= 1) {
          node.textContent = rupee(income);
          return;
        }
        node.textContent = rupee(Math.trunc((income * progress) / 100) * 100);
        frame = requestAnimationFrame(tick);
      };
      tick();
    }
    bar.addEventListener("animationstart", start);
    return () => {
      bar.removeEventListener("animationstart", start);
      cancelAnimationFrame(frame);
      node.textContent = rupee(income);
    };
  }, [income]);
  return (
    <span aria-label={rupee(income)}>
      <span aria-hidden="true" ref={amount}>
        {rupee(income)}
      </span>
    </span>
  );
}

type PaymentGroup = { guest: Row; bills: Row[] };
function PaymentDetails({
  card,
  beds,
  payments,
  onClose,
  onGuest,
  onCollect,
  paid,
}: {
  card: {
    label: string;
    icon: typeof CircleCheck;
    tone: string;
    badge: string;
    description: string;
    rows: PaymentGroup[];
  };
  beds: Row[];
  payments: Row[];
  onClose: () => void;
  onGuest: (id: string) => void;
  onCollect: (invoice: Row) => void;
  paid: (invoice: Row) => number;
}) {
  const { icon: Icon, tone, rows } = card;
  const settled = tone === "paid";
  const [term, setTerm] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = panel.current;
    if (
      element &&
      element.getBoundingClientRect().top > window.innerHeight / 2
    ) {
      element.scrollIntoView({
        block: "start",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    }
  }, []);
  const reversed = new Set(
    payments.filter((p) => p.amount < 0).map((p) => p.notes),
  );
  const latestByInvoice = new Map<string, Row>();
  for (const p of payments) {
    const last = latestByInvoice.get(p.invoice);
    if (
      p.amount > 0 &&
      !reversed.has(p.id) &&
      (!last || p.date > last.date || (p.date === last.date && p.at > last.at))
    )
      latestByInvoice.set(p.invoice, p);
  }
  const entries = rows.map(({ guest, bills }) => {
    const received = bills.reduce((sum, x) => sum + paid(x), 0);
    const billed = bills.reduce((sum, x) => sum + x.amount, 0);
    const latest = bills
      .flatMap((x) => latestByInvoice.get(x.id) ?? [])
      .sort(
        (a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at),
      )[0];
    return {
      guest,
      bills,
      received,
      billed,
      latest,
      amount: settled ? received : billed - received,
    };
  });
  const dateLabel = (date: string) =>
    localDate.format(new Date(date + "T00:00:00Z"));
  const locations = new Map(
    beds.map((b) => [
      b.id,
      [b.floor, "Room " + b.room, "Bed " + b.bed].filter(Boolean).join(" · "),
    ]),
  );
  const total = entries.reduce((sum, e) => sum + e.amount, 0);
  const visible = entries.filter(({ guest: g }) =>
    [g.name, locations.get(g.bed)]
      .join(" ")
      .toLowerCase()
      .includes(term.trim().toLowerCase()),
  );
  return (
    <div className={"payment-details " + tone} ref={panel}>
      <header>
        <div>
          <h2>
            <Icon aria-hidden="true" /> {card.label} <span>{rows.length}</span>
          </h2>
          <p>{card.description}</p>
        </div>
        <div className="payment-detail-total">
          {settled ? "Total settled" : "Outstanding"}
          <strong>{rupee(total)}</strong>
        </div>
        <button aria-label="Close payment details" onClick={onClose}>
          <X />
        </button>
      </header>
      {rows.length > 0 && (
        <div className="payment-detail-tools">
          <label>
            <Search aria-hidden="true" />
            <input
              type="search"
              aria-label="Search by name or room"
              placeholder="Search by name or room"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
          </label>
          <span>Select a guest to view their profile</span>
        </div>
      )}
      <div className="payment-detail-list">
        {visible.map(
          ({ guest: g, bills, amount, received, billed, latest }) => (
            <article key={bills[0].id}>
              <button className="payment-guest" onClick={() => onGuest(g.id)}>
                <GuestAvatar guest={g} size={40} />
                <span className="payment-detail-name">
                  {g.name}
                  <small>{locations.get(g.bed) || "No bed assigned"}</small>
                </span>
                <ChevronRight aria-hidden="true" />
                <span className="payment-detail-meta">
                  <span>
                    <Icon aria-hidden="true" />
                    {card.badge}
                  </span>
                  <b>{rupee(amount)}</b>
                </span>
                {settled && latest && (
                  <small className="payment-detail-date">
                    Last payment · {dateLabel(latest.date)} · {latest.method}
                  </small>
                )}
                {!settled && (
                  <small className="payment-detail-date">
                    {rupee(received)} paid of {rupee(billed)}
                  </small>
                )}
                {tone === "partial" && (
                  <progress
                    aria-label="Rent paid"
                    value={received}
                    max={billed}
                  />
                )}
              </button>
              {!settled &&
                bills.map((invoice) => (
                  <div className="invoice-action" key={invoice.id}>
                    <span>
                      Due {dateLabel(invoice.date)}
                      {bills.length > 1 && (
                        <b>{rupee(invoice.amount - paid(invoice))} left</b>
                      )}
                    </span>
                    <button onClick={() => onCollect(invoice)}>
                      Collect rent
                    </button>
                  </div>
                ))}
            </article>
          ),
        )}
        {!visible.length && (
          <p role="status">
            {rows.length
              ? "No guests match your search."
              : "No matching " +
                (tone === "today" || tone === "upcoming"
                  ? "invoices"
                  : "guests") +
                " for this property."}
          </p>
        )}
      </div>
    </div>
  );
}

function Workspace({
  mockRequests,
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
  const [preparing, setPreparing] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [mobileFloor, setMobileFloor] = useState("");
  const floorBar = useRef<HTMLDivElement>(null);
  const [roomFilter, setRoomFilter] = useState<RoomFilter | null>(null);
  const [requestView, showRequests] = useState<{
    ids: string[];
    initial: string;
  }>();
  const [expandedPayment, expandPayment] = useState("");
  function go(destination: string, filter: RoomFilter | null = null) {
    setRoomFilter(filter);
    setMobileFloor("");
    expandPayment("");
    setPage(destination);
  }
  const [page, setPage] = useState(tabs[0]),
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
    setPhoto(null);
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
  const [savedPhotos, setSavedPhotos] = useState<Record<string, string[]>>({});
  const [removedPhotos, setRemovedPhotos] = useState<string[]>([]);
  const removed = new Set(removedPhotos);
  for (const a of list("Audit"))
    if (a.name === "Room photo removed") removed.add(a.ref + ":" + a.notes);
  const galleryByBed = new Map<string, string[]>();
  for (const a of list("Audit")) {
    if (a.name !== "Room photo added" && a.name !== "Image updated") continue;
    const photos = galleryByBed.get(a.ref) ?? [];
    if (a.name === "Image updated") {
      if (photos[0] !== "legacy") photos.unshift("legacy");
    } else photos.push(a.id);
    galleryByBed.set(a.ref, photos);
  }
  const beds = local("Bed");
  const guestAt = (id: string) =>
    local("Guest").find((g) => g.bed === id && g.status !== "Left");
  const available = beds.filter(
    (x) => x.status === "Available" && !guestAt(x.id),
  );
  const addPropertyButton = (
    <button
      className="primary add-action"
      aria-label="Add property"
      title="Add property"
      onClick={() => open("Add property")}
    >
      <HousePlus aria-hidden="true" />
      <span>Add property</span>
    </button>
  );
  const location = (b?: Row) => (b ? [b.floor, b.room, b.bed].join(" / ") : "");
  const register = (b?: Row) =>
    open("Add guest", "", {
      bed: b?.id || "",
      date: day,
      rent: b ? String(b.rent / 100) : "",
      consent: "No",
    });
  const addGuestButton = (
    <button className="primary add-action" onClick={() => register()}>
      <UserRoundPlus aria-hidden="true" />
      Add guest
    </button>
  );
  const propertyPicker = (home = false) => (
    <div className="property-picker">
      <PropertyPicker
        properties={properties}
        value={property}
        onChange={(id) => {
          expandPayment("");
          select(id);
          setMobileFloor("");
          setRoomFilter(null);
        }}
      />
      {home ? (
        <div className="home-actions">
          {addGuestButton}
          {addPropertyButton}
        </div>
      ) : (
        addPropertyButton
      )}
    </div>
  );
  const picker = propertyPicker();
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
  const guestLabel = (x: Row) => {
    const guest = guests.find((g) => g.id === x.guest);
    return guest ? (
      <span className="guest-label">
        <GuestAvatar guest={guest} size={30} />
        {guest.name}
      </span>
    ) : (
      x.name
    );
  };
  const guestName = (x: Row) => guests.find((g) => g.id === x.guest)?.name;
  const collect = (x: Row) =>
    open("Collect rent", "", {
      guest: x.guest,
      invoice: x.id,
      amount: String(left(x) / 100),
      date: day,
      method: "UPI",
    });
  const requestButton = (options: Row[], title = "Request UPI") => {
    const first = options.find((i) => unpaid.includes(i)) ?? options[0];
    return (
      first && (
        <button
          className="manage-room-bed upi-launch"
          onClick={() =>
            showRequests({ ids: options.map((i) => i.id), initial: first.id })
          }
        >
          {title}
        </button>
      )
    );
  };
  const invoiceRows = (xs: Row[]) =>
    xs.length
      ? xs.map((x) => (
          <div className="row line" key={x.id}>
            <div>
              <b>{guestLabel(x)}</b>
              <small>
                {x.date} · {statusOf(x)} · {rupee(left(x))} left of{" "}
                {rupee(x.amount)}
              </small>
            </div>
            <div className="upi-tools">
              {requestButton(
                [x],
                unpaid.includes(x) ? "Request UPI" : "Invoice & links",
              )}
              {unpaid.includes(x) && (
                <button onClick={() => collect(x)}>Collect rent</button>
              )}
            </div>
          </div>
        ))
      : empty;
  const paymentProof = (p: Row) =>
    p.proofVersion && (
      <a
        className="payment-proof-link"
        href={"/api/v1/images?view=proof&id=" + encodeURIComponent(p.id)}
        target="_blank"
        rel="noopener noreferrer"
      >
        View payment proof
      </a>
    );
  const receipt = (x: Row) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          [
            user.name,
            x.requestId ? "Mock UPI payment receipt" : x.kind,
            x.invoice || "",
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
        <div className="line">
          <h2>Rent invoices</h2>
          {requestButton(unpaid, "UPI requests")}
        </div>
        {local("Reconciliation")
          .filter((r) => r.status === "Open")
          .map((r) => (
            <div className="line row" key={r.id}>
              Unapplied {rupee(r.amount)} · {guestName(r)}
              {requestButton(
                invoices.filter((i) => i.id === r.invoice),
                "Review",
              )}
            </div>
          ))}
        {local("PaymentRequest").length > 0 && (
          <details>
            <summary>
              Request history · {local("PaymentRequest").length}
            </summary>
            {local("PaymentRequest")
              .reverse()
              .map((r) => (
                <div className="line row" key={r.id}>
                  <div>
                    {guestLabel(r)}
                    <small>
                      {rupee(r.amount)} · {r.status} · {r.date}
                    </small>
                  </div>
                  {requestButton(
                    invoices.filter((i) => i.id === r.invoice),
                    "Details",
                  )}
                </div>
              ))}
          </details>
        )}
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
                {guestLabel(p)} · {rupee(p.amount)}
                <small>
                  {p.method} {p.date} {p.ref} {p.name}
                </small>
              </div>
              {paymentProof(p)}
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
  const addDeposit = (id: string) => open("Deposit", id, { method: "UPI" });
  const arrears = (g: Row) =>
    total(
      dueInvoices.filter((x) => x.guest === g.id),
      left,
    );
  const advance = (
    <SecurityDeposits
      guests={guests}
      beds={beds}
      deposits={local("Deposit")}
      settlements={local("Settlement")}
      rupee={rupee}
      onGuest={showGuest}
      onDeposit={addDeposit}
      onSettle={(id) => open("Settle", id)}
    />
  );
  const directoryBeds = new Map(beds.map((b) => [b.id, b]));
  const currentBed = current && directoryBeds.get(current.bed);
  const directoryBalances = new Map<string, number>();
  if (page === "Guests" && !current) {
    for (const invoice of dueInvoices)
      directoryBalances.set(
        invoice.guest,
        (directoryBalances.get(invoice.guest) ?? 0) + left(invoice),
      );
  }
  const directory =
    page === "Guests" && !current
      ? guests.map((guest) => ({ guest, bed: directoryBeds.get(guest.bed) }))
      : [];
  const matchesStatus = (g: Row, v: string) =>
    v === "All" || (v === "Active" ? g.status !== "Left" : v === g.status);
  const visibleGuests = directory.filter(
    ({ guest: g, bed }) =>
      matchesStatus(g, filter) &&
      [
        g.name,
        g.mobile,
        bed?.floor,
        bed && "Room " + bed.room,
        bed && "Bed " + bed.bed,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const guestBadge = (g: Row) => (
    <span className="resident-status" data-status={g.status}>
      {g.status === "Occupied"
        ? "Active"
        : g.status === "Left"
          ? "Checked out"
          : g.status}
    </span>
  );
  const guestList = (
    <>
      {picker}
      {current ? (
        <section className="resident-profile">
          <button className="resident-back" onClick={() => view("")}>
            <ArrowLeft />
            All guests
          </button>
          <div className="resident-banner">
            <GuestAvatar guest={current} size={64} />
            <div>
              <h2>{current.name}</h2>
              <span>
                {currentBed && (
                  <>
                    {" "}
                    {currentBed.floor} · Room {currentBed.room} · Bed{" "}
                    {currentBed.bed}
                  </>
                )}
              </span>
            </div>
            {guestBadge(current)}
          </div>
          <div className="resident-money">
            <div>
              Monthly rent<b>{rupee(current.rent)}</b>
            </div>
            <div>
              Outstanding
              <b data-owing={arrears(current) > 0}>{rupee(arrears(current))}</b>
            </div>
            <div>
              Deposit received
              <b>
                {rupee(held(current))}{" "}
                <small>of {rupee(current.advance)}</small>
              </b>
            </div>
          </div>
          <section className="card resident-info">
            <div className="resident-contacts">
              <a href={"tel:" + current.mobile}>
                <Phone />
                {current.mobile}
              </a>
              <span>Joined {current.date}</span>
              {current.status !== "Left" && (
                <span>Next due {due(current.date, day)}</span>
              )}
              {current.email && <span>{current.email}</span>}
              {current.contact && <span>Emergency · {current.contact}</span>}
              {current.end && <span>Departure · {current.end}</span>}
            </div>
            <Attachment
              key={current.id}
              target={current.id}
              guest={current.name}
              records={items.filter(
                (r) => r.kind === "Audit" && r.ref === current.id,
              )}
              onSaved={() => void send({ action: "read" })}
            />
            {current.status !== "Left" && (
              <div className="resident-actions">
                {button("Edit guest", current.id, {
                  name: current.name,
                  mobile: current.mobile,
                  email: current.email || "",
                  contact: current.contact || "",
                  consent: current.consent,
                })}
                {button("Transfer", current.id)}
                {held(current) < current.advance && (
                  <button
                    className="primary"
                    onClick={() => addDeposit(current.id)}
                  >
                    Add deposit
                  </button>
                )}
                {button("Checkout", current.id, {
                  date: day,
                  held: String(held(current) / 100),
                  arrears: String(arrears(current) / 100),
                })}
                {button("Notice", current.id, { end: current.end || "" })}
              </div>
            )}
          </section>
          <section className="card resident-ledger">
            <div className="line">
              <h2>Rent invoices</h2>
              {requestButton(
                invoices.filter((i) => i.guest === current.id),
                "Invoices & UPI history",
              )}
            </div>
            {unpaid.some((x) => x.guest === current.id) ? (
              invoiceRows(unpaid.filter((x) => x.guest === current.id))
            ) : (
              <small>No open rent invoices</small>
            )}
          </section>
          <section className="card resident-history">
            <h2>Guest history</h2>
            {items
              .filter((x) => x.guest === current.id)
              .reverse()
              .map((x) => (
                <div key={x.id} className="row">
                  <div>
                    <b>
                      {x.kind === "PaymentRequest" ? "UPI request" : x.kind}
                    </b>
                    <small>
                      {[x.date || x.at.slice(0, 10), x.name, x.status, x.method]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </div>
                  {x.amount ? <b>{rupee(x.amount)}</b> : null}
                  {paymentProof(x)}
                  {[
                    "Payment",
                    "Deposit",
                    "Refund",
                    "Settlement collection",
                  ].includes(x.kind) && (
                    <button onClick={() => receipt(x)}>Receipt</button>
                  )}
                </div>
              ))}
          </section>
        </section>
      ) : (
        <section className="resident-directory">
          <div className="resident-tools">
            <label>
              <Search aria-hidden="true" />
              <input
                type="search"
                aria-label="Search guests"
                placeholder="Search name, phone or room"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <button onClick={() => open("Import CSV", "", { property })}>
              <Upload aria-hidden="true" />
              Import CSV
            </button>
            {addGuestButton}
          </div>
          <div className="resident-tabs" role="group" aria-label="Guest status">
            {["Active", "Notice", "Left", "All"].map((v) => (
              <button
                key={v}
                aria-pressed={filter === v}
                onClick={() => choose(v)}
              >
                {v}
                <b>{guests.filter((g) => matchesStatus(g, v)).length}</b>
              </button>
            ))}
          </div>
          {!visibleGuests.length && (
            <div className="card muted" role="status">
              {guests.length
                ? "No matching guests. Try another search or status."
                : "Add your first guest or import a CSV."}
            </div>
          )}
          <div className="resident-grid">
            {visibleGuests.map(({ guest: g, bed }) => {
              const amount = directoryBalances.get(g.id) ?? 0;
              return (
                <button
                  className="resident-card"
                  key={g.id}
                  onClick={() => showGuest(g.id)}
                >
                  <span className="resident-name">
                    <GuestAvatar guest={g} size={46} />
                    <span>
                      <b>{g.name}</b>
                      <small>{g.mobile}</small>
                    </span>
                    <ChevronRight aria-hidden="true" />
                  </span>
                  <span className="resident-room">
                    <MapPin aria-hidden="true" />
                    {bed
                      ? bed.floor + " · Room " + bed.room + " · Bed " + bed.bed
                      : "Unassigned"}
                  </span>
                  <span className="resident-footer">
                    {guestBadge(g)}
                    <b data-owing={amount > 0}>
                      {amount > 0 ? rupee(amount) + " due" : "No dues"}
                    </b>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
  const counts = occupancy(beds, guests);
  const visibleBeds = roomFilter
    ? beds.filter((b) => counts.matches(b, roomFilter))
    : beds;
  const floors = Array.from(new Set(visibleBeds.map((b) => b.floor)));
  const floorIndex = Math.max(0, floors.indexOf(mobileFloor));
  const currentFloor = floors[floorIndex];
  function switchFloor(floor: string) {
    setMobileFloor(floor);
    const bar = floorBar.current;
    if (
      bar &&
      window.scrollY > 0 &&
      bar.getBoundingClientRect().top <=
        parseFloat(getComputedStyle(bar).top) + 1
    ) {
      bar.parentElement?.scrollIntoView({ block: "start" });
    }
  }
  const addRoomCard = (floor = "") => (
    <button
      className="add-room-card"
      aria-label={floor ? "Add room on " + floor : "Add room"}
      onClick={() => open("Add room", "", { property, floor, beds: "A" })}
    >
      <span>
        <Plus aria-hidden="true" />
      </span>
      Add room
      {floor && <small className="add-room-floor">{floor}</small>}
    </button>
  );
  const manageBed = (bed: Row) =>
    open("Bed status", bed.id, { status: bed.status });
  const managedBed =
    modal === "Bed status" ? beds.find((b) => b.id === form.id) : undefined;
  const roomOptions = managedBed
    ? beds.filter(
        (b) =>
          b.floor === managedBed.floor &&
          b.room === managedBed.room &&
          !guestAt(b.id),
      )
    : [];
  const rooms = (
    <>
      {picker}
      {roomFilter && (
        <div className="line room-filter">
          <strong>{roomFilters[roomFilter]}</strong>
          <button onClick={() => setRoomFilter(null)}>Show all rooms</button>
        </div>
      )}
      {roomFilter && !visibleBeds.length && (
        <p role="status">No rooms match this filter.</p>
      )}
      {!visibleBeds.length && addRoomCard()}
      <div className="room-floors">
        {floors.length > 0 && (
          <div className="floor-bar" ref={floorBar}>
            <button
              aria-label="Previous floor"
              disabled={floorIndex === 0}
              onClick={() => switchFloor(floors[floorIndex - 1])}
            >
              <ChevronLeft />
            </button>
            <PropertyPicker
              floor
              value={currentFloor}
              onChange={switchFloor}
              properties={floors.map((floor) => {
                const n = new Set(
                  visibleBeds
                    .filter((b) => b.floor === floor)
                    .map((b) => b.room),
                ).size;
                return {
                  id: floor,
                  name: floor,
                  optionLabel:
                    floor + " · " + n + (n === 1 ? " room" : " rooms"),
                };
              })}
            />
            <button
              aria-label="Next floor"
              disabled={floorIndex === floors.length - 1}
              onClick={() => switchFloor(floors[floorIndex + 1])}
            >
              <ChevronRight />
            </button>
          </div>
        )}
        {floors.length > 0 && (
          <div className="room-view" role="group" aria-label="Room view">
            <button aria-pressed={!mode} onClick={() => toggle(false)}>
              <BedDouble aria-hidden="true" />
              Occupancy
            </button>
            <button aria-pressed={mode} onClick={() => toggle(true)}>
              <Wallet aria-hidden="true" />
              Rent status
            </button>
          </div>
        )}
        {floors.map((floor) => {
          const group = visibleBeds.filter((b) => b.floor === floor);
          const roomNames = Array.from(new Set(group.map((b) => b.room)));
          const freeCount = group.filter(
            (b) => b.status === "Available" && !guestAt(b.id),
          ).length;
          return (
            <section
              key={floor}
              className="room-floor"
              data-current={floor === currentFloor}
            >
              <h2>{floor}</h2>
              <div className="floor-count" aria-live="polite">
                {roomNames.length} {roomNames.length === 1 ? "room" : "rooms"} ·{" "}
                {freeCount} {freeCount === 1 ? "bed" : "beds"} available
              </div>
              <div className="grid">
                {roomNames.map((room) => {
                  const roomBeds = group.filter((b) => b.room === room);
                  const freeBeds = roomBeds.filter((b) => !guestAt(b.id));
                  const firstFree = freeBeds[0];
                  const availableCount = freeBeds.filter(
                    (b) => b.status === "Available",
                  ).length;
                  const used = roomBeds.length - freeBeds.length;
                  // A filter can hide the bed that stores the room's photo.
                  const allRoomBeds = beds.filter(
                    (b) => b.floor === floor && b.room === room,
                  );
                  const target = allRoomBeds[0].id;
                  const photos = allRoomBeds.flatMap(({ id }) =>
                    Array.from(
                      new Set([
                        ...(galleryByBed.get(id) ?? []),
                        ...(savedPhotos[id] ?? []),
                      ]),
                    )
                      .filter((photo) => !removed.has(id + ":" + photo))
                      .map(
                        (photo) =>
                          "/api/v1/images?id=" +
                          encodeURIComponent(id) +
                          (photo === "legacy"
                            ? ""
                            : "&view=room&photo=" + encodeURIComponent(photo)),
                      ),
                  );
                  return (
                    <div className="card room-card" key={room}>
                      <RoomPhoto
                        key={target}
                        room={room}
                        target={target}
                        photos={photos}
                        onRemove={(bed, photo) =>
                          setRemovedPhotos((prev) => [
                            ...prev,
                            bed + ":" + photo,
                          ])
                        }
                        onSave={(id) =>
                          setSavedPhotos((prev) => ({
                            ...prev,
                            [target]: [...(prev[target] ?? []), id],
                          }))
                        }
                      >
                        <div className="room-heading">
                          <h2>
                            <DoorOpen aria-hidden="true" />
                            Room {room}
                          </h2>
                          <div>
                            <b>{rupee(roomBeds[0].rent)}</b>
                            <small>per bed / month</small>
                          </div>
                        </div>
                      </RoomPhoto>
                      <div className="room-info">
                        <span>{roomBeds[0].notes}</span>
                        <b data-open={availableCount > 0}>
                          {availableCount
                            ? availableCount + " available"
                            : firstFree
                              ? "No vacancies"
                              : "Full"}
                        </b>
                      </div>
                      <div className="room-usage">
                        <span>
                          {used} of {roomBeds.length} occupied
                        </span>
                        <progress
                          aria-label={"Room " + room + " occupancy"}
                          value={used}
                          max={roomBeds.length}
                        />
                      </div>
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
                                    : manageBed(b)
                              }
                            >
                              <span className="bed-picture" aria-hidden="true">
                                {g ? (
                                  <GuestAvatar guest={g} size={96} fillTile />
                                ) : status === "Maintenance" ? (
                                  <Wrench aria-hidden="true" />
                                ) : status === "Reserved" ? (
                                  <CalendarClock aria-hidden="true" />
                                ) : (
                                  <BedDouble aria-hidden="true" />
                                )}
                              </span>
                              <span className="bed-details">
                                <b>Bed {b.bed}</b>
                                <small>{status}</small>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="room-actions">
                        {requestButton(
                          unpaid.filter((i) =>
                            roomBeds.some((b) => guestAt(b.id)?.id === i.guest),
                          ),
                          "UPI requests",
                        )}
                        <button
                          className="manage-room-bed"
                          disabled={!firstFree}
                          onClick={() => firstFree && manageBed(firstFree)}
                        >
                          <SlidersHorizontal aria-hidden="true" />
                          {firstFree ? "Manage bed" : "All occupied"}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {addRoomCard(floor)}
              </div>
            </section>
          );
        })}
      </div>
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
              {r.date} · {guestLabel(r)} · {r.channel} · {r.name} · {r.status}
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
            {x.date} · {x.kind} · {guestLabel(x)}{" "}
            {x.notes?.length < 60 ? x.notes : ""}
            <b>{rupee(x.amount)}</b>
          </div>
        ))}
      </section>
    </>
  );
  const groups: Record<string, PaymentGroup[]> = {
    paid: [],
    unpaid: [],
    partial: [],
    overdue: [],
    today: [],
    upcoming: [],
  };
  for (const guest of active) {
    const bills = invoices
      .filter((x) => x.guest === guest.id)
      .sort((a, b) => a.date.localeCompare(b.date));
    const due = bills.filter((x) => x.date <= day);
    const pending = due.filter((x) => left(x) > 0);
    if (due.length && !pending.length) groups.paid.push({ guest, bills: due });
    const matches = {
      unpaid: pending.filter((x) => !paid(x)),
      partial: pending.filter((x) => paid(x) > 0),
      overdue: pending.filter((x) => x.date < day),
    };
    for (const [tone, matching] of Object.entries(matches)) {
      if (matching.length) groups[tone].push({ guest, bills: matching });
    }
    for (const invoice of bills) {
      if (invoice.date >= day && left(invoice) > 0)
        groups[invoice.date === day ? "today" : "upcoming"].push({
          guest,
          bills: [invoice],
        });
    }
  }
  groups.upcoming.sort((a, b) =>
    a.bills[0].date.localeCompare(b.bills[0].date),
  );
  const paymentCards = [
    {
      label: "Paid guests",
      icon: CircleCheck,
      tone: "paid",
      rows: groups.paid,
      badge: "Settled",
      description: "Guests who have paid all invoices due through today.",
    },
    {
      label: "Unpaid guests",
      icon: CircleDashed,
      tone: "unpaid",
      rows: groups.unpaid,
      badge: "Unpaid",
      description: "Invoices due through today with no payment received.",
    },
    {
      label: "Partial payments",
      icon: PieChart,
      tone: "partial",
      rows: groups.partial,
      badge: "Balance",
      description:
        "Guests with a partial payment on an invoice due through today.",
    },
    {
      label: "Overdue guests",
      icon: CircleAlert,
      tone: "overdue",
      rows: groups.overdue,
      badge: "Overdue",
      description: "Guests with an outstanding balance from before today.",
    },
    {
      label: "Due today",
      icon: Clock3,
      tone: "today",
      rows: groups.today,
      badge: "Due today",
      description: "Outstanding invoices due today.",
    },
    {
      label: "Upcoming",
      icon: CalendarDays,
      tone: "upcoming",
      rows: groups.upcoming,
      badge: "Upcoming",
      description: "Outstanding invoices due after today.",
    },
  ];
  const detail = paymentCards.find((card) => card.tone === expandedPayment);
  const income = total(
    payments.filter(
      (x) =>
        x.date.startsWith(day.slice(0, 7)) && x.method !== "Deposit offset",
    ),
  );
  const expected = total(monthly);
  const settled = total(monthly, paid);
  const collectionRate = expected ? Math.round((100 * settled) / expected) : 0;
  const rentBar = useRef<HTMLProgressElement>(null);
  const rentIntroPlayed = useRef(false);
  useEffect(() => {
    const bar = rentBar.current;
    if (!bar || rentIntroPlayed.current) return;
    rentIntroPlayed.current = true;
    bar.classList.add("rent-intro");
    bar.addEventListener(
      "animationend",
      () => bar.classList.remove("rent-intro"),
      { once: true },
    );
  }, [page, property]);
  const home = (
    <>
      {propertyPicker(true)}
      <div className="property-summary">
        <section className="rent-summary">
          <div className="rent-title">
            <Wallet aria-hidden="true" /> <span>Rent collected this month</span>
          </div>
          <strong>
            <RentAmount income={income} />
          </strong>
          <div className="rent-progress">
            <div>
              <b>This month’s invoices</b>
              <b>{expected ? collectionRate + "%" : "—"}</b>
            </div>
            <div className="rent-track">
              <progress
                ref={rentBar}
                aria-label="This month’s invoices paid"
                max={expected || 1}
                value={settled}
              />
            </div>
            <span>
              {expected ? (
                <>
                  <RentAmount income={settled} /> paid of {rupee(expected)}
                </>
              ) : (
                "No invoices this month"
              )}
            </span>
          </div>
          <div className="rent-balance">
            <span>Outstanding · all periods</span>
            <b>{rupee(total(dueInvoices, left))}</b>
          </div>
        </section>
        <OccupancyPanel
          counts={counts}
          onRooms={(filter) => {
            toggle(false);
            go("Rooms", filter);
          }}
          guestCount={active.length}
        />
      </div>
      <section className="payment-overview" aria-label="Rent payment status">
        <div className="payment-cards">
          {paymentCards.map(({ label, icon: Icon, tone, rows }) => (
            <button
              key={tone}
              className={tone}
              aria-expanded={expandedPayment === tone}
              aria-controls="payment-details"
              onClick={() =>
                expandPayment(expandedPayment === tone ? "" : tone)
              }
            >
              <Icon aria-hidden="true" />
              <b>{rows.length}</b>
              <ChevronDown aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div id="payment-details" hidden={!detail}>
          {detail && (
            <PaymentDetails
              key={property + detail.tone}
              card={detail}
              beds={beds}
              payments={payments}
              paid={paid}
              onClose={() => expandPayment("")}
              onGuest={showGuest}
              onCollect={collect}
            />
          )}
        </div>
      </section>
      <RentCollections
        online={providers.payments}
        guests={guests}
        beds={beds}
        invoices={invoices}
        onGuest={showGuest}
        payments={payments}
        day={day}
        rupee={rupee}
      />
      {advance}
      <NeedsAttention
        onRequest={(invoice) =>
          showRequests({ ids: [invoice.id], initial: invoice.id })
        }
        invoices={unpaid}
        guests={active}
        beds={beds}
        day={day}
        left={left}
        rupee={rupee}
        onGuest={showGuest}
        onCollect={collect}
      />
    </>
  );
  const owner = !property ? (
    <section className="card">
      <h2>Set up your first property</h2>
      {addPropertyButton}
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
    Checkout: [
      "damage:Damage (₹):number:optional",
      "other:Other deductions (₹):number:optional",
    ],
    Settle: [method],
    Reverse: ["reason:Reason for reversal"],
    "Add guest": steps[step],

    "Edit guest": personal,
    Notice: ["end:Expected departure:date"],
    "Add property": ["name:Property name"],
  };
  const guestAction = guestActions[modal];
  const ActionIcon = guestAction?.icon;
  const editing = modal === "Edit guest";
  const controls = forms[modal] || [];
  const collecting = modal === "Collect rent";
  const depositing = modal === "Deposit";
  const depositGuest = depositing
    ? active.find((g) => g.id === form.id)
    : undefined;
  const received = depositGuest ? held(depositGuest) : 0;
  const outstanding = (depositGuest?.advance ?? 0) - received;
  const remaining = outstanding - Math.round(Number(form.amount || 0) * 100);
  const addingGuest = modal === "Add guest";
  const addingRoom = modal === "Add room";
  const addingProperty = modal === "Add property";
  return (
    <>
      <header className="workspace-header">
        {brand}
        <div className="business-title">
          <b title={user.name}>{user.name}</b>
          <DashboardClock />
        </div>
        <ProfileMenu
          name={user.name}
          role={admin ? "Platform admin" : "PG owner"}
          onSignOut={() => send({ action: "logout" })}
        />
      </header>
      <div className="shell">
        <div className="sidebar">
          <nav aria-label="Main navigation">
            {tabs.map((t, i) => {
              const Icon =
                [House, BedDouble, Users, Wallet, Menu][i] || ArrowRight;
              return (
                <button
                  key={t}
                  aria-current={page === t ? "page" : undefined}
                  className={page === t ? "active" : ""}
                  onClick={() => go(t)}
                >
                  <Icon />
                  {t}
                </button>
              );
            })}
          </nav>
        </div>
        <div
          key={`${page}:${property ?? ""}`}
          className="stack"
          role="region"
          aria-label={page}
        >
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
      {requestView && (
        <Requests
          initial={requestView.initial}
          invoices={invoices.filter((i) => requestView.ids.includes(i.id))}
          guests={guests}
          left={left}
          records={items}
          mock={mockRequests}
          send={send}
          message={message}
          close={() => showRequests(undefined)}
          receipt={receipt}
        />
      )}
      {modal && (
        <dialog
          aria-label={
            depositing ? "Add deposit" : managedBed ? "Manage bed" : modal
          }
          className={
            guestAction
              ? "entry-dialog room-dialog stay-dialog"
              : addingRoom || managedBed
                ? "entry-dialog room-dialog"
                : collecting || depositing
                  ? "entry-dialog collect-dialog"
                  : addingProperty
                    ? "entry-dialog property-dialog"
                    : addingGuest
                      ? "entry-dialog guest-dialog"
                      : undefined
          }
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={() => show("")}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (modal === "Add guest" && step < 2) {
                e.currentTarget.closest("dialog")?.scrollTo(0, 0);
                next(step + 1);
                return;
              }
              lock(true);
              const ok = await send(form, photo ?? undefined);
              lock(false);
              if (ok) {
                if (modal === "Ask") {
                  open("Ask");
                  return;
                }
                if (modal === "Add room") {
                  select(form.property);
                  setMobileFloor(form.floor.trim());
                  setRoomFilter(null);
                }
                setPhoto(null);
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
            {guestAction ||
            managedBed ||
            addingRoom ||
            addingProperty ||
            addingGuest ||
            collecting ||
            depositing ? (
              <header className="entry-heading">
                <div>
                  {ActionIcon ? (
                    <ActionIcon aria-hidden="true" />
                  ) : managedBed ? (
                    <SlidersHorizontal aria-hidden="true" />
                  ) : addingRoom ? (
                    <DoorOpen aria-hidden="true" />
                  ) : depositing ? (
                    <ShieldCheck aria-hidden="true" />
                  ) : collecting ? (
                    <Wallet aria-hidden="true" />
                  ) : addingProperty ? (
                    <HousePlus aria-hidden="true" />
                  ) : (
                    <UserRoundPlus aria-hidden="true" />
                  )}
                  <div>
                    <h2>
                      {managedBed
                        ? "Manage bed"
                        : depositing
                          ? "Add deposit"
                          : modal}
                    </h2>
                    <span>
                      {guestAction
                        ? current?.name
                        : managedBed
                          ? managedBed.floor + " · Room " + managedBed.room
                          : addingProperty
                            ? "You can add rooms and beds later."
                            : properties.find(
                                (p) =>
                                  p.id ===
                                  (addingRoom ? form.property : property),
                              )?.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={() => show("")}
                  >
                    <X />
                  </button>
                </div>
                {addingGuest && (
                  <ol aria-label="Registration progress" aria-live="polite">
                    {["Details", "Bed", "Payment"].map((label, i) => (
                      <li
                        key={label}
                        aria-current={step === i ? "step" : undefined}
                        className={step > i ? "completed" : undefined}
                      >
                        <span>
                          {step > i ? <Check aria-hidden="true" /> : i + 1}
                        </span>
                        {label}
                      </li>
                    ))}
                  </ol>
                )}
              </header>
            ) : (
              <h2>{managedBed ? "Manage bed" : modal}</h2>
            )}
            {addingRoom && (
              <RoomFields
                form={form}
                fill={fill}
                properties={properties}
                beds={list("Bed")}
              />
            )}
            {managedBed && (
              <>
                <fieldset className="bed-select">
                  <legend>Choose a bed</legend>
                  <div>
                    {roomOptions.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        aria-pressed={managedBed.id === b.id}
                        disabled={saving}
                        onClick={() =>
                          fill({ ...form, id: b.id, status: b.status })
                        }
                      >
                        <b>Bed {b.bed}</b>
                        <small data-bed-state={b.status}>{b.status}</small>
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="bed-state">
                  <legend>Status for bed {managedBed.bed}</legend>
                  {(
                    [
                      ["Available", "Ready to assign to a guest", CircleCheck],
                      ["Reserved", "Hold for an upcoming stay", CalendarClock],
                      [
                        "Maintenance",
                        "Block assignments during repairs",
                        Wrench,
                      ],
                    ] as const
                  ).map(([status, hint, Icon]) => (
                    <label key={status} data-bed-state={status}>
                      <Icon aria-hidden="true" />
                      <span>
                        {status}
                        <small>{hint}</small>
                      </span>
                      <input
                        type="radio"
                        name="status"
                        aria-label={status}
                        checked={form.status === status}
                        disabled={saving}
                        onChange={() => fill({ ...form, status })}
                      />
                    </label>
                  ))}
                </fieldset>
              </>
            )}
            {guestAction && !editing && current && (
              <div className="stay-location">
                <GuestAvatar guest={current} size={40} />
                <div>
                  <b>
                    {currentBed
                      ? "Room " + currentBed.room + " · Bed " + currentBed.bed
                      : current.name}
                  </b>
                  <small>
                    {currentBed?.floor} · {rupee(current.rent)} / month
                  </small>
                </div>
              </div>
            )}
            {modal === "Transfer" && (
              <TransferBeds available={available} form={form} fill={fill} />
            )}
            {modal === "Checkout" && (
              <div className="stay-date">
                <CalendarDays aria-hidden="true" />
                Checkout today <b>{form.date}</b>
              </div>
            )}
            {((addingGuest && step === 0) || editing) && (
              <PhotoPicker
                file={photo}
                onChange={setPhoto}
                guest={addingGuest ? undefined : current}
              />
            )}
            {addingGuest && step === 1 && !available.length && (
              <p role="status">
                No beds are available. Free up a bed or add a room before
                registering a guest.
              </p>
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
              !collecting &&
              !depositing &&
              !guestAction &&
              !managedBed &&
              !addingRoom &&
              !controls.length && (
                <p>
                  Confirm this action for{" "}
                  {businesses.find((b) => b.id === form.id)?.name ||
                    "this record"}
                  ?
                </p>
              )
            )}
            {depositGuest && (
              <>
                <div className="rent-recipient">
                  <GuestAvatar guest={depositGuest} size={44} />
                  <div>
                    <b>{depositGuest.name}</b>
                    <small>
                      {location(beds.find((b) => b.id === depositGuest.bed))}
                    </small>
                  </div>
                  <div>
                    <small>Balance due</small>
                    <b>{rupee(outstanding)}</b>
                  </div>
                </div>
                <div className="deposit-progress">
                  <div>
                    <span>
                      Received <b>{rupee(received)}</b>
                    </span>
                    <span>
                      Expected <b>{rupee(depositGuest.advance)}</b>
                    </span>
                  </div>
                  <progress
                    aria-label="Deposit received"
                    value={received}
                    max={depositGuest.advance || 1}
                  />
                </div>
                <div>
                  <label htmlFor="deposit-amount">Deposit amount (₹)</label>
                  <div className="deposit-input">
                    <input
                      id="deposit-amount"
                      type="number"
                      inputMode="decimal"
                      placeholder="Enter amount"
                      required
                      min="0.01"
                      max={outstanding / 100}
                      step="0.01"
                      value={form.amount || ""}
                      onChange={(e) =>
                        fill({ ...form, amount: e.target.value })
                      }
                    />
                    <button
                      type="button"
                      onClick={() =>
                        fill({ ...form, amount: String(outstanding / 100) })
                      }
                    >
                      Full balance
                    </button>
                  </div>
                </div>
                <PaymentMethods form={form} fill={fill} />
                <div
                  className="rent-remainder"
                  data-invalid={remaining < 0}
                  aria-live="polite"
                >
                  {remaining < 0
                    ? "Amount exceeds the balance"
                    : "Balance after deposit"}
                  <b>{rupee(Math.abs(remaining))}</b>
                </div>
              </>
            )}
            {collecting && (
              <CollectRent
                photo={photo}
                setPhoto={setPhoto}
                setPreparing={setPreparing}
                form={form}
                fill={fill}
                invoices={unpaid
                  .filter((i) => i.guest === form.guest)
                  .sort((a, b) => a.date.localeCompare(b.date))}
                guest={active.find((g) => g.id === form.guest)}
                beds={beds}
                day={day}
                online={providers.payments}
                left={left}
                rupee={rupee}
              />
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
                <label
                  key={key}
                  className={
                    (guestAction && (key === "end" || key === "consent")) ||
                    (addingGuest && (key === "bed" || key === "method"))
                      ? "guest-wide"
                      : undefined
                  }
                >
                  {title}
                  {(addingGuest || guestAction) && optional && (
                    <span className="guest-optional"> (optional)</span>
                  )}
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
                      placeholder={
                        addingProperty
                          ? "e.g. Sunrise Residency"
                          : modal === "Checkout"
                            ? "0.00"
                            : undefined
                      }
                      maxLength={addingProperty ? 100 : undefined}
                      type={
                        (addingGuest || editing) &&
                        (key === "mobile" || key === "contact")
                          ? "tel"
                          : type
                      }
                      step={type === "number" ? ".01" : undefined}
                      min={
                        modal === "Notice"
                          ? day
                          : type === "number"
                            ? 0
                            : undefined
                      }
                    />
                  )}
                </label>
              );
            })}
            {modal === "Checkout" && (
              <CheckoutSummary form={form} rupee={rupee} />
            )}
            {modal === "Notice" && (
              <p className="stay-hint">
                The bed stays occupied until you complete checkout. You can
                update the departure date later.
              </p>
            )}
            {modal === "Add guest" && step === 2 && (
              <p className="guest-balance">
                Pending advance ₹
                {Number(form.advance || 0) - Number(form.received || 0)} ·
                Pending rent ₹{Number(form.rent || 0) - Number(form.first || 0)}
              </p>
            )}
            {message && <p role="alert">{message}</p>}
            <div className="line">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.closest("dialog")?.scrollTo(0, 0);
                  if (step) next(step - 1);
                  else show("");
                }}
              >
                {step ? "Back" : "Cancel"}
              </button>
              <button
                className="primary"
                disabled={
                  saving ||
                  preparing ||
                  (depositing &&
                    (!depositGuest || outstanding <= 0 || remaining < 0)) ||
                  (!!managedBed &&
                    (managedBed.status === form.status ||
                      !roomOptions.includes(managedBed))) ||
                  (modal === "Transfer" &&
                    !available.some((b) => b.id === form.bed)) ||
                  (addingGuest && step === 1 && !available.length)
                }
              >
                {saving
                  ? "Working…"
                  : guestAction
                    ? guestAction.submit
                    : modal === "Add guest" && step < 2
                      ? "Next"
                      : depositing
                        ? "Save deposit"
                        : collecting
                          ? "Record payment"
                          : addingProperty
                            ? "Add property"
                            : addingRoom
                              ? "Add room"
                              : managedBed
                                ? "Save status"
                                : "Confirm"}
                {guestAction || managedBed ? (
                  <Check />
                ) : addingRoom ? (
                  <Plus />
                ) : (
                  !addingProperty && <ArrowRight />
                )}
              </button>
            </div>
          </form>
        </dialog>
      )}
      {toast && <aside role="status">{toast}</aside>}
    </>
  );
}
