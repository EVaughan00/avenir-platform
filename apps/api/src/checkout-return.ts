import { env } from "./config/env.js";
import { badRequest } from "./lib/errors.js";

type Outcome = "success" | "cancelled";

function parse(raw: string, param: string): URL {
  try {
    return new URL(raw);
  } catch {
    throw badRequest(`${param} must be an absolute URL`);
  }
}

const isWeb = (url: URL) => url.protocol === "http:" || url.protocol === "https:";
const trimSlash = (s: string) => s.replace(/\/$/, "");

function requireAppScheme(url: URL, param: string): URL {
  if (isWeb(url) || !env().APP_URL_SCHEMES.includes(url.protocol.slice(0, -1).toLowerCase())) {
    throw badRequest(`${param} is not an allowed app URL scheme`);
  }
  return url;
}

/** The `to` deep link of GET /v1/checkout/return, when its scheme is in APP_URL_SCHEMES; otherwise throws bad_request. */
export const appReturnUrl = (to: string) => requireAppScheme(parse(to, "to"), "to").href;

/**
 * The http(s) URLs the payment processor returns to after paying and after cancelling: the return URL with
 * `checkout=success` or `checkout=cancelled` added. Web return URLs must be on an allowed origin; app deep links go
 * through GET /v1/checkout/return, because processors only redirect to http(s).
 */
export function checkoutReturnUrls(returnUrl: string | undefined): { successUrl: string; cancelUrl: string } {
  const { WEB_BASE_URL, CORS_ORIGINS, PUBLIC_API_URL } = env();
  const base = parse(returnUrl ?? `${trimSlash(WEB_BASE_URL)}/`, "returnUrl");
  let wrap = (url: URL) => url.href;
  if (!isWeb(base)) {
    requireAppScheme(base, "returnUrl");
    wrap = (url) => `${trimSlash(PUBLIC_API_URL)}/v1/checkout/return?to=${encodeURIComponent(url.href)}`;
  } else if (!new Set([...CORS_ORIGINS, new URL(WEB_BASE_URL).origin]).has(base.origin)) {
    throw badRequest("returnUrl is not an allowed origin");
  }
  const withOutcome = (outcome: Outcome) => {
    const url = new URL(base);
    url.searchParams.set("checkout", outcome);
    return wrap(url);
  };
  return { successUrl: withOutcome("success"), cancelUrl: withOutcome("cancelled") };
}
