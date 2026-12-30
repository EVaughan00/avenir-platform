import { Hono, type Context, type MiddlewareHandler } from "hono";
import { html } from "hono/html";
import { loadSeed, type Seed } from "./seed.js";
import { appConnections } from "./app-connections.js";
import { normalizePhone, RepFlowError, Store, type Client, type PackageInput } from "./store.js";
import { daysBetween, iso, isDate } from "./time.js";

/** FastAPI's request-validation failure: 422 `{ detail: [{ loc, msg, type }] }`, with no `error` envelope. */
class ValidationError extends Error {
  constructor(
    readonly loc: string[],
    msg: string,
  ) {
    super(msg);
  }
}

const LEAD_FIELDS = new Set(["first_name", "last_name", "email", "phone", "source", "fields", "submitted_at"]);
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const URL_PATTERN = /^https?:\/\//;

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

async function jsonBody(c: Context): Promise<Record<string, unknown>> {
  const data = await c.req.json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new ValidationError(["body"], "Input should be a valid dictionary");
  return data as Record<string, unknown>;
}

function required(b: Record<string, unknown>, field: string): string {
  const v = str(b[field]);
  if (!v) throw new ValidationError(["body", field], "Field required");
  return v;
}

function dateQuery(c: Context, name: string): string {
  const v = c.req.query(name);
  if (!v || !isDate(v)) throw new ValidationError(["query", name], v ? "Input should be a valid date" : "Field required");
  return v;
}

function dateRange(c: Context, maxDays: number) {
  const start = dateQuery(c, "start");
  const end = dateQuery(c, "end");
  const days = daysBetween(start, end);
  if (days < 0 || days > maxDays) throw new RepFlowError("INVALID_STATE", `end must be on or after start and within ${maxDays} days`);
  return { start, end };
}

/** The fields a server key may write on a package, and what each holds. */
const PACKAGE_FIELDS: Record<string, (v: unknown) => boolean> = {
  name: (v) => typeof v === "string" && v.length >= 1 && v.length <= 120,
  description: (v) => typeof v === "string" && v.length <= 4000,
  session_credits: (v) => v === null || (Number.isInteger(v) && (v as number) >= 1),
  validity_days: (v) => v === null || (Number.isInteger(v) && (v as number) >= 1),
  recurring_interval: (v) => v === null || v === "week" || v === "month" || v === "year",
  grants_all: (v) => typeof v === "boolean",
  grants_offering_ids: (v) => Array.isArray(v) && v.every((x) => typeof x === "string"),
  price_cents: (v) => v === null || (Number.isInteger(v) && (v as number) >= 1),
  currency: (v) => typeof v === "string" && /^[a-z]{3}$/.test(v),
  payment_plan: (v) => {
    if (v === null) return true;
    const { installments: n, amount_cents: amount } = (v ?? {}) as Record<string, unknown>;
    return Number.isInteger(n) && (n as number) >= 2 && (n as number) <= 24 && Number.isInteger(amount) && (amount as number) >= 1;
  },
  audience: (v) => v === "individual" || v === "group",
  listed: (v) => typeof v === "boolean",
  show_price: (v) => typeof v === "boolean",
  active: (v) => typeof v === "boolean",
  external_reference: (v) => v === null || typeof v === "string",
  category_id: (v) => v === null || typeof v === "string",
};

function packageInput(b: Record<string, unknown>): PackageInput {
  for (const [field, value] of Object.entries(b)) {
    if (!PACKAGE_FIELDS[field]) throw new ValidationError(["body", field], "Extra inputs are not permitted");
    if (!PACKAGE_FIELDS[field](value)) throw new ValidationError(["body", field], `Input is not a valid ${field}`);
  }
  return b as PackageInput;
}

type Vars = { Variables: { client: Client } };

/**
 * A faithful in-memory subset of RepFlow's public booking API v1 (`/api/public/v1/locations/{ref}`), its lead webhook,
 * a stand-in for the payment processor's hosted checkout, and a dev outbox for texts.
 */
