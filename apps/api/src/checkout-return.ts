import { env } from "./config/env.js";
import { badRequest } from "./lib/errors.js";

function parse(raw: string): URL {
  try {
    return new URL(raw);
  } catch {
    throw badRequest("returnUrl must be an absolute URL");
  }
}

const isWeb = (url: URL) => url.protocol === "http:" || url.protocol === "https:";

/** A mobile app deep link whose scheme is in APP_URL_SCHEMES, or throws bad_request. */
export function appReturnUrl(raw: string): string {
  const url = parse(raw);
  if (isWeb(url) || !env().APP_URL_SCHEMES.includes(url.protocol.slice(0, -1).toLowerCase())) {
    throw badRequest("returnUrl is not an allowed app URL scheme");
  }
  return raw;
}

/**
 * The http(s) URL the payment processor returns to after checkout. Web return URLs must be on an allowed origin; app
 * deep links go through GET /v1/checkout/return, because processors only redirect to http(s).
 */
export function checkoutReturnUrl(returnUrl: string | undefined): string {
  const { WEB_BASE_URL, CORS_ORIGINS, PUBLIC_API_URL } = env();
  if (!returnUrl) return `${WEB_BASE_URL.replace(/\/$/, "")}/`;
  const url = parse(returnUrl);
  if (!isWeb(url)) return `${PUBLIC_API_URL.replace(/\/$/, "")}/v1/checkout/return?to=${encodeURIComponent(appReturnUrl(returnUrl))}`;
  if (!new Set([...CORS_ORIGINS, new URL(WEB_BASE_URL).origin]).has(url.origin)) throw badRequest("returnUrl is not an allowed origin");
  return returnUrl;
}
