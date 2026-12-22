import { ApiError, badRequest, conflict, notFound, upstreamError } from "../lib/errors.js";
import type { Attendee, Booking, Business, Client, Lead, Offering, Session, SentSms } from "../types.js";
import type { RfBooking, RfClient, RfOffering, RfOutboxMessage, RfSession, RfStudio } from "./wire.js";

export const toBusiness = (s: RfStudio): Business => ({ name: s.name, timezone: s.timezone, phone: s.phone ?? null, email: s.email ?? null });

export const toOffering = (o: RfOffering): Offering => ({
  id: o.id,
  name: o.name,
  kind: o.kind,
  description: o.description ?? null,
  price: { amount: o.price_cents, currency: o.currency },
  sessions: o.sessions ?? null,
  durationDays: o.duration_days ?? null,
});

export const toSession = (s: RfSession): Session => ({
  id: s.id,
  kind: s.kind,
  name: s.name,
  startsAt: s.starts_at,
  endsAt: s.ends_at,
  staffName: s.staff_name ?? null,
  location: s.location ?? null,
  capacity: s.capacity,
  spotsLeft: Math.max(0, s.capacity - s.booked),
});

export const toClient = (c: RfClient): Client => ({
  id: c.id,
  firstName: c.first_name,
  lastName: c.last_name ?? null,
  email: c.email ?? null,
  phone: c.phone ?? null,
  status: c.status,
  packages: c.packages.map((p) => ({
    offeringId: p.offering_id,
    name: p.name,
    remainingSessions: p.remaining_sessions ?? null,
    expiresAt: p.expires_at ?? null,
  })),
});

export const toBooking = (b: RfBooking): Booking => ({
  id: b.id,
  sessionId: b.session_id,
  kind: b.kind,
  name: b.name,
  startsAt: b.starts_at,
  endsAt: b.ends_at,
  status: b.status,
});

const INTEGRATIONS = "/api/integrations/v1";

/** The one HTTP client for RepFlow. Every call acts on the studio that owns the key. */
export class RepFlow {
  constructor(
    private readonly baseUrl: string,
    private readonly key: string,
  ) {}

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl.replace(/\/$/, "")}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.key}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (error) {
      console.error(`[repflow] ${method} ${path} failed`, error);
      throw upstreamError();
    }
    if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T;
    throw await toApiError(res, `${method} ${path}`);
  }

  studio = async () => toBusiness(await this.request<RfStudio>("GET", `${INTEGRATIONS}/studio`));

  offerings = async () => (await this.request<{ offerings: RfOffering[] }>("GET", `${INTEGRATIONS}/offerings`)).offerings.map(toOffering);

  async schedule(from: string, to: string): Promise<Session[]> {
    const q = new URLSearchParams({ from, to });
    return (await this.request<{ sessions: RfSession[] }>("GET", `${INTEGRATIONS}/schedule?${q}`)).sessions.map(toSession);
  }

  async findClients(filter: { email?: string; phone?: string; q?: string }): Promise<Client[]> {
    const q = new URLSearchParams(Object.entries(filter).filter((e): e is [string, string] => Boolean(e[1])));
    return (await this.request<{ clients: RfClient[] }>("GET", `${INTEGRATIONS}/clients?${q}`)).clients.map(toClient);
  }

  client = async (id: string) => toClient(await this.request<RfClient>("GET", `${INTEGRATIONS}/clients/${encodeURIComponent(id)}`));

  async clientBookings(clientId: string): Promise<Booking[]> {
    const res = await this.request<{ bookings: RfBooking[] }>("GET", `${INTEGRATIONS}/clients/${encodeURIComponent(clientId)}/bookings`);
    return res.bookings.map(toBooking);
  }

  book = async (clientId: string, sessionId: string) =>
    toBooking(await this.request<RfBooking>("POST", `${INTEGRATIONS}/bookings`, { client_id: clientId, session_id: sessionId }));

  cancelBooking = (bookingId: string) => this.request<void>("DELETE", `${INTEGRATIONS}/bookings/${encodeURIComponent(bookingId)}`);

  async attendees(sessionId: string): Promise<Attendee[]> {
    const res = await this.request<{ attendees: { client_id: string; name: string }[] }>(
      "GET",
      `${INTEGRATIONS}/sessions/${encodeURIComponent(sessionId)}/attendees`,
    );
    return res.attendees.map((a) => ({ clientId: a.client_id, name: a.name }));
  }

  /** A hosted checkout page on the studio's own payment processor. */
  async checkout(input: { clientId: string; offeringId: string; successUrl: string; cancelUrl: string }): Promise<{ url: string }> {
    const res = await this.request<{ checkout_id: string; url: string }>("POST", `${INTEGRATIONS}/checkout`, {
      client_id: input.clientId,
      offering_id: input.offeringId,
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
    });
    return { url: res.url };
  }

  sendSms = (clientId: string, body: string) =>
    this.request<unknown>("POST", `${INTEGRATIONS}/clients/${encodeURIComponent(clientId)}/messages`, { channel: "sms", body });

  /** POST /webhooks/leads: matches an existing client by email or phone, otherwise creates a lead. */
  async submitLead(lead: Lead): Promise<{ clientId: string; created: boolean }> {
    const res = await this.request<{ client_id: string; created: boolean }>("POST", "/webhooks/leads", {
      first_name: lead.firstName,
      last_name: lead.lastName ?? null,
      email: lead.email ?? null,
      phone: lead.phone ?? null,
      source: lead.source,
      ...(lead.fields?.length ? { fields: lead.fields } : {}),
      submitted_at: new Date().toISOString(),
    });
    return { clientId: res.client_id, created: res.created };
  }

  /** The RepFlow mock's SMS outbox. */
  async devOutbox(): Promise<SentSms[]> {
    const res = await this.request<{ messages: RfOutboxMessage[] }>("GET", "/dev/outbox");
    return res.messages.map((m) => ({ id: m.id, clientId: m.client_id, to: m.to, body: m.body, sentAt: m.sent_at }));
  }
}

async function toApiError(res: Response, what: string): Promise<ApiError> {
  const detail = await res
    .json()
    .then((b) => (b as { detail?: unknown }).detail)
    .catch(() => undefined);
  const message = typeof detail === "string" ? detail : null;
  if (res.status === 404) return notFound(message ?? "Not found");
  if (res.status === 409 && message === "payments_not_configured") return conflict("Online payments aren't set up for this studio yet.");
  if (res.status === 409) return conflict(message ?? "Conflict");
  if (res.status === 400) return badRequest(message ?? "Bad request");
  console.error(`[repflow] ${what} returned ${res.status}`, detail);
  return upstreamError();
}
