import type { Offering, Seed, Status, Template } from "./seed.js";
import { addDays, dateIn, weekday, zonedIso } from "./time.js";

export interface Package {
  offering_id: string;
  name: string;
  remaining_sessions: number | null;
  expires_at: string | null;
}

export interface Client {
  id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  status: Status;
  packages: Package[];
}

export interface Session {
  id: string;
  kind: "class" | "appointment";
  name: string;
  starts_at: string;
  ends_at: string;
  staff_name: string | null;
  location: string | null;
  capacity: number;
  date: string;
}

export interface Booking {
  id: string;
  client_id: string;
  session_id: string;
  status: "booked" | "cancelled";
}

export interface Checkout {
  id: string;
  client_id: string;
  offering_id: string;
  success_url: string;
  cancel_url: string;
  paid: boolean;
}

export interface OutboxMessage {
  id: string;
  client_id: string;
  to: string;
  body: string;
  sent_at: string;
}

/** Days before and after today that the schedule covers. */
const PAST_DAYS = 7;
const FUTURE_DAYS = 35;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const normalizePhone = (phone: string) => {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 10 ? `+1${digits}` : `+${digits}`;
};

/** A thrown error the app turns into a FastAPI-style `{ detail }` response. */
export class HttpError extends Error {
  constructor(readonly status: 404 | 409 | 422, detail: string) {
    super(detail);
  }
}

export class Store {
  readonly studio: Seed["studio"];
  readonly offerings: Offering[];
  readonly clients = new Map<string, Client>();
  readonly sessions = new Map<string, Session>();
  readonly bookings = new Map<string, Booking>();
  readonly checkouts = new Map<string, Checkout>();
  readonly outbox: OutboxMessage[] = [];
  private seq = 0;

  constructor(seed: Seed, now: Date = new Date()) {
    this.studio = seed.studio;
    this.offerings = seed.offerings;
    const today = dateIn(seed.studio.timezone, now);
    for (const c of seed.clients) {
      this.clients.set(c.id, {
        ...c,
        packages: c.packages.map((p) => ({
          offering_id: p.offering_id,
          name: this.offering(p.offering_id).name,
          remaining_sessions: p.remaining_sessions,
          expires_at: p.expires_in_days === null ? null : zonedIso(addDays(today, p.expires_in_days), "23:59", seed.studio.timezone),
        })),
      });
    }
    for (let d = -PAST_DAYS; d <= FUTURE_DAYS; d++) {
      const date = addDays(today, d);
      for (const t of seed.class_templates) this.addSessions(date, t, "class");
      for (const t of seed.appointment_templates) this.addSessions(date, t, "appointment");
    }
  }

  private addSessions(date: string, t: Template, kind: Session["kind"]) {
    if (!t.weekdays.includes(weekday(date))) return;
    const tz = this.studio.timezone;
    for (const time of t.times) {
      const who = kind === "appointment" ? slug(t.staff_name ?? "staff") : slug(t.name);
      const id = `${kind === "class" ? "ses" : "apt"}_${date.replaceAll("-", "")}_${time.replace(":", "")}_${who}`;
      this.sessions.set(id, {
        id,
        kind,
        name: t.name,
        starts_at: zonedIso(date, time, tz),
        ends_at: zonedIso(date, time, tz, t.duration_minutes),
        staff_name: t.staff_name,
        location: t.location,
        capacity: kind === "appointment" ? 1 : (t.capacity ?? 10),
        date,
      });
    }
  }

  nextId(prefix: string) {
    return `${prefix}_${++this.seq}`;
  }

  offering(id: string): Offering {
    const o = this.offerings.find((x) => x.id === id);
    if (!o) throw new HttpError(404, "Offering not found");
    return o;
  }

  client(id: string): Client {
    const c = this.clients.get(id);
    if (!c) throw new HttpError(404, "Client not found");
    return c;
  }

  session(id: string): Session {
    const s = this.sessions.get(id);
    if (!s) throw new HttpError(404, "Session not found");
    return s;
  }

  booked(sessionId: string) {
    return [...this.bookings.values()].filter((b) => b.session_id === sessionId && b.status === "booked");
  }

  book(clientId: string, sessionId: string): Booking {
    this.client(clientId);
    const session = this.session(sessionId);
    const active = this.booked(sessionId);
    if (active.some((b) => b.client_id === clientId)) throw new HttpError(409, "Already booked");
    if (active.length >= session.capacity) throw new HttpError(409, "Session is full");
    const booking: Booking = { id: this.nextId("bk"), client_id: clientId, session_id: sessionId, status: "booked" };
    this.bookings.set(booking.id, booking);
    return booking;
  }

  findClient(email: string | null, phone: string | null): Client | undefined {
    const e = email?.toLowerCase();
    const p = phone ? normalizePhone(phone) : null;
    return [...this.clients.values()].find((c) => (e && c.email?.toLowerCase() === e) || (p && c.phone === p));
  }

  /** Grants the offering's package, as a paid checkout does. */
  grant(clientId: string, offeringId: string) {
    const client = this.client(clientId);
    const o = this.offering(offeringId);
    const expires = o.duration_days === null ? null : new Date(Date.now() + o.duration_days * 86_400_000);
    client.packages.push({
      offering_id: o.id,
      name: o.name,
      remaining_sessions: o.sessions,
      expires_at: expires && zonedIso(dateIn(this.studio.timezone, expires), "23:59", this.studio.timezone),
    });
    if (client.status !== "member") client.status = o.kind === "intro" ? "trial" : "member";
  }
}
