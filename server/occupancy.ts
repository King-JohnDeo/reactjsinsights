import type { Row } from "./db.ts";

export const roomFilters = {
  occupied: "Occupied rooms",
  full: "Full rooms",
  partial: "Partly occupied rooms",
  vacant: "Vacant rooms",
  used: "Rooms with occupied beds",
  available: "Rooms with available beds",
  reserved: "Rooms with reserved beds",
  maintenance: "Rooms with beds under maintenance",
};
export type RoomFilter = keyof typeof roomFilters;
const roomKey = (bed: Pick<Row, "floor" | "room">) =>
  JSON.stringify([bed.floor, bed.room]);

export function occupancy(
  beds: Pick<Row, "id" | "floor" | "room" | "status">[],
  guests: Pick<Row, "bed" | "status">[],
) {
  const occupied = new Set(
    guests.filter((g) => g.status !== "Left").map((g) => g.bed),
  );
  const rooms = new Map<
    string,
    { used: number; total: number; statuses: Set<RoomFilter> }
  >();
  let used = 0,
    available = 0,
    reserved = 0;
  for (const bed of beds) {
    const key = roomKey(bed);
    const room = rooms.get(key) ?? {
      used: 0,
      total: 0,
      statuses: new Set<RoomFilter>(),
    };
    room.total++;
    const status = occupied.has(bed.id)
      ? "used"
      : bed.status === "Available"
        ? "available"
        : bed.status === "Reserved"
          ? "reserved"
          : "maintenance";
    room.statuses.add(status);
    if (status === "used") {
      room.used++;
      used++;
    } else if (status === "available") available++;
    else if (status === "reserved") reserved++;
    rooms.set(key, room);
  }
  const counts = [...rooms.values()];
  for (const room of counts) {
    if (room.used) room.statuses.add("occupied");
    room.statuses.add(
      !room.used ? "vacant" : room.used === room.total ? "full" : "partial",
    );
  }
  const full = counts.filter((r) => r.statuses.has("full")).length;
  const vacant = counts.filter((r) => r.statuses.has("vacant")).length;
  return {
    matches(bed: Pick<Row, "floor" | "room">, filter: RoomFilter) {
      return rooms.get(roomKey(bed))?.statuses.has(filter) ?? false;
    },
    rooms: {
      total: rooms.size,
      occupied: rooms.size - vacant,
      full,
      partial: rooms.size - full - vacant,
      vacant,
    },
    beds: {
      total: beds.length,
      occupied: used,
      available,
      reserved,
      maintenance: beds.length - used - available - reserved,
    },
  };
}
