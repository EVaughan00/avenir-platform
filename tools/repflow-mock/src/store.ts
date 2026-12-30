import type { Seed, SeedOffering, SeedPackage, SeedStaff } from "./seed.js";
import { addDays, dateIn, iso, isoWeekday, localToUtc } from "./time.js";

/** Days before and after today that class sessions are materialized for. */
const PAST_DAYS = 7;
const FUTURE_DAYS = 45;
const ACCESS_TOKEN_SECONDS = 3600;
const LINK_CODE_MS = 14 * 86_400_000;
/** Tries at linking a user who has no link yet. */
const LINK_ATTEMPTS = 10;
const LINK_WINDOW_MS = 15 * 60_000;
const INTERVAL_DAYS: Record<string, number> = { week: 7, month: 30, year: 365 };

/** RepFlow's HTTP status per error code (`engines/booking/errors.py`); anything unlisted is 409. */
const STATUS: Record<string, number> = {
  ENTITLEMENT_REQUIRED: 402,
  SESSION_NOT_FOUND: 404,
  OFFERING_NOT_FOUND: 404,
  BOOKING_NOT_FOUND: 404,
  CLIENT_NOT_FOUND: 404,
  LOCATION_NOT_FOUND: 404,
  PACKAGE_NOT_FOUND: 404,
  ENTITLEMENT_NOT_FOUND: 404,
  STAFF_NOT_FOUND: 404,
  STAFF_NOT_ALLOWED: 403,
  INVALID_API_KEY: 401,
  UNAUTHENTICATED: 401,
  ORIGIN_NOT_ALLOWED: 403,
  SERVER_KEY_REQUIRED: 403,
  SIGNUP_REQUIRED: 400,
  INVALID_INPUT: 422,
  RATE_LIMITED: 429,
  UNAVAILABLE: 503,
};

/** A refused request, rendered as RepFlow's `{ detail, error: { code, message, ...extra } }`. */
export class RepFlowError extends Error {
  readonly status: number;
  constructor(
    readonly code: string,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
    this.status = STATUS[code] ?? 409;
  }
  body() {
    return { detail: this.message, error: { code: this.code, message: this.message, ...this.extra } };
  }
}

export interface Offering {
  id: string;
  kind: "class" | "appointment";
  title: string;
  description: string;
  duration_minutes: number;
  default_capacity: number;
  staff_user_ids: string[];
  location_room: string | null;
  requires_entitlement: boolean;
  accepted_package_ids: string[];
  price_display: string | null;
  buffer_minutes: number;
  booking_window: { opens_days_before: number; closes_minutes_before: number };
  cancellation_cutoff_minutes: number;
  waitlist_enabled: boolean;
}

