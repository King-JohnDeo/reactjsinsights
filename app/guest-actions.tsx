import {
  BedDouble,
  CalendarDays,
  CalendarClock,
  Check,
  ArrowRightLeft,
  UserRoundPen,
  LogOut,
} from "lucide-react";
import type { Row, Form } from "@/server/db";

export const guestActions: Record<
  string,
  { icon: typeof CalendarDays; submit: string }
> = {
  "Edit guest": { icon: UserRoundPen, submit: "Save changes" },
  Transfer: { icon: ArrowRightLeft, submit: "Transfer guest" },
  Checkout: { icon: LogOut, submit: "Confirm checkout" },
  Notice: { icon: CalendarClock, submit: "Save notice" },
};
export function TransferBeds({
  available,
  form,
  fill,
}: {
  available: Row[];
  form: Form;
  fill: (f: Form) => void;
}) {
  if (!available.length)
    return (
      <p className="stay-hint" role="status">
        No beds are available at this property. Add a room or free up a bed to
        transfer this guest.
      </p>
    );
  return (
    <>
      <fieldset className="transfer-beds">
        <legend>Choose a new bed · {available.length} available</legend>
        <div>
          {available.map((b) => (
            <label key={b.id}>
              <input
                type="radio"
                name="bed"
                required
                checked={form.bed === b.id}
                value={b.id}
                onChange={() => fill({ ...form, bed: b.id })}
              />
              <BedDouble aria-hidden="true" />
              <span>
                Room {b.room} · Bed {b.bed}
                <small>
                  {b.floor} · {b.notes}
                </small>
              </span>
              {form.bed === b.id && <Check aria-hidden="true" />}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="stay-hint">
        Transferring frees the current bed. The guest’s monthly rent stays the
        same.
      </p>
    </>
  );
}
export function CheckoutSummary({
  form,
  rupee,
}: {
  form: Form;
  rupee: (amount: number) => string;
}) {
  const paise = (value: string) => Math.round(Number(value || 0) * 100);
  const deposit = paise(form.held),
    rent = paise(form.arrears),
    deductions = paise(form.damage) + paise(form.other);
  const balance = deposit - rent - deductions;
  return (
    <>
      <section className="checkout-summary">
        <h3>Checkout summary</h3>
        <div>
          <span>Deposit held</span>
          <b>{rupee(deposit)}</b>
        </div>
        <div>
          <span>Rent owed</span>
          <b>{rupee(rent)}</b>
        </div>
        <div>
          <span>Other deductions & damage</span>
          <b>{rupee(deductions)}</b>
        </div>
        <div aria-live="polite" data-owed={balance < 0}>
          <span>
            {balance > 0
              ? "Refund due"
              : balance < 0
                ? "Guest owes"
                : "Settled"}
          </span>
          <b>{rupee(Math.abs(balance))}</b>
        </div>
      </section>
      <p className="stay-hint">
        Checkout ends this stay and releases the bed. Record any refund or
        collection separately.
      </p>
    </>
  );
}
