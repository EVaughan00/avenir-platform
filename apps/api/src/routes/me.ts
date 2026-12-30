import { Hono } from "hono";
import { z } from "zod";
import { clientOf, closeAccount, meOf, redeemCode } from "../accounts.js";
import { checkoutReturnUrls, portalReturnUrl } from "../checkout-return.js";
import { parseBody } from "../lib/validate.js";
import { currentUser, requireUser, type AppEnv } from "../middleware/auth.js";
import { repflow } from "../repflow/index.js";
import type { Booking } from "../types.js";

/** Upcoming bookings soonest first, then past ones most recent first. */
export function upcomingFirst(bookings: Booking[], now = Date.now()): Booking[] {
  const upcoming = bookings.filter((b) => Date.parse(b.endsAt) >= now).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const past = bookings.filter((b) => Date.parse(b.endsAt) < now).sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
  return [...upcoming, ...past];
}

/** The caller's own routes. Each one takes requireUser itself, so an unknown /v1 path stays a 404 rather than a 401. */
export const meRoutes = new Hono<AppEnv>()
  .get("/me", requireUser, async (c) => c.json(await meOf(currentUser(c))))
  .delete("/me", requireUser, async (c) => {
    await closeAccount(currentUser(c));
    return c.body(null, 204);
  })
  .post("/me/link", requireUser, async (c) => {
    const { code } = await parseBody(c, z.object({ code: z.string().trim().min(1).max(100) }));
    await redeemCode(currentUser(c), code);
    return c.json(await meOf(currentUser(c)));
  })
  .patch("/me/packages/:id", requireUser, async (c) => {
    const { renews } = await parseBody(c, z.object({ renews: z.boolean() }));
    const user = currentUser(c);
    const { clientId } = await clientOf(user);
    await repflow().setRenews(clientId, c.req.param("id"), renews);
    return c.json(await meOf(user));
  })
  .post("/me/payment-portal", requireUser, async (c) => {
    const { returnUrl } = await parseBody(c, z.object({ returnUrl: z.string().optional() }));
    const back = portalReturnUrl(returnUrl);
    return c.json(await repflow().paymentPortal(await clientOf(currentUser(c)), back));
  })
  .get("/me/bookings", requireUser, async (c) => {
    const who = await clientOf(currentUser(c));
    return c.json({ bookings: upcomingFirst(await repflow().myBookings(who)) });
  })
  .post("/bookings", requireUser, async (c) => {
    const { sessionId } = await parseBody(c, z.object({ sessionId: z.string().min(1) }));
    const who = await clientOf(currentUser(c));
    return c.json(await repflow().book(who, sessionId), 201);
  })
  .delete("/bookings/:id", requireUser, async (c) => {
    const who = await clientOf(currentUser(c));
    // RepFlow cancels only the signed-in client's own bookings; anyone else's is BOOKING_NOT_FOUND (404).
    await repflow().cancelBooking(who, c.req.param("id"));
    return c.body(null, 204);
  })
  .post("/checkout", requireUser, async (c) => {
    const body = await parseBody(c, z.object({ offeringId: z.string().min(1), returnUrl: z.string().optional(), installments: z.boolean().optional() }));
    const urls = checkoutReturnUrls(body.returnUrl);
    const who = await clientOf(currentUser(c));
    return c.json(await repflow().checkout(who, { offeringId: body.offeringId, installments: body.installments ?? false, ...urls }));
  });
