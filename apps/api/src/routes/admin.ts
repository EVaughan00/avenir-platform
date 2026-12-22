import { Hono } from "hono";
import { z } from "zod";
import { parseBody } from "../lib/validate.js";
import type { AppEnv } from "../middleware/auth.js";
import { repflow } from "../repflow/index.js";
import { adminBlogRoutes } from "./admin-blog.js";
import { upcomingFirst } from "./me.js";
import { scheduleRange } from "./schedule-range.js";

export const adminRoutes = new Hono<AppEnv>()
  .get("/clients", async (c) => {
    // RepFlow searches by at least 2 characters and cannot list every client, so no query returns none.
    return c.json({ clients: await repflow().searchClients(c.req.query("q") ?? "") });
  })
  .get("/clients/:id", async (c) => {
    const { client, bookings } = await repflow().clientWithBookings(c.req.param("id"));
    return c.json({ client, bookings: upcomingFirst(bookings) });
  })
  .get("/schedule", async (c) => {
    const { from, to } = await scheduleRange(c);
    return c.json({ sessions: await repflow().adminSchedule(from, to) });
  })
  .post("/clients/:id/sms", async (c) => {
    const { body } = await parseBody(c, z.object({ body: z.string().trim().min(1).max(1600) }));
    await repflow().sendSms(c.req.param("id"), body);
    return c.json({ queued: true }, 202);
  })
  .route("/blog", adminBlogRoutes);
