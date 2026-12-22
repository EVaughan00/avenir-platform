import { z } from "zod";

const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));

const list = z
  .string()
  .optional()
  .transform((v) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean));

const httpUrl = z.url({ protocol: /^https?$/ });

/** Filled in for APP_ENV=local when unset: the Firebase emulators and the local web app and site. */
const LOCAL_DEFAULTS: Record<string, string> = {
  FIREBASE_PROJECT_ID: "demo-template-studio",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9619",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8406",
  PUBLIC_API_URL: "http://localhost:8810",
  WEB_BASE_URL: "http://localhost:3410",
  CORS_ORIGINS: "http://localhost:3410,http://localhost:3411",
  LEAD_INTAKE_SECRET: "local-dev-lead-intake-secret",
};

/** The RepFlow mock, filled in for APP_ENV=local only when REPFLOW_URL is unset: its keys mean nothing to a real RepFlow. */
const MOCK_REPFLOW: Record<string, string> = {
  REPFLOW_URL: "http://localhost:8811",
  REPFLOW_LOCATION: "template-studio",
  REPFLOW_APP_KEY: "rfk_local_dev",
  REPFLOW_LEAD_KEY: "rfl_local_dev",
};

const EMULATOR_HOSTS = ["FIREBASE_AUTH_EMULATOR_HOST", "FIRESTORE_EMULATOR_HOST", "FIREBASE_STORAGE_EMULATOR_HOST"] as const;

export interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

/** A Google service-account key, as its JSON or the base64 of it. */
const serviceAccount = optional.transform((raw, ctx): ServiceAccount | undefined => {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
    if (typeof parsed.project_id === "string" && typeof parsed.client_email === "string" && typeof parsed.private_key === "string") return parsed;
  } catch {
    // reported below
  }
  ctx.addIssue({ code: "custom", message: "must be a service-account key JSON (or its base64) with project_id, client_email and private_key" });
  return z.NEVER;
});

const EnvSchema = z
  .object({
    /** `local` fills in the local defaults and mounts /v1/dev/*. Unset means prod. */
    APP_ENV: z.enum(["local", "prod"]).default("prod"),
    PORT: z.coerce.number().int().default(8810),

    FIREBASE_PROJECT_ID: z.string().min(1),
    /** Service-account key JSON, raw or base64. Required in prod; omitted against the emulators. */
    FIREBASE_SERVICE_ACCOUNT: serviceAccount,

    /** RepFlow API origin. The API calls `${REPFLOW_URL}/api/public/v1/locations/${REPFLOW_LOCATION}/...`. */
    REPFLOW_URL: httpUrl,
    /** The studio's RepFlow location: its slug or id. */
    REPFLOW_LOCATION: z.string().trim().min(1),
    /**
     * A RepFlow booking API server key (`app_kind: server`), sent as `X-RepFlow-Key`. Optional so the API can run
     * against a RepFlow without server keys: health, leads and the blog still work, everything else answers 503.
     */
    REPFLOW_APP_KEY: optional.pipe(z.string().startsWith("rfk_").optional()),
    /** A RepFlow lead webhook key, for `POST /webhooks/leads`. */
    REPFLOW_LEAD_KEY: z.string().trim().startsWith("rfl_"),
    /** Shared with the marketing site's server; `POST /v1/leads` requires it as `X-Lead-Secret`, so only the site can create leads. */
    LEAD_INTAKE_SECRET: z.string().trim().min(24),

    /** This API's public base URL. Checkout from a mobile app returns through `${PUBLIC_API_URL}/v1/checkout/return`. */
    PUBLIC_API_URL: httpUrl,
    /** Where checkout returns to when the caller passes no returnUrl. */
    WEB_BASE_URL: httpUrl,
    /** Browser origins allowed to call the API (web app and marketing site). Also the allowed checkout return origins. */
    CORS_ORIGINS: list,
    /** Custom URL schemes of the mobile apps that checkout may return to. */
    APP_URL_SCHEMES: z
      .string()
      .default("com.example.templatestudio")
      .transform((v) => v.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)),
  })
  .superRefine((e, ctx) => {
    if (e.APP_ENV !== "prod") return;
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (!e.FIREBASE_SERVICE_ACCOUNT) issue("FIREBASE_SERVICE_ACCOUNT", "is required in prod");
    else if (e.FIREBASE_SERVICE_ACCOUNT.project_id !== e.FIREBASE_PROJECT_ID) {
      issue("FIREBASE_SERVICE_ACCOUNT", `belongs to project ${e.FIREBASE_SERVICE_ACCOUNT.project_id}, not FIREBASE_PROJECT_ID`);
    }
    if (e.LEAD_INTAKE_SECRET === LOCAL_DEFAULTS.LEAD_INTAKE_SECRET) issue("LEAD_INTAKE_SECRET", "is the local development value, which is public; generate one (npm run connect)");
    for (const key of ["REPFLOW_URL", "PUBLIC_API_URL", "WEB_BASE_URL"] as const) {
      if (!e[key].startsWith("https://")) issue(key, "must be https in prod");
    }
  });

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

/** Fills in the local defaults for APP_ENV=local, and refuses settings that would point a deployment at the emulators. */
function prepare(vars: NodeJS.ProcessEnv) {
  if (vars.APP_ENV === "local") {
    if (vars.VERCEL) throw new Error("APP_ENV=local is for a developer machine, not Vercel. Unset it (prod is the default).");
    const defaults = vars.REPFLOW_URL ? LOCAL_DEFAULTS : { ...LOCAL_DEFAULTS, ...MOCK_REPFLOW };
    for (const [key, value] of Object.entries(defaults)) vars[key] ??= value;
    return;
  }
  const emulators = EMULATOR_HOSTS.filter((key) => vars[key]);
  if (emulators.length) throw new Error(`${emulators.join(", ")} must be unset outside APP_ENV=local.`);
}

export function env(): Env {
  if (!cached) {
    prepare(process.env);
    cached = EnvSchema.parse(process.env);
  }
  return cached;
}
