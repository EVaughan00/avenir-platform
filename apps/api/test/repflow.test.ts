import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RepFlowError, toApiError } from "../src/repflow/errors.js";
import { RepFlow } from "../src/repflow/index.js";
import { clientStatus, offeringKind, toBooking, zonedIso } from "../src/repflow/map.js";
import { classSessionId, decodeSessionId, slotSessionId } from "../src/repflow/session-id.js";
import type { RfPackage } from "../src/repflow/wire.js";
import { useRepflowMock } from "./mock-repflow.js";

const config = { url: "http://repflow.test", location: "template-studio", appKey: "rfk_test_key", leadKey: "rfl_test_key" };
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const jordan = { clientId: "c_jordan", email: "client@template.test" };

describe("session ids", () => {
  it("round-trips classes and appointment slots", () => {
    expect(decodeSessionId(classSessionId("off_strength_r1_0600_20261221"))).toEqual({ kind: "class", sessionId: "off_strength_r1_0600_20261221" });
    const slot = { offering_id: "off_coaching", staff_user_id: "u_maya", start_at: "2026-12-22T17:00:00Z" };
    expect(decodeSessionId(slotSessionId(slot))).toEqual({ kind: "appointment", offeringId: "off_coaching", staffUserId: "u_maya", startAt: slot.start_at });
  });

  it("rejects ids it did not issue", () => {
    const bad = [
      "",
      "ses_123",
      "c_",
      "c_!!",
      `a_${Buffer.from("not json").toString("base64url")}`,
      `a_${Buffer.from(JSON.stringify(["o", "s"])).toString("base64url")}`,
      `a_${Buffer.from(JSON.stringify(["o", "s", "not a date"])).toString("base64url")}`,
      `a_${Buffer.from(JSON.stringify(["o", "", "2026-12-22T17:00:00Z"])).toString("base64url")}`,
      `c_${"A".repeat(2000)}`,
    ];
    for (const id of bad) expect(decodeSessionId(id), id).toBeNull();
  });
});

describe("mapping", () => {
  const pkg = (p: Partial<RfPackage>): RfPackage => ({
    id: "p",
    name: "P",
    description: "",
    kind: "one_time",
    session_credits: 10,
    validity_days: 90,
    recurring_interval: null,
    grants_all: false,
    grants_offering_ids: ["off_class"],
    price_display: null,
    purchase_url: null,
    price_cents: 1000,
    currency: "usd",
    ...p,
  });
  const appointments = new Set(["off_coaching"]);

  it("derives the template offering kind from a package", () => {
    expect(offeringKind(pkg({}), appointments)).toBe("class_pack");
    expect(offeringKind(pkg({ session_credits: 3, validity_days: 7 }), appointments)).toBe("intro");
    expect(offeringKind(pkg({ session_credits: null, validity_days: 30 }), appointments)).toBe("membership");
    expect(offeringKind(pkg({ kind: "recurring" }), appointments)).toBe("membership");
    expect(offeringKind(pkg({ session_credits: 1, validity_days: 7, grants_offering_ids: ["off_coaching"] }), appointments)).toBe("appointment");
  });

  it("maps RepFlow's lifecycle status", () => {
    const rec = (status: "lead" | "intro_package" | "membership" | "lapsed" | "inactive", active = true) => ({
      client_id: "c",
      first_name: "A",
      last_name: null,
      email: null,
      phone: null,
      status,
      active,
    });
    expect(clientStatus(rec("lead"), [])).toBe("lead");
    expect(clientStatus(rec("intro_package"), ["intro"])).toBe("trial");
    expect(clientStatus(rec("intro_package"), ["class_pack", "appointment"])).toBe("member");
    expect(clientStatus(rec("membership"), ["membership"])).toBe("member");
    expect(clientStatus(rec("lapsed"), [])).toBe("inactive");
    expect(clientStatus(rec("membership", false), [])).toBe("inactive");
  });

  it("writes times with the studio's offset", () => {
    expect(zonedIso("2026-12-22T13:00:00Z", "America/Denver")).toBe("2026-12-22T06:00:00-07:00");
    expect(zonedIso("2026-07-01T12:00:00.123456Z", "America/Denver")).toBe("2026-07-01T06:00:00-06:00");
    expect(zonedIso("2026-07-01T12:00:00Z", "UTC")).toBe("2026-07-01T12:00:00+00:00");
  });

  it("ends a booking after the offering's duration and folds RepFlow statuses into booked or cancelled", () => {
    const b = { id: "b", session_id: "s", offering_id: "o", title: "T", session_start_at: "2026-12-22T13:00:00Z", status: "checked_in" as const };
    const offering = { id: "o", kind: "class" as const, title: "T", description: "", duration_minutes: 45, price_display: null, requires_entitlement: true, staff: [], location_room: null };
    expect(toBooking(b, offering, "America/Denver")).toEqual({
      id: "b",
      sessionId: classSessionId("s"),
      kind: "class",
      name: "T",
      startsAt: "2026-12-22T06:00:00-07:00",
      endsAt: "2026-12-22T06:45:00-07:00",
      status: "booked",
    });
    expect(toBooking({ ...b, status: "cancelled" }, offering, "America/Denver").status).toBe("cancelled");
  });
});

