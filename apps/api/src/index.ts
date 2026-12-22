import type { Hono } from "hono";
import { createApp } from "./create-app.js";

// Vercel entry (Hono zero-config): the default export handles every request.
const app: Hono = createApp();

export default app;
