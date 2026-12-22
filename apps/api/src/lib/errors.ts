import type { ContentfulStatusCode } from "hono/utils/http-status";

export type ErrorCode = "bad_request" | "unauthenticated" | "forbidden" | "not_found" | "conflict" | "upstream_error" | "unavailable" | "internal";

export class ApiError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export const badRequest = (message: string) => new ApiError(400, "bad_request", message);
export const unauthenticated = (message = "Sign in required") => new ApiError(401, "unauthenticated", message);
export const forbidden = (message = "Not allowed") => new ApiError(403, "forbidden", message);
export const notFound = (message = "Not found") => new ApiError(404, "not_found", message);
export const conflict = (message: string) => new ApiError(409, "conflict", message);
/** A feature this deployment is not configured for. */
export const unavailable = (message: string) => new ApiError(503, "unavailable", message);
export const upstreamError = (message = "RepFlow is unavailable. Try again shortly.") => new ApiError(502, "upstream_error", message);
