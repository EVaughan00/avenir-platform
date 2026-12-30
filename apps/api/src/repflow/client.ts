import { badRequest, notFound, unavailable, upstreamError } from "../lib/errors.js";
import { addDays, daysBetween } from "../lib/dates.js";
import type { AdminPackage, Attendee, Booking, Business, Client, Lead, Offering, SentSms, Service, Session } from "../types.js";
import { RepFlowError, errorMessage, isApiError, toApiError } from "./errors.js";
import { appointmentIds, attendees, classToSession, isBilling, isBuyable, slotToSession, toBooking, toClient, toOffering, type Catalog } from "./map.js";
import { fromPackageInput, toAdminPackage, type PackageChanges, type PackageInput } from "./packages.js";
import { decodeSessionId } from "./session-id.js";
import { ClientTokens } from "./tokens.js";
import type {
  RfBooking,
  RfClientDetail,
  RfClientSearchResult,
  RfEditorPackage,
  RfErrorBody,
  RfLinkAnswer,
  RfLocation,
  RfOffering,
  RfOutboxMessage,
  RfPackage,
  RfPersonKind,
  RfRoster,
  RfSession,
  RfSlot,
  RfStaffMember,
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

/** The RepFlow client a signed-in account acts as. */
export interface ClientIdentity {
  clientId: string;
}

const TIMEOUT_MS = 10_000;
/** Catalog reads (location, offerings, packages) are reused this long; RepFlow marks them cacheable for 60 s. */
const CATALOG_TTL_MS = 60_000;
/** Who an account is linked to, and what a staff member may do, are asked for again after this long. */
const LINK_TTL_MS = 60_000;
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

/** Names the staff member a request is made for, who becomes its author. RepFlow checks their permission. */
const actingAs = (staffId: string | undefined): Record<string, string> => (staffId ? { "X-RepFlow-Staff": staffId } : {});

/** What `POST /server/links` gave: who the account is linked to, or why it is not. */
export type LinkAnswer =
  | { result: "linked" | "created"; clientId: string | null; staffId: string | null }
  | { result: "needs_confirmation" | "not_found"; clientId: null; staffId: null };

/** What this API vouches for about an account. Send only an email Firebase has verified. */
export interface LinkRequest {
  person: RfPersonKind;
  email?: string | undefined;
  code?: string | undefined;
  /** Creates a lead with this name when nobody matches. Clients only. */
  create?: { firstName: string; lastName?: string | undefined } | undefined;
}

/**
 * The one HTTP client for RepFlow's public booking API v1, acting for one location with a server key. Catalog and
 * staff reads use the key alone; a client's own bookings and checkouts use a client access token from a server
 * session (`POST /auth/server-session`), cached per process.
 */
export class RepFlow {
  private readonly tokens: ClientTokens;
  private readonly catalogCache = new Map<string, { at: number; value: Promise<unknown> }>();
  private readonly linkCache = new Map<string, { at: number; value: Promise<unknown> }>();
  private readonly pendingSessions = new Map<string, Promise<string>>();
  private readonly now: () => number;

  constructor(private readonly config: RepFlowConfig) {
    this.now = config.now ?? (() => Date.now());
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
  private async call<T>(method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<T> {
    const headers = { ...this.keyHeader(), ...extra };
    try {
      return await this.send<T>(method, `${this.base}${path}`, { body, headers });
    } catch (error) {
      throw error instanceof RepFlowError ? toApiError(error, `${method} ${logPath(path)}`) : error;
    }
  }

  private cached<T>(key: string, load: () => Promise<T>, cache = this.catalogCache, ttl = CATALOG_TTL_MS): Promise<T> {
    const hit = cache.get(key);
    if (hit && this.now() - hit.at < ttl) return hit.value as Promise<T>;
    for (const [k, entry] of cache) if (this.now() - entry.at >= ttl) cache.delete(k);
    const value = load();
    const entry = { at: this.now(), value };
    cache.set(key, entry);
    value.catch(() => {
      if (cache.get(key) === entry) cache.delete(key);
    });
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

  /** Packages the apps can sell, as offerings. */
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

  async sendSms(clientId: string, body: string, actor?: string): Promise<void> {
    await this.call<unknown>("POST", `/server/clients/${segment(clientId)}/messages`, { channel: "sms", body }, actingAs(actor));
  }

  // --- linking accounts --------------------------------------------------------

  /** `POST /server/links` for a Firebase account, named to RepFlow by its uid. */
  async link(uid: string, { person, email, code, create }: LinkRequest): Promise<LinkAnswer> {
    const answer = await this.call<RfLinkAnswer>("POST", "/server/links", {
      external_user_id: uid,
      person,
      ...(email ? { email } : {}),
      ...(code ? { link_code: code } : {}),
      ...(create ? { create: true, first_name: create.firstName, last_name: create.lastName ?? null } : {}),
    });
    this.forgetLinks(uid);
    if (answer.result === "linked" || answer.result === "created") return { result: answer.result, clientId: answer.client_id, staffId: answer.staff_user_id };
    return { result: answer.result, clientId: null, staffId: null };
  }

  /**
   * The client or staff member the account is linked to now, or null. Asks without an email, so RepFlow answers from
   * the link alone and one removed there stays removed. An answer is reused only while `stored`, the id this API has
   * saved, stays the same, and "no link" never is: another instance may have linked the account since.
   */
  async linkedPerson(uid: string, person: RfPersonKind, stored?: string | null): Promise<string | null> {
    const key = `${person}:${uid}:${stored ?? ""}`;
    const ask = async () => {
      try {
        const answer = await this.send<RfLinkAnswer>("POST", `${this.base}/server/links`, { body: { external_user_id: uid, person }, headers: this.keyHeader() });
        return answer.result === "linked" ? (person === "client" ? answer.client_id : answer.staff_user_id) : null;
      } catch (error) {
        if (!(error instanceof RepFlowError)) throw error;
        // RepFlow limits only tries by accounts with no link.
        if (error.code === "RATE_LIMITED") return null;
        throw toApiError(error, "POST /server/links");
      }
    };
    if (!stored) return ask();
    const id = await this.cached(key, ask, this.linkCache, LINK_TTL_MS);
    if (!id) this.linkCache.delete(key);
    return id;
  }

  async unlink(uid: string, person: RfPersonKind): Promise<void> {
    await this.call<void>("DELETE", `/server/links/${person}/${segment(uid)}`);
    this.forgetLinks(uid);
  }

  /** A single-use code, good for 14 days, that links whichever account redeems it to this person. */
  async linkCode(person: { clientId: string } | { staffId: string }, actor?: string): Promise<{ code: string; expiresAt: string }> {
    const body = "clientId" in person ? { client_id: person.clientId } : { staff_user_id: person.staffId };
    const issued = await this.call<{ code: string; expires_at: string }>("POST", "/server/link-codes", body, actingAs(actor));
    return { code: issued.code, expiresAt: issued.expires_at };
  }

  private forgetLinks(uid: string) {
    for (const key of this.linkCache.keys()) if (key.startsWith(`client:${uid}:`) || key.startsWith(`staff:${uid}:`)) this.linkCache.delete(key);
  }

  // --- staff -------------------------------------------------------------------

  /** The location's team by name, inactive people included. */
  staff = (): Promise<RfStaffMember[]> => this.call<RfStaffMember[]>("GET", "/server/staff");

  /** One staff member with their role's permissions, or null when they left the location. */
  staffMember(id: string): Promise<RfStaffMember | null> {
    const load = () =>
      this.call<RfStaffMember>("GET", `/server/staff/${segment(id)}`).catch((error: unknown) => {
        if (isApiError(error, "not_found")) return null;
        throw error;
      });
    return this.cached(`member:${id}`, load, this.linkCache, LINK_TTL_MS);
  }

  // --- packages (server key) -----------------------------------------------------

  /** Every package, archived and unlisted ones included, with the services one can cover. */
  async adminPackages(): Promise<{ packages: AdminPackage[]; services: Service[] }> {
    const [packages, offerings] = await Promise.all([this.call<RfEditorPackage[]>("GET", "/server/packages"), this.rfOfferings()]);
    return { packages: packages.map(toAdminPackage), services: offerings.map((o) => ({ id: o.id, name: o.title, kind: o.kind })) };
  }

  /** Creates the package in RepFlow, which adds it to the connected payment processor. A repeated key returns the first one. */
  async createPackage(input: PackageInput, idempotencyKey?: string, actor?: string): Promise<AdminPackage> {
    const headers = { ...actingAs(actor), ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) };
    return this.savedPackage(await this.call<RfEditorPackage>("POST", "/server/packages", fromPackageInput(input), headers));
  }

  /** Changes the fields that are given. Refused when the package has changed since `updatedAt`. */
  async updatePackage(id: string, changes: PackageChanges, updatedAt: string, actor?: string): Promise<AdminPackage> {
    const body = { ...fromPackageInput(changes), expected_updated_at: updatedAt };
    return this.savedPackage(await this.call<RfEditorPackage>("PATCH", `/server/packages/${segment(id)}`, body, actingAs(actor)));
  }

  private savedPackage(p: RfEditorPackage): AdminPackage {
    this.catalogCache.delete("packages");
    return toAdminPackage(p);
  }

  // --- a client's packages and record (server key) -------------------------------

  /** Stops a membership when the paid period ends, or keeps it. */
  async setRenews(clientId: string, entitlementId: string, renews: boolean): Promise<void> {
    await this.call<unknown>("PATCH", `/server/clients/${segment(clientId)}/entitlements/${segment(entitlementId)}`, { cancel_at_period_end: !renews });
  }

  /** Stops every membership still being charged, ones whose access has lapsed included. */
  async stopMemberships(clientId: string): Promise<void> {
    const { entitlements } = await this.call<RfClientDetail>("GET", `/server/clients/${segment(clientId)}`);
    for (const e of entitlements) if (e.kind === "recurring" && isBilling(e) && !e.plan_cancel_at_period_end) await this.setRenews(clientId, e.id, false);
  }

  /** Erases a client who only ever signed up in the app. RepFlow keeps one with purchases or bookings (false). */
  async eraseClient(clientId: string): Promise<boolean> {
    try {
      await this.send<void>("DELETE", `${this.base}/server/clients/${segment(clientId)}`, { headers: this.keyHeader() });
      return true;
    } catch (error) {
      if (!(error instanceof RepFlowError)) throw error;
      if (error.code === "CLIENT_HAS_HISTORY") return false;
      throw toApiError(error, "DELETE /server/clients/{id}");
    }
  }

  // --- client sessions ---------------------------------------------------------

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
    const pair = await this.call<RfTokenPair>("POST", "/auth/server-session", { client_id: who.clientId });
    if (pair.client.client_id !== who.clientId) throw upstreamError();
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

  /**
   * A hosted checkout on the location's own payment processor for one package. The package a paid checkout grants has
   * the checkout's id.
   */
  async checkout(who: ClientIdentity, input: { offeringId: string; successUrl: string; cancelUrl: string; installments?: boolean }): Promise<{ url: string; checkoutId: string }> {
    const res = await this.asClient<{ checkout_id: string; url: string }>(who, "POST", "/me/checkout", {
      package_id: input.offeringId,
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      ...(input.installments ? { pay_in_installments: true } : {}),
    });
    return { url: res.url, checkoutId: res.checkout_id };
  }

  /** The processor's page where the client changes the card a membership or payment plan charges. */
  async paymentPortal(who: ClientIdentity, returnUrl: string): Promise<{ url: string }> {
    const { url } = await this.asClient<{ url: string }>(who, "POST", "/me/payment-portal", { return_url: returnUrl });
    return { url };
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
