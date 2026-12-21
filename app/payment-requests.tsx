import { GuestAvatar } from "./guest-avatar";
import { useRef, useState } from "react";
import {
  ChevronDown,
  Search,
  Check,
  Copy,
  MessageCircle,
  MessageSquare,
  Link2,
  X,
  IndianRupee,
} from "lucide-react";
import type { Row, Form } from "@/server/db";
const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
  }).format(value / 100);
function Share({
  row,
  phone,
  mock,
}: {
  row: Row;
  phone: string;
  mock: boolean;
}) {
  const [note, setNote] = useState("");
  const link = window.location.origin + "/pay#" + row.linkKey;
  const text = encodeURIComponent(
    (mock ? "PG360 demo · No real payment. " : "PG360 · ") +
      (row.kind === "Invoice"
        ? "Rent invoice"
        : money(row.amount) + " UPI request") +
      " · " +
      link,
  );
  const number = phone?.replace(/\D/g, "").slice(-10);
  return (
    <div>
      <div className="upi-tools">
        <a href={link} target="_blank" rel="noreferrer">
          <Link2 />
          Open
        </a>
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link);
              setNote("Link copied");
            } catch {
              setNote(link);
            }
          }}
        >
          <Copy />
          Copy link
        </button>
        <a
          href={"https://wa.me/91" + number + "?text=" + text}
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle />
          WhatsApp
        </a>
        <a href={"sms:+91" + number + "?body=" + text}>
          <MessageSquare />
          SMS
        </a>
      </div>
      {note && <small role="status">{note}</small>}
    </div>
  );
}
type Props = {
  invoices: Row[];
  guests: Row[];
  initial: string;
  records: Row[];
  left: (x: Row) => number;
  mock: boolean;
  close: () => void;
  message: string;
  send: (f: Form) => Promise<boolean>;
  receipt: (r: Row) => void;
};
function InvoicePicker({
  invoices,
  guests,
  left,
  initial,
  choose,
  disabled,
}: Pick<Props, "invoices" | "guests" | "left" | "initial"> & {
  choose: (id: string) => void;
  disabled: boolean;
}) {
  const [expanded, expand] = useState(false);
  const [query, search] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const options = invoices.flatMap((invoice) => {
    const guest = guests.find((g) => g.id === invoice.guest);
    const due = left(invoice);
    return guest && guest.status !== "Left" && due > 0
      ? [{ invoice, guest, due }]
      : [];
  });
  if (!options.length) return null;
  const current = options.find((x) => x.invoice.id === initial);
  const matches = options.filter(({ guest, invoice }) =>
    (guest.name + " " + invoice.date)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  function close() {
    expand(false);
    search("");
    trigger.current?.focus({ preventScroll: true });
  }
  function label({ invoice, guest, due }: (typeof options)[number]) {
    return (
      <>
        <GuestAvatar guest={guest} size={34} />
        <span className="upi-person">
          <b>{guest.name}</b>
          <small>
            {invoice.date}
            {due < invoice.amount ? " · Partial" : ""}
          </small>
        </span>
        <b className="upi-due">{money(due)}</b>
      </>
    );
  }
  return (
    <div
      className="upi-picker"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          expand(false);
          search("");
        }
      }}
      onKeyDown={(e) => {
        if (!expanded) return;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
        if (["ArrowDown", "ArrowUp"].includes(e.key)) {
          e.preventDefault();
          const nodes = Array.from(
            e.currentTarget.querySelectorAll<HTMLElement>(
              ".upi-choices button, input",
            ),
          );
          const i = nodes.indexOf(document.activeElement as HTMLElement);
          nodes[
            Math.max(
              0,
              Math.min(nodes.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)),
            )
          ]?.focus();
        }
      }}
    >
      <small>
        Outstanding rent · {options.length}{" "}
        {options.length === 1 ? "invoice" : "invoices"}
      </small>
      <button
        className="upi-choice"
        ref={trigger}
        disabled={disabled}
        aria-expanded={expanded}
        onClick={() => (expanded ? close() : expand(true))}
      >
        {current ? label(current) : "Choose an outstanding invoice"}
        <ChevronDown aria-hidden="true" />
      </button>
      {expanded && (
        <div className="upi-menu">
          <label>
            <Search aria-hidden="true" />
            <input
              autoFocus
              type="search"
              placeholder="Search name or date"
              aria-label="Search outstanding invoices"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="upi-choices">
            {matches.map((option) => (
              <button
                key={option.invoice.id}
                className="upi-choice"
                aria-pressed={option === current}
                onClick={() => {
                  choose(option.invoice.id);
                  close();
                }}
              >
                {label(option)}
                {option === current && <Check aria-hidden="true" />}
              </button>
            ))}
            {!matches.length && <small>No matching invoices</small>}
          </div>
        </div>
      )}
    </div>
  );
}
export default function Requests({
  invoices,
  guests,
  initial,
  records,
  left,
  mock,
  close,
  message,
  send,
  receipt,
}: Props) {
  const [id, choose] = useState(initial);
  const [amount, edit] = useState<string>();
  const [hours, expiry] = useState("24");
  const [busy, lock] = useState(false);
  const [reshare, share] = useState("");
  const inv = invoices.find((i) => i.id === id);
  const name = (i: Row) => guests.find((g) => g.id === i.guest)?.name;
  const selected = guests.find((g) => g.id === inv?.guest);
  const due = inv ? left(inv) : 0;
  const history = records
    .filter((r) => r.kind === "PaymentRequest" && r.invoice === id)
    .reverse();
  const active = history.find((r) =>
    ["Pending", "Processing"].includes(r.status),
  );
  const defaultAmount = String((active?.amount ?? due) / 100);
  const excess = records.filter(
    (r) => r.kind === "Reconciliation" && r.invoice === id,
  );
  async function run(action: string, row?: Row, reason = "") {
    if (busy) return;
    lock(true);
    try {
      if (
        await send({
          action,
          request: crypto.randomUUID(),
          invoice: id,
          id: row?.id || "",
          hours,
          amount:
            action === "Regenerate UPI" && row && row.status !== "Pending"
              ? String(Math.min(row.amount, due) / 100)
              : amount || defaultAmount,
          reason,
        })
      ) {
        edit(undefined);
        share(
          action === "Request UPI" || action === "Regenerate UPI"
            ? "latest"
            : "",
        );
      }
    } finally {
      lock(false);
    }
  }
  return (
    <dialog
      className="upi-sheet"
      aria-label="Rent payment requests"
      ref={(node) => {
        if (node && !node.open) node.showModal();
      }}
      onCancel={close}
    >
      <div className="line">
        <h2>Rent requests</h2>
        <button aria-label="Close requests" onClick={close}>
          <X />
        </button>
      </div>
      <InvoicePicker
        invoices={invoices}
        guests={guests}
        left={left}
        initial={id}
        disabled={busy}
        choose={(value) => {
          choose(value);
          edit(undefined);
          share("");
        }}
      />
      {inv && selected && (
        <>
          <section className="upi-summary">
            <small>Outstanding · {inv.date}</small>
            <strong>{money(due)}</strong>
            <span>
              {name(inv)} · {money(inv.amount)} billed
            </span>
          </section>
          <details open={!!inv.linkKey}>
            <summary>Permanent invoice link</summary>
            {inv.linkKey ? (
              <Share
                key={inv.id}
                row={inv}
                phone={selected.mobile}
                mock={mock}
              />
            ) : (
              <button disabled={busy} onClick={() => run("Invoice link")}>
                Create invoice link
              </button>
            )}
            <small>Anyone with this link can see the latest balance.</small>
          </details>
          {!mock ? (
            <p>
              UPI requests are unavailable until a merchant gateway is approved.
            </p>
          ) : (
            <small>
              Local demo · No real money moves. Links only work on this
              development server.
            </small>
          )}
          {mock &&
            due > 0 &&
            selected.status !== "Left" &&
            active?.status !== "Processing" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (
                    !active ||
                    confirm("Cancel the previous link and create a new one?")
                  )
                    void run(active ? "Regenerate UPI" : "Request UPI", active);
                }}
              >
                <div className="upi-fields">
                  <label>
                    Amount (₹)
                    <input
                      required
                      inputMode="decimal"
                      type="number"
                      step=".01"
                      min=".01"
                      max={due / 100}
                      value={amount ?? defaultAmount}
                      onChange={(e) => edit(e.target.value)}
                    />
                  </label>
                  <label>
                    Expires in
                    <select
                      value={hours}
                      onChange={(e) => expiry(e.target.value)}
                    >
                      {["1", "24", "48", "168"].map((h) => (
                        <option key={h} value={h}>
                          {h === "168"
                            ? "7 days"
                            : h === "1"
                              ? "1 hour"
                              : h + " hours"}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="line">
                  <small>Full or partial rent</small>
                  <button type="button" onClick={() => edit(String(due / 100))}>
                    Use full balance
                  </button>
                </div>
                <button className="primary" disabled={busy}>
                  <IndianRupee />
                  {active ? "Regenerate link" : "Create UPI request"}
                </button>
              </form>
            )}
          {message && <p role="alert">{message}</p>}
          {excess.map((r) => (
            <article key={r.id}>
              <b>Unapplied · {money(r.amount)}</b>
              <small>{r.ref}</small>
              {r.status === "Open" ? (
                <button
                  disabled={busy}
                  onClick={() => {
                    const reason = prompt(
                      "Record completed reconciliation or refund reference. This does not send money.",
                    );
                    if (reason) void run("Resolve excess", r, reason);
                  }}
                >
                  Record resolution
                </button>
              ) : (
                <small>Resolved · {r.notes}</small>
              )}
            </article>
          ))}
          <h3>Request history</h3>
          {!history.length && <small>No requests yet for this invoice.</small>}
          {history.map((r) => {
            const sharing =
              reshare === r.id || (reshare === "latest" && r.id === active?.id);
            const paid = records.find(
              (p) => p.kind === "Payment" && p.requestId === r.id,
            );
            return (
              <article key={r.id}>
                <div className="line">
                  <b>{money(r.amount)}</b>
                  <span data-state={r.status}>{r.status}</span>
                </div>
                <small>Created {new Date(r.at).toLocaleString("en-IN")}</small>
                <small>
                  Expiry {new Date(r.expiresAt!).toLocaleString("en-IN")}
                </small>
                {r.status === "Pending" && (
                  <>
                    <div className="upi-tools">
                      <button
                        onClick={() => {
                          share(sharing ? "" : r.id);
                        }}
                      >
                        {sharing ? "Hide sharing" : "Share / resend"}
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => run("Cancel UPI", r)}
                      >
                        Cancel link
                      </button>
                    </div>
                    {sharing && (
                      <Share row={r} phone={selected.mobile} mock={mock} />
                    )}
                    {sharing && (
                      <small>
                        Choose WhatsApp, SMS or copy the same link. Expiry stays
                        unchanged.
                      </small>
                    )}
                  </>
                )}
                {paid && (
                  <button onClick={() => receipt(paid)}>
                    Download receipt
                  </button>
                )}
                {!active &&
                  mock &&
                  due > 0 &&
                  selected.status !== "Left" &&
                  ["Expired", "Cancelled", "Failed"].includes(r.status) && (
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            "Regenerate for " +
                              money(Math.min(r.amount, due)) +
                              " using the selected expiry?",
                          )
                        )
                          void run("Regenerate UPI", r);
                      }}
                    >
                      Regenerate
                    </button>
                  )}
              </article>
            );
          })}
        </>
      )}
    </dialog>
  );
}
