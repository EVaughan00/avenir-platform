import { serve } from "@hono/node-server";
import { createApp } from "./create-app.js";
import { env } from "./config/env.js";

const { PORT, APP_ENV, FIREBASE_PROJECT_ID, REPFLOW_URL } = env();

// Loopback by default: with APP_ENV=local the API accepts the Auth emulator's unsigned tokens, so it must not be
// reachable from the network. HOST=0.0.0.0 opens it to a phone on the same network.
serve({ fetch: createApp().fetch, port: PORT, hostname: process.env.HOST || "127.0.0.1" }, (info) => {
  console.log(`Template Studio API (${APP_ENV}, project ${FIREBASE_PROJECT_ID}) on http://localhost:${info.port}`);
  console.log(`  RepFlow ${REPFLOW_URL}`);
});
