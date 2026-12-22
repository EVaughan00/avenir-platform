import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeFirestore } from "./fake-firestore.js";
import { useRepflowMock } from "./mock-repflow.js";

const docs = new Map<string, Record<string, unknown>>();
const firestore = fakeFirestore(docs);

vi.mock("../src/lib/firebase.js", () => ({
  auth: () => ({
    verifyIdToken: async (token: string) => {
      if (token === "admin") return { uid: "u_admin", email: "admin@template.test", email_verified: true, role: "admin" };
      if (token === "other") return { uid: "u_other", email: "priya@example.com", email_verified: true };
      if (token === "client") return { uid: "u_client", email: "client@template.test", email_verified: true, name: "Jordan Rivera" };
      if (token === "unverified") return { uid: "u_unverified", email: "client@template.test", email_verified: false };
      if (token === "newcomer") return { uid: "u_new", email: "newcomer@example.com", email_verified: true, name: "Nia Newcomer" };
      if (token === "unverified-newcomer") return { uid: "u_unverified_new", email: "stranger@example.com", email_verified: false, name: "Sam Stranger" };
      if (token === "outage") throw new Error("network down");
      throw Object.assign(new Error("bad token"), { code: "auth/argument-error" });
    },
  }),
  db: () => firestore,
}));

const { createApp } = await import("../src/create-app.js");
const app = createApp();

const call = (path: string, token?: string, init: RequestInit = {}) =>
  app.request(path, {
    ...init,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
  });

const postLead = (body: unknown, secret = "local-dev-lead-intake-secret") =>
  app.request("/v1/leads", { method: "POST", headers: { "Content-Type": "application/json", "X-Lead-Secret": secret }, body: JSON.stringify(body) });

