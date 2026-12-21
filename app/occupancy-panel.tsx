import { useState } from "react";
import {
  BedDouble,
  DoorOpen,
  UsersRound,
  DoorClosed,
  CircleGauge,
  CircleCheck,
  CalendarClock,
  Wrench,
} from "lucide-react";
import {
  type occupancy,
  type RoomFilter,
  roomFilters,
} from "@/server/occupancy";

const statusIcons = {
  full: DoorClosed,
  partial: CircleGauge,
  vacant: DoorOpen,
  available: CircleCheck,
  reserved: CalendarClock,
  maintenance: Wrench,
};

const rate = new Intl.NumberFormat("en-IN", {
  style: "percent",
  maximumFractionDigits: 1,
});
function share(count: number, total: number) {
  if (!total) return "—";
  const fraction = count / total;
  if (count && fraction < 0.001) return "<0.1%";
  if (count < total && fraction > 0.999) return ">99.9%";
  return rate.format(fraction);
}

const segmentNames = {
  full: "Full",
  partial: "Partly occupied",
  vacant: "Vacant",
  used: "Occupied",
  available: "Available",
  reserved: "Reserved",
  maintenance: "Maintenance",
};
type Segment = keyof typeof segmentNames;

function Gauge({
  used,
  total,
  label,
  segments,
  onRooms,
}: {
  used: number;
  total: number;
  label: string;
  segments: [Segment, number][];
  onRooms: (filter: RoomFilter) => void;
}) {
  const [hovered, setHovered] = useState<Segment | null>(null);
  const selected = segments.find(
    ([status, count]) => status === hovered && count,
  );
  const count = selected?.[1] ?? used;
  const name = selected ? segmentNames[selected[0]] : "Occupied";
  const percent = share(count, total);
  return (
    <>
      <span
        className="occupancy-gauge"
        aria-label={label + " " + name + ": " + (total ? percent : "no data")}
        role="img"
      >
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="44" />
          {segments.map(([status, count], index) => {
            if (!count) return null;
            const start = segments
              .slice(0, index)
              .reduce((sum, [, n]) => sum + n, 0);
            const length = (100 * count) / total;
            const gap = count === total ? 0 : Math.min(0.8, length / 5);
            return (
              <g
                key={status}
                onPointerEnter={(event) => {
                  if (event.pointerType !== "touch") setHovered(status);
                }}
                onPointerLeave={() => setHovered(null)}
                onClick={(event) => {
                  event.stopPropagation();
                  onRooms(status);
                }}
              >
                <circle
                  data-status={status}
                  cx="50"
                  cy="50"
                  r="44"
                  pathLength="100"
                  strokeDashoffset={(-100 * start) / total - gap / 2}
                  strokeDasharray={length - gap + " 100"}
                  pointerEvents="none"
                />
                {/* Keep the whole segment clickable while its visible stroke animates. */}
                <circle
                  cx="50"
                  cy="50"
                  r="41"
                  pathLength="100"
                  stroke="transparent"
                  strokeWidth="18"
                  strokeDashoffset={(-100 * start) / total}
                  strokeDasharray={length + " 100"}
                />
              </g>
            );
          })}
        </svg>
        <b data-status={selected?.[0]}>
          {percent}
          <small>{name}</small>
        </b>
      </span>
      <span>
        <b>
          {count} of {total}
        </b>{" "}
        {label === "Room" ? "rooms" : "beds"}
      </span>
    </>
  );
}
export default function OccupancyPanel({
  counts,
  guestCount,
  onRooms,
}: {
  counts: ReturnType<typeof occupancy>;
  guestCount: number;
  onRooms: (filter: RoomFilter) => void;
}) {
  const { rooms, beds } = counts;
  function metric(
    filter: keyof typeof statusIcons,
    label: string,
    value: number,
    total: number,
  ) {
    const Icon = statusIcons[filter];
    const percent = share(value, total);
    return (
      <button
        key={filter}
        data-status={filter}
        onClick={() => onRooms(filter)}
        aria-label={
          label + " · " + value + ", " + percent + " — " + roomFilters[filter]
        }
      >
        <span>
          <Icon aria-hidden="true" />
          {label}
        </span>
        <b>
          {value}
          <em>{percent}</em>
        </b>
      </button>
    );
  }
  return (
    <div className="occupancy-panel">
      {(["rooms", "beds"] as const).map((kind) => {
        const isRoom = kind === "rooms";
        const filter = isRoom ? "occupied" : "used";
        const { occupied, total } = counts[kind];
        return (
          <section key={kind}>
            <h2>
              <button onClick={() => onRooms(filter)}>
                {isRoom ? (
                  <DoorOpen aria-hidden="true" />
                ) : (
                  <BedDouble aria-hidden="true" />
                )}
                {isRoom ? "Rooms" : "Beds"}
              </button>
            </h2>
            <button
              className="occupancy-link"
              aria-label={
                roomFilters[filter] +
                ", " +
                occupied +
                " of " +
                total +
                ", " +
                share(occupied, total)
              }
              onClick={() => onRooms(filter)}
            >
              <Gauge
                label={isRoom ? "Room" : "Bed"}
                onRooms={onRooms}
                segments={
                  isRoom
                    ? [
                        ["full", rooms.full],
                        ["partial", rooms.partial],
                        ["vacant", rooms.vacant],
                      ]
                    : [
                        ["used", beds.occupied],
                        ["available", beds.available],
                        ["reserved", beds.reserved],
                        ["maintenance", beds.maintenance],
                      ]
                }
                used={occupied}
                total={total}
              />
            </button>
            <div className="occupancy-metrics">
              {isRoom ? (
                <>
                  {metric("full", "Full", rooms.full, total)}
                  {metric("partial", "Partly occupied", rooms.partial, total)}
                  {metric("vacant", "Vacant", rooms.vacant, total)}
                </>
              ) : (
                <>
                  {metric("available", "Available", beds.available, total)}
                  {metric("reserved", "Reserved", beds.reserved, total)}
                  {metric(
                    "maintenance",
                    "Maintenance",
                    beds.maintenance,
                    total,
                  )}
                </>
              )}
            </div>
          </section>
        );
      })}
      <div className="occupancy-caption">
        <UsersRound aria-hidden="true" />
        {guestCount} active {guestCount === 1 ? "guest" : "guests"}{" "}
        <span>·</span>{" "}
        <button onClick={() => onRooms("available")}>
          {beds.available} {beds.available === 1 ? "bed" : "beds"} ready to
          assign
        </button>
      </div>
    </div>
  );
}
