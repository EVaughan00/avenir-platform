import type { Context, MiddlewareHandler } from "hono";
import { forbidden, unauthenticated } from "../lib/errors.js";
import { auth } from "../lib/firebase.js";

export interface User {
  uid: string;
  email: string | null;
  displayName: string | null;
  role: "admin" | "client";
}

export type AppEnv = { Variables: { user: User } };

/** Verifies the Firebase ID token in `Authorization: Bearer`. */
export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = c.req.header("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw unauthenticated();
  const decoded = await auth()
    .verifyIdToken(token, true)
    .catch(() => {
      throw unauthenticated("Session expired. Sign in again.");
    });
  c.set("user", {
    uid: decoded.uid,
    email: decoded.email?.toLowerCase() ?? null,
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
