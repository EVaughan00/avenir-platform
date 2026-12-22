import { Hono } from "hono";
import { repflow } from "../repflow/index.js";

export const devRoutes = new Hono().get("/dev/sms", async (c) => c.json({ messages: await repflow().devOutbox() }));
