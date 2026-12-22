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

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** ISO weekday as RepFlow counts it: Monday = 0 to Sunday = 6. */
export const isoWeekday = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

function offsetMinutes(tz: string, at: Date): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value;
  const m = name?.match(/GMT([+-])(\d{2}):(\d{2})/);
  if (!m) return 0;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

/** The instant of a local wall time (HH:MM) on a date in the time zone. */
export function localToUtc(date: string, time: string, tz: string): Date {
  const [h = 0, mi = 0] = time.split(":").map(Number);
  const wall = Date.parse(`${date}T${pad(h)}:${pad(mi)}:00Z`);
  return new Date(wall - offsetMinutes(tz, new Date(wall - offsetMinutes(tz, new Date(wall)) * 60_000)) * 60_000);
}

/** UTC ISO 8601 without fractional seconds, as RepFlow (pydantic) writes whole-second datetimes. */
export const iso = (d: Date | number) => new Date(d).toISOString().replace(/\.\d{3}Z$/, "Z");

/** A real calendar date in YYYY-MM-DD form (2026-02-30 is not), as pydantic parses `date`. */
export function isDate(s: string): boolean {
  const d = new Date(`${s}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}
