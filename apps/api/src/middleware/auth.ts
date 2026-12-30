import type { Context, MiddlewareHandler } from "hono";
import { adminStaff, staffOf } from "../accounts.js";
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

export type AppEnv = { Variables: { user: User } };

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
  if (user.role !== "admin") {
    const staff = await staffOf(user);
    if (!staff?.areas.length) throw forbidden("Staff only");
    if (!staff.areas.includes(area)) throw forbidden("Your role doesn't include this.");
  }
  await next();
};

/**
 * The staff member RepFlow records as the author, and whose permission it checks. An admin who is not on the team, or
 * whose role lacks the permission, acts as the app.
 */
export async function actorOf(c: Context<AppEnv>, permission: string): Promise<string | undefined> {
  const user = c.get("user");
  if (user.role !== "admin") return (await staffOf(user))?.id;
  const staff = await adminStaff(user);
  return staff?.permissions.includes(permission) ? staff.id : undefined;
}

export const currentUser = (c: Context<AppEnv>) => c.get("user");
