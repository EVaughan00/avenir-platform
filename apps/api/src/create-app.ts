import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { env, isLocalEnv } from "./config/env.js";
import { ApiError } from "./lib/errors.js";
import { requireAdmin, requireUser, type AppEnv } from "./middleware/auth.js";
import { adminRoutes } from "./routes/admin.js";
import { devRoutes } from "./routes/dev.js";
import { meRoutes } from "./routes/me.js";
import { publicRoutes } from "./routes/public.js";

export function createApp() {
  const app = new Hono();

  if (env().APP_ENV !== "prod" && process.env.VITEST !== "true") app.use(logger());
  const origins = new Set(env().CORS_ORIGINS);
  app.use(
    "/v1/*",
    cors({
      origin: (origin) => (origins.has(origin) ? origin : null),
      allowHeaders: ["Authorization", "Content-Type"],
      allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
      maxAge: 600,
    }),
  );

  app.onError((error, c) => {
    if (error instanceof ApiError) return c.json({ error: { code: error.code, message: error.message } }, error.status);
    console.error("[unhandled]", error);
    return c.json({ error: { code: "internal", message: "Something went wrong." } }, 500);
  });
  app.notFound((c) => c.json({ error: { code: "not_found", message: "Route not found" } }, 404));

  app.route("/v1", publicRoutes);
  if (isLocalEnv()) app.route("/v1", devRoutes);

  const signedIn = new Hono<AppEnv>();
  signedIn.use("*", requireUser);
  signedIn.use("/admin/*", requireAdmin);
  signedIn.route("/", meRoutes);
  signedIn.route("/admin", adminRoutes);
  app.route("/v1", signedIn);

  return app;
}
