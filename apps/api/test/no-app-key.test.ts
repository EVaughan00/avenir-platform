import { afterEach, describe, expect, it, vi } from "vitest";
import { useRepflowMock } from "./mock-repflow.js";

// A deployment against a RepFlow without server keys: only REPFLOW_URL, REPFLOW_LOCATION and REPFLOW_LEAD_KEY set.
vi.stubEnv("APP_ENV", "prod");
vi.stubEnv("REPFLOW_APP_KEY", "");
vi.stubEnv("FIREBASE_PROJECT_ID", "demo-template-studio");
vi.stubEnv("PUBLIC_API_URL", "https://api.example.com");
vi.stubEnv("WEB_BASE_URL", "https://app.example.com");
vi.stubEnv("CORS_ORIGINS", "https://app.example.com");
vi.stubEnv("REPFLOW_URL", "https://repflow.test");
vi.stubEnv("LEAD_INTAKE_SECRET", "test-lead-intake-secret-0000");
vi.stubEnv("FIREBASE_SERVICE_ACCOUNT", JSON.stringify({ project_id: "demo-template-studio", client_email: "api@example.com", private_key: "unused" }));

vi.mock("../src/lib/firebase.js", () => ({
  auth: () => ({ verifyIdToken: async () => ({ uid: "u_client", email: "client@template.test", email_verified: true }) }),
  db: () => ({ collection: () => ({ doc: () => ({ get: async () => ({ data: () => undefined }), set: async () => undefined }) }) }),
}));

const { createApp } = await import("../src/create-app.js");
const app = createApp();

describe("without REPFLOW_APP_KEY", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("boots, serves health and forwards leads", async () => {
    useRepflowMock();
    expect(await (await app.request("/v1/health")).json()).toEqual({ ok: true });
    const lead = await app.request("/v1/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Lead-Secret": "test-lead-intake-secret-0000" },
      body: JSON.stringify({ firstName: "Sam", email: "sam@example.com", source: "Landing page" }),
    });
    expect(lead.status).toBe(202);
  });

  it("answers 503 unavailable for routes that need the key", async () => {
    useRepflowMock();
    for (const [path, token] of [["/v1/business"], ["/v1/offerings"], ["/v1/schedule"], ["/v1/me", "t"]] as const) {
      const res = await app.request(path, token ? { headers: { Authorization: `Bearer ${token}` } } : {});
      expect(res.status, path).toBe(503);
      expect(((await res.json()) as any).error).toMatchObject({ code: "unavailable", message: expect.stringContaining("REPFLOW_APP_KEY") });
    }
  });

  it("still rejects a malformed key", async () => {
    vi.resetModules();
    vi.stubEnv("REPFLOW_APP_KEY", "not-a-key");
    const { env } = await import("../src/config/env.js");
    expect(() => env()).toThrow();
    vi.stubEnv("REPFLOW_APP_KEY", "");
  });
});
