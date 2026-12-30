import type { Context } from "hono";
import { html } from "hono/html";

/** FastAPI's request-validation failure: 422 `{ detail: [{ loc, msg, type }] }`, with no `error` envelope. */
export class ValidationError extends Error {
  constructor(
    readonly loc: string[],
    msg: string,
  ) {
    super(msg);
  }
}

export const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export async function jsonBody(c: Context): Promise<Record<string, unknown>> {
  const data = await c.req.json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new ValidationError(["body"], "Input should be a valid dictionary");
  return data as Record<string, unknown>;
}

export function required(b: Record<string, unknown>, field: string): string {
  const v = str(b[field]);
  if (!v) throw new ValidationError(["body", field], "Field required");
  return v;
}

/** A page that stands in for one of RepFlow's or the payment processor's. */
export const page = (title: string, body: unknown) => html`<!doctype html>
  <html lang="en">
    <head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>${title}</title></head>
    <body style="font-family: system-ui, sans-serif; max-width: 40rem; margin: 3rem auto; padding: 0 1rem">${body}</body>
  </html>`;
