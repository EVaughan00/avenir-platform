import { Hono } from "hono";
import { z } from "zod";
import { parseBody } from "../lib/validate.js";
import type { AppEnv } from "../middleware/auth.js";
import { repflow } from "../repflow/index.js";
import { upcomingFirst } from "./me.js";
import { scheduleRange } from "./schedule-range.js";

export const adminRoutes = new Hono<AppEnv>()
  .get("/clients", async (c) => {
    const q = c.req.query("q")?.trim();
    return c.json({ clients: await repflow().findClients(q ? { q } : {}) });
  })
  .get("/clients/:id", async (c) => {
    const id = c.req.param("id");
    const [client, bookings] = await Promise.all([repflow().client(id), repflow().clientBookings(id)]);
    return c.json({ client, bookings: upcomingFirst(bookings) });
  })
  .get("/schedule", async (c) => {
    const { from, to } = await scheduleRange(c);
    const sessions = await repflow().schedule(from, to);
    const attendees = await Promise.all(sessions.map((s) => repflow().attendees(s.id)));
    return c.json({ sessions: sessions.map((s, i) => ({ ...s, attendees: attendees[i] ?? [] })) });
  })
  .post("/clients/:id/sms", async (c) => {
    const { body } = await parseBody(c, z.object({ body: z.string().trim().min(1).max(1600) }));
    await repflow().sendSms(c.req.param("id"), body);
    return c.json({ queued: true }, 202);
  });
