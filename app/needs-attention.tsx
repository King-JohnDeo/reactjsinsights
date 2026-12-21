import { useState } from "react";
import {
  BellRing,
  CalendarDays,
  CircleAlert,
  ArrowDownWideNarrow,
  Wallet,
  Link2,
  ChevronRight,
  Clock3,
  Search,
  CircleCheck,
} from "lucide-react";
import type { Row } from "@/server/db";
import { GuestAvatar } from "./guest-avatar";

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export default function NeedsAttention({
  invoices,
  guests,
  beds,
  day,
  left,
  rupee,
  onGuest,
  onCollect,
  onRequest,
}: {
  invoices: Row[];
  guests: Row[];
  beds: Row[];
  day: string;
  left: (invoice: Row) => number;
  rupee: (amount: number) => string;
  onGuest: (id: string) => void;
  onRequest: (invoice: Row) => void;
  onCollect: (invoice: Row) => void;
}) {
  const [filter, setFilter] = useState("All");
  const [highest, setHighest] = useState(false);
  const [query, setQuery] = useState("");
  const people = new Map(guests.map((g) => [g.id, g]));
  const locations = new Map(
    beds.map((b) => [
      b.id,
      [b.floor, "Room " + b.room, "Bed " + b.bed].filter(Boolean).join(" · "),
    ]),
  );
  const rows = invoices
    .filter((i) => i.date <= day)
    .map((invoice) => {
      const guest = people.get(invoice.guest);
      const location = guest && locations.get(guest.bed);
      const balance = left(invoice);
      const days = (Date.parse(day) - Date.parse(invoice.date)) / 86400000;
      return { invoice, guest, location, balance, days };
    })
    .sort((a, b) =>
      highest
        ? b.balance - a.balance || b.days - a.days
        : b.days - a.days || b.balance - a.balance,
    );
  const overdue = rows.filter((r) => r.days > 0);
  const today = rows.filter((r) => r.days === 0);
  const total = (entries: typeof rows) =>
    entries.reduce((sum, r) => sum + r.balance, 0);
  const filters = [
    ["All", rows, Wallet],
    ["Overdue", overdue, CircleAlert],
    ["Due today", today, CalendarDays],
  ] as const;
  const visible = rows.filter(
    ({ days, guest, location }) =>
      (filter === "All" || filter === (days ? "Overdue" : "Due today")) &&
      [guest?.name, location]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <section className="attention" aria-label="Needs attention">
      <div className="attention-head">
        <div>
          <h2>
            <BellRing aria-hidden="true" />
            Needs attention
          </h2>
          <span>Unpaid rent through today</span>
        </div>
        {rows.length > 0 && (
          <button
            className="attention-sort"
            onClick={() => setHighest(!highest)}
          >
            <ArrowDownWideNarrow aria-hidden="true" />
            {highest ? "Highest due" : "Oldest first"}
          </button>
        )}
      </div>
      {rows.length > 0 && (
        <>
          <div
            className="attention-filters"
            role="group"
            aria-label="Invoice due date"
          >
            {filters.map(([name, entries, Icon]) => (
              <button
                key={name}
                data-filter={name}
                aria-pressed={filter === name}
                onClick={() => setFilter(name)}
              >
                <span>
                  <Icon aria-hidden="true" />
                  {name}
                  <b>{entries.length}</b>
                </span>
                <strong>{rupee(total(entries))}</strong>
              </button>
            ))}
          </div>
          <div className="attention-tools">
            <label>
              <Search aria-hidden="true" />
              <input
                type="search"
                aria-label="Search outstanding rent by name or room"
                placeholder="Search by name or room"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <span aria-live="polite">
              {visible.length} {visible.length === 1 ? "invoice" : "invoices"} ·{" "}
              <b>{rupee(total(visible))} due</b>
            </span>
          </div>
        </>
      )}
      <div className="attention-list">
        {visible.map(({ invoice, guest, location, balance, days }) => (
          <article key={invoice.id} data-today={!days}>
            <button
              className="deposit-person"
              disabled={!guest}
              onClick={() => guest && onGuest(guest.id)}
            >
              <GuestAvatar guest={guest} size={40} />
              <span>
                {guest?.name ?? "Guest unavailable"}
                <small>{location}</small>
              </span>
              <ChevronRight aria-hidden="true" />
            </button>
            <div className="attention-date">
              <span data-today={!days}>
                <Clock3 aria-hidden="true" />
                {days
                  ? days + (days === 1 ? " day" : " days") + " overdue"
                  : "Due today"}
              </span>
              <small>Due {dateFormat.format(new Date(invoice.date))}</small>
            </div>
            <div className="attention-amount">
              <b>{rupee(balance)} due</b>
              <small>
                {balance === invoice.amount
                  ? "No payment yet"
                  : rupee(invoice.amount - balance) +
                    " paid of " +
                    rupee(invoice.amount)}
              </small>
              {balance < invoice.amount && (
                <progress
                  aria-label="Rent paid"
                  max={invoice.amount}
                  value={invoice.amount - balance}
                />
              )}
            </div>
            <div className="attention-actions">
              <button onClick={() => onRequest(invoice)}>
                <Link2 aria-hidden="true" />
                UPI request
              </button>
              <button className="primary" onClick={() => onCollect(invoice)}>
                Collect rent
              </button>
            </div>
          </article>
        ))}
        {!visible.length && (
          <div className="attention-empty" role="status">
            {!rows.length ? (
              <>
                <CircleCheck aria-hidden="true" />
                All rent due through today is paid.
              </>
            ) : (
              <>
                No matching invoices.
                <button
                  onClick={() => {
                    setFilter("All");
                    setQuery("");
                  }}
                >
                  Show all invoices
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
