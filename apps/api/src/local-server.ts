import { serve } from "@hono/node-server";
import { createApp } from "./create-app.js";
import { env } from "./config/env.js";

const { PORT, APP_ENV, FIREBASE_PROJECT_ID, REPFLOW_URL } = env();

serve({ fetch: createApp().fetch, port: PORT, hostname: "0.0.0.0" }, (info) => {
  console.log(`Template Studio API (${APP_ENV}, project ${FIREBASE_PROJECT_ID}) on http://localhost:${info.port}`);
  console.log(`  RepFlow ${REPFLOW_URL}`);
});