describe("error mapping", () => {
  const map = (status: number, code: string | null, extra: Record<string, unknown> = {}) =>
    toApiError(new RepFlowError(status, code, "RepFlow says no", { error: { code: code ?? undefined, message: "RepFlow says no", ...extra } }), "test");

  it("maps booking refusals to conflict with RepFlow's message", () => {
    for (const code of ["FULL", "ALREADY_BOOKED", "SLOT_UNAVAILABLE", "OUTSIDE_BOOKING_WINDOW", "SESSION_STARTED"]) {
      expect(map(409, code)).toMatchObject({ status: 409, code: "conflict", message: "RepFlow says no" });
    }
  });

  it("shows staff why a text was refused", () => {
    expect(map(409, "consent_opt_out")).toMatchObject({ status: 409, code: "conflict", message: "RepFlow says no" });
    expect(map(422, "no_sender")).toMatchObject({ status: 409, code: "conflict", message: "RepFlow says no" });
    expect(map(502, "provider_error")).toMatchObject({ status: 502, code: "upstream_error" });
  });

  it("tells the client to buy a package the apps sell", () => {
    const pkg = (name: string, kind: string, price_cents: number | null) => ({ name, kind, price_cents });
    const e = map(402, "ENTITLEMENT_REQUIRED", {
      purchasable_packages: [pkg("Intro Week", "one_time", 2900), pkg("Monthly", "recurring", 9900), pkg("Gift", "one_time", null), pkg("10 Class Pack", "one_time", 19900)],
    });
    expect(e).toMatchObject({ status: 409, code: "conflict", message: "You need a package that covers this session. Buy one of: Intro Week, 10 Class Pack." });
    expect(map(402, "ENTITLEMENT_REQUIRED", { purchasable_packages: [pkg("Monthly", "recurring", 9900)] }).message).not.toContain("Monthly");
  });

  it("maps the rest", () => {
    expect(map(404, "SESSION_NOT_FOUND")).toMatchObject({ status: 404, code: "not_found" });
    expect(map(404, "PACKAGE_NOT_FOUND")).toMatchObject({ status: 404, code: "not_found" });
    expect(map(409, "PAYMENTS_NOT_CONFIGURED")).toMatchObject({ status: 409, code: "conflict", message: expect.stringMatching(/payments/i) });
    expect(map(422, "INVALID_INPUT")).toMatchObject({ status: 400, code: "bad_request" });
    for (const [status, code] of [[404, "LOCATION_NOT_FOUND"], [401, "INVALID_API_KEY"], [403, "SERVER_KEY_REQUIRED"], [403, "ORIGIN_NOT_ALLOWED"]] as const) {
      expect(map(status, code)).toMatchObject({ status: 503, code: "unavailable" });
    }
    expect(map(429, "RATE_LIMITED")).toMatchObject({ status: 502, code: "upstream_error" });
    expect(map(500, null)).toMatchObject({ status: 502, code: "upstream_error" });
  });

  it("maps FastAPI validation errors to bad_request with the first message", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ detail: [{ loc: ["body", "body"], msg: "Field required" }] }, { status: 422 }));
    await expect(new RepFlow(config).sendSms("c", "")).rejects.toMatchObject({ status: 400, code: "bad_request", message: "Field required" });
    vi.unstubAllGlobals();
  });
});