export interface Package {
  id: string;
  name: string;
  description: string;
  kind: "one_time" | "recurring";
  session_credits: number | null;
  validity_days: number | null;
  recurring_interval: string | null;
  grants_all: boolean;
  grants_offering_ids: string[];
  price_display: string | null;
  purchase_url: string | null;
  price_cents: number | null;
  currency: string;
  payment_plan: { installments: number; amount_cents: number } | null;
  active: boolean;
  audience: "individual" | "group";
  listed: boolean;
  show_price: boolean;
  external_reference: string | null;
  category_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** What staff and a server key may set on a package. `kind` is fixed once it exists. */
export type PackageInput = Partial<Omit<Package, "id" | "price_display" | "purchase_url" | "created_by" | "created_at" | "updated_at">>;

export type PersonKind = "client" | "staff";
export type LinkResult = "linked" | "needs_confirmation" | "created" | "not_found";

export interface LinkInput {
  external_user_id: string;
  person: PersonKind;
  email: string | null;
  phone: string | null;
  link_code: string | null;
  create: boolean;
  first_name: string | null;
  last_name: string | null;
}

interface LinkCode {
  kind: PersonKind;
  person_id: string;
  expires_at: number;
  used: boolean;
}

export interface Session {
  id: string;
  offering_id: string;
  kind: "class" | "appointment";
  title: string;
  start_at: string;
  end_at: string;
  local_date: string;
  timezone: string;
  capacity: number;
  staff_user_ids: string[];
  location_room: string | null;
  status: "scheduled" | "cancelled";
  rule_id: string | null;
  series_id: string | null;
}

export type BookingStatus = "booked" | "waitlisted" | "cancelled" | "checked_in" | "no_show";

export interface Booking {
  id: string;
  session_id: string;
  offering_id: string;
  client_id: string;
  title: string;
  session_start_at: string;
  status: BookingStatus;
  entitlement_id: string | null;
  credit_consumed: boolean;
  credit_refunded: boolean;
  late_cancel: boolean;
  created_at: string;
  cancelled_at: string | null;
}

export interface Entitlement {
  id: string;
  client_id: string;
  package_id: string;
  package_name: string;
  kind: "one_time" | "recurring";
  status: "active" | "expired" | "cancelled" | "paused";
  starts_at: string;
  ends_at: string | null;
  credits_total: number | null;
  credits_used: number;
  recurring_interval: string | null;
  grants_all: boolean;
  grants_offering_ids: string[];
  provider: string;
  granted_by: string;
  created_at: string;
  /** Billing of a membership or payment plan bought at checkout. */
  plan_installments: number | null;
  plan_amount_cents: number | null;
  plan_payments_made: number | null;
  plan_status: "active" | "past_due" | "paid" | "ended" | null;
  plan_period_end: string | null;
  plan_cancel_at_period_end: boolean;
}

export interface Client {
  client_id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  active: boolean;
  lead_source: string | null;
  creation_date: string;
}

export interface Checkout {
  id: string;
  client_id: string;
  package_id: string;
  success_url: string;
  cancel_url: string;
  pay_in_installments: boolean;
  paid: boolean;
}

export interface OutboxMessage {
  id: string;
  client_id: string;
  to: string;
  body: string;
  sent_at: string;
}

/** `lead_source` of a client an app created. */
const APP_LEAD_SOURCE = "RepFlow: Branded App";

/** E.164 with a US default, as RepFlow's `normalize_phone_e164`. */
export const normalizePhone = (phone: string) => {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 10 ? `+1${digits}` : `+${digits}`;
};

const toOffering = (o: SeedOffering): Offering => ({
  id: o.id,
  kind: o.kind,
  title: o.title,
  description: o.description ?? "",
  duration_minutes: o.duration_minutes,
  default_capacity: o.kind === "appointment" ? 1 : (o.default_capacity ?? 1),
  staff_user_ids: o.staff_user_ids,
  location_room: o.location_room ?? null,
  requires_entitlement: o.requires_entitlement ?? true,
  accepted_package_ids: o.accepted_package_ids ?? [],
  price_display: null,
  buffer_minutes: o.buffer_minutes ?? 0,
  booking_window: o.booking_window ?? { opens_days_before: 30, closes_minutes_before: 0 },
  cancellation_cutoff_minutes: o.cancellation_cutoff_minutes ?? 720,
  waitlist_enabled: false,
});

const toPackage = (p: SeedPackage): Package => ({
  id: p.id,
  name: p.name,
  description: p.description ?? "",
  kind: p.kind,
  session_credits: p.session_credits,
  validity_days: p.validity_days,
  recurring_interval: p.kind === "recurring" ? (p.recurring_interval ?? "month") : null,
  grants_all: p.grants_all ?? false,
  grants_offering_ids: p.grants_offering_ids ?? [],
  price_display: p.price_display ?? null,
  purchase_url: p.purchase_url ?? null,
  price_cents: p.price_cents,
  currency: p.currency ?? "usd",
  payment_plan: p.payment_plan ?? null,
  active: true,
  audience: "individual",
  listed: true,
  show_price: true,
  external_reference: null,
  category_id: null,
  created_by: null,
  created_at: iso(Date.now()),
  updated_at: iso(Date.now()),
});

/** RepFlow's price line for a package. */
function priceDisplay(p: Package): string | null {
  if (p.price_cents === null) return null;
  const amount = new Intl.NumberFormat("en-US", { style: "currency", currency: p.currency, minimumFractionDigits: p.price_cents % 100 ? 2 : 0 }).format(p.price_cents / 100);
  return p.kind === "recurring" ? `${amount}/${p.recurring_interval}` : amount;
}

/** In-memory booking engine: the subset of RepFlow's rules the template exercises. */
export class Store {
  readonly location: Seed["location"];
  readonly roles: Seed["roles"];
  readonly staff: SeedStaff[];
  readonly offerings: Offering[];
  readonly packages: Package[];
  readonly clients = new Map<string, Client>();
  readonly sessions = new Map<string, Session>();
  readonly bookings = new Map<string, Booking>();
  readonly entitlements = new Map<string, Entitlement>();
  readonly checkouts = new Map<string, Checkout>();
  readonly tokens = new Map<string, { client_id: string; expires_at: number }>();
  readonly outbox: OutboxMessage[] = [];
  /** `{kind}:{external_user_id}` to the linked client or staff id. */
  readonly links = new Map<string, string>();
  private readonly linkCodes = new Map<string, LinkCode>();
  private readonly linkAttempts = new Map<string, number[]>();
  private readonly packageKeys = new Map<string, string>();
  private seq = 0;

  constructor(seed: Seed) {
    this.location = seed.location;
    this.roles = seed.roles;
    this.staff = seed.staff.map((s) => ({ ...s }));
    this.offerings = seed.offerings.map(toOffering);
    this.packages = seed.packages.map(toPackage);
    const now = Date.now();
    for (const c of seed.clients) {
      this.clients.set(c.client_id, {
        client_id: c.client_id,
        first_name: c.first_name,
        last_name: c.last_name,
        email: c.email,
        phone: c.phone,
        active: true,
        lead_source: null,
        creation_date: iso(now - 120 * 86_400_000),
      });
      for (const e of c.entitlements) {
        const ent = this.grant(c.client_id, e.package_id, { provider: "manual", startsAt: now - e.starts_days_ago * 86_400_000 });
        ent.credits_used = e.credits_used;
        if (ent.ends_at && Date.parse(ent.ends_at) <= now) ent.status = "expired";
      }
    }
    const tz = this.location.timezone;
    const today = dateIn(tz, new Date());
    for (const o of seed.offerings) {
      (o.schedule ?? []).forEach((rule, n) => {
        const ruleId = `${o.id}_r${n + 1}`;
        for (let d = -PAST_DAYS; d <= FUTURE_DAYS; d++) {
          const date = addDays(today, d);
          if (!rule.by_weekday.includes(isoWeekday(date))) continue;
          for (const time of rule.times) {
            const id = `${ruleId}${time.replace(":", "")}_${date.replaceAll("-", "")}`;
            this.addSession(id, this.offering(o.id), localToUtc(date, time, tz), { rule_id: ruleId, staff_user_ids: o.staff_user_ids });
          }
        }
      });
    }
  }

