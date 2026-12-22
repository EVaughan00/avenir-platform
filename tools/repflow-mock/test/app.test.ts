import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const auth = { Authorization: "Bearer rfl_test_key", "Content-Type": "application/json" };
const base = "http://repflow.test/api/integrations/v1";

async function call(app: ReturnType<typeof createApp>, method: string, path: string, body?: unknown) {
  return app.request(`${base}${path}`, { method, headers: auth, body: body === undefined ? undefined : JSON.stringify(body) });
}

async function nextSession(app: ReturnType<typeof createApp>, kind: string) {
  const today = new Date().toISOString().slice(0, 10);
  const to = new Date(Date.now() + 8 * 86_400_000).toISOString().slice(0, 10);
  const { sessions } = (await (await call(app, "GET", `/schedule?from=${today}&to=${to}`)).json()) as { sessions: any[] };
  return sessions.find((s) => s.kind === kind && Date.parse(s.starts_at) > Date.now());
}

describe("repflow mock", () => {
  it("rejects requests without an rfl_ key", async () => {
    const res = await createApp().request(`${base}/studio`);
    expect(res.status).toBe(401);
  });

  it("generates classes and 1:1 appointments for the coming week", async () => {
    const app = createApp();
    expect(await nextSession(app, "class")).toBeTruthy();
    expect((await nextSession(app, "appointment"))?.capacity).toBe(1);
  });

  it("refuses double bookings and full sessions with 409", async () => {
    const app = createApp();
    const slot = await nextSession(app, "appointment");
    expect((await call(app, "POST", "/bookings", { client_id: "cl_jordan", session_id: slot.id })).status).toBe(201);
    expect((await call(app, "POST", "/bookings", { client_id: "cl_jordan", session_id: slot.id })).status).toBe(409);
    expect((await call(app, "POST", "/bookings", { client_id: "cl_priya", session_id: slot.id })).status).toBe(409);
  });

  it("matches leads by email and creates new ones", async () => {
    const app = createApp();
    const post = (body: unknown) => app.request("http://repflow.test/webhooks/leads", { method: "POST", headers: auth, body: JSON.stringify(body) });
    const existing = await post({ first_name: "J", email: "CLIENT@template.test", source: "test" });
    expect(await existing.json()).toEqual({ client_id: "cl_jordan", created: false });
    expect((await post({ first_name: "New", phone: "303-555-0199", source: "test" })).status).toBe(201);
    expect((await post({ first_name: "New", source: "test" })).status).toBe(422);
  });

  it("grants the package when a test checkout is paid", async () => {
    const app = createApp();
    const res = await call(app, "POST", "/checkout", {
      client_id: "cl_dana",
      offering_id: "off_unlimited",
      success_url: "http://localhost:3410/done",
      cancel_url: "http://localhost:3410/",
    });
    const { url } = (await res.json()) as { url: string };
    expect((await app.request(url)).status).toBe(200);
    const paid = await app.request(url, { method: "POST" });
    expect(paid.headers.get("location")).toBe("http://localhost:3410/done");
    const client = (await (await call(app, "GET", "/clients/cl_dana")).json()) as any;
    expect(client.status).toBe("member");
    expect(client.packages[0].offering_id).toBe("off_unlimited");
  });
});
