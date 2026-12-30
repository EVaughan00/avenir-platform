import { Hono } from "hono";
import { html } from "hono/html";
import { jsonBody, page, required, str } from "./http.js";
import type { Seed } from "./seed.js";

interface AppConnection {
  id: string;
  code: string;
  claim_token: string;
  app_name: string;
  business: string;
  contact_name: string;
  contact_email: string;
  scopes: string[];
  landing_url: string | null;
  status: "pending" | "approved" | "declined" | "claimed" | "expired";
  expires_at: string;
}

const TTL_MS = 7 * 86_400_000;
const token = () => crypto.randomUUID().replaceAll("-", "");

/**
 * Requests to connect an app (RepFlow `docs/app-connections.md`). A RepFlow admin decides them in RepFlow; here
 * `/dev/app-connections` is a page with Approve and Decline buttons.
 */
export function appConnections(location: Seed["location"]) {
  const requests = new Map<string, AppConnection>();
  const app = new Hono();

  app.post("/api/public/app-connections", async (c) => {
    const b = await jsonBody(c);
    const raw = token().slice(0, 8).toUpperCase();
    const request: AppConnection = {
      id: crypto.randomUUID(),
      code: `${raw.slice(0, 4)}-${raw.slice(4)}`,
      claim_token: `rfc_${token()}`,
      app_name: required(b, "app_name"),
      business: required(b, "business"),
      contact_name: required(b, "contact_name"),
      contact_email: required(b, "contact_email"),
      scopes: Array.isArray(b.scopes) ? b.scopes.map(String) : [],
      landing_url: str(b.landing_url),
      status: "pending",
      expires_at: new Date(Date.now() + TTL_MS).toISOString(),
    };
    requests.set(request.id, request);
    const { id, code, claim_token, expires_at } = request;
    return c.json({ id, code, claim_token, expires_at }, 201);
  });

  /** The state of a request, with the keys the first time it is asked for after approval. */
  app.post("/api/public/app-connections/:id/claim", async (c) => {
    const b = await jsonBody(c);
    const request = requests.get(c.req.param("id"));
    if (!request || b.claim_token !== request.claim_token) return c.json({ detail: "Connection request not found" }, 404);
    if (request.status !== "approved") return c.json({ status: request.status, location: null, app_key: null, lead_key: null });
    request.status = "claimed";
    const { id, name, slug } = location;
    return c.json({ status: "approved", location: { id, name, slug }, app_key: `rfk_${token()}`, lead_key: `rfl_${token()}` });
  });

  app.get("/dev/app-connections", (c) =>
    c.html(
      page(
        "App connections",
        html`<h1>App connections</h1>
          ${requests.size === 0 ? html`<p>No requests.</p>` : ""}
          ${[...requests.values()].map(
            (r) => html`<section style="border-top: 1px solid #ddd; padding: 1rem 0">
              <h2>${r.app_name} · ${r.code}</h2>
              <p>${r.business}, requested by ${r.contact_name} (${r.contact_email})</p>
              <p>${r.scopes.join(", ")}</p>
              ${r.status === "pending"
                ? html`<form method="post" action="/dev/app-connections/${r.id}">
                    <button name="decision" value="approved">Approve</button> <button name="decision" value="declined">Decline</button>
                  </form>`
                : html`<p>${r.status}</p>`}
            </section>`,
          )}`,
      ),
    ),
  );

  app.post("/dev/app-connections/:id", async (c) => {
    const { decision } = await c.req.parseBody();
    const request = requests.get(c.req.param("id"));
    if (request?.status === "pending" && (decision === "approved" || decision === "declined")) request.status = decision;
    return c.redirect("/dev/app-connections", 303);
  });

  return app;
}
