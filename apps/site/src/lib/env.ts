const env = (value: string | undefined) => value?.trim() || undefined;
const dev = (url: string) => (process.env.NODE_ENV === "development" ? url : "");

/** API origin, read on the server only. Local development falls back to the API's dev server. */
export const apiUrl = (env(process.env.API_URL) ?? dev("http://localhost:8810")).replace(/\/+$/, "");

/** Shared with the API: it accepts leads only with this secret. Server-only; never expose it to the browser. */
export const leadIntakeSecret = env(process.env.LEAD_INTAKE_SECRET) ?? dev("local-dev-lead-intake-secret");

/** The web app, where "Sign in" goes. Local development falls back to the web app's dev server. */
export const appUrl = (env(process.env.NEXT_PUBLIC_APP_URL) ?? dev("http://localhost:3410")).replace(/\/+$/, "");

/** This site's public origin, for canonical URLs, the sitemap and structured data. */
export const siteUrl = (env(process.env.NEXT_PUBLIC_SITE_URL) ?? (process.env.NODE_ENV === "development" ? "http://localhost:3411" : "https://avenirsolutions.tech")).replace(/\/+$/, "");

/** The share card (app/opengraph-image.tsx). A page that sets its own `openGraph` does not inherit it. */
export const shareImage = `${siteUrl}/opengraph-image`;

/** Path prefix when the site is served under a subpath (e.g. `/platform`); empty at the domain root. */
export const basePath = (env(process.env.NEXT_PUBLIC_BASE_PATH) ?? "").replace(/\/+$/, "");

/**
 * Hosts visitors load the site from, for BotID's host check when another domain proxies the site.
 * Covers the www and bare forms of `siteUrl`'s host.
 */
export const siteHosts = (() => {
  const host = new URL(siteUrl).host;
  return [host, host.startsWith("www.") ? host.slice(4) : `www.${host}`];
})();
