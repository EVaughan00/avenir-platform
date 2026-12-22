const env = (value: string | undefined) => value?.trim() || undefined;

/** API origin, read on the server only. */
export const apiUrl = (env(process.env.API_URL) ?? "http://localhost:8810").replace(/\/+$/, "");

/** The web app, where "Book a class" and "Sign in" go. */
export const appUrl = (env(process.env.NEXT_PUBLIC_APP_URL) ?? "http://localhost:3410").replace(/\/+$/, "");