  nextId(prefix: string) {
    return `${prefix}_${++this.seq}`;
  }

  private addSession(id: string, o: Offering, start: Date, extra: Partial<Session>): Session {
    const session: Session = {
      id,
      offering_id: o.id,
      kind: o.kind,
      title: o.title,
      start_at: iso(start),
      end_at: iso(start.getTime() + o.duration_minutes * 60_000),
      local_date: dateIn(this.location.timezone, start),
      timezone: this.location.timezone,
      capacity: o.default_capacity,
      staff_user_ids: o.staff_user_ids,
      location_room: o.location_room,
      status: "scheduled",
      rule_id: null,
      series_id: null,
      ...extra,
    };
    session.series_id = session.rule_id;
    this.sessions.set(id, session);
    return session;
  }

  // --- lookups -------------------------------------------------------------

  offering(id: string): Offering {
    const o = this.offerings.find((x) => x.id === id);
    if (!o) throw new RepFlowError("OFFERING_NOT_FOUND", "Offering not found");
    return o;
  }

  package(id: string): Package {
    const p = this.packages.find((x) => x.id === id);
    if (!p) throw new RepFlowError("PACKAGE_NOT_FOUND", "Package not found");
    return p;
  }

  client(id: string): Client {
    const c = this.clients.get(id);
    if (!c) throw new RepFlowError("CLIENT_NOT_FOUND", "Client not found");
    return c;
  }

  session(id: string): Session {
    const s = this.sessions.get(id);
    if (!s) throw new RepFlowError("SESSION_NOT_FOUND", "Session not found");
    return s;
  }

  staffRefs = (ids: string[]) => ids.map((id) => ({ user_id: id, name: this.staff.find((s) => s.user_id === id)?.name ?? "Staff" }));

  private seated = (sessionId: string) =>
    [...this.bookings.values()].filter((b) => b.session_id === sessionId && (b.status === "booked" || b.status === "checked_in"));

