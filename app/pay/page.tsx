"use client";
import { useState, useEffect, useRef } from "react";
import { Building2, ReceiptText } from "lucide-react";
type Bill = {
  owner: string;
  due: number;
  date: string;
  status: string;
  amount?: number;
  expiresAt?: number;
  mock: boolean;
  receipt?: { number: string; date: string; amount: number; reversed: boolean };
};
const money = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    n / 100,
  );
export default function Pay() {
  const [bill, set] = useState<Bill>();
  const [error, report] = useState("");
  const [busy, wait] = useState(false);
  const serial = useRef(0);
  async function update(action = "read") {
    const n = ++serial.current;
    const key = location.hash.slice(1);
    if (action !== "read") wait(true);
    try {
      const res = await fetch("/api/v1/pay", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, action }),
      });
      const result = await res.json();
      if (n !== serial.current || key !== location.hash.slice(1)) return;
      if (!res.ok) {
        set(undefined);
        report("This link is unavailable. Check with your PG owner.");
        return;
      }
      set(result);
      report("");
    } catch {
      if (n === serial.current)
        report("Couldn’t refresh the balance. Please retry.");
    } finally {
      if (n === serial.current) wait(false);
    }
  }
  useEffect(() => {
    const change = () => {
      set(undefined);
      void update();
    };
    const refresh = () => {
      if (!document.hidden && !busy) void update();
    };
    const timer = window.setInterval(refresh, 10000);
    window.addEventListener("hashchange", change);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("hashchange", change);
      window.removeEventListener("focus", refresh);
    };
  }, [busy]);
  useEffect(() => {
    void Promise.resolve().then(() => update());
  }, []);
  return (
    <main className="pg pay-page">
      <section className="card stack">
        <div className="brand">
          <Building2 />
          PG360
        </div>
        {error && <p role="alert">{error}</p>}
        {!bill && !error && <p>Checking invoice…</p>}
        {bill && (
          <>
            <div>
              <h1>{bill.owner}</h1>
              <small>Rent invoice · {bill.date}</small>
            </div>
            <div className="upi-summary">
              <small>Latest outstanding balance</small>
              <strong>{money(bill.due)}</strong>
              <span>
                {bill.amount ? "Request" : "Invoice"} · {bill.status}
              </span>
            </div>
            {bill.mock && <b>Development simulation · No money moves</b>}
            {bill.amount !== undefined && (
              <div>
                Requested {money(bill.amount)}
                <small>
                  Expires {new Date(bill.expiresAt!).toLocaleString("en-IN")}
                </small>
              </div>
            )}
            {bill.mock && bill.status === "Pending" && (
              <button
                className="primary"
                disabled={busy || !!error}
                onClick={() => update("begin")}
              >
                Start mock UPI payment
              </button>
            )}
            {bill.mock && bill.status === "Processing" && (
              <>
                <button
                  className="primary"
                  disabled={busy || !!error}
                  onClick={() => update("success")}
                >
                  Simulate success
                </button>
                <button
                  disabled={busy || !!error}
                  onClick={() => update("failure")}
                >
                  Simulate failure
                </button>
              </>
            )}
            {bill.receipt && (
              <article>
                <b>
                  Mock UPI receipt {bill.receipt.reversed ? "· Reversed" : ""}
                </b>
                <p>
                  {money(bill.receipt.amount)} · {bill.receipt.date}
                </p>
                <small>{bill.receipt.number}</small>
                <button onClick={() => window.print()}>
                  <ReceiptText />
                  Print / save PDF
                </button>
              </article>
            )}
          </>
        )}
        <button disabled={busy} onClick={() => update()}>
          Refresh balance
        </button>
      </section>
    </main>
  );
}
