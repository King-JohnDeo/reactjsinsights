export function anchor(start: string, months: number) {
  const [year, month, day] = start.split("-").map(Number);
  const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, last)))
    .toISOString()
    .slice(0, 10);
}
export function due(start: string, now: string) {
  let i = 0;
  while (anchor(start, i) <= now) i++;
  return anchor(start, i);
}
