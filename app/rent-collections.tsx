import { GuestAvatar } from "./guest-avatar";
import { useState, useRef, useEffect } from "react";
import {
  ChartColumn,
  CalendarDays,
  RotateCcw,
  Smartphone,
  Banknote,
  Landmark,
  Globe,
  Wallet,
  ChevronRight,
  ChevronLeft,
  Check,
  X,
} from "lucide-react";
import type { Row } from "@/server/db";

const shortMonth = new Intl.DateTimeFormat("en-IN", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const longMonth = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export default function RentCollections({
  payments,
  guests,
  beds,
  invoices,
  onGuest,
  online,
  day,
  rupee,
}: {
  payments: Row[];
  guests: Row[];
  beds: Row[];
  invoices: Row[];
  onGuest: (id: string) => void;
  online: boolean;
  day: string;
  rupee: (amount: number) => string;
}) {
  const [range, setRange] = useState(6);
  const [end, setEnd] = useState(0);
  const [offset, select] = useState(0);
  const [filter, filterBy] = useState("");
  const icons = new Map([
    ["UPI", Smartphone],
    ["Cash", Banknote],
    ["Bank transfer", Landmark],
    ["Online", Globe],
  ]);
  const methods = new Set(["UPI", "Cash", "Bank transfer"]);
  if (online) methods.add("Online");
  const months = Array.from({ length: range }, (_, i) => {
    const date = new Date(day.slice(0, 7) + "-01T00:00:00Z");
    date.setUTCMonth(date.getUTCMonth() - end - i);
    return {
      key: date.toISOString().slice(0, 7),
      label: shortMonth.format(date),
      title: date.toLocaleDateString("en-IN", {
        month: "long",
        timeZone: "UTC",
      }),
      name: longMonth.format(date),
      value: 0,
      amounts: new Map<string, number>(),
    };
  });
  const current = months[offset];
  const records: Row[] = [];
  for (const payment of payments) {
    if (payment.method === "Deposit offset") continue;
    const method = payment.method || "Other";
    methods.add(method);
    const month = months.find((m) => payment.date.startsWith(m.key));
    if (!month) continue;
    month.amounts.set(
      method,
      (month.amounts.get(method) ?? 0) + payment.amount,
    );
    if (!filter || method === filter) {
      month.value += payment.amount;
      if (month === current) records.push(payment);
    }
  }
  const max = Math.max(1, ...months.map((m) => Math.abs(m.value)));
  const total = months.reduce((sum, m) => sum + m.value, 0);
  const breakdown = Array.from(methods, (method) => ({
    method,
    Icon: icons.get(method) ?? Wallet,
    value: current.amounts.get(method) ?? 0,
  }));
  const net = breakdown.reduce((sum, m) => sum + m.value, 0);
  const showShares = net > 0 && breakdown.every((m) => m.value >= 0);
  return (
    <section className="collections card" aria-label="Rent collections">
      <div className="collection-head">
        <h2>
          <ChartColumn aria-hidden="true" />
          Rent collections
        </h2>
        <span className="collection-total" aria-live="polite">
          {range}-month total <b>{rupee(total)}</b>
        </span>
        <div role="group" aria-label="Months to display">
          {[3, 6, 12].map((n) => (
            <button
              key={n}
              aria-pressed={range === n}
              onClick={() => {
                setRange(n);
                const selected = end + offset;
                setEnd(Math.floor(selected / n) * n);
                select(selected % n);
              }}
            >
              {n} months
            </button>
          ))}
        </div>
      </div>
      <div className="collection-body">
        <div className="month-picker">
          <div className="month-navigation">
            <button
              aria-label="Previous months"
              onClick={() => {
                setEnd(end + range);
                select(0);
              }}
            >
              <ChevronLeft />
            </button>
            <span aria-live="polite">
              {months[range - 1].label} – {months[0].label}
            </span>
            <button
              disabled={!end}
              aria-label="Next months"
              onClick={() => {
                setEnd(Math.max(0, end - range));
                select(0);
              }}
            >
              <ChevronRight />
            </button>
          </div>
          <div
            className="collection-bars"
            role="group"
            aria-label="Select a month for payment details"
          >
            {months
              .slice()
              .reverse()
              .map((month) => (
                <button
                  key={month.key}
                  aria-pressed={month === current}
                  aria-current={
                    month.key === day.slice(0, 7) ? "date" : undefined
                  }
                  aria-label={month.name + " · " + rupee(month.value)}
                  onClick={() => select(months.indexOf(month))}
                >
                  <span className="tile-date">
                    {month.title}
                    {month === current && <Check aria-hidden="true" />}
                  </span>
                  <span className="tile-year">
                    {month.key.slice(0, 4)}
                    {month.key === day.slice(0, 7) && <em>Current</em>}
                  </span>
                  <b>{rupee(month.value)}</b>
                  <span className="collection-track">
                    <span
                      style={{
                        width: (Math.abs(month.value) * 100) / max + "%",
                      }}
                      data-negative={month.value < 0}
                    />
                  </span>
                </button>
              ))}
          </div>
          {(end > 0 || offset > 0) && (
            <button
              className="current-month"
              onClick={() => {
                setEnd(0);
                select(0);
              }}
            >
              <RotateCcw aria-hidden="true" />
              Back to this month
            </button>
          )}
        </div>
        <div className="collection-focus" aria-live="polite" aria-atomic="true">
          <h3>
            <CalendarDays aria-hidden="true" />
            {current.name}
            {end + offset === 0 && <span>To date</span>}
          </h3>
          <strong>{rupee(net)}</strong>
          <div className="method-title">All payment methods</div>
          <div className="method-mix" aria-hidden="true">
            {breakdown.map(({ method, value }) => (
              <span
                key={method}
                data-method={method}
                style={{ width: showShares ? (value / net) * 100 + "%" : "0%" }}
              />
            ))}
          </div>
          {breakdown.map(({ method, Icon, value }) => (
            <button
              key={method}
              className="collection-method"
              data-method={method}
              aria-pressed={filter === method}
              aria-controls="collection-guests"
              onClick={() => filterBy(filter === method ? "" : method)}
            >
              <Icon aria-hidden="true" />
              <span>{method}</span>
              <b>{rupee(value)}</b>
              <span className="method-share">
                {showShares
                  ? Number(((100 * value) / net).toFixed(1)) + "%"
                  : "—"}
              </span>
            </button>
          ))}
          {!showShares && (
            <div className="method-note">
              {breakdown.every((m) => !m.value)
                ? "No net collections this month."
                : "Reversals affect this month’s totals."}
            </div>
          )}
        </div>
      </div>
      <div id="collection-guests">
        {filter && (
          <CollectionGuests
            method={filter}
            month={current.name}
            total={current.value}
            records={records}
            payments={payments}
            invoices={invoices}
            guests={guests}
            beds={beds}
            rupee={rupee}
            onGuest={onGuest}
            onClose={() => filterBy("")}
          />
        )}
      </div>
      <footer>
        Select a month and payment method to see who paid. Totals include
        reversals and exclude deposit offsets.
      </footer>
    </section>
  );
}

const paymentDate = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
function CollectionGuests({
  method,
  month,
  total,
  records,
  payments,
  invoices,
  guests,
  beds,
  rupee,
  onGuest,
  onClose,
}: {
  method: string;
  month: string;
  total: number;
  records: Row[];
  payments: Row[];
  invoices: Row[];
  guests: Row[];
  beds: Row[];
  rupee: (n: number) => string;
  onGuest: (id: string) => void;
  onClose: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = panel.current;
    if (el && el.getBoundingClientRect().top > window.innerHeight - 200) {
      el.scrollIntoView({
        block: "center",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    }
  }, [method]);
  const balances = new Map(invoices.map((i) => [i.id, i.amount]));
  const reversed = new Set<string>();
  for (const p of payments) {
    const balance = balances.get(p.invoice);
    if (balance !== undefined) balances.set(p.invoice, balance - p.amount);
    if (p.amount < 0) reversed.add(p.notes);
  }
  const byGuest = new Map<string, Row[]>();
  for (const p of [...records].sort(
    (a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at),
  )) {
    const rows = byGuest.get(p.guest) ?? [];
    rows.push(p);
    byGuest.set(p.guest, rows);
  }
  const names = new Map(guests.map((g) => [g.id, g]));
  const locations = new Map(
    beds.map((b) => [
      b.id,
      [b.floor, "Room " + b.room, "Bed " + b.bed].filter(Boolean).join(" · "),
    ]),
  );
  return (
    <div className="collection-people" ref={panel}>
      <div className="people-heading">
        <div aria-live="polite">
          <h3>
            {method} · {month}
          </h3>
          <span>
            {byGuest.size} {byGuest.size === 1 ? "guest" : "guests"} ·{" "}
            {rupee(total)} net
          </span>
        </div>
        <button aria-label="Close guest payments" onClick={onClose}>
          <X />
        </button>
      </div>
      {byGuest.size === 0 ? (
        <p role="status">
          No {method} payments recorded in {month}.
        </p>
      ) : (
        <div className="people-grid">
          {[...byGuest].map(([id, rows]) => {
            const guest = names.get(id);
            return (
              <article key={id}>
                <button disabled={!guest} onClick={() => onGuest(id)}>
                  <GuestAvatar guest={guest} />
                  <span>
                    {guest?.name || "Unknown guest"}
                    <small>{guest && locations.get(guest.bed)}</small>
                  </span>
                  <b>{rupee(rows.reduce((sum, p) => sum + p.amount, 0))}</b>
                  <ChevronRight aria-hidden="true" />
                </button>
                {rows.map((p) => {
                  const balance = balances.get(p.invoice);
                  const status =
                    p.amount < 0
                      ? "Reversal"
                      : reversed.has(p.id)
                        ? "Reversed"
                        : balance === undefined
                          ? "Payment"
                          : balance <= 0
                            ? "Invoice settled"
                            : "Part paid";
                  return (
                    <div className="people-payment" key={p.id}>
                      <time dateTime={p.date}>
                        {paymentDate.format(new Date(p.date + "T00:00:00Z"))}
                      </time>
                      <span data-status={status}>{status}</span>
                      {rows.length > 1 && <b>{rupee(p.amount)}</b>}
                    </div>
                  );
                })}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
