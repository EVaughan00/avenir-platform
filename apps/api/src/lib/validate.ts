import type { Context } from "hono";
import type { z } from "zod";
import { badRequest } from "./errors.js";

/** Parses the JSON body against the schema, or throws bad_request naming the first problem. */
export async function parseBody<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  const raw = await c.req.json().catch(() => {
    throw badRequest("Body must be JSON");
  });
  const result = schema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw badRequest(issue ? `${issue.path.join(".") || "body"}: ${issue.message}` : "Invalid body");
  }
  return result.data;
}
