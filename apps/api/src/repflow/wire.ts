/** RepFlow's snake_case shapes (docs/repflow.md). */

export interface RfStudio {
  id: string;
  name: string;
  timezone: string;
  phone: string | null;
  email: string | null;
}

export interface RfOffering {
  id: string;
  name: string;
  kind: "intro" | "class_pack" | "membership" | "appointment";
  description: string | null;
  price_cents: number;
  currency: string;
  sessions: number | null;
  duration_days: number | null;
}

export interface RfSession {
  id: string;
  kind: "class" | "appointment";
  name: string;
  starts_at: string;
  ends_at: string;
  staff_name: string | null;
  location: string | null;
  capacity: number;
  booked: number;
}

export interface RfClient {
  id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  status: "lead" | "trial" | "member" | "inactive";
  packages: { offering_id: string; name: string; remaining_sessions: number | null; expires_at: string | null }[];
}

export interface RfBooking {
  id: string;
  session_id: string;
  kind: "class" | "appointment";
  name: string;
  starts_at: string;
  ends_at: string;
  status: "booked" | "cancelled";
}

export interface RfOutboxMessage {
  id: string;
  client_id: string;
  to: string;
  body: string;
  sent_at: string;
}
