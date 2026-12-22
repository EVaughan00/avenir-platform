import { timingSafeEqual } from "node:crypto";
import { Hono } from "hono";
import { z } from "zod";
import { appReturnUrl } from "../checkout-return.js";
import { env } from "../config/env.js";
import { badRequest, unauthenticated } from "../lib/errors.js";
import { parseBody } from "../lib/validate.js";
import { publishedPost, publishedPosts } from "../posts.js";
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

/** True when the caller sent the secret shared with the marketing site's server. */
function isLeadIntake(sent: string | undefined): boolean {
  const expected = Buffer.from(env().LEAD_INTAKE_SECRET);
  const actual = Buffer.from(sent ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export const publicRoutes = new Hono()
  .get("/health", (c) => c.json({ ok: true }))
  .get("/business", async (c) => c.json(await repflow().business()))
  .get("/offerings", async (c) => c.json({ offerings: await repflow().offerings() }))
  .get("/schedule", async (c) => {
    const { from, to } = await scheduleRange(c);
    return c.json({ sessions: await repflow().schedule(from, to) });
  })
  .get("/blog", async (c) => {
    const limit = Number(c.req.query("limit") ?? 20);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw badRequest("limit must be from 1 to 50");
    return c.json(await publishedPosts({ limit, cursor: c.req.query("cursor") }));
  })
  .get("/blog/:slug", async (c) => c.json(await publishedPost(c.req.param("slug"))))
  .post("/leads", async (c) => {
    if (!isLeadIntake(c.req.header("X-Lead-Secret"))) throw unauthenticated("Leads are accepted from the site's form only");
    await repflow().submitLead(await parseBody(c, LeadSchema));
    return c.json({ received: true }, 202);
  })
  .get("/checkout/return", (c) => {
    const to = c.req.query("to");
    if (!to) throw badRequest("to is required");
    return c.redirect(appReturnUrl(to), 302);
  });
