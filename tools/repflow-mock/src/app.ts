import { Hono, type Context } from "hono";
import { html } from "hono/html";
import { loadSeed, type Seed } from "./seed.js";
import { HttpError, normalizePhone, Store, type Booking, type Client } from "./store.js";

const LEAD_FIELDS = new Set(["first_name", "last_name", "email", "phone", "source", "fields", "submitted_at"]);

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

async function body(c: Context): Promise<Record<string, unknown>> {
  const data = await c.req.json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new HttpError(422, "Body must be a JSON object");
  return data as Record<string, unknown>;
}

const fullName = (c: Client) => [c.first_name, c.last_name].filter(Boolean).join(" ");

export function createApp(seed: Seed = loadSeed(), now: Date = new Date()) {
  const store = new Store(seed, now);
  const app = new Hono();

  const bookingOut = (b: Booking) => {
    const s = store.session(b.session_id);
    return { id: b.id, session_id: s.id, kind: s.kind, name: s.name, starts_at: s.starts_at, ends_at: s.ends_at, status: b.status };
  };

  app.onError((error, c) => {
    if (error instanceof HttpError) return c.json({ detail: error.message }, error.status);
    console.error(error);
    return c.json({ detail: "Internal error" }, 500);
  });
  app.notFound((c) => c.json({ detail: "Not Found" }, 404));

  app.use("/webhooks/*", requireKey);
  app.use("/api/integrations/v1/*", requireKey);

  app.post("/webhooks/leads", async (c) => {
    const b = await body(c);
    const unknown = Object.keys(b).filter((k) => !LEAD_FIELDS.has(k));
    if (unknown.length) throw new HttpError(422, `Unknown fields: ${unknown.join(", ")}`);
    const firstName = str(b.first_name);
    const source = str(b.source);
    const email = str(b.email)?.toLowerCase() ?? null;
    const phone = str(b.phone);
    if (!firstName || !source || (!email && !phone)) throw new HttpError(422, "first_name, source and email or phone are required");
    const existing = store.findClient(email, phone);
    if (existing) return c.json({ client_id: existing.id, created: false }, 200);
    const client: Client = {
      id: store.nextId("cl"),
      first_name: firstName,
      last_name: str(b.last_name),
      email,
      phone: phone && normalizePhone(phone),
      status: "lead",
      packages: [],
    };
    store.clients.set(client.id, client);
    return c.json({ client_id: client.id, created: true }, 201);
  });

  const api = new Hono();

  api.get("/studio", (c) => c.json(store.studio));

  api.get("/offerings", (c) => c.json({ offerings: store.offerings }));

  api.get("/schedule", (c) => {
    const from = c.req.query("from") ?? "";
    const to = c.req.query("to") ?? "";
    const sessions = [...store.sessions.values()]
      .filter((s) => s.date >= from && s.date <= to)
      .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
      .map(({ date: _date, ...s }) => ({ ...s, booked: store.booked(s.id).length }));
    return c.json({ sessions });
  });

  api.get("/clients", (c) => {
    const email = str(c.req.query("email"))?.toLowerCase();
    const phone = str(c.req.query("phone"));
    const q = str(c.req.query("q"))?.toLowerCase();
    const qDigits = q?.replace(/\D/g, "");
    const clients = [...store.clients.values()].filter((cl) => {
      if (email && cl.email?.toLowerCase() !== email) return false;
      if (phone && cl.phone !== normalizePhone(phone)) return false;
      if (q) {
        const text = `${fullName(cl)} ${cl.email ?? ""}`.toLowerCase();
        if (!text.includes(q) && !(qDigits && qDigits.length >= 3 && cl.phone?.includes(qDigits))) return false;
      }
      return true;
    });
    return c.json({ clients });
  });

  api.get("/clients/:id", (c) => c.json(store.client(c.req.param("id"))));

  api.get("/clients/:id/bookings", (c) => {
    const id = store.client(c.req.param("id")).id;
    const bookings = [...store.bookings.values()].filter((b) => b.client_id === id).map(bookingOut);
    return c.json({ bookings });
  });

  api.post("/bookings", async (c) => {
    const b = await body(c);
    const clientId = str(b.client_id);
    const sessionId = str(b.session_id);
    if (!clientId || !sessionId) throw new HttpError(422, "client_id and session_id are required");
    return c.json(bookingOut(store.book(clientId, sessionId)), 201);
  });

  api.delete("/bookings/:id", (c) => {
    const booking = store.bookings.get(c.req.param("id"));
    if (!booking) throw new HttpError(404, "Booking not found");
    booking.status = "cancelled";
    return c.body(null, 204);
  });

  api.get("/sessions/:id/attendees", (c) => {
    const session = store.session(c.req.param("id"));
    const attendees = store.booked(session.id).map((b) => ({ client_id: b.client_id, name: fullName(store.client(b.client_id)) }));
    return c.json({ attendees });
  });

  api.post("/checkout", async (c) => {
    const b = await body(c);
    const successUrl = str(b.success_url);
    const cancelUrl = str(b.cancel_url);
    if (!successUrl || !cancelUrl) throw new HttpError(422, "success_url and cancel_url are required");
    const client = store.client(str(b.client_id) ?? "");
    const offering = store.offering(str(b.offering_id) ?? "");
    const id = store.nextId("chk");
    store.checkouts.set(id, { id, client_id: client.id, offering_id: offering.id, success_url: successUrl, cancel_url: cancelUrl, paid: false });
    return c.json({ checkout_id: id, url: `${new URL(c.req.url).origin}/checkout/${id}` }, 201);
  });

  api.post("/clients/:id/messages", async (c) => {
    const client = store.client(c.req.param("id"));
    const b = await body(c);
    const text = str(b.body);
    if (b.channel !== "sms" || !text) throw new HttpError(422, "channel must be sms and body is required");
    if (!client.phone) throw new HttpError(422, "Client has no phone number");
    const message = { id: store.nextId("msg"), client_id: client.id, to: client.phone, body: text, sent_at: new Date().toISOString() };
    store.outbox.push(message);
    return c.json({ id: message.id }, 202);
  });

  app.route("/api/integrations/v1", api);

  app.get("/checkout/:id", (c) => {
    const checkout = store.checkouts.get(c.req.param("id"));
    if (!checkout) throw new HttpError(404, "Checkout not found");
    const offering = store.offering(checkout.offering_id);
    const price = `${(offering.price_cents / 100).toFixed(2)} ${offering.currency.toUpperCase()}`;
    return c.html(html`<!doctype html>
      <html lang="en">
        <head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Test checkout</title></head>
        <body style="font-family: system-ui, sans-serif; max-width: 28rem; margin: 3rem auto; padding: 0 1rem">
          <p>${store.studio.name} · test payment</p>
          <h1>${offering.name}</h1>
          <p>${price}</p>
          ${checkout.paid
            ? html`<p>Already paid.</p><a href="${checkout.success_url}">Continue</a>`
            : html`<form method="post"><button type="submit">Pay ${price}</button></form>
                <p><a href="${checkout.cancel_url}">Cancel</a></p>`}
        </body>
      </html>`);
  });

  app.post("/checkout/:id", (c) => {
    const checkout = store.checkouts.get(c.req.param("id"));
    if (!checkout) throw new HttpError(404, "Checkout not found");
    if (!checkout.paid) {
      store.grant(checkout.client_id, checkout.offering_id);
      checkout.paid = true;
    }
    return c.redirect(checkout.success_url, 303);
  });

  app.get("/dev/outbox", (c) => c.json({ messages: store.outbox }));

  return app;
}

async function requireKey(c: Context, next: () => Promise<void>) {
  if (!/^Bearer rfl_\S+$/.test(c.req.header("authorization") ?? "")) return c.json({ detail: "Invalid or missing key" }, 401);
  await next();
}