export function createApp(seed: Seed = loadSeed()) {
  const store = new Store(seed);
  const app = new Hono();

  app.onError((error, c) => {
    if (error instanceof RepFlowError) return c.json(error.body(), error.status as 400);
    if (error instanceof ValidationError) return c.json({ detail: [{ loc: error.loc, msg: error.message, type: "value_error" }] }, 422);
    console.error(error);
    return c.json({ detail: "Internal Server Error" }, 500);
  });
  app.notFound((c) => c.json({ detail: "Not Found" }, 404));

  // --- public booking API v1 ---------------------------------------------------

  const api = new Hono<Vars>();

  /** `app_context`: an app key, its location, and no browser Origin (every mock key is a server key). */
  api.use(async (c, next) => {
    const key = c.req.header("x-repflow-key")?.trim() ?? "";
    if (!/^rfk_\S+$/.test(key)) throw new RepFlowError("INVALID_API_KEY", "Invalid or missing API key");
    const ref = c.req.param("ref");
    if (ref !== store.location.slug && ref !== store.location.id) throw new RepFlowError("LOCATION_NOT_FOUND", "Location not found");
    if (c.req.header("origin")) throw new RepFlowError("ORIGIN_NOT_ALLOWED", "This origin is not allowed for this API key");
    await next();
  });

  const me: MiddlewareHandler<Vars> = async (c, next) => {
    const [scheme, token] = (c.req.header("authorization") ?? "").split(" ");
    if (scheme?.toLowerCase() !== "bearer" || !token) throw new RepFlowError("UNAUTHENTICATED", "Sign in again");
    c.set("client", store.clientForToken(token.trim()));
    await next();
  };

  api.get("/", (c) => {
    const { id, name, slug, timezone } = store.location;
    return c.json({ id, name, slug, timezone });
  });

  api.get("/offerings", (c) =>
    c.json(
      store.offerings.map(({ default_capacity: _cap, accepted_package_ids: _acc, buffer_minutes: _buf, staff_user_ids, ...o }) => ({
        ...o,
        staff: store.staffRefs(staff_user_ids),
      })),
    ),
  );

  api.get("/packages", (c) => c.json(store.packages.filter((p) => p.active && p.listed).map((p) => store.publicPackage(p))));

  api.get("/sessions", (c) => {
    const { start, end } = dateRange(c, 31);
    const offeringId = c.req.query("offering_id");
    const sessions = store
      .sessionsBetween(start, end)
      .filter((s) => s.status === "scheduled" && s.kind === "class" && (!offeringId || s.offering_id === offeringId));
    return c.json(sessions.map((s) => store.sessionView(s)));
  });

  api.get("/sessions/:id", (c) => c.json(store.sessionView(store.session(c.req.param("id")))));

  api.get("/offerings/:id/slots", (c) => {
    const { start, end } = dateRange(c, 31);
    const offering = store.offerings.find((o) => o.id === c.req.param("id"));
    if (!offering || offering.kind !== "appointment") throw new RepFlowError("OFFERING_NOT_FOUND", "Offering not found");
    return c.json(store.slots(offering, start, end, c.req.query("staff_user_id")));
  });

  api.post("/auth/server-session", async (c) => {
    const b = await jsonBody(c);
    const clientId = str(b.client_id);
    if (clientId) return c.json(store.issueTokens(store.client(clientId), false));
    const email = required(b, "email").toLowerCase();
    if (!EMAIL.test(email)) throw new ValidationError(["body", "email"], "value is not a valid email address");
    return c.json(store.serverSession({ email, first_name: str(b.first_name), last_name: str(b.last_name), phone: str(b.phone) }));
  });

  api.get("/me", me, (c) => {
    const { client_id, first_name, last_name, email, phone } = c.get("client");
    return c.json({ client_id, first_name, last_name, email, phone });
  });

  api.get("/me/bookings", me, (c) => {
    const scope = c.req.query("scope") ?? "upcoming";
    if (!["upcoming", "past", "all"].includes(scope)) throw new ValidationError(["query", "scope"], "Input should be 'upcoming', 'past' or 'all'");
    const now = Date.now();
    let rows = store.clientBookings(c.get("client").client_id);
    if (scope === "upcoming") rows = rows.filter((b) => Date.parse(b.session_start_at) >= now);
    if (scope === "past") rows = rows.filter((b) => Date.parse(b.session_start_at) < now).reverse();
    return c.json(rows.map((b) => store.bookingView(b)));
  });

  api.post("/me/bookings", me, async (c) => {
    const b = await jsonBody(c);
    const clientId = c.get("client").client_id;
    const sessionId = str(b.session_id);
    const [offeringId, staffUserId, startAt] = [str(b.offering_id), str(b.staff_user_id), str(b.start_at)];
    const appointment = offeringId && staffUserId && startAt;
    if (Boolean(sessionId) === Boolean(appointment)) throw new ValidationError(["body"], "Value error, Send session_id, or offering_id + staff_user_id + start_at");
    if (startAt && Number.isNaN(Date.parse(startAt))) throw new ValidationError(["body", "start_at"], "Input should be a valid datetime");
    const booking = sessionId ? store.book(clientId, sessionId) : store.bookAppointment(clientId, offeringId!, staffUserId!, startAt!);
    return c.json({ outcome: "BOOKED", booking: store.bookingView(booking) }, 201);
  });

  api.delete("/me/bookings/:id", me, (c) => c.json(store.bookingView(store.cancel(c.get("client").client_id, c.req.param("id")))));

  api.get("/me/entitlements", me, (c) => c.json(store.clientEntitlements(c.get("client").client_id).map((e) => store.entitlementView(e))));

  api.post("/me/checkout", me, async (c) => {
    const b = await jsonBody(c);
    const packageId = required(b, "package_id");
    const urls = ["success_url", "cancel_url"].map((f) => {
      const v = required(b, f);
      if (!URL_PATTERN.test(v)) throw new ValidationError(["body", f], "String should match pattern '^https?://'");
      return v;
    });
    const installments = b.pay_in_installments === true;
    const { id } = store.checkout(c.get("client").client_id, packageId, { success_url: urls[0]!, cancel_url: urls[1]!, pay_in_installments: installments });
    const pkg = store.package(packageId);
    const amount = installments ? pkg.payment_plan!.amount_cents : pkg.price_cents;
    return c.json({ checkout_id: id, url: `${new URL(c.req.url).origin}/checkout/${id}`, amount_cents: amount, incentive_id: null });
  });

  api.post("/me/payment-portal", me, async (c) => {
    const returnUrl = required(await jsonBody(c), "return_url");
    if (!URL_PATTERN.test(returnUrl)) throw new ValidationError(["body", "return_url"], "String should match pattern '^https?://'");
    const paying = store.clientEntitlements(c.get("client").client_id).some((e) => e.plan_status !== null);
    if (!paying) throw new RepFlowError("INVALID_INPUT", "There is no payment plan or membership to manage");
    return c.json({ url: `${new URL(c.req.url).origin}/portal?return_url=${encodeURIComponent(returnUrl)}` });
  });

  // Server-key routes for linking the app's users to clients and staff.

  api.post("/server/links", async (c) => {
    const b = await jsonBody(c);
    const person = b.person ?? "client";
    if (person !== "client" && person !== "staff") throw new ValidationError(["body", "person"], "Input should be 'client' or 'staff'");
    return c.json(
      store.link({
        external_user_id: required(b, "external_user_id"),
        person,
        email: str(b.email),
        phone: str(b.phone),
        link_code: str(b.link_code),
        create: b.create === true,
        first_name: str(b.first_name),
        last_name: str(b.last_name),
      }),
    );
  });

  api.delete("/server/links/:person/:uid", (c) => {
    store.links.delete(`${c.req.param("person")}:${c.req.param("uid")}`);
    return c.body(null, 204);
  });

  api.post("/server/link-codes", async (c) => {
    const b = await jsonBody(c);
    const [clientId, staffId] = [str(b.client_id), str(b.staff_user_id)];
    if (Boolean(clientId) === Boolean(staffId)) throw new ValidationError(["body"], "Value error, Send client_id or staff_user_id");
    const actor = c.req.header("x-repflow-staff");
    store.author(actor, clientId ? "inbox" : actor === staffId ? null : "manage_staff");
    if (staffId && actor && actor !== staffId) {
      const mine = store.staffMember(actor).permissions;
      if (store.staffMember(staffId).permissions.some((p) => !mine.includes(p))) throw new RepFlowError("STAFF_NOT_ALLOWED", "Their role allows more than yours");
    }
    return c.json(store.createLinkCode(clientId ? "client" : "staff", (clientId ?? staffId)!), 201);
  });

  api.get("/server/staff", (c) => c.json(store.staff.map((s) => store.staffView(s)).sort((a, b) => a.first_name!.localeCompare(b.first_name!))));

  api.get("/server/staff/:id", (c) => c.json(store.staffMember(c.req.param("id"))));

  // Server-key routes for editing packages.

  api.get("/server/packages", (c) => c.json(store.packages.map((p) => store.editorPackage(p))));

  api.get("/server/packages/:id", (c) => c.json(store.editorPackage(store.package(c.req.param("id")))));

  api.post("/server/packages", async (c) => {
    const author = store.author(c.req.header("x-repflow-staff"), "manage_packages");
    const { kind, ...rest } = await jsonBody(c);
    if (kind !== "one_time" && kind !== "recurring") throw new ValidationError(["body", "kind"], "Input should be 'one_time' or 'recurring'");
    const name = required(rest, "name");
    return c.json(store.editorPackage(store.createPackage({ ...packageInput(rest), name, kind }, author, c.req.header("idempotency-key"))), 201);
  });

  api.patch("/server/packages/:id", async (c) => {
    store.author(c.req.header("x-repflow-staff"), "manage_packages");
    const { expected_updated_at: expected, ...rest } = await jsonBody(c);
    return c.json(store.editorPackage(store.updatePackage(c.req.param("id"), packageInput(rest), str(expected))));
  });

  api.patch("/server/clients/:id/entitlements/:entitlementId", async (c) => {
    const b = await jsonBody(c);
    if (typeof b.cancel_at_period_end !== "boolean") throw new ValidationError(["body", "cancel_at_period_end"], "Input should be a valid boolean");
    return c.json(store.entitlementView(store.setCancelAtPeriodEnd(store.client(c.req.param("id")).client_id, c.req.param("entitlementId"), b.cancel_at_period_end)));
  });

  api.delete("/server/clients/:id", (c) => {
    store.erase(c.req.param("id"));
    return c.body(null, 204);
  });

  // Server-key routes for the branded app's staff screens.

  api.get("/server/clients", (c) => {
    const q = c.req.query("q") ?? "";
    if (q.length < 2) throw new ValidationError(["query", "q"], "String should have at least 2 characters");
    const limit = Number(c.req.query("limit") ?? 50);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new ValidationError(["query", "limit"], "Input should be between 1 and 100");
    return c.json(store.search(q, limit));
  });

  api.get("/server/clients/:id", (c) => {
    const client = store.client(c.req.param("id"));
    const now = Date.now();
    return c.json({
      client: store.clientRecord(client),
      membership: store.membership(client.client_id),
      entitlements: store.clientEntitlements(client.client_id).map((e) => store.entitlementView(e)),
      upcoming_bookings: store
        .clientBookings(client.client_id)
        .filter((b) => Date.parse(b.session_start_at) >= now)
        .map((b) => store.bookingView(b)),
    });
  });

  api.get("/server/sessions", (c) => {
    const { start, end } = dateRange(c, 6);
    return c.json(
      store.sessionsBetween(start, end).map((s) => ({
        session: store.sessionView(s),
        bookings: [...store.bookings.values()].filter((b) => b.session_id === s.id).map((b) => store.bookingView(b, true)),
      })),
    );
  });

  api.post("/server/clients/:id/messages", async (c) => {
    const client = store.client(c.req.param("id"));
    store.author(c.req.header("x-repflow-staff"), "inbox");
    const message = await jsonBody(c);
    if (message.channel !== "sms") throw new ValidationError(["body", "channel"], "Only sms is supported here");
    const text = str(message.body);
    if (!text || text.length > 1600) throw new ValidationError(["body", "body"], "String should have 1 to 1600 characters");
    const id = crypto.randomUUID().replaceAll("-", "");
    if (!client.phone) throw new RepFlowError("no_address", "This client has no phone number");
    store.outbox.push({ id, client_id: client.client_id, to: client.phone, body: text, sent_at: iso(Date.now()) });
    return c.json({ communication_id: id, status: "queued" }, 202);
  });

  app.route("/api/public/v1/locations/:ref", api);

  // --- lead webhook (RepFlow docs/lead-webhook.md) -----------------------------

  app.post("/webhooks/leads", async (c) => {
    if (!/^Bearer rfl_\S+$/.test(c.req.header("authorization") ?? "")) return c.json({ detail: "Invalid or missing key" }, 401);
    const b = await jsonBody(c);
    const unknown = Object.keys(b).filter((k) => !LEAD_FIELDS.has(k));
    if (unknown.length) throw new ValidationError(["body", unknown[0]!], "Extra inputs are not permitted");
    const firstName = required(b, "first_name");
    required(b, "source");
    const email = str(b.email)?.toLowerCase() ?? null;
    const phone = str(b.phone);
    if (!email && !phone) throw new ValidationError(["body"], "Value error, Give an email or a phone number");
    const existing = store.findByContact(email, phone);
    if (existing) return c.json({ client_id: existing.client_id, created: false }, 200);
    const client = store.createClient({ first_name: firstName, last_name: str(b.last_name), email, phone: phone && normalizePhone(phone), lead_source: "RepFlow: Web Form" });
    return c.json({ client_id: client.client_id, created: true }, 201);
  });

  // --- the payment processor's hosted checkout, as a test page -----------------

  const withSession = (url: string, id: string) => url.replaceAll("{CHECKOUT_ID}", id);

  app.get("/checkout/:id", (c) => {
    const checkout = store.checkouts.get(c.req.param("id"));
    if (!checkout) return c.json({ detail: "Checkout not found" }, 404);
    const pkg = store.package(checkout.package_id);
    const plan = checkout.pay_in_installments ? pkg.payment_plan : null;
    const terms = plan ? `, the first of ${plan.installments} monthly payments` : pkg.kind === "recurring" ? ` every ${pkg.recurring_interval}` : "";
    const price = `${((plan?.amount_cents ?? pkg.price_cents ?? 0) / 100).toFixed(2)} ${pkg.currency.toUpperCase()}`;
    return c.html(html`<!doctype html>
      <html lang="en">
        <head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Test checkout</title></head>
        <body style="font-family: system-ui, sans-serif; max-width: 28rem; margin: 3rem auto; padding: 0 1rem">
          <p>${store.location.name} · test payment</p>
          <h1>${pkg.name}</h1>
          <p>${price}${terms}</p>
          ${checkout.paid
            ? html`<p>Already paid.</p><a href="${withSession(checkout.success_url, checkout.id)}">Continue</a>`
            : html`<form method="post"><button type="submit">Pay ${price}</button></form>
                <p><a href="${withSession(checkout.cancel_url, checkout.id)}">Cancel</a></p>`}
        </body>
      </html>`);
  });

  /** Pay: grants the package as RepFlow does when the processor reports the payment. */
  app.post("/checkout/:id", (c) => {
    const checkout = store.checkouts.get(c.req.param("id"));
    if (!checkout) return c.json({ detail: "Checkout not found" }, 404);
    store.pay(checkout);
    return c.redirect(withSession(checkout.success_url, checkout.id), 303);
  });

  app.get("/portal", (c) => {
    const back = c.req.query("return_url") ?? "/";
    return c.html(html`<!doctype html>
      <html lang="en">
        <head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Test billing page</title></head>
        <body style="font-family: system-ui, sans-serif; max-width: 28rem; margin: 3rem auto; padding: 0 1rem">
          <p>${store.location.name} · test billing page</p>
          <h1>Change your card</h1>
          <p>The payment processor's page opens here for a real studio.</p>
          ${URL_PATTERN.test(back) ? html`<a href="${back}">Return</a>` : ""}
        </body>
      </html>`);
  });

  app.route("/", appConnections(store.location));

  app.get("/dev/outbox", (c) => c.json({ messages: store.outbox }));

  return app;
}
