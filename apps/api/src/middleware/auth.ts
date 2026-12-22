import type { Context, MiddlewareHandler } from "hono";
import { forbidden, unauthenticated } from "../lib/errors.js";
import { auth } from "../lib/firebase.js";

export interface User {
  uid: string;
  email: string | null;
  /** Whether Firebase has verified the email (always true for Google and Apple sign-in). */
  emailVerified: boolean;
  displayName: string | null;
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

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.get("user").role !== "admin") throw forbidden("Admins only");
  await next();
};

export const currentUser = (c: Context<AppEnv>) => c.get("user");
