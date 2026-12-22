import { z } from "zod";

const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));

const list = z
  .string()
  .optional()
  .transform((v) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean));

/** Filled in for APP_ENV=local when unset: the Firebase emulators and the RepFlow mock. */
const LOCAL_DEFAULTS: Record<string, string> = {
  FIREBASE_PROJECT_ID: "demo-template-studio",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9619",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8406",
  REPFLOW_URL: "http://localhost:8811",
  REPFLOW_KEY: "rfl_local_dev",
  PUBLIC_API_URL: "http://localhost:8810",
  WEB_BASE_URL: "http://localhost:3410",
  CORS_ORIGINS: "http://localhost:3410,http://localhost:3411",
};

const EnvSchema = z.object({
  /** `local` fills in LOCAL_DEFAULTS and mounts /v1/dev/*. Unset means prod. */
  APP_ENV: z.enum(["local", "prod"]).default("prod"),
  PORT: z.coerce.number().int().default(8810),

  FIREBASE_PROJECT_ID: z.string().min(1),
  /** Service-account JSON, raw or base64. Omit against the emulators or on Google infrastructure. */
  FIREBASE_SERVICE_ACCOUNT: optional,

  REPFLOW_URL: z.url(),
  REPFLOW_KEY: z.string().startsWith("rfl_"),

  /** This API's public base URL. Checkout from a mobile app returns through `${PUBLIC_API_URL}/v1/checkout/return`. */
  PUBLIC_API_URL: z.url(),

  /** Where checkout returns to when the caller passes no returnUrl. */
  WEB_BASE_URL: z.url(),
  /** Browser origins allowed to call the API (web app and marketing site). Also the allowed checkout return origins. */
  CORS_ORIGINS: list,
  /** Custom URL schemes of the mobile apps that checkout may return to. */
  APP_URL_SCHEMES: z
    .string()
    .default("com.example.templatestudio")
    .transform((v) => v.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

export function env(): Env {
  if (!cached) {
    if (process.env.APP_ENV === "local") {
      for (const [key, value] of Object.entries(LOCAL_DEFAULTS)) process.env[key] ??= value;
    }
    cached = EnvSchema.parse(process.env);
  }
  return cached;
}

/** A developer machine: APP_ENV=local and not on Vercel. */
export const isLocalEnv = () => env().APP_ENV === "local" && !process.env.VERCEL;