  /** Sessions starting on local dates `start..end`, sorted by start. */
  sessionsBetween(start: string, end: string): Session[] {
    return [...this.sessions.values()]
      .filter((s) => s.local_date >= start && s.local_date <= end)
      .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at));
  }

  clientEntitlements = (clientId: string) => [...this.entitlements.values()].filter((e) => e.client_id === clientId);

  clientBookings = (clientId: string) =>
    [...this.bookings.values()].filter((b) => b.client_id === clientId).sort((a, b) => Date.parse(a.session_start_at) - Date.parse(b.session_start_at));

  /** RepFlow's purchase-driven lifecycle (`models.lifecycle.derive_status`). */
  clientStatus(c: Client): "lead" | "intro_package" | "membership" | "lapsed" | "inactive" {
    if (!c.active) return "inactive";
    const held = this.clientEntitlements(c.client_id);
    const now = Date.now();
    const active = held.filter((e) => e.status === "active" && (!e.ends_at || Date.parse(e.ends_at) > now));
    if (active.some((e) => e.kind === "recurring")) return "membership";
    if (active.length) return "intro_package";
    return held.length ? "lapsed" : "lead";
  }

  // --- views (`engines/booking/views.py`) ------------------------------------

  sessionView(s: Session) {
    const o = this.offering(s.offering_id);
    const booked = this.seated(s.id).length;
    return {
      id: s.id,
      offering_id: s.offering_id,
      kind: s.kind,
      title: s.title,
      description: o.description,
      start_at: s.start_at,
      end_at: s.end_at,
      local_date: s.local_date,
      timezone: s.timezone,
      capacity: s.capacity,
      booked_count: booked,
      waitlist_count: 0,
      spots_left: Math.max(s.capacity - booked, 0),
      status: s.status,
      staff: this.staffRefs(s.staff_user_ids),
      location_room: s.location_room,
      requires_entitlement: o.requires_entitlement,
      waitlist_enabled: o.waitlist_enabled,
      rule_id: s.rule_id,
      series_id: s.series_id,
      detached: false,
    };
  }

  bookingView(b: Booking, withClient = false) {
    const c = withClient ? this.clients.get(b.client_id) : undefined;
    return {
      id: b.id,
      session_id: b.session_id,
      offering_id: b.offering_id,
      title: b.title,
      session_start_at: b.session_start_at,
      status: b.status,
      source: "branded_app",
      entitlement_id: b.entitlement_id,
      entitlement_override: false,
      credit_consumed: b.credit_consumed,
      credit_refunded: b.credit_refunded,
      late_cancel: b.late_cancel,
      created_at: b.created_at,
      cancelled_at: b.cancelled_at,
      checked_in_at: null,
      client: c
        ? { client_id: c.client_id, first_name: c.first_name, last_name: c.last_name, email: c.email, phone: c.phone, photo_url: null, status: this.clientStatus(c) }
        : null,
    };
  }

  entitlementView(e: Entitlement) {
    const { grants_all: _all, grants_offering_ids: _ids, ...rest } = e;
    return { ...rest, credits_remaining: e.credits_total === null ? null : Math.max(e.credits_total - e.credits_used, 0), note: null };
  }

  clientRecord(c: Client) {
    return { location_id: this.location.id, ...c, status: this.clientStatus(c), photo_url: null, deleted: false };
  }

  /** The words RepFlow puts on what a client holds (`engines/booking/membership.py`), for the states the mock can reach. */
  membership(clientId: string) {
    const now = Date.now();
    const day = (at: string) => new Intl.DateTimeFormat("en-US", { timeZone: this.location.timezone, month: "long", day: "numeric" }).format(new Date(at));
    const words = (e: Entitlement) => {
      const base = { package_id: e.package_id, plan: e.package_name, staff_notes: e.provider === "manual" ? ["Added by staff"] : [], date: null, action: "none" };
      const ended = e.status !== "active" || (e.ends_at !== null && Date.parse(e.ends_at) <= now);
      const usedUp = e.kind === "one_time" && e.credits_total !== null && e.credits_used >= e.credits_total;
      if (ended || usedUp) return { ...base, state: "ended", has_access: false, label: "Ended", detail: usedUp ? "All sessions used." : e.ends_at && `Ended ${day(e.ends_at)}.` };
      if (e.plan_status === "past_due") return { ...base, state: "past_due", has_access: true, label: "Payment failed", detail: "Payment failed. Update your card.", action: "update_card" };
      if (e.plan_period_end && e.plan_cancel_at_period_end) return { ...base, state: "canceling", has_access: true, label: "Canceling", detail: `Ends ${day(e.plan_period_end)}.` };
      if (e.plan_period_end && e.plan_installments) {
        return { ...base, state: "active", has_access: true, label: "Active", detail: `Payment ${e.plan_payments_made} of ${e.plan_installments} made. Next payment ${day(e.plan_period_end)}.` };
      }
      if (e.plan_period_end) return { ...base, state: "active", has_access: true, label: "Active", detail: `Renews ${day(e.plan_period_end)}.` };
      return { ...base, state: "active", has_access: true, label: "Active", detail: e.ends_at && `Active until ${day(e.ends_at)}.` };
    };
    const held = this.clientEntitlements(clientId)
      .sort((a, b) => Number(b.kind === "recurring") - Number(a.kind === "recurring") || Date.parse(b.starts_at) - Date.parse(a.starts_at))
      .map(words)
      .sort((a, b) => Number(b.has_access) - Number(a.has_access));
    const none = { state: "none", has_access: false, package_id: null, plan: null, label: "No membership", detail: null, date: null, action: "none", staff_notes: [] };
    const [first = none, ...others] = held;
    return { ...first, action: held.some((h) => h.action === "update_card") ? "update_card" : first.action, others };
  }

  // --- staff -----------------------------------------------------------------

  staffView(s: SeedStaff) {
    const [first_name, ...rest] = s.name.split(" ");
    const role = this.roles.find((r) => r.id === s.role);
    const status = s.status ?? "active";
    return {
      id: s.user_id,
      first_name,
      last_name: rest.join(" "),
      email: s.email,
      avatar_url: null,
      status,
      role: s.role,
      role_name: role?.name ?? s.role,
      permissions: status === "active" ? (role?.permissions ?? []) : [],
      shown_to_clients: s.shown_to_clients ?? false,
      public_title: s.public_title ?? null,
    };
  }

  staffMember(id: string) {
    const s = this.staff.find((x) => x.user_id === id);
    if (!s) throw new RepFlowError("STAFF_NOT_FOUND", "Staff member not found");
    return this.staffView(s);
  }

  /** The author of a request: the staff member it names, who must be active and hold `permission`, else the app. */
  author(staffId: string | undefined, permission: string | null): string {
    if (!staffId) return "Template app";
    const s = this.staff.find((x) => x.user_id === staffId);
    const view = s && this.staffView(s);
    if (!view || view.status !== "active" || (permission && !view.permissions.includes(permission))) {
      throw new RepFlowError("STAFF_NOT_ALLOWED", "This staff member is not active here or their role does not allow this", permission ? { permission } : {});
    }
    return s.name;
  }

  // --- linking people (`engines/app_links.py`) ---------------------------------

  private personExists = (kind: PersonKind, id: string) => (kind === "client" ? this.clients.has(id) : this.staff.some((s) => s.user_id === id && s.status !== "inactive"));

  private linkedTo(kind: PersonKind, uid: string): string | null {
    const id = this.links.get(`${kind}:${uid}`);
    return id && this.personExists(kind, id) ? id : null;
  }

  /** Links `uid` to the person, or needs_confirmation when another user of the app has them. */
  private attach(kind: PersonKind, uid: string, id: string) {
    const taken = [...this.links].some(([key, person]) => key.startsWith(`${kind}:`) && key !== `${kind}:${uid}` && person === id);
    if (taken) return this.linkAnswer("needs_confirmation");
    this.links.set(`${kind}:${uid}`, id);
    return this.linkAnswer("linked", kind, id);
  }

  private linkAnswer = (result: LinkResult, kind?: PersonKind, id?: string) => ({
    result,
    client_id: kind === "client" ? id! : null,
    staff_user_id: kind === "staff" ? id! : null,
  });

  /** `POST /server/links`: an existing link, then a code, then a verified email or phone, then a new lead. */
  link(input: LinkInput) {
    const { external_user_id: uid, person } = input;
    const creates = input.create && person === "client";
    if (creates && !input.first_name) throw new RepFlowError("INVALID_INPUT", "Send first_name to create a lead");
    const held = this.linkedTo(person, uid);
    if (held) return this.linkAnswer("linked", person, held);

    const recent = (this.linkAttempts.get(uid) ?? []).filter((at) => at > Date.now() - LINK_WINDOW_MS);
    if (recent.length >= LINK_ATTEMPTS) throw new RepFlowError("RATE_LIMITED", "Too many attempts to link this user", { retry_after_seconds: 900 });
    this.linkAttempts.set(uid, [...recent, Date.now()]);

    const grant = input.link_code ? this.linkCodes.get(input.link_code) : undefined;
    if (grant) {
      const already = this.linkedTo(grant.kind, uid);
      if (already) return this.linkAnswer("linked", grant.kind, already);
      if (!grant.used && grant.expires_at > Date.now() && this.personExists(grant.kind, grant.person_id)) {
        const answer = this.attach(grant.kind, uid, grant.person_id);
        if (answer.result === "linked") grant.used = true;
        return answer;
      }
    }
    const email = input.email?.toLowerCase() ?? null;
    const phone = input.phone ? normalizePhone(input.phone) : null;
    const matches =
      person === "client"
        ? [...this.clients.values()].filter((c) => (email && c.email?.toLowerCase() === email) || (phone && c.phone === phone)).map((c) => c.client_id)
        : this.staff.filter((s) => s.status !== "inactive" && email && s.email.toLowerCase() === email).map((s) => s.user_id);
    if (matches.length > 1) return this.linkAnswer("needs_confirmation");
    if (matches[0]) return this.attach(person, uid, matches[0]);
    if (!creates) return this.linkAnswer("not_found");
    if (!email && !phone) throw new RepFlowError("INVALID_INPUT", "Send a verified email or phone to create a lead");
    const client = this.createClient({ first_name: input.first_name, last_name: input.last_name, email, phone, lead_source: APP_LEAD_SOURCE });
    this.attach("client", uid, client.client_id);
    return this.linkAnswer("created", "client", client.client_id);
  }

  createLinkCode(kind: PersonKind, id: string) {
    if (!this.personExists(kind, id)) throw new RepFlowError(kind === "client" ? "CLIENT_NOT_FOUND" : "STAFF_NOT_FOUND", "Person not found");
    const code = crypto.randomUUID().replaceAll("-", "");
    const expires = Date.now() + LINK_CODE_MS;
    this.linkCodes.set(code, { kind, person_id: id, expires_at: expires, used: false });
    return { code, url: null, expires_at: iso(expires) };
  }

  /** Erases a lead the app created who never bought or booked. An unknown client is already erased. */
  erase(clientId: string) {
    const client = this.clients.get(clientId);
    if (!client) return;
    if (client.lead_source !== APP_LEAD_SOURCE || this.clientEntitlements(clientId).length || this.clientBookings(clientId).length) {
      throw new RepFlowError("CLIENT_HAS_HISTORY", "This client has purchases or bookings, so their record is kept");
    }
    this.clients.delete(clientId);
  }

  // --- auth ----------------------------------------------------------------

  issueTokens(client: Client, created: boolean) {
    const access = `rfc1.${crypto.randomUUID().replaceAll("-", "")}`;
    const expires = Date.now() + ACCESS_TOKEN_SECONDS * 1000;
    this.tokens.set(access, { client_id: client.client_id, expires_at: expires });
    return {
      access_token: access,
      token_type: "Bearer",
      expires_at: iso(expires),
      refresh_token: `rfr_${crypto.randomUUID().replaceAll("-", "")}`,
      client: { client_id: client.client_id, first_name: client.first_name, last_name: client.last_name, email: client.email, phone: client.phone },
      client_created: created,
    };
  }

  clientForToken(token: string): Client {
    const t = this.tokens.get(token);
    if (!t || t.expires_at <= Date.now()) throw new RepFlowError("UNAUTHENTICATED", "Sign in again");
    const c = this.clients.get(t.client_id);
    if (!c) throw new RepFlowError("UNAUTHENTICATED", "Sign in again");
    return c;
  }

  private byEmail = (email: string) => [...this.clients.values()].filter((c) => c.email?.toLowerCase() === email);

  /** `POST /auth/server-session`: the client with this email, or a new lead when `first_name` is given. */
  serverSession(input: { email: string; first_name: string | null; last_name: string | null; phone: string | null }) {
    const matches = this.byEmail(input.email);
    if (matches.length > 1) throw new RepFlowError("ACCOUNT_AMBIGUOUS", "More than one account uses this contact. Ask the business to help you sign in.");
    if (matches[0]) return this.issueTokens(matches[0], false);
    if (!input.first_name) throw new RepFlowError("SIGNUP_REQUIRED", "New here? Send first_name (and last_name) to sign up.");
    let phone = input.phone ? normalizePhone(input.phone) : null;
    if (phone && [...this.clients.values()].some((c) => c.phone === phone)) phone = null;
    const client = this.createClient({ first_name: input.first_name, last_name: input.last_name, email: input.email, phone, lead_source: APP_LEAD_SOURCE });
    return this.issueTokens(client, true);
  }

  createClient(input: Pick<Client, "first_name" | "last_name" | "email" | "phone" | "lead_source">): Client {
    const client: Client = { client_id: this.nextId("c"), active: true, creation_date: iso(Date.now()), ...input };
    this.clients.set(client.client_id, client);
    return client;
  }

  findByContact(email: string | null, phone: string | null): Client | undefined {
    const p = phone ? normalizePhone(phone) : null;
    return [...this.clients.values()].find((c) => (email && c.email?.toLowerCase() === email) || (p && c.phone === p));
  }

  /** Staff client search: name, email or phone, best (exact email) first. */
  search(q: string, limit: number) {
    const needle = q.trim().toLowerCase();
    const digits = needle.replace(/\D/g, "");
    const score = (c: Client) => {
      if (c.email?.toLowerCase() === needle) return 3;
      const name = [c.first_name, c.last_name].filter(Boolean).join(" ").toLowerCase();
      if (name.includes(needle) || c.email?.toLowerCase().includes(needle)) return 2;
      if (digits.length >= 3 && c.phone?.replace(/\D/g, "").includes(digits)) return 1;
      return 0;
    };
    return [...this.clients.values()]
      .map((c) => ({ c, s: score(c) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, limit)
      .map(({ c }) => ({ client_id: c.client_id, first_name: c.first_name, last_name: c.last_name, email: c.email, phone: c.phone, active: c.active, photo_url: null }));
  }

  // --- booking rules (`engines/booking/booking_service.py`) ------------------

  private purchasable(o: Offering) {
    return this.packages
      .filter((p) => p.active && p.listed)
      .filter((p) => (p.grants_all || p.grants_offering_ids.includes(o.id)) && (!o.accepted_package_ids.length || o.accepted_package_ids.includes(p.id)))
      .map((p) => this.publicPackage(p));
  }

  /** The entitlement that pays for a seat: active, started, not ended, covering the offering, with a credit left. */
  private coveringEntitlement(clientId: string, o: Offering, startAt: string): Entitlement | null {
    const at = Date.parse(startAt);
    const ends = (e: Entitlement) => (e.ends_at ? Date.parse(e.ends_at) : Infinity);
    const candidates = this.clientEntitlements(clientId).filter(
      (e) =>
        e.status === "active" &&
        Date.parse(e.starts_at) <= at &&
        ends(e) > at &&
        (e.grants_all || e.grants_offering_ids.includes(o.id)) &&
        (!o.accepted_package_ids.length || o.accepted_package_ids.includes(e.package_id)) &&
        (e.credits_total === null || e.credits_used < e.credits_total),
    );
    candidates.sort((a, b) => ends(a) - ends(b) || Number(a.credits_total !== null) - Number(b.credits_total !== null));
    return candidates[0] ?? null;
  }

  private checkWindow(o: Offering, startAt: string) {
    const start = Date.parse(startAt);
    const opens = start - o.booking_window.opens_days_before * 86_400_000;
    const closes = start - o.booking_window.closes_minutes_before * 60_000;
    const now = Date.now();
    if (now < opens) throw new RepFlowError("OUTSIDE_BOOKING_WINDOW", "Booking is not open yet", { opens_at: iso(opens), closes_at: iso(closes) });
    if (now >= closes) throw new RepFlowError("OUTSIDE_BOOKING_WINDOW", "Booking has closed for this session", { opens_at: iso(opens), closes_at: iso(closes) });
  }

  /** The entitlement that will pay, or ENTITLEMENT_REQUIRED; null when the offering needs none. */
  private paymentFor(clientId: string, o: Offering, startAt: string): Entitlement | null {
    if (!o.requires_entitlement) return null;
    const ent = this.coveringEntitlement(clientId, o, startAt);
    if (ent) return ent;
    const offers = this.purchasable(o);
    throw new RepFlowError("ENTITLEMENT_REQUIRED", offers.length ? `Requires one of: ${offers.map((p) => p.name).join(", ")}` : "A package is required", {
      purchasable_packages: offers,
    });
  }

  private seat(clientId: string, session: Session, o: Offering): Booking {
    const existing = this.bookings.get(`${session.id}__${clientId}`);
    if (existing && existing.status !== "cancelled") {
      throw new RepFlowError("ALREADY_BOOKED", "You're already booked for this session", { booking_id: existing.id, status: existing.status });
    }
    const ent = this.paymentFor(clientId, o, session.start_at);
    if (this.seated(session.id).length >= session.capacity) {
      throw new RepFlowError("FULL", "This session is full", { waitlist_available: false });
    }
    if (ent && ent.credits_total !== null) ent.credits_used += 1;
    const booking: Booking = {
      id: `${session.id}__${clientId}`,
      session_id: session.id,
      offering_id: o.id,
      client_id: clientId,
      title: session.title,
      session_start_at: session.start_at,
      status: "booked",
      entitlement_id: ent?.id ?? null,
      credit_consumed: Boolean(ent && ent.credits_total !== null),
      credit_refunded: false,
      late_cancel: false,
      created_at: iso(Date.now()),
      cancelled_at: null,
    };
    this.bookings.set(booking.id, booking);
    return booking;
  }

  book(clientId: string, sessionId: string): Booking {
    const session = this.session(sessionId);
    if (session.status === "cancelled") throw new RepFlowError("SESSION_CANCELLED", "This session was cancelled");
    const o = this.offering(session.offering_id);
    this.checkWindow(o, session.start_at);
    return this.seat(clientId, session, o);
  }

  bookAppointment(clientId: string, offeringId: string, staffUserId: string, startAt: string): Booking {
    const o = this.offering(offeringId);
    if (o.kind !== "appointment") throw new RepFlowError("OFFERING_NOT_FOUND", "Offering not found");
    const start = Date.parse(startAt);
    const day = dateIn(this.location.timezone, new Date(start));
    const open = this.slots(o, day, day, staffUserId).some((s) => Date.parse(s.start_at) === start);
    if (!open) {
      this.checkWindow(o, iso(start));
      throw new RepFlowError("SLOT_UNAVAILABLE", "That time is no longer available");
    }
    this.paymentFor(clientId, o, iso(start));
    const session = this.addSession(this.nextId("apt"), o, new Date(start), { staff_user_ids: [staffUserId] });
    return this.seat(clientId, session, o);
  }

  cancel(clientId: string, bookingId: string): Booking {
    const b = this.bookings.get(bookingId);
    if (!b || b.client_id !== clientId) throw new RepFlowError("BOOKING_NOT_FOUND", "Booking not found");
    if (b.status === "cancelled" || b.status === "checked_in") throw new RepFlowError("INVALID_STATE", `Booking is ${b.status.replace("_", " ")}`);
    const session = this.session(b.session_id);
    const start = Date.parse(session.start_at);
    if (start <= Date.now()) throw new RepFlowError("SESSION_STARTED", "This session has already started");
    const cutoff = start - this.offering(b.offering_id).cancellation_cutoff_minutes * 60_000;
    if (Date.now() < cutoff) {
      const ent = b.entitlement_id ? this.entitlements.get(b.entitlement_id) : undefined;
      if (ent && b.credit_consumed) ent.credits_used = Math.max(0, ent.credits_used - 1);
      b.credit_refunded = b.credit_consumed;
    } else {
      b.late_cancel = true;
    }
    b.status = "cancelled";
    b.cancelled_at = iso(Date.now());
    if (session.kind === "appointment") session.status = "cancelled";
    return b;
  }

  /** Open appointment times on local dates `start..end` (`engines/booking/slots.py`). */
  slots(o: Offering, start: string, end: string, staffUserId?: string) {
    const span = o.duration_minutes * 60_000;
    const buffer = o.buffer_minutes * 60_000;
    const now = Date.now();
    const out: { offering_id: string; staff_user_id: string; start_at: string; end_at: string }[] = [];
    for (const staffId of o.staff_user_ids.filter((s) => !staffUserId || s === staffUserId)) {
      const availability = this.staff.find((s) => s.user_id === staffId)?.availability ?? [];
      const busy = [...this.sessions.values()]
        .filter((s) => s.status === "scheduled" && s.staff_user_ids.includes(staffId))
        .map((s) => [Date.parse(s.start_at) - buffer, Date.parse(s.end_at) + buffer] as const);
      for (let day = start; day <= end; day = addDays(day, 1)) {
        for (const w of availability.filter((x) => x.weekday === isoWeekday(day))) {
          const windowEnd = localToUtc(day, w.end_time, this.location.timezone).getTime();
          for (let cursor = localToUtc(day, w.start_time, this.location.timezone).getTime(); cursor + span <= windowEnd; cursor += span + buffer) {
            const opens = cursor - o.booking_window.opens_days_before * 86_400_000;
            const closes = cursor - o.booking_window.closes_minutes_before * 60_000;
            if (now < opens || now >= closes) continue;
            if (busy.some(([b0, b1]) => cursor < b1 && cursor + span > b0)) continue;
            out.push({ offering_id: o.id, staff_user_id: staffId, start_at: iso(cursor), end_at: iso(cursor + span) });
          }
        }
      }
    }
    return out.sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at));
  }

  // --- packages ------------------------------------------------------------

  /** A package as clients see it, without its price when that is not shown before checkout. */
  publicPackage(p: Package) {
    const { active: _a, audience: _u, listed: _l, show_price, external_reference: _e, category_id: _c, created_by: _b, created_at: _ca, updated_at: _ua, ...view } = p;
    return show_price ? view : { ...view, price_cents: null, price_display: null, payment_plan: null };
  }

  /** A package as those who edit it see it. */
  editorPackage(p: Package) {
    const sync = p.price_cents !== null && this.location.payments_connected ? { provider: "stripe", state: "synced", error: null, changed_there: {}, synced_at: p.updated_at } : null;
    return { ...p, sync };
  }

  private checkPackage(p: Package) {
    const refuse = (message: string) => {
      throw new RepFlowError("INVALID_INPUT", message);
    };
    if (p.payment_plan && p.kind === "recurring") refuse("A recurring package cannot have a payment plan");
    if (p.payment_plan && p.price_cents === null) refuse("A payment plan needs a price");
    const unknown = p.grants_offering_ids.find((id) => !this.offerings.some((o) => o.id === id));
    if (unknown) refuse(`Unknown offering: ${unknown}`);
  }

  createPackage(input: PackageInput & { name: string; kind: Package["kind"] }, author: string, idempotencyKey?: string): Package {
    const first = idempotencyKey && this.packageKeys.get(idempotencyKey);
    if (first) return this.package(first);
    const base = toPackage({ id: this.nextId("pkg"), session_credits: null, validity_days: null, price_cents: null, name: input.name, kind: input.kind });
    const p: Package = { ...base, ...input, created_by: author };
    p.recurring_interval = p.kind === "recurring" ? (p.recurring_interval ?? "month") : null;
    p.price_display = priceDisplay(p);
    this.checkPackage(p);
    this.packages.push(p);
    if (idempotencyKey) this.packageKeys.set(idempotencyKey, p.id);
    return p;
  }

  updatePackage(id: string, changes: PackageInput, expectedUpdatedAt: string | null): Package {
    const p = this.package(id);
    if (expectedUpdatedAt && Date.parse(expectedUpdatedAt) !== Date.parse(p.updated_at)) {
      throw new RepFlowError("PACKAGE_CHANGED", "This package was changed since you opened it");
    }
    const next = { ...p, ...changes, updated_at: new Date(Math.max(Date.now(), Date.parse(p.updated_at) + 1)).toISOString() };
    next.price_display = "price_cents" in changes || "currency" in changes ? priceDisplay(next) : next.price_display;
    this.checkPackage(next);
    return Object.assign(p, next);
  }

  /** `POST /me/checkout`, up to the processor's page. */
  checkout(clientId: string, packageId: string, input: Pick<Checkout, "success_url" | "cancel_url" | "pay_in_installments">): Checkout {
    const p = this.packages.find((x) => x.id === packageId && x.active);
    if (!p) throw new RepFlowError("PACKAGE_NOT_FOUND", "Package not found");
    if (p.price_cents === null) throw new RepFlowError("PACKAGE_NOT_FOR_SALE", "This package is not sold online");
    if (input.pay_in_installments && !p.payment_plan) throw new RepFlowError("PLAN_NOT_AVAILABLE", "This package has no payment plan");
    if (!this.location.payments_connected) throw new RepFlowError("PAYMENTS_NOT_CONFIGURED", "Online payments are not set up for this location");
    const paying = this.clientEntitlements(clientId).some((e) => e.package_id === p.id && (e.plan_status === "active" || e.plan_status === "past_due"));
    if (paying) throw new RepFlowError("ALREADY_OWNED", p.kind === "recurring" ? "You already have this membership" : "You are still paying for this package");
    const checkout: Checkout = { id: crypto.randomUUID(), client_id: clientId, package_id: p.id, ...input, paid: false };
    this.checkouts.set(checkout.id, checkout);
    return checkout;
  }

  /** The processor reported the payment: grants the package under the checkout's id. Safe to repeat. */
  pay(checkout: Checkout) {
    if (checkout.paid) return;
    checkout.paid = true;
    const p = this.package(checkout.package_id);
    const ent = this.grant(checkout.client_id, p.id, { provider: "stripe", id: checkout.id });
    if (p.kind === "recurring" || checkout.pay_in_installments) {
      ent.plan_status = "active";
      ent.plan_installments = checkout.pay_in_installments ? p.payment_plan!.installments : null;
      ent.plan_amount_cents = checkout.pay_in_installments ? p.payment_plan!.amount_cents : p.price_cents;
      ent.plan_payments_made = 1;
      ent.plan_period_end = iso(Date.now() + INTERVAL_DAYS[p.recurring_interval ?? "month"]! * 86_400_000);
    }
  }

  setCancelAtPeriodEnd(clientId: string, entitlementId: string, cancel: boolean): Entitlement {
    const e = this.entitlements.get(entitlementId);
    if (!e || e.client_id !== clientId) throw new RepFlowError("ENTITLEMENT_NOT_FOUND", "Package not found");
    if (e.kind !== "recurring" || (e.plan_status !== "active" && e.plan_status !== "past_due")) throw new RepFlowError("INVALID_STATE", "This is not a running membership");
    e.plan_cancel_at_period_end = cancel;
    return e;
  }

  /** Grants a package, as a staff grant or a paid checkout does. */
  grant(clientId: string, packageId: string, opts: { provider: string; startsAt?: number; id?: string }): Entitlement {
    const p = this.package(packageId);
    const starts = opts.startsAt ?? Date.now();
    const ent: Entitlement = {
      id: opts.id ?? this.nextId("ent"),
      client_id: clientId,
      package_id: p.id,
      package_name: p.name,
      kind: p.kind,
      status: "active",
      starts_at: iso(starts),
      ends_at: p.validity_days === null ? null : iso(starts + p.validity_days * 86_400_000),
      credits_total: p.session_credits,
      credits_used: 0,
      recurring_interval: p.recurring_interval,
      grants_all: p.grants_all,
      grants_offering_ids: p.grants_offering_ids,
      provider: opts.provider,
      granted_by: opts.provider === "manual" ? "u_owner" : "system",
      created_at: iso(starts),
      plan_installments: null,
      plan_amount_cents: null,
      plan_payments_made: null,
      plan_status: null,
      plan_period_end: null,
      plan_cancel_at_period_end: false,
    };
    this.entitlements.set(ent.id, ent);
    return ent;
  }
}
