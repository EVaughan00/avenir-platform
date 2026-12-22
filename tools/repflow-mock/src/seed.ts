import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export type Kind = "intro" | "class_pack" | "membership" | "appointment";
export type Status = "lead" | "trial" | "member" | "inactive";

export interface Offering {
  id: string;
  name: string;
  kind: Kind;
  description: string | null;
  price_cents: number;
  currency: string;
  sessions: number | null;
  duration_days: number | null;
}

export interface Template {
  name: string;
  weekdays: number[];
  times: string[];
  duration_minutes: number;
  staff_name: string | null;
  location: string | null;
  capacity?: number;
}

export interface SeedClient {
  id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  status: Status;
  packages: { offering_id: string; remaining_sessions: number | null; expires_in_days: number | null }[];
}

export interface Seed {
  studio: { id: string; name: string; timezone: string; phone: string | null; email: string | null };
  offerings: Offering[];
  class_templates: Template[];
  appointment_templates: Template[];
  clients: SeedClient[];
}

export function loadSeed(): Seed {
  return JSON.parse(readFileSync(fileURLToPath(new URL("../../../seed/business.json", import.meta.url)), "utf8"));
}