describe("client tokens", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A fake RepFlow that counts server sessions and can expire or revoke tokens. */
  function fakeRepflow() {
    const state = { sessions: 0, valid: new Set<string>(), expiresIn: 3600_000, rejectAll: false, calls: [] as string[] };
    vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (!url.endsWith("/auth/server-session")) state.calls.push(url);
      if (url.endsWith("/auth/server-session")) {
        const token = `tok_${++state.sessions}`;
        state.valid.add(token);
        return Response.json({ access_token: token, expires_at: new Date(now + state.expiresIn).toISOString(), refresh_token: "rfr_x", client: { client_id: "c_jordan", email: jordan.email }, client_created: false });
      }
      const auth = new Headers(init?.headers).get("authorization")?.replace("Bearer ", "") ?? "";
      if (state.rejectAll || !state.valid.has(auth)) return Response.json({ detail: "Sign in again", error: { code: "UNAUTHENTICATED", message: "Sign in again" } }, { status: 401 });
      return Response.json(url.includes("/me/bookings") ? [] : {});
    });
    return state;
  }
  let now = Date.now();
  const rf = () => new RepFlow({ ...config, now: () => now });

  beforeEach(() => {
    now = Date.now();
  });

  it("reuses a token until shortly before it expires", async () => {
    const state = fakeRepflow();
    const client = rf();
    await client.cancelBooking(jordan, "b1");
    await client.cancelBooking(jordan, "b2");
    expect(state.sessions).toBe(1);
    now += 3600_000 - 30_000;
    await client.cancelBooking(jordan, "b3");
    expect(state.sessions).toBe(2);
  });

  it("starts a new session when RepFlow answers 401", async () => {
    const state = fakeRepflow();
    const client = rf();
    await client.cancelBooking(jordan, "b1");
    state.valid.clear();
    await client.cancelBooking(jordan, "b2");
    expect(state.sessions).toBe(2);
  });

  it("refuses a session that resolves to another client, without caching its token", async () => {
    const state = fakeRepflow();
    const client = rf();
    await expect(client.cancelBooking({ clientId: "c_someone_else", email: jordan.email }, "b")).rejects.toMatchObject({ code: "conflict" });
    await expect(client.cancelBooking({ clientId: "c_someone_else", email: jordan.email }, "b")).rejects.toMatchObject({ code: "conflict" });
    expect(state.sessions).toBe(2);
  });

  it("shares one server session between concurrent requests", async () => {
    const state = fakeRepflow();
    const client = rf();
    await Promise.all([client.cancelBooking(jordan, "b1"), client.cancelBooking(jordan, "b2"), client.myBookings(jordan).catch(() => [])]);
    expect(state.sessions).toBe(1);
  });

  it("retries a 401 only once", async () => {
    const state = fakeRepflow();
    state.rejectAll = true;
    await expect(rf().cancelBooking(jordan, "b1")).rejects.toMatchObject({ status: 502, code: "upstream_error" });
    expect(state.sessions).toBe(2);
  });

  it("reports a sign-up without a name and a shared email instead of failing", async () => {
    for (const code of ["SIGNUP_REQUIRED", "ACCOUNT_AMBIGUOUS"]) {
      vi.stubGlobal("fetch", async () => Response.json({ detail: "no", error: { code, message: "no" } }, { status: code === "SIGNUP_REQUIRED" ? 400 : 409 }));
      await expect(rf().startSession("sam@example.com")).resolves.toEqual({ refused: code === "SIGNUP_REQUIRED" ? "signup_required" : "ambiguous" });
    }
  });

  it("refuses ids that URL parsing would resolve to another route", async () => {
    const state = fakeRepflow();
    for (const id of ["..", ".", ""]) await expect(rf().cancelBooking(jordan, id)).rejects.toMatchObject({ status: 404, code: "not_found" });
    expect(state.calls).toEqual([]);
  });
});

