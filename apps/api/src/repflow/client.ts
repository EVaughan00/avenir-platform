import { badRequest, conflict, notFound, unavailable, upstreamError } from "../lib/errors.js";
import { addDays, daysBetween } from "../lib/dates.js";
import type { Attendee, Booking, Business, Client, Lead, Offering, SentSms, Session } from "../types.js";
import { RepFlowError, errorMessage, isApiError, toApiError } from "./errors.js";
import { appointmentIds, attendees, classToSession, isBuyable, slotToSession, toBooking, toClient, toOffering, type Catalog } from "./map.js";
import { decodeSessionId } from "./session-id.js";
import { ClientTokens } from "./tokens.js";
import type {
  RfBooking,
  RfClientDetail,
  RfClientSearchResult,
  RfErrorBody,
  RfLocation,
  RfOffering,
  RfOutboxMessage,
  RfPackage,
  RfRoster,
  RfSession,
  RfSlot,
  RfTokenPair,
} from "./wire.js";

export interface RepFlowConfig {
  /** RepFlow API origin, e.g. `http://localhost:8811`. */
  url: string;
  /** Location slug or id. */
  location: string;
  /** A server key (`rfk_`), sent as `X-RepFlow-Key`. Without one, only leads (and the dev outbox) work. */
  appKey?: string | undefined;
  /** A lead webhook key (`rfl_`). */
  leadKey: string;
  now?: () => number;
}

/** The RepFlow client a signed-in account acts as. `email` is the client's email in RepFlow. */
export interface ClientIdentity {
  clientId: string;
  email: string;
}

const TIMEOUT_MS = 10_000;
/** Catalog reads (location, offerings, packages) are reused this long; RepFlow marks them cacheable for 60 s. */
const CATALOG_TTL_MS = 60_000;
/** `GET /server/sessions` covers at most 7 local dates. */
const ROSTER_DAYS = 7;
const SEARCH_LIMIT = 20;
const enc = encodeURIComponent;
/** A request path for logs: no query string, which can carry an email. */
const logPath = (url: string) => url.split("?")[0];

/** An id as one URL path segment. URL parsing would resolve `.` and `..` into another route, so they name nothing. */
function segment(id: string): string {
  if (!id || id === "." || id === "..") throw notFound();
  return enc(id);
}

/** What `POST /auth/server-session` gave: a client, or why RepFlow would not pick one. */
export type SessionStart = { clientId: string } | { refused: "signup_required" | "ambiguous" };

/**
 * The one HTTP client for RepFlow's public booking API v1, acting for one location with a server key. Catalog and
 * staff reads use the key alone; a client's own bookings and checkouts use a client access token from a server
 * session (`POST /auth/server-session`), cached per process.
 */
export class RepFlow {
  private readonly tokens: ClientTokens;
  private readonly catalogCache = new Map<string, { at: number; value: Promise<unknown> }>();
  private readonly pendingSessions = new Map<string, Promise<string>>();
  private readonly now: () => number;

  constructor(private readonly config: RepFlowConfig) {
    this.now = config.now ?? Date.now;
    this.tokens = new ClientTokens(this.now);
  }

  private get origin() {
    return this.config.url.replace(/\/$/, "");
  }

  private get base() {
    return `${this.origin}/api/public/v1/locations/${enc(this.config.location)}`;
  }

  /** One request. Throws RepFlowError for a RepFlow refusal and upstream_error when RepFlow does not answer. */
  private async send<T>(method: string, url: string, opts: { body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers: { ...opts.headers, ...(opts.body === undefined ? {} : { "Content-Type": "application/json" }) },
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      console.error(`[repflow] ${method} ${logPath(url)} failed`, error);
      throw upstreamError();
    }
    if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T;
    const body = ((await res.json().catch(() => ({}))) ?? {}) as RfErrorBody;
    throw new RepFlowError(res.status, body.error?.code ?? null, errorMessage(body) ?? res.statusText, body);
  }

  /** The server key header, or 503 unavailable when this deployment has no key. */
  private keyHeader(): { "X-RepFlow-Key": string } {
    if (!this.config.appKey) throw unavailable("Booking, schedule and accounts are not available yet: REPFLOW_APP_KEY is not set.");
    return { "X-RepFlow-Key": this.config.appKey };
  }

