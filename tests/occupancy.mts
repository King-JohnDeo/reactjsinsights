import { test } from "node:test";
import assert from "node:assert/strict";
import { occupancy } from "../server/occupancy.ts";
test("shared rooms, notice periods and unavailable beds are counted separately", () => {
  const bed = (id: string, floor: string, status = "Available") => ({
    id,
    floor,
    room: "01",
    status,
  });
  const result = occupancy(
    [
      bed("a", "G"),
      bed("b", "G"),
      bed("c", "1"),
      bed("d", "2", "Reserved"),
      bed("e", "2", "Maintenance"),
    ],
    [
      { bed: "a", status: "Notice" },
      { bed: "b", status: "Left" },
      { bed: "c", status: "Occupied" },
    ],
  );
  assert.deepEqual(result.rooms, {
    total: 3,
    occupied: 2,
    full: 1,
    partial: 1,
    vacant: 1,
  });
  assert.deepEqual(result.beds, {
    total: 5,
    occupied: 2,
    available: 1,
    reserved: 1,
    maintenance: 1,
  });
});
test("a property without beds has zero occupancy", () => {
  const result = occupancy([], []);
  assert.equal(result.rooms.occupied, 0);
  assert.equal(result.beds.total, 0);
});
test("filters keep whole rooms and distinguish identical room numbers across floors", () => {
  const beds = [
    "Available",
    "Available",
    "Reserved",
    "Maintenance",
    "Available",
  ].map((status, i) => ({
    id: String(i),
    floor: String(Math.floor(i / 2)),
    room: "01",
    status,
  }));
  const counts = occupancy(beds, [
    { bed: "0", status: "Notice" },
    { bed: "4", status: "Active" },
  ]);
  const expected = {
    occupied: [0, 1, 4],
    used: [0, 1, 4],
    partial: [0, 1],
    full: [4],
    vacant: [2, 3],
    available: [0, 1],
    reserved: [2, 3],
    maintenance: [2, 3],
  };
  for (const filter of Object.keys(expected) as (keyof typeof expected)[]) {
    assert.deepEqual(
      beds.filter((b) => counts.matches(b, filter)).map((b) => Number(b.id)),
      expected[filter],
    );
  }
});
