import { serve } from "@hono/node-server";
import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? 8811);

serve({ fetch: createApp().fetch, port }, (info) => {
  console.log(`RepFlow mock on http://localhost:${info.port} (outbox: /dev/outbox)`);
});
