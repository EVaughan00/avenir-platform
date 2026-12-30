import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadSeed } from "../src/seed.js";

const base = "http://repflow.test/api/public/v1/locations/template-studio";
const key = { "X-RepFlow-Key": "rfk_test_key", "Content-Type": "application/json" };
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

type App = ReturnType<typeof createApp>;

const call = (app: App, method: string, path: string, body?: unknown, token?: string) =>
  app.request(`${base}${path}`, {
    method,
    headers: { ...key, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

async function signIn(app: App, email: string, first_name?: string): Promise<string> {
  const res = await call(app, "POST", "/auth/server-session", { email, ...(first_name ? { first_name } : {}) });
  return ((await res.json()) as { access_token: string }).access_token;
}

async function nextClass(app: App, title = "Strength Foundations") {
  const sessions = (await (await call(app, "GET", `/sessions?start=${day(1)}&end=${day(8)}`)).json()) as any[];
  return sessions.find((s) => s.title === title);
}

describe("repflow mock", () => {
  it("requires an rfk_ key, the right location and no Origin, in RepFlow's error envelope", async () => {
    const app = createApp();
    const missing = await app.request(base);
    expect(missing.status).toBe(401);
    expect(await missing.json()).toEqual({ detail: "Invalid or missing API key", error: { code: "INVALID_API_KEY", message: "Invalid or missing API key" } });
    expect((await app.request("http://repflow.test/api/public/v1/locations/elsewhere", { headers: key })).status).toBe(404);
    expect((await app.request(base, { headers: { ...key, Origin: "https://evil.example" } })).status).toBe(403);
    expect(await (await call(app, "GET", "")).json()).toMatchObject({ name: "Template Studio", slug: "template-studio", timezone: "America/Denver" });
  });

  it("requires a client token on /me", async () => {
    const app = createApp();
    expect((await call(app, "GET", "/me")).status).toBe(401);
    expect((await call(app, "GET", "/me", undefined, "rfc1.forged")).status).toBe(401);
  });

  it("signs in by email, signs up with a name, and refuses a new email without one", async () => {
    const app = createApp();
    const res = await call(app, "POST", "/auth/server-session", { email: "CLIENT@template.test" });
    expect(await res.json()).toMatchObject({ client: { client_id: "c_jordan" }, client_created: false, token_type: "Bearer" });
    const signup = await call(app, "POST", "/auth/server-session", { email: "new@example.com" });
    expect(((await signup.json()) as any).error.code).toBe("SIGNUP_REQUIRED");
    const created = await call(app, "POST", "/auth/server-session", { email: "new@example.com", first_name: "New" });
    expect(await created.json()).toMatchObject({ client_created: true });
  });

  it("lists class sessions and open appointment slots", async () => {
    const app = createApp();
    const session = await nextClass(app);
    expect(session).toMatchObject({ kind: "class", capacity: 12, spots_left: 12, staff: [{ user_id: "u_maya", name: "Maya Chen" }], timezone: "America/Denver" });
    const slots = (await (await call(app, "GET", `/offerings/off_coaching/slots?start=${day(1)}&end=${day(8)}`)).json()) as any[];
    expect(slots.length).toBeGreaterThan(0);
    expect(Object.keys(slots[0]).sort()).toEqual(["end_at", "offering_id", "staff_user_id", "start_at"]);
    expect((await call(app, "GET", `/sessions?start=${day(0)}&end=${day(40)}`)).status).toBe(409);
    expect((await call(app, "GET", "/sessions?start=2026-02-30&end=2026-03-05")).status).toBe(422);
  });

  it("books a class: credits, double booking, capacity and cancel with refund", async () => {
    const app = createApp();
    const token = await signIn(app, "client@template.test");
    const session = await nextClass(app);
    const booked = await call(app, "POST", "/me/bookings", { session_id: session.id }, token);
    expect(booked.status).toBe(201);
    const { booking } = (await booked.json()) as any;
    expect(booking).toMatchObject({ status: "booked", credit_consumed: true });
    const again = await call(app, "POST", "/me/bookings", { session_id: session.id }, token);
    expect(((await again.json()) as any).error.code).toBe("ALREADY_BOOKED");
    const ents = async () => ((await (await call(app, "GET", "/me/entitlements", undefined, token)).json()) as any[]).find((e) => e.package_id === "pkg_class_pack_10");
    expect((await ents()).credits_remaining).toBe(6);
    const cancelled = (await (await call(app, "DELETE", `/me/bookings/${booking.id}`, undefined, token)).json()) as any;
    expect(cancelled).toMatchObject({ status: "cancelled", credit_refunded: true });
    expect((await ents()).credits_remaining).toBe(7);

  });

  it("refuses a full session", async () => {
    const seed = loadSeed();
    const app = createApp({ ...seed, offerings: seed.offerings.map((o) => (o.id === "off_community" ? { ...o, default_capacity: 1 } : o)) });
    const session = await nextClass(app, "Saturday Community Class");
    expect((await call(app, "POST", "/me/bookings", { session_id: session.id }, await signIn(app, "client@template.test"))).status).toBe(201);
    const full = await call(app, "POST", "/me/bookings", { session_id: session.id }, await signIn(app, "priya@example.com"));
    expect(await full.json()).toMatchObject({ error: { code: "FULL", waitlist_available: false } });
  });

  it("refuses sessions that have started", async () => {
    const app = createApp();
    const token = await signIn(app, "client@template.test");
    const past = (await (await call(app, "GET", `/sessions?start=${day(-7)}&end=${day(-2)}`)).json()) as any[];
    const res = await call(app, "POST", "/me/bookings", { session_id: past[0].id }, token);
    expect(((await res.json()) as any).error.code).toBe("OUTSIDE_BOOKING_WINDOW");
  });

  it("books an appointment slot once", async () => {
    const app = createApp();
    const token = await signIn(app, "client@template.test");
    const [slot] = (await (await call(app, "GET", `/offerings/off_coaching/slots?start=${day(1)}&end=${day(8)}`)).json()) as any[];
    const body = { offering_id: slot.offering_id, staff_user_id: slot.staff_user_id, start_at: slot.start_at };
    expect((await call(app, "POST", "/me/bookings", body, token)).status).toBe(201);
    const taken = await call(app, "POST", "/me/bookings", body, await signIn(app, "priya@example.com"));
    expect(((await taken.json()) as any).error.code).toBe("SLOT_UNAVAILABLE");
  });

  it("requires an entitlement, and a paid checkout grants one", async () => {
    const app = createApp();
    const token = await signIn(app, "new@example.com", "New");
    const session = await nextClass(app);
    const refused = await call(app, "POST", "/me/bookings", { session_id: session.id }, token);
    expect(refused.status).toBe(402);
    expect(((await refused.json()) as any).error.purchasable_packages.map((p: any) => p.id)).toContain("pkg_intro_week");

    const res = await call(app, "POST", "/me/checkout", { package_id: "pkg_intro_week", success_url: "http://localhost:3410/done?s={CHECKOUT_ID}", cancel_url: "http://localhost:3410/" }, token);
    const { url, checkout_id } = (await res.json()) as { url: string; checkout_id: string };
    expect((await app.request(url)).status).toBe(200);
    const paid = await app.request(url, { method: "POST" });
    expect(paid.headers.get("location")).toBe(`http://localhost:3410/done?s=${checkout_id}`);
    await app.request(url, { method: "POST" });
    const ents = (await (await call(app, "GET", "/me/entitlements", undefined, token)).json()) as any[];
    expect(ents).toMatchObject([{ id: checkout_id, package_id: "pkg_intro_week", credits_remaining: 3, provider: "stripe" }]);
    expect((await call(app, "POST", "/me/bookings", { session_id: session.id }, token)).status).toBe(201);
  });

  it("sells a membership and a payment plan, which bill until they end", async () => {
    const app = createApp();
    const token = await signIn(app, "client@template.test");
    const buy = async (body: Record<string, unknown>) => {
      const res = await call(app, "POST", "/me/checkout", { success_url: "http://x/", cancel_url: "http://x/", ...body }, token);
      const json = (await res.json()) as any;
      if (json.url) await app.request(json.url, { method: "POST" });
      return json;
    };
    expect((await buy({ package_id: "pkg_intro_week", pay_in_installments: true })).error.code).toBe("PLAN_NOT_AVAILABLE");
    const membership = await buy({ package_id: "pkg_monthly" });
    expect((await buy({ package_id: "pkg_monthly" })).error.code).toBe("ALREADY_OWNED");
    const plan = await buy({ package_id: "pkg_class_pack_10", pay_in_installments: true });
    expect(plan.amount_cents).toBe(10500);

    const path = `/server/clients/c_jordan/entitlements/${membership.checkout_id}`;
    expect(await (await call(app, "PATCH", path, { cancel_at_period_end: true })).json()).toMatchObject({ plan_status: "active", plan_cancel_at_period_end: true });
    const detail = (await (await call(app, "GET", "/server/clients/c_jordan")).json()) as any;
    expect(detail.membership).toMatchObject({ state: "canceling", plan: "Monthly Membership" });
    expect(detail.membership.others[0].detail).toMatch(/^Payment 1 of 2 made/);
    expect((await call(app, "PATCH", `/server/clients/c_jordan/entitlements/${plan.checkout_id}`, { cancel_at_period_end: true })).status).toBe(409);
    expect(((await (await call(app, "POST", "/me/payment-portal", { return_url: "http://x/" }, token)).json()) as any).url).toContain("/portal");
  });

  it("links users to clients and staff in RepFlow's order: link, code, match, create", async () => {
    const app = createApp();
    const link = async (body: Record<string, unknown>) => (await (await call(app, "POST", "/server/links", body)).json()) as any;
    expect(await link({ external_user_id: "a", email: "CLIENT@template.test" })).toMatchObject({ result: "linked", client_id: "c_jordan" });
    expect(await link({ external_user_id: "a", email: "priya@example.com" })).toMatchObject({ client_id: "c_jordan" });
    expect((await link({ external_user_id: "b", email: "client@template.test" })).result).toBe("needs_confirmation");
    expect((await link({ external_user_id: "b", email: "new@example.com" })).result).toBe("not_found");
    expect((await link({ external_user_id: "b", email: "new@example.com", create: true, first_name: "New" })).result).toBe("created");
    expect(await link({ external_user_id: "a", person: "staff", email: "maya@template.test" })).toMatchObject({ staff_user_id: "u_maya" });

    const { code } = (await (await call(app, "POST", "/server/link-codes", { client_id: "c_marcus" })).json()) as any;
    expect(await link({ external_user_id: "c", person: "staff", link_code: code })).toMatchObject({ client_id: "c_marcus", staff_user_id: null });
    expect(await link({ external_user_id: "c", link_code: code })).toMatchObject({ client_id: "c_marcus" });
    expect((await link({ external_user_id: "d", link_code: code })).result).toBe("not_found");
    expect((await call(app, "DELETE", "/server/links/client/c")).status).toBe(204);
    expect((await link({ external_user_id: "c" })).result).toBe("not_found");
  });

  it("limits a staff member to their role's permissions", async () => {
    const app = createApp();
    const as = (staff: string, body: unknown) =>
      app.request(`${base}/server/packages`, { method: "POST", headers: { ...key, "X-RepFlow-Staff": staff }, body: JSON.stringify(body) });
    const pkg = { name: "Trial", kind: "one_time", price_cents: 1500 };
    expect(((await (await as("u_sam", pkg)).json()) as any).error.code).toBe("STAFF_NOT_ALLOWED");
    expect(await (await as("u_maya", pkg)).json()).toMatchObject({ created_by: "Maya Chen", price_display: "$15", sync: { state: "synced" } });
    expect(((await (await call(app, "GET", "/packages")).json()) as any[]).some((p) => p.name === "Trial")).toBe(true);
    expect((await as("u_maya", { ...pkg, price: 3 })).status).toBe(422);
  });

  it("hands an approved app connection its keys once", async () => {
    const app = createApp();
    const post = (path: string, body: unknown) => app.request(`http://repflow.test${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const request = { app_name: "Studio app", business: "Studio", contact_name: "Sam", contact_email: "sam@example.com", scopes: ["clients:read"] };
    const { id, claim_token, code } = (await (await post("/api/public/app-connections", request)).json()) as any;
    expect(code).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}$/);
    const claim = async () => (await (await post(`/api/public/app-connections/${id}/claim`, { claim_token })).json()) as any;
    expect((await claim()).status).toBe("pending");
    expect((await post(`/api/public/app-connections/${id}/claim`, { claim_token: "wrong" })).status).toBe(404);
    await app.request(`http://repflow.test/dev/app-connections/${id}`, { method: "POST", body: new URLSearchParams({ decision: "approved" }) });
    expect(await claim()).toMatchObject({ status: "approved", location: { slug: "template-studio" }, app_key: expect.stringMatching(/^rfk_/), lead_key: expect.stringMatching(/^rfl_/) });
    expect(await claim()).toMatchObject({ status: "claimed", app_key: null });
  });

  it("refuses checkout when the location has no payment processor", async () => {
    const seed = loadSeed();
    const app = createApp({ ...seed, location: { ...seed.location, payments_connected: false } });
    const token = await signIn(app, "client@template.test");
    const res = await call(app, "POST", "/me/checkout", { package_id: "pkg_intro_week", success_url: "http://x/", cancel_url: "http://x/" }, token);
    expect(res.status).toBe(409);
    expect(((await res.json()) as any).error.code).toBe("PAYMENTS_NOT_CONFIGURED");
  });

  it("serves the server routes: search, detail, rosters and texts", async () => {
    const app = createApp();
    expect(await (await call(app, "GET", "/server/clients?q=priya")).json()).toMatchObject([{ client_id: "c_priya" }]);
    expect((await call(app, "GET", "/server/clients?q=p")).status).toBe(422);
    const detail = (await (await call(app, "GET", "/server/clients/c_jordan")).json()) as any;
    expect(detail.client).toMatchObject({ client_id: "c_jordan", status: "intro_package" });
    expect(detail.entitlements).toHaveLength(2);
    expect(((await (await call(app, "GET", "/server/clients/c_dana")).json()) as any).client.status).toBe("lapsed");
    expect((await call(app, "GET", `/server/sessions?start=${day(0)}&end=${day(7)}`)).status).toBe(409);
    const rosters = (await (await call(app, "GET", `/server/sessions?start=${day(0)}&end=${day(6)}`)).json()) as any[];
    expect(rosters[0]).toMatchObject({ session: { id: expect.any(String) }, bookings: [] });
    expect((await call(app, "POST", "/server/clients/c_priya/messages", { body: "See you at 6!" })).status).toBe(422);
    const sent = await call(app, "POST", "/server/clients/c_priya/messages", { channel: "sms", body: "See you at 6!" });
    expect(sent.status).toBe(202);
    const { messages } = (await (await app.request("http://repflow.test/dev/outbox")).json()) as any;
    expect(messages).toMatchObject([{ client_id: "c_priya", to: "+13035550122", body: "See you at 6!" }]);
  });

  it("matches leads by email and creates new ones with an rfl_ key", async () => {
    const app = createApp();
    const post = (body: unknown, auth = "Bearer rfl_test") =>
      app.request("http://repflow.test/webhooks/leads", { method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    expect((await post({ first_name: "J", email: "a@b.co", source: "t" }, "Bearer rfk_wrong")).status).toBe(401);
    expect(await (await post({ first_name: "J", email: "CLIENT@template.test", source: "test" })).json()).toEqual({ client_id: "c_jordan", created: false });
    expect((await post({ first_name: "New", phone: "303-555-0199", source: "test" })).status).toBe(201);
    expect((await post({ first_name: "New", source: "test" })).status).toBe(422);
  });
});
