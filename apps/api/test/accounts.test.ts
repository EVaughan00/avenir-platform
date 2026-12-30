import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadSeed } from "../../../tools/repflow-mock/src/seed.js";
import { fakeFirestore } from "./fake-firestore.js";
import { useRepflowMock } from "./mock-repflow.js";

const docs = new Map<string, Record<string, unknown>>();
const firestore = fakeFirestore(docs);
const deleted: string[] = [];

/** A token is `uid email [flags...]`; `unverified` and `admin` are flags. */
vi.mock("../src/lib/firebase.js", () => ({
  auth: () => ({
    verifyIdToken: async (token: string) => {
      const [uid, email, ...flags] = token.split(" ");
      return { uid, email, email_verified: !flags.includes("unverified"), name: "Nia Newcomer", ...(flags.includes("admin") ? { role: "admin" } : {}) };
    },
    deleteUser: async (uid: string) => void deleted.push(uid),
  }),
  db: () => firestore,
}));

const { createApp } = await import("../src/create-app.js");
const { resetRepflow } = await import("../src/repflow/index.js");
const app = createApp();

const ADMIN = "u_admin owner@elsewhere.test admin";
const MAYA = "u_maya_app maya@template.test";
const SAM = "u_sam_app sam@template.test";
const JORDAN = "u_jordan client@template.test";
const NIA = "u_nia nia@example.com";

const KEY = { "X-RepFlow-Key": "rfk_test", "Content-Type": "application/json" };
const base = "http://localhost:8811/api/public/v1/locations/template-studio";

let mock: ReturnType<typeof useRepflowMock>;
const repflow = async (method: string, path: string, body?: unknown) => {
  const res = await mock.request(`${base}${path}`, { method, headers: KEY, body: body === undefined ? undefined : JSON.stringify(body) });
  return res.status === 204 ? null : ((await res.json()) as any);
};
const call = async (method: string, path: string, token: string, body?: unknown, headers: Record<string, string> = {}) => {
  const res = await app.request(path, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: res.status === 204 ? null : ((await res.json()) as any) };
};
const me = async (token: string) => (await call("GET", "/v1/me", token)).body;
const codeOf = (invite: { url: string }) => new URL(invite.url).searchParams.get("link_code")!;

/** The seed with a second client who shares Jordan's email. */
function sharedEmail() {
  const seed = loadSeed();
  return { ...seed, clients: [...seed.clients, { ...seed.clients[0]!, client_id: "c_twin", first_name: "Twin", entitlements: [] }] };
}

