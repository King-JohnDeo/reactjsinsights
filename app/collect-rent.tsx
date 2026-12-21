import { Banknote, Globe, Landmark, Smartphone } from "lucide-react";
import type { Form, Row } from "@/server/db";
import { GuestAvatar, PhotoPicker } from "./guest-avatar";

const methods = [
  ["UPI", Smartphone],
  ["Cash", Banknote],
  ["Bank transfer", Landmark],
  ["Online", Globe],
] as const;
const dateLabel = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export default function CollectRent({
  form,
  photo,
  setPhoto,
  setPreparing,
  fill,
  invoices,
  guest,
  beds,
  day,
  online,
  left,
  rupee,
}: {
  form: Form;
  photo: File | null;
  setPreparing: (busy: boolean) => void;
  setPhoto: (file: File | null) => void;
  fill: (next: Form) => void;
  invoices: Row[];
  guest?: Row;
  beds: Row[];
  day: string;
  online: boolean;
  left: (invoice: Row) => number;
  rupee: (amount: number) => string;
}) {
  const invoice = invoices.find((x) => x.id === form.invoice);
  const bed = beds.find((b) => b.id === guest?.bed);
  const due = invoice ? left(invoice) : 0;
  const remaining = due - Math.round(Number(form.amount || 0) * 100);
  const gateway = form.method === "Online";

  return (
    <>
      {guest && invoice && (
        <div className="rent-recipient">
          <GuestAvatar guest={guest} size={44} />
          <div>
            <b>{guest.name}</b>
            <small>Due {dateLabel.format(new Date(invoice.date))}</small>
            {bed && (
              <small>
                {bed.floor} · Room {bed.room} · Bed {bed.bed}
              </small>
            )}
          </div>
          <div>
            <small>Outstanding</small>
            <b>{rupee(due)}</b>
          </div>
        </div>
      )}
      {invoices.length > 1 && (
        <fieldset className="invoice-picker">
          <legend>Choose an invoice</legend>
          <div>
            {invoices.map((item) => (
              <label key={item.id}>
                <input
                  type="radio"
                  name="rent-invoice"
                  value={item.id}
                  checked={item.id === form.invoice}
                  onChange={() => {
                    setPhoto(null);
                    fill({
                      ...form,
                      invoice: item.id,
                      amount: String(left(item) / 100),
                      ref: "",
                    });
                  }}
                />
                <span>
                  {dateLabel.format(new Date(item.date))}
                  <small>
                    {item.date < day
                      ? "Overdue"
                      : item.date === day
                        ? "Due today"
                        : "Upcoming"}
                  </small>
                </span>
                <b>{rupee(left(item))}</b>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label>
        Amount (₹)
        <input
          type="number"
          inputMode="decimal"
          required
          min="0.01"
          max={due / 100}
          step="0.01"
          value={form.amount}
          onChange={(e) => fill({ ...form, amount: e.target.value })}
        />
      </label>
      <label>
        Payment date
        <input
          type="date"
          required
          min={guest?.date}
          max={day}
          value={form.date}
          onChange={(e) => fill({ ...form, date: e.target.value })}
        />
      </label>
      <PaymentMethods form={form} fill={fill} online={online} />
      <label className="guest-wide">
        {gateway ? (
          "Gateway reference"
        ) : (
          <>
            Reference <span className="guest-optional">(optional)</span>
          </>
        )}
        <input
          type="text"
          maxLength={gateway ? 100 : 120}
          required={gateway}
          placeholder={
            gateway
              ? "Enter the gateway reference"
              : "Transaction ID or receipt"
          }
          value={form.ref || ""}
          onChange={(e) => fill({ ...form, ref: e.target.value })}
        />
      </label>
      <PhotoPicker
        setPreparing={setPreparing}
        key={form.invoice}
        proof
        file={photo}
        onChange={setPhoto}
      />
      {invoice && (
        <div
          className="rent-remainder"
          data-invalid={remaining < 0}
          aria-live="polite"
        >
          {remaining < 0
            ? "Amount exceeds the balance"
            : "Balance after payment"}
          <b>{rupee(Math.abs(remaining))}</b>
        </div>
      )}
    </>
  );
}

export function PaymentMethods({
  form,
  fill,
  online = false,
}: {
  form: Form;
  fill: (next: Form) => void;
  online?: boolean;
}) {
  return (
    <fieldset className="rent-methods">
      <legend>Payment method</legend>
      <div>
        {methods
          .filter(([name]) => online || name !== "Online")
          .map(([name, Icon]) => (
            <label key={name}>
              <input
                type="radio"
                name="payment-method"
                required
                checked={form.method === name}
                onChange={() => fill({ ...form, method: name })}
              />
              <Icon aria-hidden="true" />
              {name}
            </label>
          ))}
      </div>
    </fieldset>
  );
}
