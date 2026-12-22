/** A trimmed environment value, or undefined when unset or blank. Pass `process.env.NAME` directly so Next inlines it at build time. */
const env = (value: string | undefined) => value?.trim() || undefined;

/** The API origin. Local development falls back to the API's dev server. */
export const apiBaseUrl = (env(process.env.NEXT_PUBLIC_API_URL) ?? (process.env.NODE_ENV === "development" ? "http://localhost:8810" : "")).replace(/\/+$/, "");

/** The marketing site's public address, base path included, for links to live blog posts. Local development falls back to the site's dev server. */
export const siteUrl = (env(process.env.NEXT_PUBLIC_SITE_URL) ?? (process.env.NODE_ENV === "development" ? "http://localhost:3411" : "")).replace(/\/+$/, "");

export const firebaseConfig = {
  apiKey: env(process.env.NEXT_PUBLIC_FIREBASE_API_KEY),
  authDomain: env(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN),
  projectId: env(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID),
  appId: env(process.env.NEXT_PUBLIC_FIREBASE_APP_ID),
};

export const authEmulator = env(process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR);

/** Apple needs an Apple Developer Services ID and key set in Firebase, so it is opt-in. The emulator fakes it. */
export const appleSignIn = Boolean(authEmulator) || env(process.env.NEXT_PUBLIC_APPLE_SIGN_IN) === "true";

/** Sign-in needs a Firebase API key and project id. The emulator accepts any API key. */
export const firebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
