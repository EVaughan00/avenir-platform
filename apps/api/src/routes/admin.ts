import { Hono } from "hono";
import { z } from "zod";
import { accountOfClient, accountOfStaff } from "../account-store.js";
import { accountsToLink, inviteLink, linkAccount, staffOf, unlinkAccount, unlinkStaff } from "../accounts.js";
import { forbidden, notFound } from "../lib/errors.js";
import { parseBody } from "../lib/validate.js";
import { actorOf, currentUser, requireArea, type AppEnv } from "../middleware/auth.js";
import { repflow } from "../repflow/index.js";
import { areasFor } from "../staff-access.js";
import type { TeamMember } from "../types.js";
import { adminBlogRoutes } from "./admin-blog.js";
import { adminPackageRoutes } from "./admin-packages.js";
import { upcomingFirst } from "./me.js";
import { scheduleRange } from "./schedule-range.js";

/** The staff area. Each route names the area that opens it. */
export const adminRoutes = new Hono<AppEnv>()
  .get("/clients", requireArea("clients"), async (c) => {
    // RepFlow searches by at least 2 characters and cannot list every client, so no query returns none.
    return c.json({ clients: await repflow().searchClients(c.req.query("q") ?? "") });
  })
  .get("/clients/:id", requireArea("clients"), async (c) => {
    const id = c.req.param("id");
    const [{ client, bookings }, account] = await Promise.all([repflow().clientWithBookings(id), accountOfClient(id)]);
    return c.json({ client, bookings: upcomingFirst(bookings), account });
  })
  .post("/clients/:id/invite", requireArea("messages"), async (c) => c.json(await inviteLink({ clientId: c.req.param("id") }, await actorOf(c, "inbox")), 201))
  .post("/clients/:id/sms", requireArea("messages"), async (c) => {
    const { body } = await parseBody(c, z.object({ body: z.string().trim().min(1).max(1600) }));
    await repflow().sendSms(c.req.param("id"), body, await actorOf(c, "inbox"));
    return c.json({ queued: true }, 202);
  })
  .get("/accounts", requireArea("messages"), async (c) => c.json({ accounts: await accountsToLink() }))
  .post("/accounts/:uid/client", requireArea("messages"), async (c) => {
    const { clientId } = await parseBody(c, z.object({ clientId: z.string().min(1) }));
    await linkAccount(c.req.param("uid"), clientId, await actorOf(c, "inbox"));
    return c.body(null, 204);
  })
  .delete("/accounts/:uid/client", requireArea("messages"), async (c) => {
    await unlinkAccount(c.req.param("uid"));
    return c.body(null, 204);
  })
  .get("/team", requireArea("team"), async (c) => {
    const team: TeamMember[] = await Promise.all(
      (await repflow().staff()).map(async (s) => ({
        id: s.id,
        name: [s.first_name, s.last_name].filter(Boolean).join(" ") || s.email,
        email: s.email,
        roleName: s.role_name,
        active: s.status === "active",
        areas: areasFor(s.permissions),
        account: await accountOfStaff(s.id),
      })),
    );
    return c.json({ team });
  })
  .post("/team/:id/invite", requireArea("team"), async (c) => c.json(await inviteLink({ staffId: c.req.param("id") }, await actorOf(c, "manage_staff")), 201))
  .delete("/team/:id/account", requireArea("team"), async (c) => {
    const id = c.req.param("id");
    const [account, member] = await Promise.all([accountOfStaff(id), repflow().staffMember(id)]);
    if (currentUser(c).role !== "admin") {
      // As in RepFlow: nobody manages the access of someone who may do more than they may.
      const mine = (await staffOf(currentUser(c)))?.permissions ?? [];
      if (member?.permissions.some((p) => !mine.includes(p))) throw forbidden("This person's role allows more than yours.");
    }
    if (!account) throw notFound("No account is connected to this person.");
    await unlinkStaff(account.uid);
    return c.body(null, 204);
  })
  .get("/schedule", requireArea("schedule"), async (c) => {
    const { from, to } = await scheduleRange(c);
    return c.json({ sessions: await repflow().adminSchedule(from, to) });
  })
  .route("/packages", adminPackageRoutes)
  .route("/blog", adminBlogRoutes);