  /** A location route with the server key, RepFlow errors mapped to API errors. */
  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers = this.keyHeader();
    try {
      return await this.send<T>(method, `${this.base}${path}`, { body, headers });
    } catch (error) {
      throw error instanceof RepFlowError ? toApiError(error, `${method} ${logPath(path)}`) : error;
    }
  }

  private cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.catalogCache.get(key);
    if (hit && this.now() - hit.at < CATALOG_TTL_MS) return hit.value as Promise<T>;
    const value = load();
    this.catalogCache.set(key, { at: this.now(), value });
    value.catch(() => this.catalogCache.delete(key));
    return value;
  }

  // --- catalog -------------------------------------------------------------

  private location = () => this.cached("location", () => this.call<RfLocation>("GET", ""));
  private rfOfferings = () => this.cached("offerings", () => this.call<RfOffering[]>("GET", "/offerings"));
  private packages = () => this.cached("packages", () => this.call<RfPackage[]>("GET", "/packages"));

  private async catalog(): Promise<Catalog> {
    const [location, offerings, packages] = await Promise.all([this.location(), this.rfOfferings(), this.packages()]);
    return { timezone: location.timezone, offerings, packages };
  }

  /** The location's name and time zone. RepFlow's public API does not expose its phone or email. */
  async business(): Promise<Business> {
    const loc = await this.location();
    return { name: loc.name, timezone: loc.timezone, phone: null, email: null };
  }

  async timezone(): Promise<string> {
    return (await this.location()).timezone;
  }

  /** Packages the apps can sell (one-time, with a price), as offerings. */
  async offerings(): Promise<Offering[]> {
    const [packages, offerings] = await Promise.all([this.packages(), this.rfOfferings()]);
    const appointments = appointmentIds(offerings);
    return packages.filter(isBuyable).map((p) => toOffering(p, appointments));
  }

  /** Class sessions and open appointment slots on local dates `from..to`, by start time. */
  async schedule(from: string, to: string): Promise<Session[]> {
    const [timezone, offerings] = await Promise.all([this.timezone(), this.rfOfferings()]);
    const range = `start=${from}&end=${to}`;
    const appointmentTypes = offerings.filter((o) => o.kind === "appointment");
    const [classes, ...slots] = await Promise.all([
      this.call<RfSession[]>("GET", `/sessions?${range}`),
      ...appointmentTypes.map((o) => this.call<RfSlot[]>("GET", `/offerings/${segment(o.id)}/slots?${range}`)),
    ]);
    const sessions = [
      ...(classes as RfSession[]).map(classToSession),
      ...(slots as RfSlot[][]).flatMap((list, i) => list.map((slot) => slotToSession(slot, appointmentTypes[i]!, timezone))),
    ];
    return sessions.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  }

  // --- clients (server key) --------------------------------------------------

  private async detail(id: string): Promise<{ detail: RfClientDetail; catalog: Catalog }> {
    const [detail, catalog] = await Promise.all([this.call<RfClientDetail>("GET", `/server/clients/${segment(id)}`), this.catalog()]);
    return { detail, catalog };
  }

  async client(id: string): Promise<Client> {
    const { detail, catalog } = await this.detail(id);
    return toClient(detail, catalog, this.now());
  }

  /** A client and its bookings from now on, cancelled ones included. */
  async clientWithBookings(id: string): Promise<{ client: Client; bookings: Booking[] }> {
    const { detail, catalog } = await this.detail(id);
    const byId = new Map(catalog.offerings.map((o) => [o.id, o]));
    return {
      client: toClient(detail, catalog, this.now()),
      bookings: detail.upcoming_bookings.map((b) => toBooking(b, byId.get(b.offering_id), catalog.timezone)),
    };
  }

  /** Clients matching a name, email or phone (at least 2 characters), best first. A client gone since the search is left out. */
  async searchClients(q: string): Promise<Client[]> {
    if (q.trim().length < 2) return [];
    const results = await this.call<RfClientSearchResult[]>("GET", `/server/clients?q=${enc(q.trim())}&limit=${SEARCH_LIMIT}`);
    const clients = await Promise.all(
      results.map((r) =>
        this.client(r.client_id).catch((error: unknown) => {
          if (isApiError(error, "not_found")) return null;
          throw error;
        }),
      ),
    );
    return clients.filter((c): c is Client => c !== null);
  }

  /**
   * Sessions with their attendees on local dates `from..to`. RepFlow serves rosters 7 days at a time, so a longer
   * range is fetched in 7-day pages. Cancelled sessions are left out.
   */
  async adminSchedule(from: string, to: string): Promise<(Session & { attendees: Attendee[] })[]> {
    const pages: string[] = [];
    for (let start = from; daysBetween(start, to) >= 0; start = addDays(start, ROSTER_DAYS)) pages.push(start);
    const rosters = (
      await Promise.all(
        pages.map((start) => {
          const end = daysBetween(addDays(start, ROSTER_DAYS - 1), to) < 0 ? to : addDays(start, ROSTER_DAYS - 1);
          return this.call<RfRoster[]>("GET", `/server/sessions?start=${start}&end=${end}`);
        }),
      )
    ).flat();
    return rosters
      .filter((r) => r.session.status !== "cancelled")
      .map((r) => ({ ...classToSession(r.session), attendees: attendees(r) }))
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  }

  async sendSms(clientId: string, body: string): Promise<void> {
    await this.call<unknown>("POST", `/server/clients/${segment(clientId)}/messages`, { channel: "sms", body });
  }

  // --- client sessions ---------------------------------------------------------

  /**
   * `POST /auth/server-session` for an email this API has verified: RepFlow signs in the client with that email, or
   * creates one as a lead when `name` is given. The access token is cached for the client.
   */
  async startSession(email: string, name?: { firstName: string; lastName?: string | undefined }): Promise<SessionStart> {
    const body = { email, ...(name ? { first_name: name.firstName, last_name: name.lastName ?? null } : {}) };
    try {
      const pair = await this.serverSession(body);
      this.tokens.set(pair.client.client_id, pair.access_token, pair.expires_at);
      return { clientId: pair.client.client_id };
    } catch (error) {
      if (!(error instanceof RepFlowError)) throw error;
      if (error.code === "SIGNUP_REQUIRED") return { refused: "signup_required" };
      if (error.code === "ACCOUNT_AMBIGUOUS") return { refused: "ambiguous" };
      throw toApiError(error, "POST /auth/server-session");
    }
  }

  private async serverSession(body: Record<string, unknown>, retried = false): Promise<RfTokenPair> {
    try {
      return await this.send<RfTokenPair>("POST", `${this.base}/auth/server-session`, { body, headers: this.keyHeader() });
    } catch (error) {
      // Another request is signing up the same email; RepFlow asks for a short wait.
      if (!retried && error instanceof RepFlowError && error.code === "RATE_LIMITED") {
        const seconds = Number((error.body.error as { retry_after_seconds?: unknown } | undefined)?.retry_after_seconds ?? 1);
        await new Promise((r) => setTimeout(r, Math.min(Math.max(seconds, 0), 2) * 1000));
        return this.serverSession(body, true);
      }
      throw error;
    }
  }

  /** The client's cached access token, or a new one from a server session shared by concurrent callers. */
  private accessToken(who: ClientIdentity): Promise<string> {
    const cached = this.tokens.get(who.clientId);
    if (cached) return Promise.resolve(cached);
    let pending = this.pendingSessions.get(who.clientId);
    if (!pending) {
      pending = this.renewToken(who).finally(() => this.pendingSessions.delete(who.clientId));
      this.pendingSessions.set(who.clientId, pending);
    }
    return pending;
  }

  private async renewToken(who: ClientIdentity): Promise<string> {
    let pair: RfTokenPair;
    try {
      pair = await this.serverSession({ email: who.email });
    } catch (error) {
      throw error instanceof RepFlowError ? toApiError(error, "POST /auth/server-session") : error;
    }
    if (pair.client.client_id !== who.clientId) {
      throw conflict("This account's email now belongs to a different client record. Ask the studio to help.");
    }
    this.tokens.set(who.clientId, pair.access_token, pair.expires_at);
    return pair.access_token;
  }

  /** A `/me` route as the client. On a 401 the token is dropped and the call retried once with a new session. */
  private async asClient<T>(who: ClientIdentity, method: string, path: string, body?: unknown): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const token = await this.accessToken(who);
      try {
        return await this.send<T>(method, `${this.base}${path}`, { body, headers: { ...this.keyHeader(), Authorization: `Bearer ${token}` } });
      } catch (error) {
        if (!(error instanceof RepFlowError)) throw error;
        if (attempt === 0 && error.status === 401 && error.code === "UNAUTHENTICATED") {
          this.tokens.drop(who.clientId, token);
          continue;
        }
        throw toApiError(error, `${method} ${logPath(path)}`);
      }
    }
  }

  /** The client's bookings, past and upcoming. */
  async myBookings(who: ClientIdentity): Promise<Booking[]> {
    const [rows, catalog] = await Promise.all([this.asClient<RfBooking[]>(who, "GET", "/me/bookings?scope=all"), this.catalog()]);
    const byId = new Map(catalog.offerings.map((o) => [o.id, o]));
    return rows.map((b) => toBooking(b, byId.get(b.offering_id), catalog.timezone));
  }

  /** Books a class seat or an appointment slot named by a template session id. */
  async book(who: ClientIdentity, sessionId: string): Promise<Booking> {
    const target = decodeSessionId(sessionId);
    if (!target) throw badRequest("Unknown session");
    const body =
      target.kind === "class"
        ? { session_id: target.sessionId }
        : { offering_id: target.offeringId, staff_user_id: target.staffUserId, start_at: target.startAt };
    // The catalog first: once RepFlow has booked the seat, nothing may fail the request.
    const catalog = await this.catalog();
    const res = await this.asClient<{ booking: RfBooking }>(who, "POST", "/me/bookings", body);
    return toBooking(res.booking, catalog.offerings.find((o) => o.id === res.booking.offering_id), catalog.timezone);
  }

  /** Cancels one of the client's bookings. RepFlow answers BOOKING_NOT_FOUND for anyone else's. */
  async cancelBooking(who: ClientIdentity, bookingId: string): Promise<void> {
    await this.asClient<unknown>(who, "DELETE", `/me/bookings/${segment(bookingId)}`);
  }

  /** A hosted checkout on the location's own payment processor for one package (RepFlow PR #18). */
  async checkout(who: ClientIdentity, input: { offeringId: string; successUrl: string; cancelUrl: string }): Promise<{ url: string }> {
    const res = await this.asClient<{ checkout_id: string; url: string }>(who, "POST", "/me/checkout", {
      package_id: input.offeringId,
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
    });
    return { url: res.url };
  }

  // --- leads and dev -------------------------------------------------------------

  /** POST /webhooks/leads: matches an existing client by email or phone, otherwise creates a lead. */
  async submitLead(lead: Lead): Promise<{ clientId: string; created: boolean }> {
    try {
      const res = await this.send<{ client_id: string; created: boolean }>("POST", `${this.origin}/webhooks/leads`, {
        headers: { Authorization: `Bearer ${this.config.leadKey}` },
        body: {
          first_name: lead.firstName,
          last_name: lead.lastName ?? null,
          email: lead.email ?? null,
          phone: lead.phone ?? null,
          source: lead.source,
          ...(lead.fields?.length ? { fields: lead.fields } : {}),
          submitted_at: new Date(this.now()).toISOString(),
        },
      });
      return { clientId: res.client_id, created: res.created };
    } catch (error) {
      throw error instanceof RepFlowError ? toApiError(error, "POST /webhooks/leads") : error;
    }
  }

  /** The RepFlow mock's SMS outbox. */
  async devOutbox(): Promise<SentSms[]> {
    const res = await this.send<{ messages: RfOutboxMessage[] }>("GET", `${this.origin}/dev/outbox`).catch((error: unknown) => {
      throw error instanceof RepFlowError ? toApiError(error, "GET /dev/outbox") : error;
    });
    return res.messages.map((m) => ({ id: m.id, clientId: m.client_id, to: m.to, body: m.body, sentAt: m.sent_at }));
  }
}
