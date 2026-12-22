import { Hono } from "hono";
import { z } from "zod";
import { clientIdOf, linkedClient } from "../accounts.js";
import { checkoutReturnUrl } from "../checkout-return.js";
import { notFound } from "../lib/errors.js";
import { parseBody } from "../lib/validate.js";
import { currentUser, type AppEnv } from "../middleware/auth.js";
import { repflow } from "../repflow/index.js";
import type { Booking, Me } from "../types.js";

/** Upcoming bookings soonest first, then past ones most recent first. */
export function upcomingFirst(bookings: Booking[], now = Date.now()): Booking[] {
  const upcoming = bookings.filter((b) => Date.parse(b.endsAt) >= now).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const past = bookings.filter((b) => Date.parse(b.endsAt) < now).sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
  return [...upcoming, ...past];
}

export const meRoutes = new Hono<AppEnv>()
  .get("/me", async (c) => {
    const user = currentUser(c);
    const me: Me = { uid: user.uid, email: user.email, displayName: user.displayName, role: user.role, client: await linkedClient(user) };
    return c.json(me);
  })
  .get("/me/bookings", async (c) => {
    const clientId = await clientIdOf(currentUser(c));
    return c.json({ bookings: upcomingFirst(await repflow().clientBookings(clientId)) });
  })
  .post("/bookings", async (c) => {
    const { sessionId } = await parseBody(c, z.object({ sessionId: z.string().min(1) }));
    const clientId = await clientIdOf(currentUser(c));
    return c.json(await repflow().book(clientId, sessionId), 201);
  })
  .delete("/bookings/:id", async (c) => {
    const id = c.req.param("id");
    const clientId = await clientIdOf(currentUser(c));
    const own = (await repflow().clientBookings(clientId)).some((b) => b.id === id);
    if (!own) throw notFound("Booking not found");
    await repflow().cancelBooking(id);
    return c.body(null, 204);
  })
  .post("/checkout", async (c) => {
    const body = await parseBody(c, z.object({ offeringId: z.string().min(1), returnUrl: z.string().optional() }));
    const returnUrl = checkoutReturnUrl(body.returnUrl);
    const clientId = await clientIdOf(currentUser(c));
    return c.json(await repflow().checkout({ clientId, offeringId: body.offeringId, successUrl: returnUrl, cancelUrl: returnUrl }));
  });
