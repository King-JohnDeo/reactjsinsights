import { useState } from "react";
import {
  ShieldCheck,
  Search,
  CircleCheck,
  Clock3,
  X,
  Wallet,
  Hourglass,
  RotateCcw,
  ClipboardList,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { GuestAvatar } from "./guest-avatar";
import type { Row } from "@/server/db";

type Props = {
  guests: Row[];
  beds: Row[];
  deposits: Row[];
  settlements: Row[];
  rupee: (n: number) => string;
  onGuest: (id: string) => void;
  onDeposit: (id: string) => void;
  onSettle: (id: string) => void;
};

export default function SecurityDeposits({
  guests,
  beds,
  deposits,
  settlements,
  rupee,
  onGuest,
  onDeposit,
  onSettle,
}: Props) {
  const [selected, setSelected] = useState("");
  const received = new Map<string, number>();
  for (const d of deposits)
    received.set(d.guest, (received.get(d.guest) ?? 0) + d.amount);
  const accounts = guests
    .filter((g) => g.status !== "Left")
    .map((guest) => {
      const held = received.get(guest.id) ?? 0;
      return {
        guest,
        expected: guest.advance,
        held,
        pending: guest.advance - held,
      };
    });
  const sum = (field: "expected" | "held" | "pending") =>
    accounts.reduce((n, a) => n + a[field], 0);
  const expected = sum("expected"),
    held = sum("held");
  const refunds = settlements.filter((x) => x.status === "Refund due");
  const cards = [
    {
      key: "expected",
      label: "Expected",
      icon: ClipboardList,
      value: expected,
      count: accounts.filter((a) => a.expected > 0).length,
    },
    {
      key: "held",
      label: "Held",
      icon: Wallet,
      value: held,
      count: accounts.filter((a) => a.held > 0).length,
    },
    {
      key: "pending",
      label: "Pending",
      icon: Hourglass,
      value: sum("pending"),
      count: accounts.filter((a) => a.pending > 0).length,
    },
    {
      key: "refunds",
      label: "Refunds due",
      icon: RotateCcw,
      value: refunds.reduce((n, r) => n + r.amount, 0),
      count: refunds.length,
    },
  ] as const;
  const card = cards.find((c) => c.key === selected);
  const locations = new Map(
    beds.map((b) => [
      b.id,
      [b.floor, "Room " + b.room, "Bed " + b.bed].filter(Boolean).join(" · "),
    ]),
  );
  function guestLink(g: Row | undefined) {
    if (!g) return <span>Guest unavailable</span>;
    return (
      <button className="deposit-person" onClick={() => onGuest(g.id)}>
        <GuestAvatar guest={g} />
        <span>
          {g.name}
          <small>{locations.get(g.bed)}</small>
        </span>
        <ChevronRight aria-hidden="true" />
      </button>
    );
  }
  function settlement(x: Row) {
    return (
      <div className="deposit-row" key={x.id}>
        {guestLink(guests.find((g) => g.id === x.guest))}
        <div>
          <b>{rupee(Math.abs(x.amount))}</b>
          <small>
            {x.status} · {x.date}
          </small>
        </div>
        {x.status !== "Settled" && (
          <button className="primary" onClick={() => onSettle(x.id)}>
            Settle
          </button>
        )}
      </div>
    );
  }
  const other = settlements.filter((x) => x.status !== "Refund due");
  return (
    <section className="security-deposits" aria-label="Security deposits">
      <header>
        <h2>
          <ShieldCheck aria-hidden="true" />
          Security deposits
        </h2>
        <div className="deposit-coverage">
          <div>
            <span>
              {expected ? (
                <>
                  <b>{rupee(held)}</b> of {rupee(expected)} held
                </>
              ) : (
                "No deposits expected"
              )}
            </span>
            {expected > 0 && (
              <b>{Number(((held / expected) * 100).toFixed(1))}%</b>
            )}
          </div>
          <progress
            aria-label="Deposits held for active guests"
            max={expected || 1}
            value={held}
          />
        </div>
      </header>
      <div className="deposit-cards">
        {cards.map(({ key, label, icon: Icon, value, count }) => (
          <button
            key={key}
            data-kind={key}
            aria-expanded={selected === key}
            onClick={() => setSelected(selected === key ? "" : key)}
          >
            <span>
              <Icon aria-hidden="true" />
              {label}
              <ChevronDown aria-hidden="true" />
            </span>
            <b>{rupee(value)}</b>
            <span>
              {count} {count === 1 ? "guest" : "guests"}
            </span>
          </button>
        ))}
      </div>
      {card && (
        <DepositDetails
          key={card.key}
          kind={card.key}
          accounts={accounts}
          locations={locations}
          guests={guests}
          refunds={refunds}
          rupee={rupee}
          onGuest={onGuest}
          onDeposit={onDeposit}
          onSettle={onSettle}
          onClose={() => setSelected("")}
        />
      )}
      {other.some((x) => x.status !== "Settled") && (
        <div className="deposit-list">
          <h3>Checkout balances</h3>
          {other.filter((x) => x.status !== "Settled").map(settlement)}
        </div>
      )}
      {other.some((x) => x.status === "Settled") && (
        <details className="deposit-list">
          <summary>Settlement history</summary>
          {other.filter((x) => x.status === "Settled").map(settlement)}
        </details>
      )}
    </section>
  );
}

function DepositDetails({
  kind,
  guests,
  refunds,
  onSettle,
  accounts,
  locations,
  rupee,
  onGuest,
  onDeposit,
  onClose,
}: Pick<Props, "rupee" | "onGuest" | "onDeposit" | "guests" | "onSettle"> & {
  kind: "expected" | "held" | "pending" | "refunds";
  refunds: Row[];
  accounts: { guest: Row; expected: number; held: number; pending: number }[];
  locations: Map<string, string>;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const isRefund = kind === "refunds";
  const group = isRefund ? [] : accounts.filter((a) => a[kind] > 0);
  const count = isRefund ? refunds.length : group.length;
  const title = {
    expected: "Expected deposits",
    held: "Deposits held",
    pending: "Pending deposits",
    refunds: "Refunds due",
  }[kind];
  const empty = {
    expected: "No deposits are expected for active guests.",
    held: "No deposits are currently held.",
    pending: "No pending deposits.",
    refunds: "No refunds due.",
  }[kind];
  const total = isRefund
    ? refunds.reduce((sum, r) => sum + r.amount, 0)
    : group.reduce((sum, a) => sum + (kind === "held" ? a.held : a.pending), 0);
  const category = (a: (typeof group)[number]) =>
    kind === "pending"
      ? a.held
        ? "Partly paid"
        : "Unpaid"
      : a.pending > 0
        ? "Balance due"
        : "Fully paid";
  const filters =
    kind === "pending"
      ? ["All", "Unpaid", "Partly paid"]
      : ["All", "Balance due", "Fully paid"];
  const matches = (guest?: Row) =>
    [guest?.name, guest && locations.get(guest.bed)]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  const visible = group
    .filter(
      (a) => (status === "All" || category(a) === status) && matches(a.guest),
    )
    .sort(
      (a, b) =>
        (kind === "held" ? b.held - a.held : b.pending - a.pending) ||
        a.guest.name.localeCompare(b.guest.name),
    );
  const visibleRefunds = isRefund
    ? refunds
        .map((refund) => ({
          refund,
          guest: guests.find((g) => g.id === refund.guest),
        }))
        .filter((r) => matches(r.guest))
        .sort((a, b) => a.refund.date.localeCompare(b.refund.date))
    : [];
  return (
    <div className="deposit-details" data-kind={kind}>
      <div className="deposit-detail-head">
        <div>
          <h3>{title}</h3>
          <span>
            {count} {count === 1 ? "guest" : "guests"} · {rupee(total)}{" "}
            {isRefund
              ? "to refund"
              : kind === "held"
                ? "held"
                : "left to collect"}
          </span>
        </div>
        <button aria-label={"Close " + title.toLowerCase()} onClick={onClose}>
          <X />
        </button>
      </div>
      {!!count && (
        <div className="guest-filter-tools">
          {isRefund ? (
            <span>Oldest checkout first</span>
          ) : (
            <div role="group" aria-label="Deposit status">
              {filters.map((name) => (
                <button
                  key={name}
                  aria-pressed={status === name}
                  onClick={() => setStatus(name)}
                >
                  {name}{" "}
                  <b>
                    {name === "All"
                      ? count
                      : group.filter((a) => category(a) === name).length}
                  </b>
                </button>
              ))}
            </div>
          )}
          <label>
            <Search aria-hidden="true" />
            <input
              type="search"
              aria-label="Search deposits by name or room"
              placeholder="Search by name or room"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
      )}
      <div className="deposit-detail-grid">
        {visible.map(({ guest, expected, held, pending }) => (
          <article key={guest.id}>
            <button
              className="deposit-person"
              onClick={() => onGuest(guest.id)}
            >
              <GuestAvatar guest={guest} size={40} />
              <span>
                {guest.name}
                <small>{locations.get(guest.bed)}</small>
              </span>
              <ChevronRight aria-hidden="true" />
            </button>
            <dl>
              <div>
                <dt>Expected</dt>
                <dd>{rupee(expected)}</dd>
              </div>
              <div>
                <dt>Received</dt>
                <dd>{rupee(held)}</dd>
              </div>
              <div>
                <dt>Balance due</dt>
                <dd>{rupee(pending)}</dd>
              </div>
            </dl>
            <progress
              aria-label={"Deposit received for " + guest.name}
              value={held}
              max={expected}
            />
            <div className="deposit-detail-actions">
              {pending > 0 ? (
                <>
                  <span>
                    <Clock3 aria-hidden="true" />
                    {held ? "Partly paid" : "Unpaid"}
                  </span>
                  <button
                    className="primary"
                    onClick={() => onDeposit(guest.id)}
                  >
                    Add deposit
                  </button>
                </>
              ) : (
                <span className="complete">
                  <CircleCheck aria-hidden="true" />
                  Fully paid
                </span>
              )}
            </div>
          </article>
        ))}
        {visibleRefunds.map(({ refund, guest }) => (
          <article key={refund.id}>
            <button
              className="deposit-person"
              disabled={!guest}
              onClick={() => guest && onGuest(guest.id)}
            >
              <GuestAvatar guest={guest} size={40} />
              <span>
                {guest?.name || "Guest unavailable"}
                <small>{guest && locations.get(guest.bed)}</small>
              </span>
              <ChevronRight aria-hidden="true" />
            </button>
            <dl>
              <div>
                <dt>Deposit</dt>
                <dd>{rupee(refund.advance)}</dd>
              </div>
              <div>
                <dt>Deductions</dt>
                <dd>{rupee(refund.advance - refund.amount)}</dd>
              </div>
              <div>
                <dt>Refund due</dt>
                <dd>{rupee(refund.amount)}</dd>
              </div>
            </dl>
            <small>
              Checked out{" "}
              {new Date(refund.date + "T00:00:00Z").toLocaleDateString(
                "en-IN",
                {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  timeZone: "UTC",
                },
              )}
            </small>
            <div className="deposit-detail-actions">
              <span>
                <RotateCcw aria-hidden="true" />
                Refund due
              </span>
              <button className="primary" onClick={() => onSettle(refund.id)}>
                Settle
              </button>
            </div>
          </article>
        ))}
        {!visible.length && !visibleRefunds.length && (
          <p role="status">
            {count ? "No guests match these filters." : empty}
          </p>
        )}
      </div>
    </div>
  );
}