describe("without an app key", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("answers 503 unavailable for routes that need it and still forwards leads", async () => {
    useRepflowMock();
    const rf = new RepFlow({ ...config, appKey: undefined });
    await expect(rf.offerings()).rejects.toMatchObject({ status: 503, code: "unavailable" });
    await expect(rf.cancelBooking(jordan, "b")).rejects.toMatchObject({ status: 503, code: "unavailable" });
    await expect(rf.submitLead({ firstName: "Sam", email: "sam@example.com", source: "Landing page" })).resolves.toMatchObject({ created: true });
  });
});

describe("RepFlow client against the mock", () => {
  beforeEach(() => useRepflowMock());
  afterEach(() => vi.unstubAllGlobals());
  const rf = () => new RepFlow(config);

  it("sells only one-time packages with a price, as offerings", async () => {
    const offerings = await rf().offerings();
    expect(offerings.map((o) => [o.id, o.kind])).toEqual([
      ["pkg_intro_week", "intro"],
      ["pkg_class_pack_10", "class_pack"],
      ["pkg_unlimited_30", "membership"],
      ["pkg_coaching_1", "appointment"],
    ]);
    expect(offerings[1]).toMatchObject({ price: { amount: 19900, currency: "usd" }, sessions: 10, durationDays: 90, description: "Ten classes to use within 90 days." });
  });

  it("maps a client with its active packages", async () => {
    const client = await rf().client("c_jordan");
    expect(client).toMatchObject({ id: "c_jordan", firstName: "Jordan", lastName: "Rivera", status: "member" });
    expect(client.packages.map((p) => [p.offeringId, p.remainingSessions])).toEqual([
      ["pkg_class_pack_10", 7],
      ["pkg_coaching_1", 1],
    ]);
    expect((await rf().client("c_priya")).status).toBe("trial");
    expect(await rf().client("c_dana")).toMatchObject({ status: "inactive", packages: [] });
  });

  it("merges class sessions and appointment slots, and books both", async () => {
    const sessions = await rf().schedule(day(1), day(8));
    const future = sessions.filter((s) => Date.parse(s.startsAt) > Date.now());
    const cls = future.find((s) => s.kind === "class" && s.name === "Strength Foundations")!;
    const slot = future.find((s) => s.kind === "appointment")!;
    expect(slot).toMatchObject({ capacity: 1, spotsLeft: 1, location: "Coaching Room" });
    expect(slot.startsAt).toMatch(/-0[67]:00$/);

    const booking = await rf().book(jordan, cls.id);
    expect(booking).toMatchObject({ sessionId: cls.id, kind: "class", status: "booked", startsAt: cls.startsAt, endsAt: cls.endsAt });
    await expect(rf().book(jordan, cls.id)).rejects.toMatchObject({ status: 409, code: "conflict" });

    const appointment = await rf().book(jordan, slot.id);
    expect(appointment).toMatchObject({ kind: "appointment", startsAt: slot.startsAt, endsAt: slot.endsAt });
    const after = await rf().schedule(day(1), day(8));
    expect(after.some((s) => s.id === slot.id)).toBe(false);
    expect(after.find((s) => s.id === cls.id)?.spotsLeft).toBe(cls.spotsLeft - 1);
  });

  it("pages the admin schedule over RepFlow's 7-day roster limit", async () => {
    const sessions = await rf().adminSchedule(day(0), day(20));
    const dates = new Set(sessions.map((s) => s.startsAt.slice(0, 10)));
    expect(dates.size).toBeGreaterThan(14);
  });

  it("maps a missing client to not_found", async () => {
    await expect(rf().client("c_nobody")).rejects.toMatchObject({ status: 404, code: "not_found" });
  });
});
