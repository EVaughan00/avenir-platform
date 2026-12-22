import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** `seed/business.json`, in RepFlow's own concepts. Weekdays are ISO, Monday = 0 to Sunday = 6, as in RepFlow. */
export interface Seed {
  location: { id: string; name: string; slug: string; timezone: string; phone: string | null; email: string | null; payments_connected: boolean };
  referral_program?: ReferralProgram;
  staff: { user_id: string; name: string; availability: { weekday: number; start_time: string; end_time: string }[] }[];
  offerings: SeedOffering[];
  packages: SeedPackage[];
  clients: SeedClient[];
}

/** A reward of RepFlow's referral program (RepFlow `docs/referrals.md`). `value` is a percentage, or cents for `amount_off`. */
export interface Reward {
  kind: "percent_off" | "amount_off";
  value: number;
  package_ids: string[];
  expires_in_days: number | null;
  label: string;
}

export interface ReferralProgram {
  enabled: boolean;
  friend_reward: Reward | null;
  referrer_reward: Reward | null;
  referrer_reward_trigger: "friend_signup" | "friend_first_purchase";
  share_url_template: string | null;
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
