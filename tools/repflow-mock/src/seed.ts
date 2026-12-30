import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** `seed/business.json`, in RepFlow's own concepts. Weekdays are ISO, Monday = 0 to Sunday = 6, as in RepFlow. */
export interface Seed {
  location: { id: string; name: string; slug: string; timezone: string; phone: string | null; email: string | null; payments_connected: boolean };
  /** The location's own roles: named sets of RepFlow permissions. */
  roles: SeedRole[];
  staff: SeedStaff[];
  offerings: SeedOffering[];
  packages: SeedPackage[];
  clients: SeedClient[];
}

export interface SeedRole {
  id: string;
  name: string;
  permissions: string[];
}

export interface SeedStaff {
  user_id: string;
  name: string;
  email: string;
  /** A role id. */
  role: string;
  status?: "active" | "inactive";
  shown_to_clients?: boolean;
  public_title?: string | null;
  availability: { weekday: number; start_time: string; end_time: string }[];
}

export interface SeedOffering {
  id: string;
  kind: "class" | "appointment";
  title: string;
  description?: string;
  duration_minutes: number;
  default_capacity?: number;
  staff_user_ids: string[];
  location_room?: string | null;
  requires_entitlement?: boolean;
  accepted_package_ids?: string[];
  buffer_minutes?: number;
  booking_window?: { opens_days_before: number; closes_minutes_before: number };
  cancellation_cutoff_minutes?: number;
  /** Weekly schedule rules, classes only. */
  schedule?: { by_weekday: number[]; times: string[] }[];
}

export interface SeedPackage {
  id: string;
  name: string;
  description?: string;
  kind: "one_time" | "recurring";
  session_credits: number | null;
  validity_days: number | null;
  recurring_interval?: "week" | "month" | "year" | null;
  grants_all?: boolean;
  grants_offering_ids?: string[];
  price_cents: number | null;
  currency?: string;
  price_display?: string | null;
  purchase_url?: string | null;
  payment_plan?: { installments: number; amount_cents: number } | null;
}

export interface SeedClient {
  client_id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  entitlements: { package_id: string; starts_days_ago: number; credits_used: number }[];
}

export function loadSeed(): Seed {
  return JSON.parse(readFileSync(fileURLToPath(new URL("../../../seed/business.json", import.meta.url)), "utf8"));
}
