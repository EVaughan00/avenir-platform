import { Hono } from "hono";
import { z } from "zod";
import { appReturnUrl } from "../checkout-return.js";
import { badRequest } from "../lib/errors.js";
import { parseBody } from "../lib/validate.js";
import { repflow } from "../repflow/index.js";
import { scheduleRange } from "./schedule-range.js";

const LeadSchema = z
  .object({
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().max(100).optional(),
    email: z.email().optional(),
    phone: z.string().trim().min(7).max(30).optional(),
    source: z.string().trim().min(1).max(200),
    fields: z.array(z.object({ label: z.string().max(500), value: z.string().max(5000) })).max(50).optional(),
  })
  .refine((l) => l.email || l.phone, { message: "Give an email or a phone number", path: ["email"] });

export const publicRoutes = new Hono()
  .get("/health", (c) => c.json({ ok: true }))
  .get("/business", async (c) => c.json(await repflow().studio()))
  .get("/offerings", async (c) => c.json({ offerings: await repflow().offerings() }))
  .get("/schedule", async (c) => {
    const { from, to } = await scheduleRange(c);
    return c.json({ sessions: await repflow().schedule(from, to) });
  })
  .post("/leads", async (c) => {
    const lead = await parseBody(c, LeadSchema);
    const result = await repflow().submitLead(lead);
    return c.json(result, result.created ? 201 : 200);
  })
  .get("/checkout/return", (c) => {
    const to = c.req.query("to");
    if (!to) throw badRequest("to is required");
    return c.redirect(appReturnUrl(to), 302);
  });