describe("routes", () => {
  beforeEach(() => {
    docs.clear();
    useRepflowMock();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("rejects signed-in routes without a token and admin routes for clients", async () => {
    expect((await call("/v1/me")).status).toBe(401);
    expect((await call("/v1/me", "garbage")).status).toBe(401);
    expect((await call("/v1/me", "outage")).status).toBe(500);
    expect((await call("/v1/nope")).status).toBe(404);
    const res = await call("/v1/admin/clients", "client");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: { code: "forbidden", message: "Admins only" } });
  });

  it("links /v1/me to the RepFlow client with the same email", async () => {
    const me = (await (await call("/v1/me", "client")).json()) as any;
    expect(me).toMatchObject({ uid: "u_client", role: "client", client: { id: "c_jordan", status: "member" } });
    expect(me.client.packages.map((p: any) => p.offeringId)).toEqual(["pkg_class_pack_10", "pkg_coaching_1"]);
    expect(docs.get("users/u_client")).toMatchObject({ repflowClientId: "c_jordan" });
  });

  it("does not link an unverified email to an existing client", async () => {
    const me = (await (await call("/v1/me", "unverified")).json()) as any;
    expect(me.client).toBeNull();
    expect(docs.has("users/u_unverified")).toBe(false);
    expect((await call("/v1/me/bookings", "unverified")).status).toBe(400);
  });

  it("neither links nor creates a client for an unverified email", async () => {
    const me = (await (await call("/v1/me", "unverified-newcomer")).json()) as any;
    expect(me.client).toBeNull();
    const admin = (await (await call("/v1/admin/clients?q=stranger@example.com", "admin")).json()) as any;
    expect(admin.clients).toEqual([]);
    const refused = await call("/v1/me/bookings", "unverified-newcomer");
    expect(((await refused.json()) as any).error.message).toMatch(/Verify your email/);
  });

  it("creates a new lead for a verified email nobody has, with no package", async () => {
    const me = (await (await call("/v1/me", "newcomer")).json()) as any;
    expect(me.client).toMatchObject({ firstName: "Nia", lastName: "Newcomer", email: "newcomer@example.com", status: "lead", packages: [] });
    expect(docs.get("users/u_new")).toMatchObject({ repflowClientId: me.client.id });
  });

  it("books and cancels a class and an appointment for the caller", async () => {
    const { sessions } = (await (await call("/v1/schedule")).json()) as any;
    const future = sessions.filter((s: any) => Date.parse(s.startsAt) > Date.now() + 86_400_000);
    for (const kind of ["class", "appointment"]) {
      const session = future.find((s: any) => s.kind === kind && s.name !== "Saturday Community Class");
      const booked = await call("/v1/bookings", "client", { method: "POST", body: JSON.stringify({ sessionId: session.id }) });
      expect(booked.status).toBe(201);
      const booking = (await booked.json()) as any;
      expect(booking).toMatchObject({ kind, startsAt: session.startsAt, status: "booked" });
      const mine = (await (await call("/v1/me/bookings", "client")).json()) as any;
      expect(mine.bookings.some((b: any) => b.id === booking.id)).toBe(true);
      expect((await call(`/v1/bookings/${encodeURIComponent(booking.id)}`, "other", { method: "DELETE" })).status).toBe(404);
      expect((await call(`/v1/bookings/${encodeURIComponent(booking.id)}`, "client", { method: "DELETE" })).status).toBe(204);
    }
    const unknown = await call("/v1/bookings", "client", { method: "POST", body: JSON.stringify({ sessionId: "ses_123" }) });
    expect(unknown.status).toBe(400);
  });

  it("asks a client without a package to buy one, and books after checkout", async () => {
    const mock = useRepflowMock();
    const { sessions } = (await (await call("/v1/schedule")).json()) as any;
    const cls = sessions.find((s: any) => s.kind === "class" && s.name === "Strength Foundations" && Date.parse(s.startsAt) > Date.now() + 86_400_000);
    const book = () => call("/v1/bookings", "newcomer", { method: "POST", body: JSON.stringify({ sessionId: cls.id }) });
    const refused = await book();
    expect(refused.status).toBe(409);
    expect(((await refused.json()) as any).error.message).toMatch(/Buy one of: .*10 Class Pack/);

    const body = JSON.stringify({ offeringId: "pkg_class_pack_10" });
    const { url } = (await (await call("/v1/checkout", "newcomer", { method: "POST", body })).json()) as { url: string };
    await mock.request(url, { method: "POST" });
    const me = (await (await call("/v1/me", "newcomer")).json()) as any;
    expect(me.client).toMatchObject({ status: "member", packages: [{ offeringId: "pkg_class_pack_10", remainingSessions: 10 }] });
    expect((await book()).status).toBe(201);
  });

  it("serves the admin screens from RepFlow's server routes", async () => {
    const found = (await (await call("/v1/admin/clients?q=priya", "admin")).json()) as any;
    expect(found.clients).toMatchObject([{ id: "c_priya", status: "trial" }]);
    expect(((await (await call("/v1/admin/clients", "admin")).json()) as any).clients).toEqual([]);
    const detail = (await (await call("/v1/admin/clients/c_jordan", "admin")).json()) as any;
    expect(detail).toMatchObject({ client: { id: "c_jordan" }, bookings: [] });
    expect((await call("/v1/admin/clients/c_nobody", "admin")).status).toBe(404);
    const { sessions } = (await (await call("/v1/admin/schedule?from=2026-12-01&to=2026-12-20", "admin")).json()) as any;
    expect(Array.isArray(sessions)).toBe(true);
    const sms = await call("/v1/admin/clients/c_priya/sms", "admin", { method: "POST", body: JSON.stringify({ body: "See you at 6!" }) });
    expect(sms.status).toBe(202);
  });

  const send = (path: string, method: string, body?: unknown, token = "admin") => call(path, token, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

  it("lets admins write a post that is public only while published", async () => {
    const draft = { title: "Holiday hours", contentHtml: "<h2>Closed</h2><script>alert(1)</script>", authorName: "Sam", tags: ["News"], metaTitle: "Hours" };
    const created = await send("/v1/admin/blog", "POST", draft);
    expect(created.status).toBe(201);
    const post = (await created.json()) as any;
    expect(post).toMatchObject({ slug: "holiday-hours", status: "draft", publishedAt: null, metaTitle: "Hours", metaDescription: null, contentHtml: "<h2>Closed</h2>" });

    const path = `/v1/admin/blog/${post.id}`;
    const slugs = async () => ((await (await call("/v1/blog")).json()) as any).posts.map((p: any) => p.slug);
    expect((await call("/v1/blog/holiday-hours")).status).toBe(404);
    expect(await slugs()).not.toContain("holiday-hours");

    const published = (await (await send(`${path}/publish`, "POST", post)).json()) as any;
    expect(published).toMatchObject({ status: "published", publishedAt: expect.stringMatching(/Z$/) });
    const live = (await (await call("/v1/blog/holiday-hours")).json()) as any;
    expect(live).toMatchObject({ title: "Holiday hours", metaTitle: "Hours", metaDescription: "" });
    expect(live).not.toHaveProperty("status");
    expect(await slugs()).toContain("holiday-hours");

    const edited = (await (await send(path, "PATCH", { excerpt: "Short week", metaTitle: null, status: "draft", updatedAt: published.updatedAt })).json()) as any;
    expect(edited).toMatchObject({ excerpt: "Short week", metaTitle: null, title: "Holiday hours", tags: ["News"], contentHtml: "<h2>Closed</h2>", status: "published" });
    expect(await (await send(path, "PATCH", { contentHtml: '<a href="javascript:alert(1)">x</a>', updatedAt: edited.updatedAt })).json()).toMatchObject({ contentHtml: '<a rel="noopener">x</a>' });
    const latest = await (await call(path, "admin")).json();
    expect(await (await send(`${path}/unpublish`, "POST", latest)).json()).toMatchObject({ status: "draft" });
    expect((await call("/v1/blog/holiday-hours")).status).toBe(404);
    const { posts } = (await (await call("/v1/admin/blog", "admin")).json()) as any;
    expect(posts.find((p: any) => p.id === post.id)).toMatchObject({ slug: "holiday-hours", status: "draft" });

    expect((await send(path, "DELETE")).status).toBe(204);
    expect((await call(path, "admin")).status).toBe(404);
  });

  it("refuses blog authoring to anyone but admins", async () => {
    const routes = [
      ["GET", ""],
      ["POST", ""],
      ["GET", "/x"],
      ["PATCH", "/x"],
      ["DELETE", "/x"],
      ["POST", "/x/publish"],
      ["POST", "/x/unpublish"],
    ] as const;
    for (const [method, path] of routes) {
      expect((await send(`/v1/admin/blog${path}`, method, undefined, "client")).status, `${method} ${path}`).toBe(403);
      expect((await call(`/v1/admin/blog${path}`, undefined, { method })).status, `${method} ${path}`).toBe(401);
    }
  });

  it("refuses to change a post from an out-of-date copy", async () => {
    const post = (await (await send("/v1/admin/blog", "POST", { title: "One", contentHtml: "", authorName: "Sam" })).json()) as any;
    const path = `/v1/admin/blog/${post.id}`;
    const stale = { updatedAt: "2026-01-01T00:00:00.000Z" };
    expect((await send(path, "PATCH", { title: "Old", ...stale })).status).toBe(409);
    expect((await send(`${path}/publish`, "POST", stale)).status).toBe(409);
    expect((await send(`${path}/unpublish`, "POST", stale)).status).toBe(409);
    expect((await send(path, "PATCH", { title: "Old" })).status).toBe(400);
    expect(await (await call(path, "admin")).json()).toEqual(post);
  });

  it("validates posts and refuses a slug in use", async () => {
    const post = { title: "One", slug: "one", contentHtml: "<p>Text</p>", authorName: "Sam" };
    const create = (body: unknown) => send("/v1/admin/blog", "POST", body);
    const statuses = (await Promise.all([create(post), create(post), create(post)])).map((r) => r.status);
    expect(statuses.sort()).toEqual([201, 409, 409]);

    // Without a slug, one is made from the title. A renamed or deleted post gives its slug up.
    const { slug: _slug, ...untitled } = post;
    const second = (await (await create(untitled)).json()) as any;
    expect(second.slug).toBe("one-2");
    const path = `/v1/admin/blog/${second.id}`;
    expect((await send(path, "PATCH", { slug: "one", updatedAt: second.updatedAt })).status).toBe(409);
    const renamed = await send(path, "PATCH", { slug: "uno", updatedAt: second.updatedAt });
    expect(renamed.status).toBe(200);
    expect((await send(path, "PATCH", { slug: "uno", updatedAt: ((await renamed.json()) as any).updatedAt })).status).toBe(200);
    const third = await create({ ...post, slug: "one-2" });
    expect(third.status).toBe(201);
    expect((await send(path, "DELETE")).status).toBe(204);
    expect((await create({ ...post, slug: "uno" })).status).toBe(201);

    for (const bad of [{ title: " " }, { slug: "Not A Slug" }, { coverImageUrl: "/cover.png" }, { coverImageUrl: "javascript:alert(1)" }, { contentHtml: undefined }, { contentHtml: "<".repeat(300_000) }, { tags: "news" }, { authorName: "" }]) {
      expect((await send("/v1/admin/blog", "POST", { ...post, slug: "two", ...bad })).status, JSON.stringify(bad)).toBe(400);
    }
  });

  it("pages through published posts, newest first", async () => {
    for (const slug of ["a", "b", "c"]) {
      const post = (await (await send("/v1/admin/blog", "POST", { title: slug, slug, contentHtml: "", authorName: "Sam" })).json()) as any;
      await send(`/v1/admin/blog/${post.id}/publish`, "POST", post);
      // "b" and "c" share a publish time.
      docs.set(`posts/${post.id}`, { ...docs.get(`posts/${post.id}`), publishedAt: slug === "a" ? "2026-01-01T00:00:00.000Z" : "2026-01-02T00:00:00.000Z" });
    }
    const seen: string[] = [];
    let cursor = "";
    do {
      const page = (await (await call(`/v1/blog?limit=1${cursor}`)).json()) as any;
      seen.push(...page.posts.map((p: any) => p.slug));
      cursor = page.nextCursor && `&cursor=${encodeURIComponent(page.nextCursor)}`;
    } while (cursor);
    expect(seen).toEqual(["c", "b", "a"]);
    expect((await call("/v1/blog?cursor=nonsense")).status).toBe(400);
    expect((await call("/v1/blog?limit=0")).status).toBe(400);
  });

  it("keeps the blog open to admins while RepFlow is down", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("RepFlow is down")));
    expect(await (await call("/v1/me", "admin")).json()).toMatchObject({ role: "admin", client: null });
    expect((await call("/v1/me", "client")).status).toBe(502);
    expect(await (await call("/v1/blog")).json()).toEqual({ posts: [], nextCursor: null });
    expect((await send("/v1/admin/blog", "POST", { title: "Up", contentHtml: "", authorName: "Sam" })).status).toBe(201);
  });

  it("validates leads and schedule ranges", async () => {
    const lead = await postLead({ firstName: "Sam", source: "Landing page" });
    expect(lead.status).toBe(400);
    expect((await call("/v1/schedule?from=2026-01-01&to=2026-03-01")).status).toBe(400);
    expect((await call("/v1/schedule?from=2026-02-30")).status).toBe(400);
  });

  it("accepts leads without saying whether the person is already a client", async () => {
    const post = (email: string) => postLead({ firstName: "Sam", email, source: "Landing page" });
    for (const res of [await post("client@template.test"), await post("new@example.com")]) {
      expect(res.status).toBe(202);
      expect(await res.json()).toEqual({ received: true });
    }
  });

  it("accepts leads only with the site's intake secret", async () => {
    const lead = { firstName: "Sam", email: "sam@example.com", source: "Landing page" };
    expect((await postLead(lead, "")).status).toBe(401);
    expect((await postLead(lead, "wrong-secret-of-the-same-length!")).status).toBe(401);
    expect((await call("/v1/leads", undefined, { method: "POST", body: JSON.stringify(lead) })).status).toBe(401);
  });

  it("does not create a RepFlow client for an admin", async () => {
    const me = (await (await call("/v1/me", "admin")).json()) as any;
    expect(me).toMatchObject({ role: "admin", client: null });
  });

  it("tells web checkouts whether the client paid or cancelled", async () => {
    const mock = useRepflowMock();
    const checkout = async () => {
      const body = JSON.stringify({ offeringId: "pkg_unlimited_30", returnUrl: "http://localhost:3410/?tab=1" });
      return ((await (await call("/v1/checkout", "client", { method: "POST", body })).json()) as { url: string }).url;
    };
    const page = await (await mock.request(await checkout())).text();
    expect(page).toContain('href="http://localhost:3410/?tab=1&amp;checkout=cancelled"');
    const paid = await mock.request(await checkout(), { method: "POST" });
    expect(paid.headers.get("location")).toBe("http://localhost:3410/?tab=1&checkout=success");
  });

  it("returns app checkouts through the scheme allowlist", async () => {
    const mock = useRepflowMock();
    const deepLink = "com.example.templatestudio://checkout";
    const res = await call("/v1/checkout", "client", { method: "POST", body: JSON.stringify({ offeringId: "pkg_unlimited_30", returnUrl: deepLink }) });
    const { url } = (await res.json()) as { url: string };
    const paid = await mock.request(url, { method: "POST" });
    const bounce = new URL(paid.headers.get("location")!);
    expect(bounce.origin + bounce.pathname).toBe("http://localhost:8810/v1/checkout/return");
    const back = await app.request(bounce.pathname + bounce.search);
    expect(back.status).toBe(302);
    expect(back.headers.get("location")).toBe(`${deepLink}?checkout=success`);

    const refused = await call(`/v1/checkout/return?to=${encodeURIComponent("evilapp://steal")}`);
    expect(refused.status).toBe(400);
    expect(((await refused.json()) as any).error.message).toMatch(/^to /);
    expect((await call(`/v1/checkout/return?to=${encodeURIComponent("https://evil.example/")}`)).status).toBe(400);
    const other = await call("/v1/checkout", "client", { method: "POST", body: JSON.stringify({ offeringId: "pkg_unlimited_30", returnUrl: "evilapp://x" }) });
    expect(other.status).toBe(400);
  });

  it("refuses checkout return URLs on other origins", async () => {
    const res = await call("/v1/checkout", "client", { method: "POST", body: JSON.stringify({ offeringId: "pkg_unlimited_30", returnUrl: "https://evil.example/" }) });
    expect(res.status).toBe(400);
  });
});
