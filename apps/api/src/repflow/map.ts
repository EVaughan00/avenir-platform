import type { Attendee, Booking, Client, ClientPackage, Membership, Offering, OfferingKind, Session } from "../types.js";
import { classSessionId, slotSessionId } from "./session-id.js";
import type { RfBooking, RfClientDetail, RfEntitlement, RfOffering, RfPackage, RfRoster, RfSession, RfSlot } from "./wire.js";

const pad = (n: number) => String(Math.floor(n)).padStart(2, "0");

/**
 * A RepFlow UTC timestamp as ISO 8601 with the studio's offset and no fractional seconds, e.g.
 * `2026-12-22T06:00:00-07:00`. The apps show times in the offset they receive.
 */
export function zonedIso(utc: string, tz: string): string {
  const at = new Date(utc);
  if (Number.isNaN(at.getTime())) return utc;
  const seconds = Math.floor(at.getTime() / 1000) * 1000;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const wall = `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
  const offset = Math.round((Date.parse(`${wall}Z`) - seconds) / 60_000);
  const abs = Math.abs(offset);
  return `${wall}${offset < 0 ? "-" : "+"}${pad(abs / 60)}:${pad(abs % 60)}`;
}

/** A package the apps can sell: one with a price they may show. */
export const isBuyable = (p: RfPackage): p is RfPackage & { price_cents: number } => typeof p.price_cents === "number";

/** Packages of at most this many days with a credit limit read as an intro offer. */
const INTRO_MAX_DAYS = 14;

/**
 * The template's offering kind for a RepFlow package: recurring is a membership; one covering only appointment
 * offerings is an appointment; a short credit pack is an intro; an unlimited pass is a membership; anything else is a
 * class pack.
 */
export function offeringKind(p: RfPackage, appointmentOfferingIds: ReadonlySet<string>): OfferingKind {
  if (p.kind === "recurring") return "membership";
  if (!p.grants_all && p.grants_offering_ids.length && p.grants_offering_ids.every((id) => appointmentOfferingIds.has(id))) return "appointment";
  if (p.session_credits !== null && p.validity_days !== null && p.validity_days <= INTRO_MAX_DAYS) return "intro";
  if (p.session_credits === null) return "membership";
  return "class_pack";
}

/** How often a package charges, and its payment plan. */
export const billingTerms = (p: RfPackage) => ({
  interval: p.kind === "recurring" ? (p.recurring_interval ?? "month") : null,
  paymentPlan: p.payment_plan ? { installments: p.payment_plan.installments, amount: { amount: p.payment_plan.amount_cents, currency: p.currency ?? "usd" } } : null,
});

export const toOffering = (p: RfPackage & { price_cents: number }, appointmentOfferingIds: ReadonlySet<string>): Offering => ({
  id: p.id,
  name: p.name,
  kind: offeringKind(p, appointmentOfferingIds),
  description: p.description || null,
  price: { amount: p.price_cents, currency: p.currency ?? "usd" },
  ...billingTerms(p),
  sessions: p.session_credits,
  durationDays: p.validity_days,
});

const staffNames = (staff: { name: string }[]) => (staff.length ? staff.map((s) => s.name).join(", ") : null);

export const classToSession = (s: RfSession): Session => ({
  id: classSessionId(s.id),
  kind: s.kind,
  name: s.title,
  startsAt: zonedIso(s.start_at, s.timezone),
  endsAt: zonedIso(s.end_at, s.timezone),
  staffName: staffNames(s.staff),
  location: s.location_room,
  capacity: s.capacity,
  spotsLeft: Math.max(0, s.spots_left),
});

export const slotToSession = (slot: RfSlot, offering: RfOffering, tz: string): Session => ({
  id: slotSessionId(slot),
  kind: "appointment",
  name: offering.title,
  startsAt: zonedIso(slot.start_at, tz),
  endsAt: zonedIso(slot.end_at, tz),
  staffName: offering.staff.find((s) => s.user_id === slot.staff_user_id)?.name ?? null,
  location: offering.location_room,
  capacity: 1,
  spotsLeft: 1,
});

/**
 * A RepFlow booking. Its end is the start plus the offering's duration (the booking view carries no end), and every
 * status other than `cancelled` reads as `booked`: the template has no waitlist, check-in or no-show.
 */
export function toBooking(b: RfBooking, offering: RfOffering | undefined, tz: string): Booking {
  const end = offering ? new Date(Date.parse(b.session_start_at) + offering.duration_minutes * 60_000).toISOString() : b.session_start_at;
  return {
    id: b.id,
    sessionId: classSessionId(b.session_id),
    kind: offering?.kind ?? "class",
    name: b.title,
    startsAt: zonedIso(b.session_start_at, tz),
    endsAt: zonedIso(end, tz),
    status: b.status === "cancelled" ? "cancelled" : "booked",
  };
}

/** Catalog lookups the client mapping needs. */
export interface Catalog {
  timezone: string;
  packages: RfPackage[];
  offerings: RfOffering[];
}

export const appointmentIds = (offerings: RfOffering[]) => new Set(offerings.filter((o) => o.kind === "appointment").map((o) => o.id));

/**
 * RepFlow's lifecycle status as the template's. `intro_package` (an active one-time package and no recurring one)
 * is `trial` only when every active package is an intro offer; a client on a class pack or an appointment package is
 * a paying `member`. `lapsed` (bought before, nothing active) and RepFlow's `inactive` are `inactive`.
 */
export function clientStatus(record: RfClientDetail["client"], heldKinds: OfferingKind[]): Client["status"] {
  if (!record.active) return "inactive";
  switch (record.status) {
    case "membership":
      return "member";
    case "intro_package":
      return heldKinds.length > 0 && heldKinds.every((k) => k === "intro") ? "trial" : "member";
    case "lapsed":
    case "inactive":
      return "inactive";
    default:
      return "lead";
  }
}

/** A client record with its active packages (RepFlow entitlements with status `active` that have not ended). */
export function toClient(detail: RfClientDetail, catalog: Catalog, now = Date.now()): Client {
  const appointments = appointmentIds(catalog.offerings);
  const active = detail.entitlements.filter((e) => e.status === "active" && (e.ends_at === null || Date.parse(e.ends_at) > now));
  const kindOf = (packageId: string, entitlementKind: string): OfferingKind => {
    const p = catalog.packages.find((x) => x.id === packageId);
    if (p) return offeringKind(p, appointments);
    return entitlementKind === "recurring" ? "membership" : "class_pack";
  };
  const packages: ClientPackage[] = active.map((e) => ({
    id: e.id,
    offeringId: e.package_id,
    name: e.package_name,
    remainingSessions: e.credits_remaining,
    expiresAt: e.ends_at === null ? null : zonedIso(e.ends_at, catalog.timezone),
    renews: e.kind === "recurring" && isBilling(e) ? !e.plan_cancel_at_period_end : null,
    renewsAt: isBilling(e) && e.plan_period_end ? zonedIso(e.plan_period_end, catalog.timezone) : null,
  }));
  const c = detail.client;
  return {
    id: c.client_id,
    firstName: c.first_name ?? "",
    lastName: c.last_name || null,
    email: c.email || null,
    phone: c.phone || null,
    status: clientStatus(c, active.map((e) => kindOf(e.package_id, e.kind))),
    packages,
    membership: toMembership(detail),
  };
}

/** Whether the client is still being charged for it, as a membership or in installments. */
export const isBilling = (e: RfEntitlement) => e.plan_status === "active" || e.plan_status === "past_due";

/** RepFlow's own words for what the client holds, without its notes for staff. */
function toMembership({ membership: m, entitlements }: RfClientDetail): Membership | null {
  if (!m || m.state === "none") return null;
  return { state: m.state, name: m.plan, label: m.label, detail: m.detail, action: m.action, canUpdateCard: m.action === "update_card" || entitlements.some(isBilling) };
}

const SEATED = new Set(["booked", "checked_in", "no_show"]);

export const attendees = (roster: RfRoster): Attendee[] =>
  roster.bookings
    .filter((b) => SEATED.has(b.status) && b.client)
    .map((b) => ({
      clientId: b.client!.client_id,
      name: [b.client!.first_name, b.client!.last_name].filter(Boolean).join(" ") || "Client",
    }));
