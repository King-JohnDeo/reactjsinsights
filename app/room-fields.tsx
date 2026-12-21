import {
  BedDouble,
  Bath,
  Snowflake,
  Minus,
  Plus,
  Fan,
  Users,
} from "lucide-react";
import type { Form, Row } from "@/server/db";

export default function RoomFields({
  form,
  fill,
  properties,
  beds,
}: {
  form: Form;
  fill: (value: Form) => void;
  properties: Row[];
  beds: Row[];
}) {
  const update = (key: string, value: string) =>
    fill({ ...form, [key]: value });
  const labels = form.beds
    .split(",")
    .map((b) => b.trim())
    .filter(Boolean);
  const floors = Array.from(
    new Set(
      beds.filter((b) => b.property === form.property).map((b) => b.floor),
    ),
  );
  function addBed() {
    const next = Array.from({ length: 100 }, (_, i) =>
      i < 26 ? String.fromCharCode(65 + i) : String(i + 1),
    ).find((label) => !labels.includes(label));
    if (next) update("beds", [...labels, next].join(", "));
  }
  const amenities = [
    {
      key: "ac",
      title: "Cooling",
      options: [
        ["AC", Snowflake],
        ["Non-AC", Fan],
      ],
    },
    {
      key: "bath",
      title: "Bathroom",
      options: [
        ["Attached bath", Bath],
        ["Shared bath", Users],
      ],
    },
  ] as const;
  return (
    <>
      {properties.length > 1 && (
        <label className="guest-wide">
          Property
          <select
            value={form.property}
            onChange={(e) =>
              fill({ ...form, property: e.target.value, floor: "" })
            }
          >
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="room-location">
        <label>
          Floor name
          <input
            required
            list="room-floors"
            maxLength={100}
            placeholder="First floor"
            value={form.floor}
            onChange={(e) => update("floor", e.target.value)}
          />
        </label>
        <datalist id="room-floors">
          {floors.map((f) => (
            <option key={f} value={f} />
          ))}
        </datalist>
        <label>
          Room number
          <input
            required
            maxLength={100}
            placeholder="e.g. 101"
            value={form.room ?? ""}
            onChange={(e) => update("room", e.target.value)}
          />
        </label>
      </div>
      <section className="room-beds-editor">
        <div>
          <BedDouble />
          <b>Beds</b>
          <button
            type="button"
            aria-label="Remove last bed"
            disabled={labels.length <= 1}
            onClick={() => update("beds", labels.slice(0, -1).join(", "))}
          >
            <Minus />
          </button>
          <output aria-label="Bed count">{labels.length}</output>
          <button
            type="button"
            aria-label="Add bed"
            disabled={labels.length >= 100}
            onClick={addBed}
          >
            <Plus />
          </button>
        </div>
        <label>
          Bed labels
          <input
            required
            value={form.beds}
            placeholder="A, B, C"
            onChange={(e) => update("beds", e.target.value)}
          />
        </label>
        <small>Use + to add beds or enter labels separated by commas.</small>
      </section>
      <label className="guest-wide">
        Monthly rent per bed (₹)
        <input
          type="number"
          inputMode="decimal"
          required
          min="0"
          max="9999999.99"
          step=".01"
          placeholder="e.g. 7500"
          value={form.rent ?? ""}
          onChange={(e) => update("rent", e.target.value)}
        />
      </label>
      {amenities.map(({ key, title, options }) => (
        <fieldset className="room-amenity" key={key}>
          <legend>{title}</legend>
          {options.map(([value, Icon]) => (
            <label key={value}>
              <input
                required
                type="radio"
                name={key}
                checked={form[key] === value}
                onChange={() => update(key, value)}
                value={value}
              />
              <Icon aria-hidden="true" />
              {value}
            </label>
          ))}
        </fieldset>
      ))}
    </>
  );
}
