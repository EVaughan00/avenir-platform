/** RepFlow public booking API v1 shapes, snake_case as RepFlow sends them (RepFlow `docs/booking-api.md`). */

/** `GET ""`, the location root. */
export interface RfLocation {
  id: string;
  name: string;
  slug: string | null;
  timezone: string;
}

export interface RfStaffRef {
  user_id: string;
  name: string;
}

/** `GET /offerings`: a bookable class or appointment type. */
export interface RfOffering {
  id: string;
  kind: "class" | "appointment";
  title: string;
  description: string;
  duration_minutes: number;
  price_display: string | null;
  requires_entitlement: boolean;
  staff: RfStaffRef[];
  location_room: string | null;
}

/** `GET /packages`. */
export interface RfPackage {
  id: string;
  name: string;
  description: string;
  kind: "one_time" | "recurring";
  session_credits: number | null;
  validity_days: number | null;
  recurring_interval: "week" | "month" | "year" | null;
  grants_all: boolean;
  grants_offering_ids: string[];
  price_display: string | null;
  purchase_url: string | null;
  /** Null when the package has no price, or hides it until checkout. */
  price_cents?: number | null;
  currency?: string;
  payment_plan?: { installments: number; amount_cents: number } | null;
}

/** `GET /server/packages`: a package as those who edit it see it. */
export interface RfEditorPackage extends RfPackage {
  active: boolean;
  listed: boolean;
  show_price: boolean;
  /** Null when the package has no price or the location has no payment processor. */
  sync: { provider: string; state: "pending" | "synced" | "error" | "changed"; error: string | null } | null;
  updated_at: string;
}

/** What `POST /server/packages` and `PATCH /server/packages/{id}` accept, of the fields the template uses. */
export type RfPackageInput = Partial<
  Pick<
    RfEditorPackage,
    | "name"
    | "description"
    | "kind"
    | "session_credits"
    | "validity_days"
    | "recurring_interval"
    | "grants_all"
    | "grants_offering_ids"
    | "price_cents"
    | "currency"
    | "payment_plan"
    | "listed"
    | "active"
  >
>;

export type RfPersonKind = "client" | "staff";

/** `POST /server/links`. */
export interface RfLinkAnswer {
  result: "linked" | "needs_confirmation" | "created" | "not_found";
  client_id: string | null;
  staff_user_id: string | null;
}

/** `GET /server/staff`. A role is the location's own, so access is decided from `permissions`. */
export interface RfStaffMember {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  status: "active" | "inactive";
  role: string;
  role_name: string;
  permissions: string[];
}

/** `membership` in `GET /server/clients/{id}`, in words RepFlow writes for the client. */
export interface RfMembership {
  state: "none" | "starting" | "active" | "canceling" | "past_due" | "paused" | "ended";
  plan: string | null;
  label: string;
  detail: string | null;
  action: "none" | "update_card" | "contact";
}

/** `GET /sessions`, and `session` in a `/server/sessions` roster. */
export interface RfSession {
  id: string;
  offering_id: string;
  kind: "class" | "appointment";
  title: string;
  start_at: string;
  end_at: string;
  timezone: string;
  capacity: number;
  spots_left: number;
  status: string;
  staff: RfStaffRef[];
  location_room: string | null;
}

/** `GET /offerings/{id}/slots`: an open appointment time. */
export interface RfSlot {
  offering_id: string;
  staff_user_id: string;
  start_at: string;
  end_at: string;
}

export interface RfClientRef {
  client_id: string;
  first_name: string | null;
  last_name: string | null;
}

export type RfBookingStatus = "booked" | "waitlisted" | "cancelled" | "checked_in" | "no_show";

export interface RfBooking {
  id: string;
  session_id: string;
  offering_id: string;
  title: string;
  session_start_at: string;
  status: RfBookingStatus;
  client?: RfClientRef | null;
}

export interface RfEntitlement {
  id: string;
  package_id: string;
  package_name: string;
  kind: "one_time" | "recurring";
  status: "active" | "expired" | "cancelled" | "paused";
  starts_at: string;
  ends_at: string | null;
  credits_remaining: number | null;
  /** Billing of a membership or payment plan bought at checkout; null for anything else. */
  plan_status?: "active" | "past_due" | "paid" | "ended" | null;
  plan_period_end?: string | null;
  plan_cancel_at_period_end?: boolean;
}

/** `client` in `GET /server/clients/{id}`: RepFlow's stored client record. */
export interface RfClientRecord {
  client_id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  status: "lead" | "intro_package" | "membership" | "lapsed" | "inactive" | null;
  active: boolean;
}

export interface RfClientDetail {
  client: RfClientRecord;
  membership?: RfMembership;
  entitlements: RfEntitlement[];
  upcoming_bookings: RfBooking[];
}

/** `GET /server/clients`. */
export interface RfClientSearchResult {
  client_id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
}

export interface RfRoster {
  session: RfSession;
  bookings: RfBooking[];
}

/** `POST /auth/server-session` (and `/auth/otp/verify`). */
export interface RfTokenPair {
  access_token: string;
  expires_at: string;
  refresh_token: string;
  client: { client_id: string; email: string | null };
  client_created: boolean;
}

/** RepFlow's error body. Request validation failures carry only `detail`, a list of `{ msg }`. */
export interface RfErrorBody {
  detail?: unknown;
  error?: { code?: string; message?: string; purchasable_packages?: RfPackage[] };
}

export interface RfOutboxMessage {
  id: string;
  client_id: string;
  to: string;
  body: string;
  sent_at: string;
}
