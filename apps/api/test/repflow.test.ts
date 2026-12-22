import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../src/lib/errors.js";
import { RepFlow } from "../src/repflow/index.js";
import { useRepflowMock } from "./mock-repflow.js";

const rf = new RepFlow("http://repflow.test", "rfl_test_key");
const week = () => {
  const from = new Date().toISOString().slice(0, 10);
  return { from, to: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10) };
};

describe("RepFlow client against the mock", () => {
  beforeEach(() => useRepflowMock());
  afterEach(() => vi.unstubAllGlobals());

  it("maps offerings to camelCase with Money", async () => {
    const pack = (await rf.offerings()).find((o) => o.kind === "class_pack");
    expect(pack).toEqual({
      id: "off_class_pack_10",
      name: "10 Class Pack",
      kind: "class_pack",
      description: "Ten classes to use within 90 days.",
      price: { amount: 19900, currency: "usd" },
      sessions: 10,
      durationDays: 90,
    });
  });

  it("maps clients with packages", async () => {
    const [client] = await rf.findClients({ email: "client@template.test" });
    expect(client).toMatchObject({ id: "cl_jordan", firstName: "Jordan", lastName: "Rivera", status: "member" });
    expect(client?.packages[0]).toMatchObject({ offeringId: "off_class_pack_10", name: "10 Class Pack", remainingSessions: 7 });
  });

  it("books, reports spotsLeft and maps a double booking to conflict", async () => {
    const { from, to } = week();
    const session = (await rf.schedule(from, to)).find((s) => s.kind === "class" && Date.parse(s.startsAt) > Date.now())!;
    const booking = await rf.book("cl_jordan", session.id);
    expect(booking).toMatchObject({ sessionId: session.id, status: "booked", startsAt: session.startsAt });
    const after = (await rf.schedule(from, to)).find((s) => s.id === session.id);
    expect(after?.spotsLeft).toBe(session.spotsLeft - 1);
    await expect(rf.book("cl_jordan", session.id)).rejects.toMatchObject({ status: 409, code: "conflict" });
  });

  it("maps 404 to not_found", async () => {
    await expect(rf.client("cl_nobody")).rejects.toMatchObject({ status: 404, code: "not_found" });
  });

  it("creates a hosted checkout", async () => {
    const { url } = await rf.checkout({ clientId: "cl_dana", offeringId: "off_unlimited", successUrl: "http://x/", cancelUrl: "http://x/" });
    expect(url).toMatch(/^http:\/\/repflow\.test\/checkout\//);
  });
});

describe("RepFlow error mapping", () => {
  afterEach(() => vi.unstubAllGlobals());
  const respond = (status: number, body: unknown) => vi.stubGlobal("fetch", async () => Response.json(body, { status }));

  it("explains a studio without a payment processor", async () => {
    respond(409, { detail: "payments_not_configured" });
    const error = await rf.checkout({ clientId: "c", offeringId: "o", successUrl: "http://x/", cancelUrl: "http://x/" }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: "conflict", message: expect.stringMatching(/payments/i) });
  });

  it("maps other failures to upstream_error", async () => {
    respond(500, { detail: "boom" });
    await expect(rf.studio()).rejects.toMatchObject({ status: 502, code: "upstream_error" });
  });
});
