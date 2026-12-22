const pad = (n: number) => String(n).padStart(2, "0");

/** The calendar date (YYYY-MM-DD) at `at` in the time zone. */
export function dateIn(tz: string, at: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 0 = Sunday. */
export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

function offsetMinutes(tz: string, at: Date): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value;
  const m = name?.match(/GMT([+-])(\d{2}):(\d{2})/);
  if (!m) return 0;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

/** ISO 8601 with the zone's offset for a local wall time, e.g. 2026-12-22T06:00:00-07:00. */
export function zonedIso(date: string, time: string, tz: string, plusMinutes = 0): string {
  const [h = 0, mi = 0] = time.split(":").map(Number);
  const wall = Date.parse(`${date}T00:00:00Z`) + (h * 60 + mi + plusMinutes) * 60_000;
  const offset = offsetMinutes(tz, new Date(wall - offsetMinutes(tz, new Date(wall)) * 60_000));
  const abs = Math.abs(offset);
  return `${new Date(wall).toISOString().slice(0, 19)}${offset < 0 ? "-" : "+"}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}
