import { ApiError, badRequest, conflict, forbidden, notFound, unavailable, upstreamError } from "../lib/errors.js";
import { isBuyable } from "./map.js";
import type { RfErrorBody } from "./wire.js";

/** A non-2xx answer from RepFlow, before it is mapped to an API error. */
export class RepFlowError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    message: string,
    readonly body: RfErrorBody,
  ) {
    super(message);
  }
}

/** RepFlow's message: `error.message`, else `detail` as a string, else the first `{ msg }` of a validation list. */
export function errorMessage(body: RfErrorBody): string | null {
  if (typeof body.error?.message === "string") return body.error.message;
  if (typeof body.detail === "string") return body.detail;
  const first = Array.isArray(body.detail) ? (body.detail[0] as { msg?: unknown } | undefined) : undefined;
  return typeof first?.msg === "string" ? first.msg : null;
}

/** Refusals of a booking, purchase or package edit whose RepFlow message is shown to the person as is. */
const CONFLICTS = new Set([
  "FULL",
  "ALREADY_BOOKED",
  "SLOT_UNAVAILABLE",
  "OUTSIDE_BOOKING_WINDOW",
  "SESSION_STARTED",
  "SESSION_CANCELLED",
  "INVALID_STATE",
  "ALREADY_OWNED",
  "PACKAGE_CHANGED",
  "PACKAGE_NOT_FOR_SALE",
  "PLAN_NOT_AVAILABLE",
  "PORTAL_NOT_OFFERED",
  "CLIENT_HAS_HISTORY",
]);

/** Refusals of a text, which staff see with the reason RepFlow gives (RepFlow `docs/inbox-api.md`, "Send errors"). */
const TEXT_REFUSALS = new Set([
  "consent_opt_out",
  "suppressed",
  "invalid_destination",
  "muted",
  "no_address",
  "no_sender",
  "unconfirmed",
  "consent_unknown",
]);

/** Refusals of this deployment's RepFlow settings (key, scopes or location), not of the person's request. */
const MISCONFIGURED = new Set(["INVALID_API_KEY", "SERVER_KEY_REQUIRED", "SCOPE_REQUIRED", "ORIGIN_NOT_ALLOWED", "LOCATION_NOT_FOUND", "LOCATION_INACTIVE"]);

/** Maps a RepFlow error to the API's error codes (docs/repflow.md, "Errors"). */
export function toApiError(error: RepFlowError, what: string): ApiError {
  const { code, status, body } = error;
  const message = error.message;
  if (code && (CONFLICTS.has(code) || TEXT_REFUSALS.has(code))) return conflict(message);
  if (code === "ENTITLEMENT_REQUIRED") {
    // Only packages the apps can sell; RepFlow also lists ones without a price.
    const names = (body.error?.purchasable_packages ?? []).filter(isBuyable).map((p) => p.name);
    return conflict(`You need a package that covers this session. ${names.length ? `Buy one of: ${names.join(", ")}.` : "Ask the studio which one."}`);
  }
  if (code === "PAYMENTS_NOT_CONFIGURED") return conflict("Online payments aren't set up for this studio yet.");
  if (code === "RATE_LIMITED") return unavailable("Too many tries. Wait 15 minutes and try again.");
  if (code === "STAFF_NOT_ALLOWED") return forbidden("Your role in RepFlow doesn't allow this.");
  if (code && !MISCONFIGURED.has(code) && code.endsWith("_NOT_FOUND")) return notFound(message);
  if (code === "INVALID_INPUT" || (!code && (status === 400 || status === 422))) return badRequest(message);
  console.error(`[repflow] ${what} returned ${status}${code ? ` ${code}` : ""}`, body);
  if (code && MISCONFIGURED.has(code)) return unavailable("Booking isn't available right now. The studio's RepFlow connection needs attention.");
  return code === "UNAVAILABLE" ? upstreamError(message) : upstreamError();
}

export const isApiError = (e: unknown, code: string): e is ApiError => e instanceof ApiError && e.code === code;

/** For `catch`: null when RepFlow has no such thing. */
export function nullIfNotFound(error: unknown): null {
  if (isApiError(error, "not_found")) return null;
  throw error;
}