beforeEach(() => {
  docs.clear();
  deleted.length = 0;
  mock = useRepflowMock();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("linking clients", () => {
  it("links by verified email, and keeps the link when the email changes on either side", async () => {
    expect(await me(JORDAN)).toMatchObject({ client: { id: "c_jordan" }, clientLink: { status: "linked", message: null } });
    expect((await me("u_jordan moved@example.com")).client.id).toBe("c_jordan");
    expect((await call("GET", "/v1/me/bookings", "u_jordan moved@example.com")).status).toBe(200);
  });

  it("matches an account saved before links were kept in RepFlow", async () => {
    docs.set("users/u_jordan", { repflowClientId: "c_jordan", email: "client@template.test" });
    expect((await me(JORDAN)).client.id).toBe("c_jordan");
    expect(await repflow("POST", "/server/links", { external_user_id: "u_jordan" })).toMatchObject({ client_id: "c_jordan" });
  });

  it("links an account with a saved client to that client, whatever the emails say now", async () => {
    docs.set("users/u_jordan", { repflowClientId: "c_jordan", email: "client@template.test" });
    expect((await me("u_jordan moved@example.com")).client.id).toBe("c_jordan");
    docs.set("users/u_gone", { repflowClientId: "c_gone", email: "gone@example.com" });
    expect((await me("u_gone gone@example.com")).client.status).toBe("lead");
  });

  it("asks for help when RepFlow can't tell who it is, and staff choose the client", async () => {
    mock = useRepflowMock(sharedEmail());
    const waiting = await me(JORDAN);
    expect(waiting).toMatchObject({ client: null, clientLink: { status: "needs_help" } });
    const refused = await call("GET", "/v1/me/bookings", JORDAN);
    expect(refused).toMatchObject({ status: 400, body: { error: { message: waiting.clientLink.message } } });

    expect((await call("GET", "/v1/admin/accounts", ADMIN)).body.accounts).toEqual([{ uid: "u_jordan", email: "client@template.test", displayName: "Nia Newcomer", status: "needs_help" }]);
    expect((await call("POST", "/v1/admin/accounts/u_jordan/client", ADMIN, { clientId: "c_twin" })).status).toBe(204);
    expect((await me(JORDAN)).client.id).toBe("c_twin");
    expect((await call("GET", "/v1/admin/accounts", ADMIN)).body.accounts).toEqual([]);
    expect((await call("GET", "/v1/admin/clients/c_twin", ADMIN)).body.account).toMatchObject({ uid: "u_jordan" });
  });

  it("links an unverified account that has a personal link, once", async () => {
    const invite = await call("POST", "/v1/admin/clients/c_marcus/invite", ADMIN);
    expect(invite.status).toBe(201);
    expect(invite.body.url).toMatch(/^http:\/\/localhost:3410\/link\?link_code=/);
    const code = codeOf(invite.body);
    const token = "u_marcus marcus@example.com unverified";
    expect((await call("POST", "/v1/me/link", token, { code })).body).toMatchObject({ client: { id: "c_marcus" } });
    expect((await call("POST", "/v1/me/link", NIA, { code })).status).toBe(400);
  });

  it("moves an account to the client its personal link names", async () => {
    expect((await me(NIA)).client).toMatchObject({ status: "lead" });
    const { body } = await call("POST", "/v1/admin/clients/c_marcus/invite", ADMIN);
    expect((await call("POST", "/v1/me/link", NIA, { code: codeOf(body) })).body.client.id).toBe("c_marcus");
    expect((await me(NIA)).client.id).toBe("c_marcus");
  });

  it("keeps the client an account has when a personal link can't be used", async () => {
    await me(NIA);
    const before = (await me(JORDAN)).client.id;
    // Taken: the code names Nia's client. Used up: the code was redeemed by someone else.
    const nia = (await me(NIA)).client.id;
    const taken = (await repflow("POST", "/server/link-codes", { client_id: nia })).code;
    expect((await call("POST", "/v1/me/link", JORDAN, { code: taken })).status).toBe(409);
    expect((await me(JORDAN)).client.id).toBe(before);
    expect((await call("POST", "/v1/me/link", JORDAN, { code: "nonsense" })).status).toBe(400);
    expect((await me(JORDAN)).client.id).toBe(before);
    // Linked as staff too, RepFlow answers with the client link before it reads the code.
    await call("POST", "/v1/me/link", JORDAN, { code: (await repflow("POST", "/server/link-codes", { staff_user_id: "u_sam" })).code });
    expect((await call("POST", "/v1/me/link", JORDAN, { code: "nonsense" })).status).toBe(400);
    expect(await me(JORDAN)).toMatchObject({ client: { id: before }, staff: { id: "u_sam" } });
  });

  it("gives back the link when redeeming a code stops halfway", async () => {
    await me(NIA);
    await me(JORDAN);
    const nia = (await me(NIA)).client.id;
    const taken = (await repflow("POST", "/server/link-codes", { client_id: nia })).code;
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) statuses.push((await call("POST", "/v1/me/link", JORDAN, { code: taken })).status);
    expect(statuses).toContain(503); // RepFlow has had enough tries
    expect((await call("GET", "/v1/me", JORDAN)).status).toBe(503);
    vi.useFakeTimers({ now: Date.now() + 16 * 60_000, toFake: ["Date"] });
    expect((await me(JORDAN)).client.id).toBe("c_jordan");
  });

  it("refuses to give a client two accounts", async () => {
    await me(JORDAN);
    await me(NIA);
    const res = await call("POST", "/v1/admin/accounts/u_nia/client", ADMIN, { clientId: "c_jordan" });
    expect(res).toMatchObject({ status: 409, body: { error: { message: expect.stringContaining("client@template.test") } } });
    expect((await call("POST", "/v1/admin/accounts/u_nobody/client", ADMIN, { clientId: "c_jordan" })).status).toBe(404);
  });

  it("stays unlinked after staff disconnect it, in the app or in RepFlow", async () => {
    await me(JORDAN);
    expect((await call("DELETE", "/v1/admin/accounts/u_jordan/client", ADMIN)).status).toBe(204);
    expect(await me(JORDAN)).toMatchObject({ client: null, clientLink: { status: "unlinked" } });

    const nia = (await me(NIA)).client.id;
    await repflow("DELETE", "/server/links/client/u_nia");
    vi.useFakeTimers({ now: Date.now() + 61_000, toFake: ["Date"] });
    expect((await me(NIA)).clientLink.status).toBe("unlinked");
    expect((await repflow("GET", `/server/clients/${nia}`)).client.client_id).toBe(nia);
    expect((await call("GET", "/v1/admin/accounts", ADMIN)).body.accounts).toHaveLength(2);
  });

  it("picks up a link restored in RepFlow", async () => {
    await me(JORDAN);
    await call("DELETE", "/v1/admin/accounts/u_jordan/client", ADMIN);
    expect((await me(JORDAN)).clientLink.status).toBe("unlinked");
    await repflow("POST", "/server/links", { external_user_id: "u_jordan", link_code: (await repflow("POST", "/server/link-codes", { client_id: "c_jordan" })).code });
    vi.useFakeTimers({ now: Date.now() + 16 * 60_000, toFake: ["Date"] });
    expect((await me(JORDAN)).client.id).toBe("c_jordan");
  });

  it("matches the account again when its client was deleted in RepFlow", async () => {
    const first = (await me(NIA)).client.id;
    await repflow("DELETE", `/server/clients/${first}`);
    resetRepflow();
    const second = await me(NIA);
    expect(second.clientLink.status).toBe("linked");
    expect(second.client.id).not.toBe(first);
  });

  it("follows a link another instance changed", async () => {
    await me(JORDAN); // this instance remembers c_jordan
    await repflow("DELETE", "/server/links/client/u_jordan");
    await repflow("POST", "/server/links", { external_user_id: "u_jordan", link_code: (await repflow("POST", "/server/link-codes", { client_id: "c_marcus" })).code });
    docs.set("users/u_jordan", { ...docs.get("users/u_jordan"), repflowClientId: "c_marcus" });
    expect((await me(JORDAN)).client.id).toBe("c_marcus");
  });

  it("links two first requests at once to the same client", async () => {
    const [a, b] = await Promise.all([me(NIA), me(NIA)]);
    expect(a.client.id).toBe(b.client.id);
    expect(docs.get("users/u_nia")).toMatchObject({ clientLink: "linked" });
  });
});

describe("staff", () => {
  it("opens the areas a RepFlow role allows, custom roles included, and creates no client", async () => {
    expect(await me(MAYA)).toMatchObject({ role: "staff", staff: { id: "u_maya", roleName: "Manager" }, areas: ["clients", "messages", "schedule", "packages", "team", "blog"], client: null });
    expect(await me(SAM)).toMatchObject({ role: "staff", staff: { roleName: "Assistant Coach" }, areas: ["clients", "messages", "schedule"] });
    expect((await call("GET", "/v1/admin/clients?q=priya", SAM)).status).toBe(200);
    for (const path of ["packages", "team", "blog"]) expect((await call("GET", `/v1/admin/${path}`, SAM)).status, path).toBe(403);
    expect(await me(JORDAN)).toMatchObject({ role: "client", areas: [], staff: null });
    for (const path of ["clients", "accounts", "schedule", "packages", "team", "blog"]) expect((await call("GET", `/v1/admin/${path}`, JORDAN)).status, path).toBe(403);
    expect((await repflow("GET", "/server/clients?q=maya@template.test")).length).toBe(0);
  });

  it("does not match a staff member by an unverified email", async () => {
    expect(await me("u_x maya@template.test unverified")).toMatchObject({ role: "client", staff: null });
  });

  it("follows role changes and deactivation in RepFlow within a minute", async () => {
    const seed = loadSeed();
    mock = useRepflowMock(seed);
    expect((await me(SAM)).areas).not.toContain("packages");
    seed.roles.find((r) => r.id === "assistant_coach")!.permissions = ["manage_packages"];
    vi.useFakeTimers({ now: Date.now() + 61_000, toFake: ["Date"] });
    expect((await me(SAM)).areas).toEqual(["packages"]);
  });

  it("connects a staff member who signs in with another email through an invite", async () => {
    const invite = await call("POST", "/v1/admin/team/u_sam/invite", MAYA);
    expect(invite.status).toBe(201);
    const token = "u_sam_home sam@home.example";
    expect((await call("POST", "/v1/me/link", token, { code: codeOf(invite.body) })).body).toMatchObject({ role: "staff", staff: { id: "u_sam" }, client: null });
    const { team } = (await call("GET", "/v1/admin/team", MAYA)).body;
    expect(team.find((t: any) => t.id === "u_sam")).toMatchObject({ roleName: "Assistant Coach", account: { email: "sam@home.example" } });
  });

  it("moves an account to the staff member its invite names, and keeps the one it has when it can't", async () => {
    const both = "u_sam_app sam@template.test";
    expect((await me(both)).staff.id).toBe("u_sam");
    await call("POST", "/v1/me/link", both, { code: (await repflow("POST", "/server/link-codes", { client_id: "c_marcus" })).code });
    const { code } = await repflow("POST", "/server/link-codes", { staff_user_id: "u_maya" });
    expect((await call("POST", "/v1/me/link", both, { code })).body).toMatchObject({ staff: { id: "u_maya" }, client: { id: "c_marcus" } });
    expect((await call("POST", "/v1/me/link", both, { code })).status).toBe(400);
    expect(await me(both)).toMatchObject({ staff: { id: "u_maya" }, client: { id: "c_marcus" } });
  });

  it("refuses a request whose sender leaves the team while it is made", async () => {
    const seed = loadSeed();
    mock = useRepflowMock(seed);
    await me(MAYA);
    const { requireArea, actorOf } = await import("../src/middleware/auth.js");
    const vars = new Map<string, unknown>([["user", { uid: "u_maya_app", email: "maya@template.test", emailVerified: true, displayName: null, role: "client" }]]);
    const c = { get: (k: string) => vars.get(k), set: (k: string, v: unknown) => void vars.set(k, v) } as any;
    await requireArea("packages")(c, async () => {});
    await repflow("DELETE", "/server/links/staff/u_maya_app");
    resetRepflow();
    // RepFlow is still told who asks, and refuses them itself.
    expect(await actorOf(c)).toBe("u_maya");
  });

  it("keeps a disconnected staff member out until they get a new invite", async () => {
    await me(SAM);
    expect((await call("DELETE", "/v1/admin/team/u_sam/account", MAYA)).status).toBe(204);
    expect(await me(SAM)).toMatchObject({ role: "client", staff: null });
    vi.useFakeTimers({ now: Date.now() + 3_600_000, toFake: ["Date"] });
    expect((await me(SAM)).staff).toBeNull();
    const { body } = await call("POST", "/v1/admin/team/u_sam/invite", MAYA);
    expect((await call("POST", "/v1/me/link", SAM, { code: codeOf(body) })).body.staff.id).toBe("u_sam");
  });

  it("lets nobody manage the access of someone whose role allows more", async () => {
    await me("u_avery_app admin@template.test");
    expect((await call("POST", "/v1/admin/team/u_avery/invite", MAYA)).status).toBe(403);
    expect((await call("DELETE", "/v1/admin/team/u_avery/account", MAYA)).status).toBe(403);
    expect((await call("DELETE", "/v1/admin/team/u_avery/account", ADMIN)).status).toBe(204);
  });
});

describe("packages", () => {
  const draft = { name: "Trial Class", billing: "one_time", price: { amount: 1500, currency: "usd" }, sessions: 1, durationDays: 14, serviceIds: ["off_strength"] };

  it("creates a package in RepFlow, sells it, and archives it", async () => {
    const key = { "Idempotency-Key": "form-1" };
    const made = await call("POST", "/v1/admin/packages", MAYA, draft, key);
    expect(made).toMatchObject({ status: 201, body: { name: "Trial Class", active: true, listed: true, onlineSale: "ready", billing: "one_time" } });
    expect((await call("POST", "/v1/admin/packages", MAYA, draft, key)).body.id).toBe(made.body.id);
    expect((await repflow("GET", `/server/packages/${made.body.id}`)).created_by).toBe("Maya Chen");
    const onSale = async () => ((await (await app.request("/v1/offerings")).json()) as any).offerings.find((o: any) => o.id === made.body.id);
    expect(await onSale()).toMatchObject({ kind: "intro", price: { amount: 1500 } });

    const archived = await call("PATCH", `/v1/admin/packages/${made.body.id}`, MAYA, { active: false, updatedAt: made.body.updatedAt });
    expect(archived.body.active).toBe(false);
    expect(await onSale()).toBeUndefined();
    const stale = await call("PATCH", `/v1/admin/packages/${made.body.id}`, MAYA, { name: "Late edit", updatedAt: made.body.updatedAt });
    expect(stale.status).toBe(409);
  });

  it("says when the studio has no payment processor", async () => {
    const seed = loadSeed();
    mock = useRepflowMock({ ...seed, location: { ...seed.location, payments_connected: false } });
    const { packages, services } = (await call("GET", "/v1/admin/packages", ADMIN)).body;
    expect(packages[0].onlineSale).toBe("off");
    expect(services).toContainEqual({ id: "off_coaching", name: "1:1 Coaching", kind: "appointment" });
  });

  it("says when RepFlow hides a package's price, which keeps it out of Offerings", async () => {
    const { id } = (await call("POST", "/v1/admin/packages", MAYA, draft)).body;
    await repflow("PATCH", `/server/packages/${id}`, { show_price: false });
    const { packages } = (await call("GET", "/v1/admin/packages", ADMIN)).body;
    expect(packages.find((p: any) => p.id === id).onlineSale).toBe("hidden_price");
  });

  it("refuses a package it can't read", async () => {
    for (const bad of [{ ...draft, price: { amount: 0, currency: "usd" } }, { ...draft, name: " " }, { ...draft, paymentPlan: { installments: 1, amount: 500 } }, { ...draft, serviceIds: ["nope"] }]) {
      expect((await call("POST", "/v1/admin/packages", ADMIN, bad)).status).toBe(400);
    }
  });
});

describe("memberships", () => {
  const buy = async (token: string, body: unknown) => {
    const res = await call("POST", "/v1/checkout", token, body);
    await mock.request(res.body.url, { method: "POST" });
    return res.body.checkoutId as string;
  };

  it("sells one, stops it renewing and keeps it again, for its owner only", async () => {
    const id = await buy(JORDAN, { offeringId: "pkg_monthly" });
    const held = (await me(JORDAN)).client;
    expect(held.packages.find((p: any) => p.id === id)).toMatchObject({ renews: true, renewsAt: expect.any(String) });
    expect(held.membership).toMatchObject({ state: "active", name: "Monthly Membership", canUpdateCard: true });
    expect(held.membership).not.toHaveProperty("staff_notes");

    const stopped = await call("PATCH", `/v1/me/packages/${id}`, JORDAN, { renews: false });
    expect(stopped.body.client.packages.find((p: any) => p.id === id).renews).toBe(false);
    expect((await call("PATCH", `/v1/me/packages/${id}`, NIA, { renews: true })).status).toBe(404);
    expect((await call("PATCH", `/v1/me/packages/${id}`, JORDAN, { renews: true })).body.client.membership.state).toBe("active");
  });

  it("takes installments and opens the card page only on allowed addresses", async () => {
    expect((await call("POST", "/v1/me/payment-portal", JORDAN, {})).status).toBe(400);
    await buy(JORDAN, { offeringId: "pkg_class_pack_10", installments: true });
    const { client } = await me(JORDAN);
    expect(client.membership).toMatchObject({ detail: expect.stringMatching(/^Payment 1 of 2/), canUpdateCard: true });
    expect((await call("POST", "/v1/me/payment-portal", JORDAN, {})).body.url).toContain("/portal");
    expect((await call("POST", "/v1/me/payment-portal", JORDAN, { returnUrl: "https://evil.example/" })).status).toBe(400);
    expect((await call("POST", "/v1/checkout", JORDAN, { offeringId: "pkg_intro_week", installments: true })).status).toBe(409);
  });

  it("stops the membership when its owner deletes the account, and keeps the studio's record", async () => {
    const id = await buy(JORDAN, { offeringId: "pkg_monthly" });
    expect((await call("DELETE", "/v1/me", JORDAN)).status).toBe(204);
    const { client, entitlements } = await repflow("GET", "/server/clients/c_jordan");
    expect(client.client_id).toBe("c_jordan");
    expect(entitlements.find((e: any) => e.id === id).plan_cancel_at_period_end).toBe(true);
    expect(docs.has("users/u_jordan")).toBe(false);
    expect(deleted).toEqual(["u_jordan"]);
    expect((await repflow("POST", "/server/links", { external_user_id: "u_jordan" })).result).toBe("not_found");
  });

  it("cancels upcoming bookings when their owner deletes the account", async () => {
    await buy(JORDAN, { offeringId: "pkg_monthly" });
    const from = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const { sessions } = (await (await app.request(`/v1/schedule?from=${from}&to=${from}`)).json()) as any;
    const booked = await call("POST", "/v1/bookings", JORDAN, { sessionId: sessions.find((s: any) => s.kind === "class" && s.spotsLeft > 0).id });
    expect(booked.status).toBe(201);
    expect((await call("DELETE", "/v1/me", JORDAN)).status).toBe(204);
    const { upcoming_bookings } = await repflow("GET", "/server/clients/c_jordan");
    expect(upcoming_bookings.find((b: any) => b.id === booked.body.id).status).toBe("cancelled");
  });

  it("erases a client who only signed up", async () => {
    const { id } = (await me(NIA)).client;
    expect((await call("DELETE", "/v1/me", NIA)).status).toBe(204);
    expect((await repflow("GET", `/server/clients/${id}`)).error.code).toBe("CLIENT_NOT_FOUND");
  });
});
