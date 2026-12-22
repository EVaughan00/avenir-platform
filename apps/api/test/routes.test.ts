import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRepflowMock } from "./mock-repflow.js";

const docs = new Map<string, Record<string, unknown>>();

vi.mock("../src/lib/firebase.js", () => ({
  auth: () => ({
    verifyIdToken: async (token: string) => {
      if (token === "admin") return { uid: "u_admin", email: "admin@template.test", role: "admin" };
      if (token === "other") return { uid: "u_other", email: "priya@example.com" };
      if (token === "client") return { uid: "u_client", email: "client@template.test", name: "Jordan Rivera" };
      throw new Error("bad token");
    },
  }),
  db: () => ({
    collection: (name: string) => ({
      doc: (id: string) => ({
        get: async () => ({ data: () => docs.get(`${name}/${id}`) }),
        set: async (value: Record<string, unknown>) => void docs.set(`${name}/${id}`, { ...docs.get(`${name}/${id}`), ...value }),
      }),
    }),
  }),
}));

const { createApp } = await import("../src/create-app.js");
const app = createApp();

const call = (path: string, token?: string, init: RequestInit = {}) =>
  app.request(path, {
    ...init,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
  });

describe("routes", () => {
  beforeEach(() => {
    docs.clear();
    useRepflowMock();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("rejects signed-in routes without a token and admin routes for clients", async () => {
    expect((await call("/v1/me")).status).toBe(401);
    const res = await call("/v1/admin/clients", "client");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: { code: "forbidden", message: "Admins only" } });
  });

  it("links /v1/me to the RepFlow client with the same email", async () => {
    const me = (await (await call("/v1/me", "client")).json()) as any;
    expect(me).toMatchObject({ uid: "u_client", role: "client", client: { id: "cl_jordan", status: "member" } });
    expect(docs.get("users/u_client")).toMatchObject({ repflowClientId: "cl_jordan" });
  });

  it("books and cancels a session for the caller", async () => {
    const { sessions } = (await (await call("/v1/schedule")).json()) as any;
    const session = sessions.find((s: any) => Date.parse(s.startsAt) > Date.now());
    const booked = await call("/v1/bookings", "client", { method: "POST", body: JSON.stringify({ sessionId: session.id }) });
    expect(booked.status).toBe(201);
    const booking = (await booked.json()) as any;
    expect((await call(`/v1/bookings/${booking.id}`, "other", { method: "DELETE" })).status).toBe(404);
    expect((await call(`/v1/bookings/${booking.id}`, "client", { method: "DELETE" })).status).toBe(204);
  });

  it("validates leads and schedule ranges", async () => {
    const lead = await call("/v1/leads", undefined, { method: "POST", body: JSON.stringify({ firstName: "Sam", source: "Landing page" }) });
    expect(lead.status).toBe(400);
    expect((await call("/v1/schedule?from=2026-01-01&to=2026-03-01")).status).toBe(400);
  });

  it("does not create a RepFlow client for an admin", async () => {
    const me = (await (await call("/v1/me", "admin")).json()) as any;
    expect(me).toMatchObject({ role: "admin", client: null });
  });

  it("returns app checkouts through the scheme allowlist", async () => {
    const mock = useRepflowMock();
    const deepLink = "com.example.templatestudio://checkout";
    const res = await call("/v1/checkout", "client", { method: "POST", body: JSON.stringify({ offeringId: "off_unlimited", returnUrl: deepLink }) });
    const { url } = (await res.json()) as { url: string };
    const paid = await mock.request(url, { method: "POST" });
    const bounce = new URL(paid.headers.get("location")!);
    expect(bounce.origin + bounce.pathname).toBe("http://localhost:8810/v1/checkout/return");
    const back = await app.request(bounce.pathname + bounce.search);
    expect(back.status).toBe(302);
    expect(back.headers.get("location")).toBe(deepLink);

    expect((await call(`/v1/checkout/return?to=${encodeURIComponent("evilapp://steal")}`)).status).toBe(400);
    expect((await call(`/v1/checkout/return?to=${encodeURIComponent("https://evil.example/")}`)).status).toBe(400);
    const other = await call("/v1/checkout", "client", { method: "POST", body: JSON.stringify({ offeringId: "off_unlimited", returnUrl: "evilapp://x" }) });
    expect(other.status).toBe(400);
  });

  it("refuses checkout return URLs on other origins", async () => {
    const res = await call("/v1/checkout", "client", { method: "POST", body: JSON.stringify({ offeringId: "off_unlimited", returnUrl: "https://evil.example/" }) });
    expect(res.status).toBe(400);
  });
});
