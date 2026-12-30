import type { Context, MiddlewareHandler } from "hono";
import { adminStaff, staffOf, type Staff } from "../accounts.js";
import { forbidden, unauthenticated } from "../lib/errors.js";
import { auth } from "../lib/firebase.js";
import type { Area } from "../types.js";

export interface User {
  uid: string;
  email: string | null;
  /** Whether Firebase has verified the email (always true for Google and Apple sign-in). */
  emailVerified: boolean;
  displayName: string | null;
  /** `admin` from the Firebase claim. Everyone else's access comes from their role in RepFlow. */
  role: "admin" | "client";
}

export type AppEnv = {
  Variables: {
    user: User;
    /** What `requireArea` let the caller into, and for anyone but an admin, as which staff member. */
    area: Area;
    staff: Staff | null;
  };
};

const isAuthError = (error: unknown) => String((error as { code?: unknown })?.code ?? "").startsWith("auth/");

/** Verifies the Firebase ID token in `Authorization: Bearer`. */
export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = c.req.header("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw unauthenticated();
  const decoded = await auth()
    .verifyIdToken(token, true)
    .catch((error: unknown) => {
      throw isAuthError(error) ? unauthenticated("Session expired. Sign in again.") : error;
    });
  c.set("user", {
    uid: decoded.uid,
    email: decoded.email?.toLowerCase() ?? null,
    emailVerified: decoded.email_verified === true,
    displayName: (decoded.name as string | undefined) ?? null,
    role: decoded.role === "admin" ? "admin" : "client",
  });
  await next();
};

/** Admits admins, and staff whose RepFlow role opens the area. */
export const requireArea = (area: Area): MiddlewareHandler<AppEnv> => async (c, next) => {
  const user = c.get("user");
  const staff = user.role === "admin" ? null : await staffOf(user);
  if (user.role !== "admin") {
    if (!staff?.areas.length) throw forbidden("Staff only");
    if (!staff.areas.includes(area)) throw forbidden("Your role doesn't include this.");
  }
  c.set("area", area);
  c.set("staff", staff);
  await next();
};

/**
 * The staff member RepFlow records as the author of what a `requireArea` route does, and whose permission it checks. An
 * admin who is not on the team, or whose role does not open the area, acts as the app.
 */
export async function actorOf(c: Context<AppEnv>): Promise<string | undefined> {
  const staff = c.get("staff") ?? (await adminStaff(c.get("user")));
  return staff?.areas.includes(c.get("area")) ? staff.id : undefined;
}

export const currentUser = (c: Context<AppEnv>) => c.get("user");
